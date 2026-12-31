import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { gzipSync } from 'node:zlib';
import { strict as assert } from 'node:assert';
import { Box3, Group, InstancedMesh, Matrix3, Matrix4, Vector3 } from 'three/webgpu';
import { catalogModule } from '../../scripts/catalog-module.mjs';

const root = resolve(import.meta.dirname, '../..');
const dir = 'plugins/builtin/skypark/';
const {
  module: { DisposableBag },
} = await catalogModule(root, 'engine/core/disposable.ts');
const {
  module: { hullSections, fileId, exposeHull, hullOccluder },
} = await catalogModule(root, dir + 'hull-exposure.ts');
const radii = { 'sky-gate': 156, corona: 48, nadir: 38 };
const temp = mkdtempSync(join(tmpdir(), 'tailfin-sky-bake-'));
const file = join(temp, 'model');
const rays = join(temp, 'visibility');
const exe = join(temp, 'trace');

function binary(a) {
  return Buffer.from(a.buffer, a.byteOffset, a.byteLength);
}

function geometry(model, parts) {
  const pos = new Vector3(),
    normal = new Vector3(),
    m = new Matrix4(),
    basis = new Matrix3();
  const blocks = [],
    targets = new Map();
  let faces = 0;
  model.traverse((o) => {
    if (!hullOccluder(o)) return;
    const g = o.geometry,
      p = g.getAttribute('position'),
      n = g.getAttribute('normal');
    const index = g.index?.array;
    const count = index?.length ?? p.count;
    const copies = o instanceof InstancedMesh ? o.count : 1;
    for (let j = 0; j < copies; j++) {
      if (o instanceof InstancedMesh) {
        o.getMatrixAt(j, m);
        m.premultiply(o.matrixWorld);
      } else m.copy(o.matrixWorld);
      const vertices = new Float32Array(3 * p.count);
      const samples = parts.has(g) && !targets.has(g) ? new Float32Array(6 * p.count) : null;
      basis.getNormalMatrix(m);
      for (let k = 0; k < p.count; k++) {
        pos
          .fromBufferAttribute(p, k)
          .applyMatrix4(m)
          .toArray(vertices, k * 3);
        if (samples) {
          pos.toArray(samples, k * 6);
          normal
            .fromBufferAttribute(n, k)
            .applyNormalMatrix(basis)
            .toArray(samples, k * 6 + 3);
        }
      }
      if (samples) targets.set(g, samples);
      const tris = new Float32Array(count * 3);
      for (let k = 0; k < count; k++) {
        const u = (index?.[k] ?? k) * 3;
        for (let t = 0; t < 3; t++) tris[k * 3 + t] = vertices[u + t];
      }
      faces += count / 3;
      blocks.push(binary(tris));
    }
  });
  const points = [...targets.values()].reduce((a, b) => a + b.length / 6, 0);
  assert.equal(parts.size, targets.size);
  writeFileSync(
    file,
    Buffer.concat([
      binary(Int32Array.of(faces, points)),
      ...blocks,
      ...[...targets.values()].map(binary),
    ]),
  );
}

function encode(raw, parts) {
  const data = [binary(Uint32Array.of(fileId, parts.size))];
  let offset = 0;
  for (const [g, tag] of parts) {
    const count = g.getAttribute('position').count;
    const body = Buffer.alloc(Math.ceil(count / 2));
    for (let i = 0; i < count; i++) body[i >> 1] |= raw[offset++] << ((i & 1) * 4);
    data.push(binary(Uint32Array.of(tag, count)), body);
  }
  assert.equal(offset, raw.length);
  return Buffer.concat(data);
}

async function bake(id) {
  assert.ok(Object.hasOwn(radii, id));
  const {
    module: { layout },
  } = await catalogModule(root, dir + id + '-layout.ts');
  const {
    module: { buildShip },
  } = await catalogModule(root, dir + id + '.ts');
  const bag = new DisposableBag();
  const { exterior } = buildShip({
    bag,
    id,
    layout,
    model: {
      scene: new Group(),
      byName: new Map(),
      getNode: () => undefined,
      gltf: {},
      animations: [],
    },
    lighting: { sunAzimuth: 70, sunElevation: 25 },
    sampleElevation: () => 0,
    reduceFlashes: () => true,
  });
  exterior.updateMatrixWorld(true);
  const box = new Box3().setFromObject(exterior, true);
  const parts = hullSections(exterior);
  geometry(exterior, parts);
  execFileSync(exe, [file, rays, process.env['HULL_SAMPLES'] ?? '44', String(radii[id])], {
    stdio: 'inherit',
  });
  const raw = readFileSync(rays);
  const data = encode(raw, parts);
  assert.ok(exposeHull(exterior, data));
  const archive = gzipSync(data, { level: 9 });
  writeFileSync(resolve(root, 'src', dir, id + '-exposure.bin'), archive);
  console.log(
    id,
    box.getSize(new Vector3()).toArray(),
    raw.length,
    'vertices',
    archive.length,
    'bytes',
  );
  bag.dispose();
}
try {
  execFileSync(
    'c++',
    ['-std=c++17', '-O3', '-pthread', join(import.meta.dirname, 'hull.cpp'), '-o', exe],
    { stdio: 'inherit' },
  );
  for (const id of process.argv.slice(2)) await bake(id);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
