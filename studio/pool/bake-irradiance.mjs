import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { constants, gunzipSync, gzipSync } from 'node:zlib';
import {
  BufferAttribute,
  BufferGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Vector3,
} from 'three/webgpu';
import { catalogModule } from '../../scripts/catalog-module.mjs';

const root = resolve(import.meta.dirname, '../..');
const dir = 'plugins/sdk/pool/';
const {
  module: { DisposableBag },
} = await catalogModule(root, 'engine/core/disposable.ts');
const {
  module: { poolGrid, probeLevels, probeColumns, packProbes, POOL_GI_VERSION },
} = await catalogModule(root, dir + 'irradiance-grid.ts');
const {
  module: { createShell },
} = await catalogModule(root, dir + 'shell.ts');
const {
  module: { poolReturn },
} = await catalogModule(root, dir + 'pool-return.ts');
const {
  module: { createFurniture },
} = await catalogModule(root, dir + 'furniture.ts');
const {
  module: { addClubKit },
} = await catalogModule(root, dir + 'club-kit.ts');
const {
  module: { addClubLockers },
} = await catalogModule(root, dir + 'club-lockers.ts');
const {
  module: { addRescuePost },
} = await catalogModule(root, dir + 'rescue.ts');
const {
  module: { decodeTowels, stitchTowels },
} = await catalogModule(root, dir + 'towels-data.ts');
const {
  module: { createTower },
} = await catalogModule(root, dir + 'tower.ts');
const {
  module: { createBoardLift },
} = await catalogModule(root, dir + 'board-lift.ts');
const {
  module: { decodeLuggage },
} = await catalogModule(root, dir + 'orbit-luggage-data.ts');
const {
  module: { shellDimensions },
} = await catalogModule(root, dir + 'shell-dimensions.ts');
const {
  module: {
    orbitalKey,
    barShelf,
    windowSlopes: { low, middle, high, side },
  },
} = await catalogModule(root, dir + 'irradiance-sources.ts');
const {
  module: { sunTowel },
} = await catalogModule(root, dir + 'poolside-chaises.ts');
const {
  module: { cleanTowels },
} = await catalogModule(root, dir + 'poolside-basket.ts');
const {
  module: { rescueMount },
} = await catalogModule(root, dir + 'shell-gallery.ts');
const {
  module: { plinth, loungeOffset },
} = await catalogModule(root, dir + 'gallery-plan.ts');
const {
  module: {
    clubStrips: { gallery, port, wash },
  },
} = await catalogModule(root, dir + 'club-lanterns.ts');
const directions = [
  [-1, middle, -side],
  [-1, middle, side],
  [-1, low, 0],
  [-1, high, 0],
  [-1, middle, 0],
  [side, middle, -1],
  [0, low, -1],
  [0, high, -1],
  [0, middle, -1],
];
const outputDir = process.argv[3] ?? join(root, 'src', dir);
const sampleCount = Number(process.argv[2] ?? 768);
assert(Number.isInteger(sampleCount) && sampleCount >= 16 && sampleCount <= 16384);
const tmp = mkdtempSync(join(tmpdir(), 'tailfin-light-'));
const exe = join(tmp, 'trace');
const strips = [
  ...Array.from({ length: gallery.count }, (_, i) => [
    gallery.x,
    gallery.y,
    gallery.start + gallery.pitch * (i + 0.5),
    gallery.length,
    gallery.flux,
    gallery.width,
  ]),
  ...[port, wash].map(({ x, y, z, length, flux, width }) => [x, y, z, length, flux, width]),
];

function furnish(ctx, room) {
  const cabinets = new Group();
  cabinets.position.set(loungeOffset, plinth, 0);
  addClubLockers(ctx, cabinets, true);
  room.add(cabinets);
  addRescuePost(ctx, room, false).position.set(...rescueMount);
  addClubKit(ctx, room, false);
  const cloth = decodeTowels(gunzipSync(readFileSync(join(root, 'src', dir, 'towels.bin'))));
  const mesh = new Mesh(
    stitchTowels(ctx, cloth, [sunTowel, cleanTowels]),
    ctx.bag.track(new MeshStandardMaterial({ color: 0xeeeeea })),
  );
  room.add(mesh);
  return cabinets;
}

function luggage(ctx) {
  const kit = decodeLuggage(
    new Uint8Array(gunzipSync(readFileSync(join(root, 'src', dir, 'orbit-luggage.bin')))),
  );
  const geometry = ctx.bag.track(new BufferGeometry());
  geometry.setAttribute('position', new BufferAttribute(kit.positions, 3));
  geometry.setAttribute('color', new BufferAttribute(kit.pigment, 3));
  geometry.setAttribute('finish', new BufferAttribute(kit.finish, 4, true));
  geometry.setIndex(new BufferAttribute(kit.indices, 1));
  return new Mesh(geometry, ctx.bag.track(new MeshStandardMaterial()));
}

