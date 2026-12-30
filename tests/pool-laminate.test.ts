import { DisposableBag } from '@engine/core/disposable';
import * as T from 'three/webgpu';
import { cameraProjectionMatrix, modelWorldMatrix, uniform, vec3 } from 'three/tsl';
import { expect, it, onTestFinished, vi } from 'vitest';
import { createOrbitalSky } from '@/atmosphere/orbital-sky';
import type { Model, VehicleContext } from '@/plugins/sdk';
import { createShell } from '@/plugins/sdk/pool/shell';
import { bindFloorRipples, floorGlass, floorImmersion } from '@/plugins/sdk/pool/shell-bed';
import { floorEye } from '@/plugins/sdk/pool/shell-bed-transmission';
import {
  bearing,
  laminateResponse,
  laminateTable,
  laminateWidth,
  plateThickness,
  seating,
  waterIndex,
} from '@/plugins/sdk/pool/shell-laminate';

const radians = Math.PI / 180;

it('uses the physical eye medium for both the main and reflected camera', () => {
  const camera = new T.PerspectiveCamera(65, 16 / 9, 0.062, 360000);
  camera.coordinateSystem = T.WebGPUCoordinateSystem;
  camera.updateProjectionMatrix();
  expect(floorImmersion(camera, 1.52)).toBe(0);
  expect(floorImmersion(camera, -0.72)).toBe(1);
  expect(floorImmersion(camera, -0.072)).toBeCloseTo(0.5);
  const mirror = camera.clone();
  mirror.projectionMatrix.elements[6] = -0.38;
  expect(floorImmersion(mirror, -1.664)).toBe(0);
  expect(floorImmersion(mirror, 0.576)).toBe(1);
  mirror.projectionMatrix.elements[6] = 0;
  mirror.projectionMatrix.elements[14] = -0.648;
  expect(floorImmersion(mirror, 0.576)).toBe(1);
});

it('crosses the critical cone only for rays originating inside the water', () => {
  const critical = Math.asin(1 / waterIndex) / radians;
  expect(critical).toBeCloseTo(48.6, 1);
  const wet = (theta: number) => laminateResponse(Math.sin(theta * radians) * waterIndex);
  const air = (theta: number) => laminateResponse(Math.sin(theta * radians));
  expect(wet(0).reflected).toBeCloseTo(0.044, 3);
  expect(wet(0).path).toBeCloseTo(plateThickness);
  expect(wet(48).reflected).toBeLessThan(0.5);
  expect(wet(49).reflected).toBe(1);
  expect(wet(67).reflected).toBe(1);
  expect(air(67).reflected).toBeLessThan(0.16);
  expect(air(89).reflected).toBeLessThan(1);
  const k = waterIndex * Math.sin(60 * radians);
  expect(k * wet(60).offset).toBeCloseTo(plateThickness * Math.tan(Math.asin(k / 1.505)), 6);
});

it('stores lossless total reflection and finite glass paths in the filtered transfer table', () => {
  const table = laminateTable();
  onTestFinished(() => table.dispose());
  const words = new Uint16Array(table.image.data!.buffer);
  const sample = (i: number, channel: number) => T.DataUtils.fromHalfFloat(words[4 * i + channel]!);
  expect(table.image.width).toBe(laminateWidth);
  expect(table.magFilter).toBe(T.LinearFilter);
  expect(sample(999, 1)).toBeLessThan(1);
  expect(sample(1000, 1)).toBe(1);
  let violations = 0;
  for (let i = 0; i < laminateWidth; i++) {
    const front = sample(i, 0),
      reflected = sample(i, 1);
    if (!(0 <= front && front <= reflected && reflected <= 1 && sample(i, 3) >= 0.1179))
      violations++;
    if (i >= 1000 && reflected !== 1) violations++;
  }
  expect(violations).toBe(0);
});

function context(id: string): VehicleContext {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  return {
    id,
    bag,
    lighting: { sunElevation: 16, sunAzimuth: 120 },
    sampleElevation: () => 0,
    reduceFlashes: () => false,
    model: {
      scene: new T.Group(),
      animations: [],
      gltf: {} as Model['gltf'],
      byName: new Map(),
      getNode: () => undefined,
    },
  };
}

it('shares the primary wake and uses no framebuffer copy for underwater reflections', () => {
  const ctx = { ...context('selene'), reflectSky: () => vec3(0) };
  const wake = uniform(new T.Vector3(0, 0, 90));
  const clock = uniform(3);
  bindFloorRipples(ctx, clock, wake);
  const material = floorGlass(ctx, -5.45);
  const nodes = new Set<T.Node>([material.colorNode!, material.opacityNode!]);
  const captures = new Set<T.Texture>();
  for (const node of nodes) {
    for (const child of node.getChildren()) nodes.add(child);
    if ('value' in node && node.value instanceof T.FramebufferTexture) captures.add(node.value);
  }
  expect(nodes.has(wake)).toBe(true);
  expect(nodes.has(clock)).toBe(true);
  expect(captures.size).toBe(0);
});

