import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { gzipSync, gunzipSync } from 'node:zlib';
import { MeshBasicMaterial, Vector3 } from 'three/webgpu';
import { catalogModule } from '../../scripts/catalog-module.mjs';

const root = resolve(import.meta.dirname, '../..');
const dir = 'plugins/builtin/skypark/';
const load = async (entry) => (await catalogModule(root, entry + '.ts')).module;
const { DisposableBag } = await load('engine/core/disposable');
const { furnishings } = await load(dir + 'suite-furnishings');
const { grid, restoreField } = await load(dir + 'suite-grid');
const { bedding } = await load(dir + 'suite-linen');
const { floorLamp, readingLamps, wrist, downlights } = await load(dir + 'suite-plan');
const { decodeLinen } = await load('plugins/sdk/deck/linen');
const linen = gunzipSync(readFileSync(resolve(root, 'src/plugins/sdk/deck/linen.bin')));
const cloth = decodeLinen(new Int16Array(linen.buffer, linen.byteOffset, linen.byteLength / 2));
const temp = mkdtempSync(join(tmpdir(), 'tailfin-quarters-'));
const trace = join(temp, 'trace');

function fixtures(id) {
  const [x, y, z] = wrist;
  const lamps = [
    [x, y - 0.043, z, 0, -1, 0, 0.43, 0.12],
    ...readingLamps.map(([a, b, c]) => [a, b - 0.009, c - 0.006, 0, -0.84, -0.543, 0.292, 0.036]),
  ];
  if (id === 'sky-gate') lamps.push([...floorLamp, 0, -1, 0, 0.54, 0.293]);
  for (const side of [-1, 1]) {
    for (const dz of downlights) lamps.push([1.458 * side, 3.104, dz, 0, -1, 0, 0.48, 0.074]);
    for (const dy of [-0.131, 0.131])
      lamps.push([1.313 * side, 1.82 + dy, 2.801, 0, 0, -1, 0.212, 0.116]);
  }
  for (let i = -2; i <= 2; i++) {
    lamps.push([-3.01, 1.943, 0.17 + i * 0.406, 0, -1, 0, 0.072, 0.152]);
    lamps.push([2.942, 1.92, 0.23 + i * 0.412, 0, -1, 0, 0.069, 0.152]);
    lamps.push([-2.495 + i * 0.284, 2.027, 1.199, 0, -1, 0, 0.056, 0.138]);
  }
  return Float32Array.from(lamps.flat());
}

function geometryData(g, id) {
  const count = g.index.count;
  const points = new Float32Array((count / 3) * 13);
  const p = g.getAttribute('position'),
    c = g.getAttribute('color'),
    coat = g.getAttribute('coat');
  const v = new Vector3();
  for (let i = 0; i < count; i += 3) {
    const first = (i / 3) * 13;
    for (let j = 0; j < 3; j++) {
      const index = g.index.getX(i + j);
      v.fromBufferAttribute(p, index).toArray(points, first + j * 3);
      points[first + 9] += c.getX(index) / 3;
      points[first + 10] += c.getY(index) / 3;
      points[first + 11] += c.getZ(index) / 3;
    }
    const inlay = coat.getW(g.index.getX(i));
    points[first + 12] = inlay;
    if ((inlay === -7 && id !== 'sky-gate') || inlay === -8) {
      const dye =
        inlay === -8
          ? [0.085, 0.02, 0.005]
          : id === 'nadir'
            ? [0.119, 0.134, 0.132]
            : [0.23, 0.41, 0.25];
      for (let channel = 0; channel < 3; channel++) points[first + 9 + channel] *= dye[channel];
    }
  }
  return Buffer.from(points.buffer);
}

function bake(id) {
  assert.ok(['nadir', 'sky-gate', 'corona'].includes(id));
  const bag = new DisposableBag();
  const material = bag.track(new MeshBasicMaterial());
  const room = furnishings({ id, bag }, material);
  bedding({ id, bag }, cloth, room, material);
  const { nx, ny, nz, pitch, version, panorama } = grid;
  const geometry = room.children.map((mesh) => geometryData(mesh.geometry, id));
  const triangles = geometry.reduce((n, g) => n + g.byteLength / 52, 0);
  const lamps = fixtures(id);
  const head = Int32Array.of(
    nx,
    ny,
    nz,
    Math.round(pitch * 1000),
    triangles,
    lamps.length / 8,
    panorama,
  );
  bag.dispose();
  const data = execFileSync(trace, [process.env['ROOM_SAMPLES'] ?? '168'], {
    input: Buffer.concat([Buffer.from(head.buffer), Buffer.from(lamps.buffer), ...geometry]),
    maxBuffer: nx * ny * nz * 2 + panorama * panorama * 2 + 1024,
  });
  const field = Buffer.concat([Buffer.from([84, 70, 82, 77, version, nx, ny, nz]), data]);
  assert.ok(restoreField(new Uint8Array(nx * ny * nz * 4), field));
  const packed = gzipSync(field, { level: 9 });
  writeFileSync(resolve(root, 'src', dir, id + '-quarters.bin'), packed);
  console.log(id, triangles, 'triangles', packed.length, 'bytes');
}
try {
  execFileSync(
    'c++',
    ['-std=c++17', '-O3', '-pthread', join(import.meta.dirname, 'quarters.cpp'), '-o', trace],
    { stdio: 'inherit' },
  );
  const ships = process.argv.slice(2);
  for (const id of ships.length ? ships : ['sky-gate', 'corona', 'nadir']) bake(id);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
