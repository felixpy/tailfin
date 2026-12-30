import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { DisposableBag } from '@engine/core/disposable';
import {
  Data3DTexture,
  DataTexture,
  Group,
  Scene,
  NodeFrame,
  HemisphereLight,
  DirectionalLight,
  Raycaster,
  Vector3,
} from 'three/webgpu';
import { afterEach, expect, it, vi } from 'vitest';
import type { Model, VehicleContext } from '@/plugins/sdk';
import { preparePoolIrradiance, setPoolIrradiance } from '@/plugins/sdk/pool/irradiance';
import { clubStrips, upperPiers } from '@/plugins/sdk/pool/club-lanterns';
import { benchTop, hallEnd, hallWidth, plinth } from '@/plugins/sdk/pool/gallery-plan';
import { orbitalKey, poolLightSources } from '@/plugins/sdk/pool/irradiance-sources';
import { pantry } from '@/plugins/sdk/pool/orbit-terrace-pantry';
import { Shell } from '@/plugins/sdk/pool/shell-parts';
import {
  poolGrid,
  packProbes,
  probeColumns,
  probeLevels,
  POOL_GI_VERSION,
  restoreProbes,
} from '@/plugins/sdk/pool/irradiance-grid';

function pavilion(id: string): VehicleContext {
  return {
    id,
    bag: new DisposableBag(),
    lighting: { sunElevation: 12, sunAzimuth: 142 },
    reduceFlashes: () => false,
    sampleElevation: () => 0,
    model: {
      scene: new Group(),
      animations: [],
      gltf: {} as Model['gltf'],
      byName: new Map(),
      getNode: () => undefined,
    },
  };
}

const rooms = ['sky-gate', 'selene'] as const;

function asset(id: string) {
  return readFileSync(
    'src/plugins/sdk/pool/irradiance-' + (id === 'selene' ? 'orbit' : 'air') + '.bin',
  );
}

afterEach(() => vi.unstubAllGlobals());

it('extends the lounge without resampling the basin or losing chroma across slice edges', () => {
  const grid = { ...poolGrid('selene'), nz: 4 };
  const xs = probeColumns(grid);
  expect(xs[0]).toBeCloseTo(-13.07);
  expect(xs.at(-1)).toBeCloseTo(7.06);
  expect(xs.slice(grid.extra)).toEqual(
    probeColumns({ ...grid, extra: 0, nx: grid.nx - grid.extra }),
  );
  const hall = poolGrid('nadir');
  const air = probeColumns(hall);
  expect(air[0]).toBeCloseTo(-7.06);
  expect(air.at(-1)).toBeCloseTo(hallWidth - 0.14);
  expect(air[(air.length - 1) / 2]).toBeCloseTo(hall.centreX);
  for (const row of [xs, air]) expect(row.slice(1).every((x, i) => x > row[i]!)).toBe(true);
  const slice = grid.nx * grid.ny * 4;
  const original = Uint8Array.from({ length: slice * grid.nz * grid.planes }, (_, i) =>
    i % 11 === 0 ? 0 : i * 73 + (i >> 6) * 99,
  );
  const packed = packProbes(original.slice(), grid);
  expect(Buffer.from(restoreProbes(packed, grid)).equals(original)).toBe(true);
});

it('responds to an aircraft turn and changing skylight without a first-frame light flash', () => {
  const room = new Group();
  const frame = new NodeFrame();
  const scene = new Scene();
  frame.scene = scene;
  const key = new DirectionalLight(0xffffff, Math.PI);
  const sky = new HemisphereLight(0xffffff, 0xffffff, 1);
  key.position.set(1, 0, 0);
  key.color.setRGB(0.8, 0.51, 0.19);
  scene.add(room, key, key.target, sky);
  const { skylight, sun, energy } = poolLightSources(
    { lighting: { sunElevation: -8, sunAzimuth: 65 } },
    () => room,
  );
  energy.update(frame);
  expect(energy.value.r).toBeCloseTo(0.8);
  expect(energy.value.b).toBeCloseTo(0.19);
  sun.update(frame);
  expect(sun.value.x).toBeCloseTo(1);
  skylight.update(frame);
  const initial = skylight.value.g;
  room.rotation.y = Math.PI / 2;
  key.intensity = 0;
  sky.intensity = 0.02;
  sun.update(frame);
  energy.update(frame);
  skylight.update(frame);
  expect(sun.value.x).toBeCloseTo(0);
  expect(sun.value.z).toBeCloseTo(1);
  expect(energy.value.r).toBe(0);
  expect(skylight.value.g).toBeLessThan(initial);
  key.dispose();
  sky.dispose();
});

