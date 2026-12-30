import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { InstancedMesh, Matrix3, Matrix4, Mesh, Vector3 } from 'three/webgpu';
import { catalogModule } from '../../scripts/catalog-module.mjs';

const root = resolve(import.meta.dirname, '../..');
const src = 'plugins/builtin/selene/';
const load = async (path) => (await catalogModule(root, path + '.ts')).module;
const { DisposableBag } = await load('engine/core/disposable');
const { createShip } = await load(src + 'ship');
const { partitions, exposePanels, formatTag } = await load(src + 'ship-exposure');

const bytes = (v) => Buffer.from(v.buffer, v.byteOffset, v.byteLength);

function samplesFor(mesh, instance, queries) {
  const m = new Matrix4();
  if (mesh instanceof InstancedMesh) mesh.getMatrixAt(instance, m);
  m.premultiply(mesh.matrixWorld);
  const basis = new Matrix3().getNormalMatrix(m);
  const p = new Vector3();
  const g = mesh.geometry;
  const positions = g.getAttribute('position');
  const normals = g.getAttribute('normal');
  const colour = g.getAttribute('color');
  const tint = new Vector3();
  const diffuse = 0.86 * (1 - (mesh.material.metalness ?? 0.08) * 0.78);
  const vertices = new Float32Array(positions.count * 3);
  for (let i = 0; i < positions.count; i++) {
    p.fromBufferAttribute(positions, i)
      .applyMatrix4(m)
      .toArray(vertices, i * 3);
    if (!queries) continue;
    p.toArray(queries, i * 7);
    p.fromBufferAttribute(normals, i)
      .applyNormalMatrix(basis)
      .toArray(queries, i * 7 + 3);
  }
  const count = g.index?.count ?? positions.count;
  const tris = new Float32Array(count * 4);
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3();
  for (let i = 0; i < count; i += 3) {
    tint.set(0, 0, 0);
    for (let j = 0; j < 3; j++) {
      const at = g.index ? g.index.getX(i + j) : i + j;
      p.fromArray(vertices, at * 3).toArray(tris, i * 4 + j * 3);
      if (colour) tint.add(p.fromBufferAttribute(colour, at));
    }
    if (!colour) tint.setScalar(0.64);
    tint
      .multiplyScalar(diffuse / 3)
      .clampScalar(0, 0.89)
      .toArray(tris, i * 4 + 9);
    if (!queries) continue;
    a.fromArray(tris, 4 * i);
    b.fromArray(tris, 4 * i + 3);
    c.fromArray(tris, 4 * i + 6);
    const span = Math.sqrt(
      Math.max(a.distanceToSquared(b), b.distanceToSquared(c), c.distanceToSquared(a)),
    );
    for (let j = 0; j < 3; j++) {
      const index = 7 * (g.index ? g.index.getX(i + j) : i + j) + 6;
      queries[index] = Math.max(queries[index], span);
    }
  }
  return bytes(tris);
}

function trace(exterior, parts, dir) {
  const positions = new Map();
  const triangles = [];
  exterior.updateMatrixWorld(true);
  exterior.traverse((o) => {
    if (!(o instanceof Mesh) || !o.castShadow) return;
    const g = o.geometry;
    for (let k = 0; k < (o instanceof InstancedMesh ? o.count : 1); k++) {
      const queries =
        parts.has(g) && !positions.has(g)
          ? new Float32Array(7 * g.getAttribute('position').count)
          : undefined;
      if (queries) positions.set(g, bytes(queries));
      triangles.push(samplesFor(o, k, queries));
    }
  });
  const points = Array.from(parts.keys(), (g) => positions.get(g));
  const count = (blocks, stride) => blocks.reduce((sum, b) => sum + b.length, 0) / (4 * stride);
  const probes = count(points, 7);
  const header = bytes(Int32Array.of(count(triangles, 12), probes));
  const exe = join(dir, 'trace'),
    file = join(dir, 'model'),
    out = join(dir, 'response');
  writeFileSync(file, Buffer.concat([header, ...triangles, ...points]));
  execFileSync('c++', [
    '-std=c++17',
    '-O3',
    '-pthread',
    resolve(import.meta.dirname, 'ship-transfer.cpp'),
    '-o',
    exe,
  ]);
  execFileSync(exe, [file, out, '58', '85']);
  const raw = readFileSync(out);
  assert.equal(raw.length, probes * 2);
  return raw;
}

function pack(parts, raw) {
  const blocks = [bytes(Uint32Array.of(formatTag, parts.size))];
  let from = 0;
  for (const [g, tag] of parts) {
    const count = g.getAttribute('position').count;
    blocks.push(bytes(Uint32Array.of(tag, count)), raw.subarray(from, from + count * 2));
    from += count * 2;
  }
  assert.equal(raw.length, from);
  return Buffer.concat(blocks);
}

const bag = new DisposableBag();
const dir = mkdtempSync(join(tmpdir(), 'selene-trace-'));
try {
  const { exterior } = createShip({
    bag,
    lighting: { sunElevation: 26, sunAzimuth: 82 },
    reduceFlashes: () => false,
  });
  const parts = partitions(exterior);
  const raw = trace(exterior, parts, dir);
  const packed = pack(parts, raw);
  assert.ok(exposePanels(parts, packed));
  const archive = gzipSync(packed, { level: 9 });
  writeFileSync(join(root, 'src', src, 'ship-exposure.bin'), archive);
  console.log(parts.size, 'batches', raw.length / 2, 'vertices', archive.length, 'bytes');
} finally {
  bag.dispose();
  rmSync(dir, { recursive: true, force: true });
}