function exportRoom(ctx, grid) {
  const orbital = ctx.id === 'selene';
  const room = new Group();
  const shell = createShell(ctx);
  room.add(shell, createFurniture(ctx));
  const cabinets = orbital ? null : furnish(ctx, room);
  if (!orbital) poolReturn(ctx, room).reset(true);
  if (orbital) {
    const lift = createBoardLift(ctx).root;
    lift.traverse((m) => {
      if (m.isMesh && !m.castShadow) m.visible = false;
    });
    room.add(createTower(ctx), lift, luggage(ctx));
  }
  room.updateMatrixWorld(true);
  const { nx, ny, nz, width, depth, left, halfZ } = grid;
  const header = [
    +orbital,
    gallery.count,
    ...strips.flat(),
    ...(orbital ? [orbitalKey, ...directions.slice(1)] : directions).flat(),
    grid.height,
    nx,
    ny,
    nz,
    width,
    depth,
    left,
    halfZ,
    grid.right,
    grid.front,
    shellDimensions(ctx).bottom,
    ...probeColumns(grid),
    ...probeLevels(grid),
  ];
  let count = 0;
  const chunks = [];
  const point = new Vector3();
  room.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.visible || (mesh.material.transparent && mesh.parent !== shell))
      return;
    const { geometry: g, material } = mesh;
    const { position, color, finish } = g.attributes;
    assert((color || g.attributes.nap) && g.index, mesh.name);
    const emit = material.isMeshBasicMaterial;
    let flags = +!!emit;
    if (mesh.parent === shell || mesh.parent?.parent === cabinets) {
      if (material.transparent) {
        g.computeBoundingBox();
        flags = g.boundingBox.max.y < 0 ? 8 : 4;
      } else flags |= 2;
    }
    const out = new Float32Array((g.index.count / 3) * 13);
    let cursor = 0;
    for (let i = 0; i < g.index.count; i += 3) {
      let r = 0,
        gc = 0,
        b = 0;
      for (let j = 0; j < 3; j++) {
        const k = g.index.getX(i + j);
        point.fromBufferAttribute(position, k).applyMatrix4(mesh.matrixWorld);
        out[cursor++] = point.x;
        out[cursor++] = point.y;
        out[cursor++] = point.z;
        const metal = finish?.getY(k) ?? material.metalness ?? 0;
        const diffuse = emit ? 1 : 0.94 * (1 - 0.9 * metal);
        r += (color?.getX(k) ?? material.color.r) * diffuse;
        gc += (color?.getY(k) ?? material.color.g) * diffuse;
        b += (color?.getZ(k) ?? material.color.b) * diffuse;
      }
      out[cursor++] = r / 3;
      out[cursor++] = gc / 3;
      out[cursor++] = b / 3;
      const cabinet =
        orbital &&
        emit &&
        Math.abs(point.x - barShelf.x) < 0.027 &&
        Math.abs(point.z - barShelf.z) < barShelf.length * 0.5 + 0.001 &&
        Math.min(Math.abs(point.y - barShelf.upper), Math.abs(point.y - barShelf.lower)) < 0.001;
      out[cursor++] = flags | (cabinet ? 16 : 0);
      ++count;
    }
    assert(out.every(Number.isFinite), mesh.name);
    chunks.push(Buffer.from(out.buffer));
  });
  return Buffer.concat([Buffer.from(Float32Array.from([...header, count]).buffer), ...chunks]);
}

function bake(id) {
  const grid = poolGrid(id);
  const { nx, ny, nz, width, atlasRows } = grid;
  const bag = new DisposableBag();
  const input = exportRoom({ bag, id, lighting: { sunElevation: 34, sunAzimuth: 42 } }, grid);
  bag.dispose();
  const rays = !process.argv[2] && id === 'selene' ? 2048 : sampleCount;
  const field = execFileSync(exe, [String(rays)], {
    input,
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  const probeBytes = nx * ny * nz * grid.planes * 4;
  assert.equal(field.length, probeBytes + width * atlasRows * 2);
  packProbes(field.subarray(0, probeBytes), grid);
  const header = Buffer.from([84, 70, 71, 73, POOL_GI_VERSION, nx, ny, nz]);
  const encoded = gzipSync(Buffer.concat([header, field]), {
    level: 9,
    memLevel: 6,
    strategy: constants.Z_FILTERED,
  });
  const name = id === 'selene' ? 'orbit' : 'air';
  const path = join(outputDir, 'irradiance-' + name + '.bin');
  if (!existsSync(path) || !readFileSync(path).equals(encoded)) writeFileSync(path, encoded);
  console.log(name, field.length, encoded.length, 'bytes');
}

try {
  execFileSync(
    process.env.CXX ?? 'c++',
    ['-O3', '-std=c++17', '-pthread', join(import.meta.dirname, 'irradiance.cpp'), '-o', exe],
    { stdio: 'inherit' },
  );
  const rooms = process.argv[4] ? [process.argv[4]] : ['nadir', 'selene'];
  for (const id of rooms) {
    assert(id === 'nadir' || id === 'selene');
    console.time(id);
    bake(id);
    console.timeEnd(id);
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