it('uses the observation room key even when the global sun is below the horizon', () => {
  const frame = new NodeFrame();
  frame.scene = new Scene();
  const room = new Group();
  const outside = new DirectionalLight(0xffffff, 0);
  const inside = new DirectionalLight(0xffe3c3, 1.38);
  inside.position.set(...orbitalKey);
  frame.scene.add(outside, room);
  room.add(inside, inside.target);
  const { energy } = poolLightSources(
    { lighting: { sunAzimuth: 7, sunElevation: -9 } },
    () => room,
  );
  energy.update(frame);
  expect(energy.value.r).toBeCloseTo(1.38 / Math.PI);
  expect(energy.value.r).toBeGreaterThan(energy.value.b);
  inside.dispose();
  outside.dispose();
});

it('shares a single probe and contact upload with the deep diving hall', async () => {
  const ctx = pavilion('sky-gate');
  const bytes = asset(ctx.id);
  const fetchData = vi.fn<() => Promise<Response>>(async () => new Response(new Uint8Array(bytes)));
  vi.stubGlobal('fetch', fetchData);
  const tracked = vi.spyOn(ctx.bag, 'track');
  const pool = preparePoolIrradiance(ctx, new Group());
  const diving = preparePoolIrradiance({ ...ctx }, new Group(), false);
  expect(await pool).toBe(true);
  expect(diving).toBe(pool);
  expect(fetchData).toHaveBeenCalledTimes(1);
  expect(tracked).toHaveBeenCalledTimes(2);
  ctx.bag.dispose();
});

it.each(rooms)(
  'loads the %s room once, uploads both fields and preserves them across A/B toggles',
  async (id) => {
    const ctx = pavilion(id);
    const bytes = asset(id);
    const grid = poolGrid(id),
      { nx, ny, nz, width, atlasRows } = grid;
    const raw = gunzipSync(bytes);
    const fieldSize = nx * ny * nz * grid.planes * 4;
    expect([...raw.subarray(0, 8)]).toEqual([84, 70, 71, 73, POOL_GI_VERSION, nx, ny, nz]);
    expect(raw.byteLength).toBe(8 + fieldSize + width * atlasRows * 2);
    expect(bytes.byteLength).toBeLessThan(200_000);
    const tracked = vi.spyOn(ctx.bag, 'track');
    const fetchData = vi.fn<(url: URL, options: RequestInit) => Promise<Response>>(
      async () => new Response(new Uint8Array(bytes)),
    );
    vi.stubGlobal('fetch', fetchData);
    const room = new Group();
    const loading = preparePoolIrradiance(ctx, room);
    expect(preparePoolIrradiance(ctx, room)).toBe(loading);
    expect(await loading).toBe(true);
    const [volume, deck] = tracked.mock.calls.map(([resource]) => resource);
    if (!(volume instanceof Data3DTexture) || !(deck instanceof DataTexture))
      throw new Error('Invalid field');
    expect(volume.image.depth).toEqual(nz * grid.planes);
    expect(deck.image.height).toEqual(atlasRows);
    restoreProbes(raw.subarray(8, 8 + fieldSize), grid);
    expect(Buffer.from(volume.image.data!.buffer).equals(raw.subarray(8, 8 + fieldSize))).toBe(
      true,
    );
    expect(Buffer.from(deck.image.data!.buffer).equals(raw.subarray(8 + fieldSize))).toBe(true);
    const before = volume.version;
    setPoolIrradiance(ctx, true);
    expect(setPoolIrradiance(ctx, false)).toBe(true);
    expect(setPoolIrradiance(ctx, true)).toBe(false);
    expect(volume.version).toBe(before);
    expect(fetchData).toHaveBeenCalledTimes(1);
    ctx.bag.dispose();
    expect(fetchData.mock.calls[0]?.[1].signal?.aborted).toBe(true);
    expect(await preparePoolIrradiance(ctx, room)).toBe(false);
  },
);