it('traces the terrestrial background only for a submerged main eye in the moving room', () => {
  const ctx = { ...context('sky-gate'), reflectSky: () => vec3(0) };
  const { view } = floorEye(ctx, -1.45);
  const frame = new T.NodeFrame();
  const room = new T.Group();
  room.position.set(300, 6300, -304);
  room.rotation.set(-0.147, 0.137, 0.04);
  const camera = new T.PerspectiveCamera(67, 1.5, 0.045, 480000);
  camera.coordinateSystem = T.WebGPUCoordinateSystem;
  camera.updateProjectionMatrix();
  room.add(camera);
  frame.object = room;
  frame.camera = camera;
  const step = (depth: number, x = 0.41) => {
    camera.position.set(x, depth, -0.86);
    room.updateMatrixWorld(true);
    view.update(frame);
    return view.value.y;
  };
  expect(step(0.91)).toBe(0);
  expect(step(-1.71)).toBe(0);
  expect(step(-0.52, 4.11)).toBe(0);
  camera.projectionMatrix.elements[6] = -0.014;
  expect(step(-0.068)).toBe(0);
  camera.updateProjectionMatrix();
  expect(step(-0.072)).toBeCloseTo(0.5);
  expect(step(-0.52)).toBe(1);
  expect(step(0.91)).toBe(0);
});

it.each([
  ['nadir', 'terrain'],
  ['selene', 'orbit'],
] as const)('reprojects both %s glass exits into one %s trace', (id, surface) => {
  const reflectSky = vi.fn<NonNullable<VehicleContext['reflectSky']>>(() => vec3(0));
  const ctx = { ...context(id), reflectSky };
  const wake = uniform(new T.Vector3(0, 0, 90));
  bindFloorRipples(ctx, uniform(1), wake);
  floorGlass(ctx, id === 'selene' ? -5.45 : -1.45);
  expect(reflectSky).toHaveBeenCalledOnce();
  const [origin, direction, ground] = reflectSky.mock.calls[0]!;
  expect(ground).toBe(surface);
  const nodes = (root: T.Node) => {
    const set = new Set([root]);
    for (const n of set) for (const child of n.getChildren()) set.add(child);
    return set;
  };
  expect(nodes(origin).has(modelWorldMatrix)).toBe(true);
  const projection = nodes(direction);
  expect(projection.has(wake)).toBe(true);
  expect(projection.has(cameraProjectionMatrix)).toBe(false);
  const sources = new Set<T.FramebufferTexture>();
  for (const node of projection)
    if ('value' in node && node.value instanceof T.FramebufferTexture) sources.add(node.value);
  expect(sources.size).toBe(0);
});

it('shares orbital imagery with the sky and releases it across repeated elevator trips', () => {
  const ctx = context('selene');
  const scene = new T.Scene();
  const released = vi.fn<() => void>();
  const maps = vi.spyOn(T.TextureLoader.prototype, 'load').mockImplementation(() => {
    const texture = new T.Texture<HTMLImageElement>();
    texture.addEventListener('dispose', released);
    return texture;
  });
  onTestFinished(() => maps.mockRestore());
  const sky = createOrbitalSky(scene, ctx.bag);
  floorGlass({ ...ctx, reflectSky: (_at, ray) => sky.radiance(ray) }, -5.45);
  expect(maps).not.toHaveBeenCalled();
  for (let trip = 1; trip <= 2; trip++) {
    sky.visible = true;
    sky.radiance(vec3(0, -1, 0));
    sky.visible = true;
    expect(scene.children).toHaveLength(1);
    expect(maps).toHaveBeenCalledTimes(3 * trip);
    sky.visible = false;
    expect(scene.children).toHaveLength(0);
    expect(released).toHaveBeenCalledTimes(3 * trip);
  }
  ctx.bag.dispose();
  sky.visible = true;
  expect(scene.children).toHaveLength(0);
  expect(released).toHaveBeenCalledTimes(6);
});

it.each([
  ['sky-gate', -1.45],
  ['selene', -5.45],
] as const)(
  'seats the %s glass on its lower shoe and leaves the centre unobstructed',
  (id, bottom) => {
    const ctx = context(id);
    const shell = createShell(ctx);
    shell.updateMatrixWorld(true);
    const cast = (x: number, z: number) =>
      new T.Raycaster(new T.Vector3(x, -0.11, z), new T.Vector3(0, -1, 0)).intersectObject(shell);
    const floor = cast(0.5, -1.7)[0]!.object;
    if (!(floor instanceof T.Mesh) || !(floor.material instanceof T.MeshBasicNodeMaterial))
      throw new Error('Missing optical floor');
    expect(floor.name).toBe('Pool · transparent floor');
    expect(floor.material).toMatchObject({
      transparent: true,
      depthWrite: false,
      forceSinglePass: true,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      blendDstAlpha: T.OneMinusSrcAlphaFactor,
    });
    const release = vi.fn<() => void>();
    floor.material.addEventListener('dispose', release);
    for (const sign of [-1, 1])
      for (const side of [false, true]) {
        const edge = (inset: number) =>
          side ? cast(sign * (3.8 - inset), -2.46) : cast(0.512, sign * (7.5 - inset) - 1.5);
        const fastener = edge(0.091);
        expect(fastener[0]?.point.y).toBeGreaterThan(bottom + 0.02);
        const under = edge((seating + bearing) / 2);
        expect(under[0]?.object).toBe(floor);
        expect(under[0]?.point.y).toBeCloseTo(bottom, 4);
        expect(under[1]?.point.y).toBeCloseTo(bottom - plateThickness, 4);
        const beyond = edge(bearing + 0.05);
        expect(beyond).toHaveLength(1);
        expect(beyond[0]?.object).toBe(floor);
      }
    ctx.bag.dispose();
    expect(release).toHaveBeenCalledTimes(1);
  },
);
