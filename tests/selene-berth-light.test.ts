// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as T from 'three/webgpu';
import { vec3 } from 'three/tsl';
import { expect, it, onTestFinished, vi } from 'vitest';
import { DisposableBag } from '@engine/core/disposable';
import type { Model, VehicleContext } from '@/plugins/sdk';
import { Kit } from '@/plugins/builtin/selene/furniture-kit';
import { createRoom } from '@/plugins/builtin/selene/room';
import {
  hasBerthField,
  prepareBerthLight,
  sampleBerth,
} from '@/plugins/sdk/orbital/room-irradiance';
import { restoreRoomGrid, roomGrid } from '@/plugins/sdk/orbital/room-grid';

function canCompile(
  builder: T.WGSLNodeBuilder,
): builder is T.WGSLNodeBuilder & { build(): void; fragmentShader: string } {
  return 'build' in builder && 'fragmentShader' in builder;
}

it('keeps the viewport transfer separate from the lit service bench and shaded volume below it', () => {
  const data = gunzipSync(readFileSync('src/plugins/builtin/selene/room-light.bin'));
  expect(restoreRoomGrid(data.subarray(0, -2))).toBeUndefined();
  const lights = restoreRoomGrid(data);
  if (!lights) throw new Error('Invalid berth transfer');
  const { nx, ny, nz, pitch, firstY } = roomGrid;
  function at(x: number, y: number, z: number, layer: number) {
    const i = Math.round(x / pitch + (nx - 1) / 2);
    const j = Math.round((y - firstY) / pitch);
    const k = Math.round(z / pitch + (nz - 1) / 2) + nz * layer;
    const first = 4 * (i + nx * (j + k * ny));
    return [...lights!.subarray(first, first + 4)];
  }
  expect(at(0, 0.25, -1, 0)[3]).toBeGreaterThan(240);
  expect(at(-2.77, 0.96, -1.4, 0)[3]).toBeLessThan(110);
  const task = at(2.72, 1.61, -0.47, 1);
  const below = at(2.75, 0.24, -0.45, 1);
  expect(task[0]! - below[0]!).toBeGreaterThan(42);
  expect(task[0]).toBeGreaterThan(task[2]!);
});

function context() {
  const bag = new DisposableBag();
  const light = { sunElevation: 25, sunAzimuth: 82 };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

  onTestFinished(() => {
    bag.dispose();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
  const ctx: VehicleContext = {
    id: 'selene',
    bag,
    model: {
      scene: new T.Group(),
      animations: [],
      byName: new Map(),
      gltf: {} as Model['gltf'],
      getNode: () => undefined,
    },
    lighting: light,
    sampleElevation: () => 0,
    reduceFlashes: () => false,
  };
  return { ctx, light };
}

it('blends a single late light field into the exposure and releases it with the room', async () => {
  const { ctx } = context();
  const bytes = Uint8Array.from(readFileSync('src/plugins/builtin/selene/room-light.bin'));
  const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response(bytes.buffer));
  vi.stubGlobal('fetch', fetch);
  const url = new URL('https://localhost/berth.bin');
  const advance = prepareBerthLight(ctx, url);
  expect(prepareBerthLight(ctx, url)).toBe(advance);
  expect(fetch).toHaveBeenCalledOnce();
  const ready = sampleBerth(ctx, vec3(0, 1, 0))!.ready;
  expect(ready.value).toBe(0);
  await vi.waitFor(
    () => {
      advance(0.0625);
      expect(ready.value).toBeGreaterThan(0);
    },
    { timeout: 4000 },
  );
  expect(ready.value).toBeLessThan(1);
  advance(0.25);
  expect(ready.value).toBe(1);
  ctx.bag.dispose();
  expect(hasBerthField(ctx)).toBe(false);
});

it('lights the pilot through the aperture by day and preserves the practicals through eclipse', () => {
  const { ctx, light } = context();
  vi.stubGlobal('fetch', async () => new Response(null, { status: 404 }));
  prepareBerthLight(ctx, new URL('https://localhost/berth.bin'));
  const room = createRoom(ctx, new T.Group());
  const sun = room.root.getObjectByName('Selene · solar port');
  const lamp = room.root.getObjectByName('Selene · task lamp');
  if (!(sun instanceof T.DirectionalLight) || !(lamp instanceof T.SpotLight))
    throw new Error('Missing berth fixtures');
  const direction = sun.position.clone().sub(sun.target.position);
  expect(direction.toArray()).toEqual([...roomGrid.key]);
  expect(sun.castShadow).toBe(true);
  expect(sun.intensity).toBeGreaterThan(1);
  const level = lamp.intensity;
  light.sunElevation = -18;
  room.animate(0.016);
  expect(sun.intensity).toBe(0);
  expect(lamp.intensity).toBe(level);
  const hull = room.root.getObjectByName('Selene · powdercoat, aged alloys and black rubber');
  if (!isMesh(hull)) throw new Error('Missing cabin shell');
  expect(hull.castShadow && hull.receiveShadow).toBe(true);
  const wgsl = compile(hull);
  expect(wgsl).toContain('texture_3d');
});

function isMesh(object: T.Object3D | undefined): object is T.Mesh {
  return object instanceof T.Mesh;
}

function compile(mesh: T.Mesh) {
  const renderer = new T.WebGPURenderer({ canvas: document.createElement('canvas') });
  onTestFinished(() => renderer.dispose());
  vi.spyOn(renderer, 'hasFeature').mockReturnValue(false);
  Reflect.deleteProperty(renderer, '_bindings');
  const builder = new T.WGSLNodeBuilder(mesh, renderer);
  builder.camera = new T.PerspectiveCamera();
  if (!canCompile(builder)) throw new Error('Missing shader builder');
  builder.build();
  expect(builder.fragmentShader).not.toMatch(/NaN|undefined/);
  return builder.fragmentShader;
}

it('samples the orbital dome on the polished batch and keeps it off the powder coat', () => {
  const { ctx } = context();
  const reflectSky = vi.fn<NonNullable<VehicleContext['reflectSky']>>((_, ray) => ray.abs());
  const kit = new Kit({ ...ctx, reflectSky });
  kit.box(0x9eafaf, [2.2, 0.8, -1], [0.6, 0.03, 0.4]);
  kit.box(0xbd4822, [2.3, 0.84, -1], [0.04, 0.04, 0.04], 0, 'glaze');
  const root = kit.finish();
  const draw = (name: string) => {
    const batch = root.children.find(
      (item) =>
        isMesh(item) &&
        item.material instanceof T.MeshStandardNodeMaterial &&
        item.material.name === name,
    );
    if (!isMesh(batch)) throw new Error('Missing ' + name);
    compile(batch);
  };
  draw('Selene · work surfaces and fittings');
  expect(reflectSky).not.toHaveBeenCalled();
  draw('Selene · ceramic and counter laminate');
  expect(reflectSky.mock.calls[0]?.[2]).toBe('orbit');
});