function sampleRoom(id: string) {
  const data = gunzipSync(asset(id)).subarray(8);
  const grid = poolGrid(id),
    { nx, ny, nz, halfZ, width, depth } = grid;
  const fieldSize = nx * ny * nz * grid.planes * 4;
  restoreProbes(data.subarray(0, fieldSize), grid);
  const levels = probeLevels(grid);

  const columns = probeColumns(grid);
  const probe = (x: number, y: number, z: number, plane: number) => {
    const i = columns.reduce(
      (nearest, v, column) =>
        Math.abs(v - x) < Math.abs(columns[nearest]! - x) ? column : nearest,
      0,
    );
    const k = Math.round(((z - grid.centreZ) / halfZ + 1) * 0.5 * (nz - 1));
    const offset = 4 * (i + nx * (y + ny * (k + nz * plane)));
    return data.subarray(offset, offset + 4);
  };
  const contact = (u: number, v: number) => data[fieldSize + 2 * (u + width * v)]!;
  const deck = (x: number, z: number) =>
    contact(
      Math.floor(((x - grid.left) / grid.span) * width),
      Math.floor(((z - grid.front) / (10 - grid.front)) * depth),
    );
  const gallery = (y: number, z: number) =>
    contact(
      Math.floor((((z - grid.front) / (10 - grid.front) + 1) * width) / 2),
      Math.floor(((y / grid.height + 3) * depth) / 2),
    );

  const eye = levels.findIndex((v) => v >= 1.4);
  return { grid, data, levels, probe, deck, gallery, eye };
}

it.each(rooms)(
  '%s transfers cool water spill, warm strip lighting and occlusion through the room',
  (id) => {
    const { grid, data, levels, probe, deck, gallery, eye } = sampleRoom(id);
    const { nx, ny, nz, lower } = grid;
    expect(levels[0]).toBeCloseTo(grid.bed);
    expect(levels[lower]).toBeCloseTo(grid.floor);
    expect(levels.at(-1)).toBeCloseTo(grid.roof);
    expect(levels.slice(1).every((v, i) => v > levels[i]!)).toBe(true);
    let unlit = 0;
    const stride = nx * ny * nz * 4;
    for (let z = 0; z < nz; z++) {
      for (let j = lower * nx; j < ny * nx; j++) {
        const i = (z * nx * ny + j) * 4 + 1;
        if (!data[i] && !data[i + stride]) unlit++;
      }
    }
    expect(unlit).toBe(0);

    const water = probe(3.5, 0, -1, 0);
    const lamp = probe(3, lower + 3, 9.8, 1);
    expect(water[2]).toBeGreaterThan(1.4 * water[0]!);
    expect(lamp[0]).toBeGreaterThan(1.25 * lamp[2]!);

    expect(probe(0, eye, 0, 1)[3]).toBeGreaterThan(probe(4, lower, -4, 1)[3]! + 12);
    expect(gallery(0.51, 0)).toBeGreaterThan(gallery(0.9, 0) + 20);
    expect(deck(0, 0)).toBe(0);
  },
);

it('admits earthlight through the orbital front glazing and shades the mezzanine', () => {
  const {
    grid: { halfZ },
    levels,
    eye,
    probe,
    deck,
  } = sampleRoom('selene');
  const aperture = probe(0, eye, -halfZ, 3);
  expect(aperture[3]).toBeGreaterThan(150);
  expect(aperture[2]).toBeLessThan(30);
  expect(probe(4.26, eye, -halfZ, 3)[3]).toBeLessThan(aperture[3]! - 46);
  expect(probe(-10, eye, -halfZ, 3)[3]).toBeGreaterThan(150);
  expect(probe(-11, eye, 7.5, 3)[3]).toBeLessThan(65);
  const salon = levels.findIndex((v) => v >= 8.2);
  const bar = probe(-8.56, salon, 5.5, 1);
  expect(bar[0]).toBeGreaterThan(2 * bar[2]!);
  expect(probe(-5.47, eye, -halfZ, 4)[0]).toBeGreaterThan(38);
  expect(deck(-7.95, -2.33)).toBeGreaterThan(deck(-7.95, 1.53) + 40);
});

