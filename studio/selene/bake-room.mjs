import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { Color, Vector3 } from 'three/webgpu';
import { catalogModule } from '../../scripts/catalog-module.mjs';

const root = resolve(import.meta.dirname, '../..');
const source = 'plugins/builtin/selene/';
const get = async (entry) => (await catalogModule(root, entry + '.ts')).module;
const { DisposableBag } = await get('engine/core/disposable');
const { roomGrid, gridBytes, gridHeader, predictRoom, restoreRoomGrid } = await get(
  'plugins/sdk/orbital/room-grid',
);
const { createRoom } = await get(source + 'room');
const { createFurniture } = await get(source + 'furniture');
const { headrest, stowedQuilt } = await get(source + 'furniture-restraints');
const { decodeLinen, pillows } = await get('plugins/sdk/deck/linen');

const { nx, ny, nz, pitch, firstY, key, solar, earth } = roomGrid;
const samples = Number(process.argv[2] ?? 512);
assert(Number.isInteger(samples) && samples >= 8 && samples <= 4096);
const out = process.argv[3] ?? resolve(root, 'src', source);

const triangles = [];
function include(geometry, emitter = false, dye) {
  const { position, color, finish } = geometry.attributes;
  if (!color) return;
  const index = geometry.index;
  const n = index?.count ?? position.count;
  const batch = new Float32Array((n / 3) * 13);
  const point = new Vector3(),
    tint = new Vector3();
  for (let i = 0; i < n; i += 3) {
    const offset = (i / 3) * 13;
    tint.set(0, 0, 0);
    for (let j = 0; j < 3; j++) {
      const id = index ? index.getX(i + j) : i + j;
      point.fromBufferAttribute(position, id).toArray(batch, offset + j * 3);
      const value = (1 - 0.63 * (finish?.getY(id) ?? 0)) / 3;
      tint.addScaledVector(point.fromBufferAttribute(color, id), value);
    }
    if (dye) tint.multiply(dye);
    tint.toArray(batch, offset + 9);
    batch[offset + 12] = Number(emitter);
  }
  triangles.push(Buffer.from(batch.buffer));
}

function collect() {
  globalThis.document = { createElement: () => ({ getContext: () => null }) };
  const bag = new DisposableBag();
  const ctx = { id: 'selene', bag, lighting: { sunElevation: 24, sunAzimuth: 82 } };
  const furniture = createFurniture(ctx);
  const room = createRoom(ctx, furniture.root);
  for (const group of [room.root, furniture.root]) {
    group.traverse(({ geometry, material }) => {
      if (!geometry || material.transparent || material.alphaTest > 0) return;
      include(geometry, material.isMeshBasicMaterial);
    });
  }
  const raw = gunzipSync(readFileSync(resolve(root, 'src/plugins/sdk/deck/linen.bin')));
  const cloth = decodeLinen(new Int16Array(raw.buffer, raw.byteOffset, raw.length / 2));
  function fabric(g, _, color) {
    include(g, false, new Vector3().fromArray(new Color(color).toArray()).multiplyScalar(0.8));
  }
  stowedQuilt(cloth[0], fabric);
  pillows(
    cloth,
    (g) => {
      headrest(g);
      fabric(g, null, 0xdccfbc);
    },
    true,
  );
  bag.dispose();
}

function predict(data) {
  for (let i = 0; i < data.length; i += 4) {
    const green = data[i + 1] - 128;
    data[i] -= green;
    data[i + 2] -= green;
  }
  for (let i = data.length - 1; i >= 4; i--) data[i] -= predictRoom(data, i);
  return data;
}

collect();
const count = triangles.reduce((sum, t) => sum + t.length, 0) / 52;
const header = Int32Array.of(nx, ny, nz, count);
const beam = new Color(solar.tint).multiplyScalar(solar.intensity / Math.PI);
const coords = Float32Array.of(pitch, firstY, ...key, ...beam.toArray(), ...earth);
const temp = mkdtempSync(join(tmpdir(), 'tailfin-berth-'));
try {
  const trace = join(temp, 'trace');
  execFileSync(
    'c++',
    ['-std=c++17', '-O3', '-pthread', join(import.meta.dirname, 'room.cpp'), '-o', trace],
    { stdio: 'inherit' },
  );
  console.log('Tracing', count, 'triangles', samples, 'paths per probe');
  const raw = execFileSync(trace, [String(samples)], {
    input: Buffer.concat([Buffer.from(header.buffer), Buffer.from(coords.buffer), ...triangles]),
    maxBuffer: gridBytes + 1024,
  });
  const baked = Buffer.concat([Buffer.from(gridHeader), predict(Buffer.from(raw))]);
  assert.deepEqual(restoreRoomGrid(Buffer.from(baked)), raw);
  const compressed = gzipSync(baked, { level: 9 });
  writeFileSync(join(out, 'room-light.bin'), compressed);
  console.log('Berth C08', compressed.length, 'bytes');
} finally {
  rmSync(temp, { recursive: true, force: true });
}
