import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { gzipSync } from 'node:zlib';
import { Group } from 'three/webgpu';
import { catalogModule } from '../../scripts/catalog-module.mjs';

const root = resolve(import.meta.dirname, '../..');
const deck = 'plugins/sdk/deck/';
const {
  module: { DisposableBag },
} = await catalogModule(root, 'engine/core/disposable.ts');
const {
  module: { gallery },
} = await catalogModule(root, deck + 'gallery.ts');
const {
  module: { createPromenadeRooms },
} = await catalogModule(root, 'plugins/builtin/skypark/promenade-rooms.ts');
const {
  module: { fixedPanels, panelKey, restoreContacts },
} = await catalogModule(root, deck + 'gallery-transfer.ts');
const tmp = mkdtempSync(join(tmpdir(), 'tailfin-gallery-'));
const trace = join(tmp, 'trace');

function bake(venue) {
  assert.ok(['concourse', 'orbit', 'promenade'].includes(venue));
  const bag = new DisposableBag();
  const ctx = {
    bag,
    id: venue === 'orbit' ? 'selene' : 'nadir',
    lighting: { sunAzimuth: 0, sunElevation: 0 },
  };
  const hall = venue !== 'promenade';
  const room = new Group();
  if (hall) gallery(ctx, room);
  const meshes = fixedPanels(
    hall ? room.children[0] : createPromenadeRooms(ctx),
    hall ? 'concourse' : 'promenade',
  );
  const panels = meshes.map((o) => o.geometry);
  const count = panels.reduce((n, g) => n + g.getAttribute('position').count, 0);
  const faces = panels.reduce((n, g) => n + g.index.count / 3, 0);
  assert.ok(count > 0 && faces > 0);
  const vertices = new Float32Array(count * 7);
  const index = new Int32Array(faces * 3);
  const info = Buffer.alloc(4 + panels.length * 8);
  info.write('TFG1');
  let start = 0,
    offset = 0;
  for (const [j, g] of panels.entries()) {
    const p = g.getAttribute('position'),
      n = g.getAttribute('normal'),
      c = g.getAttribute('color'),
      coat = g.getAttribute('coat');
    info.writeUInt32LE(p.count, j * 8 + 4);
    info.writeUInt32LE(panelKey(g), j * 8 + 8);
    for (let i = 0; i < p.count; i++) {
      const reflectance =
        (c.getX(i) * 0.2126 + c.getY(i) * 0.7152 + c.getZ(i) * 0.0722) * (1 - coat.getY(i));
      vertices.set(
        [
          p.getX(i),
          p.getY(i),
          p.getZ(i),
          n.getX(i),
          n.getY(i),
          n.getZ(i),
          Math.min(1.43, reflectance + coat.getW(i)),
        ],
        (start + i) * 7,
      );
    }
    for (const ix of g.index.array) index[offset++] = start + ix;
    start += p.count;
  }
  const head = Int32Array.of(count, faces);
  const data = execFileSync(trace, [process.env['GALLERY_SAMPLES'] ?? '168'], {
    input: Buffer.concat([
      Buffer.from(head.buffer),
      Buffer.from(vertices.buffer),
      Buffer.from(index.buffer),
    ]),
    maxBuffer: count + 1024,
  });
  const field = Buffer.concat([info, data]);
  assert.ok(restoreContacts(panels, field));
  const buffer = gzipSync(field, { level: 9 });
  writeFileSync(
    resolve(
      root,
      'src',
      deck,
      venue === 'orbit'
        ? 'gallery-orbit.bin'
        : hall
          ? 'gallery-light.bin'
          : 'gallery-promenade.bin',
    ),
    buffer,
  );
  console.log(venue, count, 'vertices', faces, 'triangles', buffer.length, 'bytes');
  bag.dispose();
}
try {
  execFileSync(
    'c++',
    ['-std=c++17', '-O3', '-pthread', join(import.meta.dirname, 'gallery.cpp'), '-o', trace],
    { stdio: 'inherit' },
  );
  const venues = process.argv.slice(2);
  for (const v of venues.length ? venues : ['concourse', 'orbit', 'promenade']) bake(v);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