it('admits light through the curved glazing and occludes the rib, timber bench and pier bases', () => {
  const {
    grid: { lower },
    eye,
    probe,
    deck,
  } = sampleRoom('nadir');
  const aperture = probe(-6.75, eye, 0, 3);
  expect(aperture[3]).toBeGreaterThan(135);
  expect(aperture[0]).toBeLessThan(80);
  const pitch = (10 - hallEnd) / 9;
  for (const j of [2, 4, 5, 7]) {
    const rib = hallEnd + pitch * j;
    const clear = probe(-7.06, eye, rib + pitch * 0.5, 3)[3]!;
    expect(clear).toBeGreaterThan(164);
    expect(probe(-7.06, eye, rib, 3)[3]).toBeLessThan(clear - 10);
  }
  expect(deck(-7.06, 4.83)).toBeGreaterThan(deck(4, -4) + 20);
  expect(deck(benchTop.x + 0.24, 0.58)).toBeGreaterThan(deck(8.45, 0.58) + 120);
  for (const z of upperPiers.slice(1, -1)) {
    expect(deck(7.42, z)).toBeGreaterThan(deck(7.42, z + 0.8) + 100);
  }
  expect(probe(4, lower, -4, 4)[2]).toBeGreaterThan(20);
});

it('lights the orbital lounge and upper bar locally without duplicating the door sconces', () => {
  const { levels, eye, probe } = sampleRoom('selene');
  const direct = (x: number, level: number, z: number) => {
    const weight = probe(x, level, z, 0)[3]! / 255;
    const power = probe(x, level, z, 1)[0]! / 255;
    return (power * weight) ** 2 * 2.65;
  };
  const bar = levels.findIndex((v) => v >= 8.2);
  const worktop = levels.findIndex((v) => v >= 2.35);
  expect(direct(-8.56, bar, 5.5)).toBeGreaterThan(0.045);
  expect(direct(-12.32, worktop, 5.5)).toBeGreaterThan(0.13);
  expect(direct(-12.32, worktop, -3.06)).toBeGreaterThan(0.076);
  expect(direct(-12.32, worktop, -6.12)).toBeGreaterThan(0.105);
  expect(direct(-11.58, eye, 5.8)).toBeGreaterThan(3 * direct(-11.58, eye, 1.8));
  const platform = levels.findIndex((v) => v >= 10.05);
  expect(direct(4.81, platform, 0)).toBeGreaterThan(0.013);
  expect(direct(3.17, platform, 9.13)).toBeGreaterThan(0.028);
  expect(direct(6.1, eye, 0)).toBe(0);
  expect(direct(2.62, eye, 9.79)).toBe(0);
});

it('shields the galley lens from swimmers and seats the mugs beneath the brewer and on the rails', () => {
  const ctx = pavilion('selene');
  const shell = new Shell();
  pantry(shell);
  const room = shell.assemble(ctx);
  room.updateMatrixWorld(true);
  const target = new Vector3(-12.411, 3.3285, 6.161);
  const sight = (x: number, y: number) => {
    const start = new Vector3(x, y, target.z);
    const direction = target.clone().sub(start);
    return new Raycaster(start, direction.normalize()).intersectObject(room)[0];
  };
  expect(sight(-12.411, 2.28)?.object.name).toContain('indirect lights');
  expect(sight(-5.1, 1.64)?.object.name).toContain('satin bronze');
  const height = (x: number, y: number, z: number, axis: 1 | -1) =>
    new Raycaster(new Vector3(x, y, z), new Vector3(0, axis, 0)).intersectObject(room)[0]!.point.y;
  for (const z of [5.15, 5.564]) {
    const nozzle = height(-12.411, 2.21, z, 1);
    const coffee = height(-12.411, 2.21, z, -1);
    expect(nozzle - coffee).toBeCloseTo(0.107, 4);
  }
  const rail = height(-12.432, 2.22, 6.594, -1);
  for (const z of [6.684, 6.88, 7.076, 7.272])
    expect(height(-12.458, 2.22, z, -1) - rail).toBeCloseTo(0.089, 3);
  ctx.bag.dispose();
});

function stripShadows() {
  const grid = poolGrid('nadir');
  const { nx, ny, nz, width, contactRows } = grid;
  const field = nx * ny * nz * grid.planes * 4;
  const atlas = gunzipSync(asset('nadir')).subarray(8 + field + 2 * width * contactRows);
  return (across: number, down: number, v: number) => {
    const u = Math.floor((0.375 + (0.625 * across) / (Math.abs(across) + down)) * width);
    const k = 2 * (u + width * Math.floor(v));
    return Math.hypot(across, down) - atlas[k]! * (3.6 / 255);
  };
}

it('projects both transom lights onto the bronze sill and keeps the floor behind it in shadow', () => {
  const sample = stripShadows();
  for (const [lamp, v] of [
    [clubStrips.port, 448],
    [clubStrips.wash, 640],
  ] as const) {
    const across = lamp.z - (hallEnd + 0.05);
    expect(sample(across, lamp.y - 0.24, v)).toBeCloseTo(0, 1);
    expect(sample(across, lamp.y, v)).toBeGreaterThan(0.19);
  }
});

it('shades the raised floor under the seat and piers without darkening the slats or aisle', () => {
  const sample = stripShadows();
  const { gallery } = clubStrips;
  const distanceBehind = (x: number, y: number, z: number) =>
    sample(
      x - gallery.x,
      gallery.y - y,
      ((z - gallery.start) * 384) / (gallery.pitch * gallery.count),
    );
  for (const z of [0, 0.82]) {
    const x = benchTop.x + 0.346;
    expect(distanceBehind(x, plinth, z)).toBeGreaterThan(0.4);
    expect(distanceBehind(x, benchTop.y, z)).toBeCloseTo(0, 1);
  }
  const centres = Array.from(
    { length: gallery.count },
    (_, i) => gallery.start + (i + 0.5) * gallery.pitch,
  );
  for (const z of centres) expect(distanceBehind(7.8, plinth, z)).toBeCloseTo(0, 1);
  const table = centres[4]!;
  expect(distanceBehind(gallery.x, plinth, table), 'tea table between loungers').toBeGreaterThan(
    0.4,
  );
  for (const z of centres.filter((centre) => centre !== table))
    expect(distanceBehind(gallery.x, plinth, z)).toBeCloseTo(0, 1);
  expect(distanceBehind(7.4, plinth, upperPiers[3])).toBeGreaterThan(0.5);
});

it('keeps analytic light for malformed or cross-room data and aborts late updates on disposal', async () => {
  for (const [bytes, disposed] of [
    [new Uint8Array([1, 2, 3]), false],
    [new Uint8Array(asset('selene')), false],
    [new Uint8Array(asset('sky-gate')), true],
  ] as const) {
    const ctx = pavilion('sky-gate');
    vi.stubGlobal('fetch', async () => new Response(bytes));
    const pending = preparePoolIrradiance(ctx, new Group());
    if (disposed) ctx.bag.dispose();
    expect(await pending).toBe(false);
    ctx.bag.dispose();
  }
});

it('preserves the light reaching the underside of the observation room platform', () => {
  const id = 'selene';
  const grid = poolGrid(id);
  const { nx, ny, nz, halfZ } = grid;
  const stride = nx * ny * nz * 4;
  const data = restoreProbes(gunzipSync(asset(id)).subarray(8, 8 + stride * grid.planes), grid);
  const y = probeLevels(grid).findIndex((level) => level >= 9.6 && level < 10);
  expect(y).toBeGreaterThan(0);
  for (const z of [4.28, 4.9, 5.5, 6.1, 6.7, 7.35, 7.95, 8.55]) {
    const k = Math.round((z / halfZ + 1) * 0.5 * (nz - 1));
    for (const offset of [-1, 0, 1]) {
      const i = (probeColumns(grid).indexOf(0) + offset + nx * (y + ny * k)) * 4;
      const green = (plane: number) => (data[plane * stride + i + 1]! / 255) ** 2;
      const facingDown = 1 - ((data[2 * stride + i + 1]! - 128) * 3.53) / 255;
      const bounce = green(0) * 1.29 + green(1) * 2.65 + green(4) * (1.38 / Math.PI) * 0.774;
      expect(facingDown * bounce).toBeGreaterThan(0.012);
    }
  }
});
