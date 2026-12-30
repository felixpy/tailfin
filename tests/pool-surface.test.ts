import { DisposableBag } from '@engine/core/disposable';
import * as T from 'three/webgpu';
import { expect, it, onTestFinished, vi } from 'vitest';
import type { Model, VehicleContext } from '@/plugins/sdk';
import { laminateResponse } from '@/plugins/sdk/pool/shell-laminate';
import { expansionJoints, seal } from '@/plugins/sdk/pool/glass-walk';
import { basin, poolDeck } from '@/plugins/sdk/pool/shell-basin';
import { Shell } from '@/plugins/sdk/pool/shell-parts';
import { poolMotion } from '@/plugins/sdk/pool/swim-motion';
import { moisture, reach } from '@/plugins/sdk/pool/deck-moisture';
import { ankleAdvance, ankleSide, stanceEnd } from '@/plugins/sdk/pool/sole-path';
import { createSurface, waterLevel } from '@/plugins/sdk/pool/surface';

function graph(root: T.Node) {
  const nodes = new Set<T.Node>([root]);
  for (const node of nodes) for (const child of node.getChildren()) nodes.add(child);
  return [...nodes];
}

function framebufferReads(root: T.Node) {
  return graph(root).filter(
    (node) => 'value' in node && node.value instanceof T.FramebufferTexture,
  );
}

function context(id: string): VehicleContext {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  return {
    id,
    bag,
    lighting: { sunElevation: 18, sunAzimuth: 74 },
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

it('leaves an alpha gap between clear laminate and a solid at every exit angle', () => {
  const atNormal = 1 - laminateResponse(0).reflected;
  let peak = 0;
  for (let i = 0; i <= 1000; i++) peak = Math.max(peak, 1 - laminateResponse(i / 1000).reflected);
  expect(peak).toBeCloseTo(atNormal, 6);
  expect(peak).toBeLessThan(0.98);
});

it.each([
  ['sky-gate', false, true],
  ['corona', false, true],
  ['nadir', false, true],
  ['selene', false, false],
  ['sky-gate', true, false],
] as const)(
  'shares the refraction sample with the cloud mask only above a transparent atmospheric floor (%s, shaft %s)',
  (id, shaft, atmospheric) => {
    const surface = createSurface(context(id), shaft);
    const mat = surface.mesh.material;
    expect(mat).toMatchObject({
      transparent: true,
      depthWrite: false,
      forceSinglePass: true,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneMinusSrcAlphaFactor,
    });
    const color = framebufferReads(mat.colorNode!);
    const coverage = framebufferReads(mat.opacityNode!);
    expect(color).toHaveLength(1);
    expect(coverage).toHaveLength(atmospheric ? 1 : 0);
    expect(coverage[0]).toBe(atmospheric ? color[0] : undefined);
    const mirror = graph(mat.colorNode!).filter((n) => n instanceof T.ReflectorNode);
    expect(mirror).toHaveLength(1);
    expect(mirror[0]!.reflector.bounces).toBe(false);
    expect(mirror[0]!.biasNode !== null).toBe(!shaft);
  },
);

function fixture() {
  const ctx = context('nadir');
  const surface = createSurface(ctx);
  const { mesh } = surface;
  const nodes = graph(mesh.material.colorNode!);
  const mirror = nodes.find((n) => n instanceof T.ReflectorNode)!;
  const film = nodes.find(
    (n) => n instanceof T.TextureNode && n.value instanceof T.DataTexture,
  ) as T.TextureNode;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(57, 16 / 9, 0.062, 360000);
  camera.coordinateSystem = T.WebGPUCoordinateSystem;
  camera.updateProjectionMatrix();
  scene.add(mesh, camera);
  function view(x: number, y: number, z: number, dt = 1 / 60) {
    camera.position.set(x, y, z);
    camera.lookAt(-6.2, 0.36, 0);
    scene.updateMatrixWorld(true);
    surface.animate(dt, y < waterLevel);
    mesh.onBeforeRender(
      {} as Parameters<typeof mesh.onBeforeRender>[0],
      scene,
      camera,
      mesh.geometry,
      mesh.material,
      new T.Group(),
    );
  }
  return {
    ctx,
    mesh,
    mirror,
    film: film.value as T.DataTexture,
    scene,
    camera,
    view,
    trace: surface.trace!,
  };
}

it('renders one non-recursive reflection and releases its film, target, geometry and material exactly once', () => {
  const { ctx, mesh, mirror, film, camera, scene, view } = fixture();
  const base = mirror.reflector;
  const reflected = base.getVirtualCamera(camera);
  const target = base.getRenderTarget(reflected);
  const render = vi.fn<() => void>(() => {
    expect(mesh.material.visible).toBe(false);
    expect(base.updateBefore(frame)).toBe(false);
  });
  const renderer = {
    getDrawingBufferSize: (v: T.Vector2) => v.set(1440, 810),
    getMRT: () => null,
    setMRT: () => {},
    getRenderTarget: () => null,
    setRenderTarget: () => {},
    coordinateSystem: T.WebGPUCoordinateSystem,
    render,
  };
  const frame = { camera, scene, material: mesh.material, renderer } as unknown as T.NodeFrame;
  for (const y of [2, 1.56, 0.6, 0.14, 0.017, -0.036, -0.068, -0.1, -0.72]) {
    view(3.7, y, 1.9);
    render.mockClear();
    base.updateBefore(frame);
    expect(render).toHaveBeenCalledTimes(1);
    expect(mesh.material.visible).toBe(true);
    const h = mirror.target.getWorldPosition(new T.Vector3()).y;
    const blend = T.MathUtils.smoothstep(y - waterLevel, 0.01, 0.123);
    expect(h).toBeCloseTo(T.MathUtils.lerp(waterLevel, 0.00042, blend), 6);
    expect(reflected.position.y).toBeCloseTo(2 * h - y, 6);
    for (const object of [new T.Vector3(-6.2, 3.6, -3.5), new T.Vector3(-5.1, 0.41, 1.1)]) {
      const virtual = object
        .clone()
        .setY(2 * h - object.y)
        .project(camera);
      const sampled = object.project(reflected);
      expect(sampled.x).toBeCloseTo(-virtual.x, 6);
      expect(sampled.y).toBeCloseTo(virtual.y, 6);
    }
  }
  expect(base.renderTargets.size).toBe(1);
  const dispose = [film, target, mesh.geometry, mesh.material].map((item) =>
    vi.spyOn(item, 'dispose'),
  );
  ctx.bag.dispose();
  ctx.bag.dispose();
  for (const spy of dispose) expect(spy).toHaveBeenCalledTimes(1);
  expect(mirror.target.parent).toBeNull();
});

it('keeps the deck dry under an orbiting camera, even if the lens follows a walking path', () => {
  const { film, view } = fixture();
  const data = new Uint8Array(film.image.data!.buffer);
  const initial = data.slice(),
    version = film.version;
  view(2.8, 0.14, 0);
  view(4.55, 1.55, 0);
  for (let i = 0; i < 22; i++) view(3.5 + i * 0.08, 1.55, 0, 0.05);
  expect(film.version).toBe(version);
  expect(data.every((v, i) => v === initial[i])).toBe(true);
});

it.each([24, 60, 120])(
  'transfers water only at alternating sole plants, then evaporates at %i Hz',
  (hz) => {
    const { film, trace } = fixture();
    const data = new Uint8Array(film.image.data!.buffer);
    const initial = data.slice();
    const eye = new T.Vector3(3.563, waterLevel + 0.184, 0.8);
    const s = poolMotion(eye, waterLevel);
    s.reset();
    function move(n: number, walk: number, rise: number) {
      for (let i = 0; i < Math.round(n * hz); i++) {
        s.step(1 / hz, { pitchAxis: walk, rollAxis: 0, throttleAxis: rise }, -Math.PI / 2);
        trace.follow(1 / hz, s);
      }
    }
    move(2, 0, 1);
    expect(s.place).toBe('deck');
    const version = film.version;
    const stamps: number[] = [];
    for (let i = 0; i < hz; i++) {
      const v = film.version;
      move(1 / hz, 1, 0);
      if (v !== film.version) stamps.push(s.feet.lastPlant!.side);
    }
    expect(stamps).toEqual([-1, 1]);
    expect(film.version).toBeGreaterThan(version);
    const width = film.image.width,
      rows = film.image.height / 4;
    let count = 0;
    for (let p = 0; p < data.length; p++) {
      if (data[p] === initial[p]) continue;
      expect(p).toBeGreaterThanOrEqual(rows * width);
      expect(p).toBeLessThan(rows * width * 2);
      const z = ((p % width) / width - 0.5) * 20;
      expect(Math.abs(z - 0.8)).toBeLessThan(0.26);
      count++;
    }
    expect(count).toBeGreaterThan(35);
    trace.follow(53, s);
    expect(data.every((v, i) => v === initial[i])).toBe(true);
  },
);

it('leaves five separate toe pads, a dry instep and a thinning meniscus on a planted foot', () => {
  const trace = moisture(context('corona'));
  const { width, height, data } = trace.map.image;
  const rows = height / 4;
  const original = data!.slice();
  function plant() {
    const walker = poolMotion(new T.Vector3(5.1, 1.562, 6.84), waterLevel);
    walker.reset();
    trace.follow(0.01, { ...walker, place: 'wade' });
    for (let i = 0; i < 60 && !walker.feet.lastPlant; i++) {
      walker.step(1 / 60, { pitchAxis: 1, rollAxis: 0, throttleAxis: 0 }, -Math.PI);
      trace.follow(1 / 60, walker);
    }
    return walker;
  }
  const walker = plant();
  const side = walker.feet.lastPlant!.side;
  const x = walker.focus.x - ankleSide(side, 1);
  const z =
    walker.focus.z +
    ankleAdvance(walker.stride, stanceEnd(walker.stride, 0, 0), walker.cycles % 0.5, 0, 1) +
    0.081;
  const angle = Math.PI / 2 + side * 0.05;
  function wet(forward: number, outside: number) {
    const a = forward * 0.001,
      b = outside * side * 0.001;
    const u = ((z + Math.sin(angle) * a + Math.cos(angle) * b) / 20 + 0.5) * width - 0.5;
    const v = (1 + (x + Math.cos(angle) * a - Math.sin(angle) * b - 3.8) / reach) * rows - 0.5;
    let result = 0;
    for (let j = Math.floor(v); j <= Math.ceil(v); j++)
      for (let i = Math.floor(u); i <= Math.ceil(u); i++) {
        const p = width * j + i;
        result += (1 - Math.abs(i - u)) * (1 - Math.abs(j - v)) * (data![p]! - original[p]!);
      }
    return result;
  }
  const toes = [wet(111, -43), wet(112, -12), wet(104, 12), wet(90, 32), wet(71, 49)];
  const gaps = [wet(111, -26), wet(108, 0), wet(97, 22), wet(80, 41), wet(84, -30)];
  expect(Math.min(...toes)).toBeGreaterThan(145);
  expect(Math.max(...gaps)).toBeLessThan(80);
  expect(wet(43, -5)).toBeGreaterThan(150);
  expect(wet(-13, -30)).toBe(0);
  expect(wet(-13, 30)).toBeGreaterThan(90);
  const heel = wet(-86, 0),
    edge = wet(-127, 0);
  expect(edge).toBeGreaterThan(35);
  trace.follow(24, walker);
  expect(wet(-86, 0)).toBeGreaterThan(heel * 0.4);
  expect(wet(-127, 0)).toBeLessThan(edge * 0.3);
  trace.follow(29, walker);
  expect(data!.every((v, i) => v === original[i])).toBe(true);

  plant();
  plant();
  expect(wet(-86, 0)).toBeGreaterThan(heel);
  trace.reset();
  expect(data!.every((v, i) => v === original[i])).toBe(true);
});

it('varies recent tracks by pool while preserving them across visits', () => {
  const sample = (id: string) => moisture(context(id)).map.image.data!;
  const first = sample('nadir');
  expect(sample('nadir').every((v, i) => v === first[i])).toBe(true);
  for (const id of ['sky-gate', 'corona', 'selene']) {
    const other = sample(id);
    expect(other.some((v, i) => v !== first[i])).toBe(true);
  }
});

it('covers the four stone margins without bridging anti-slip cuts, grout or the drainage slot', () => {
  const { mesh } = fixture();
  mesh.updateMatrixWorld(true);
  const beam = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0));
  function height(x: number, z: number) {
    beam.ray.origin.set(x, 1, z);
    return beam.intersectObject(mesh, false)[0]?.point.y;
  }
  expect(height(0, 0.57)).toBeCloseTo(waterLevel, 6);
  for (const sign of [-1, 1]) {
    expect(height(sign * 3.956, 0.57)).toBeCloseTo(0.00042, 6);
    expect(height(0.21, -1.5 + sign * 7.725)).toBeCloseTo(0.00042, 6);
    expect(height(sign * 4.48, 0.57)).toBeCloseTo(0.00042, 6);
    for (const gap of [0.061, 0.077, 0.093, 0.36]) {
      expect(height(sign * (3.8 + gap), 0.57)).toBeUndefined();
      expect(height(0.21, -1.5 + sign * (7.5 + gap))).toBeUndefined();
    }
    expect(height(sign * 3.95, 1)).toBeUndefined();
  }
  expect(height(4.95, 0.44)).toBeCloseTo(0.00042, 6);
  expect(height(4.84, 0.44)).toBeUndefined();
  expect(height(4.95, 5 / 6)).toBeUndefined();
  expect(height(5.48, 0.44)).toBeUndefined();
  expect(height(2.1, 6.73)).toBeUndefined();
  expect(height(1.8, 7.12)).toBeUndefined();
  expect(height(1.8, 7.17)).toBeCloseTo(0.00042, 6);
  expect(height(-4.95, 0.44)).toBeCloseTo(0.00042, 6);
});

function deckProbe(id: string, shaft = false) {
  const ctx = context(id);
  const shell = new Shell();
  if (shaft) poolDeck(shell);
  else basin(shell, id === 'selene' ? -5.45 : -1.45, id !== 'selene');
  const shade = shell.assemble(ctx);
  const { mesh } = createSurface(ctx, shaft);
  shade.add(mesh);
  shade.updateMatrixWorld(true);
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0));
  return {
    mesh,
    cast(x: number, z: number, dx = 0, dz = 0) {
      ray.ray.origin.set(x - dx, 1, z - dz);
      ray.ray.direction.set(dx, -1, dz).normalize();
      return ray.intersectObject(shade);
    },
  };
}

it.each(['nadir', 'selene'])(
  'keeps the %s basin sealed without a second face behind the reflected tile',
  (id) => {
    const shell = deckProbe(id).mesh.parent!;
    const bottom = id === 'selene' ? -5.45 : -1.45;
    const beam = new T.Raycaster();
    beam.far = 0.34;
    for (const [x, z, dx, dz] of [
      [-3.8, -2.13, -1, 0],
      [3.8, -2.13, 1, 0],
      [0.61, -9, 0, -1],
      [0.61, 6, 0, 1],
    ] as const) {
      const inside = (y: number) => {
        beam.ray.origin.set(x - 0.3 * dx, y, z - 0.3 * dz);
        beam.ray.direction.set(dx, 0, dz);
        return beam.intersectObject(shell);
      };
      for (const y of [waterLevel - 0.0002, -0.82, bottom + 0.181]) {
        const hits = inside(y);
        expect(hits[1]?.distance ?? Infinity).toBeGreaterThan(0.305);
        expect(hits[0]!.distance).toBeCloseTo(0.3, 5);
        beam.ray.origin.set(x + 0.236 * dx, y, z + 0.236 * dz);
        beam.ray.direction.set(-dx, 0, -dz);
        expect(beam.intersectObject(shell)[0]?.distance).toBeCloseTo(0.032, 5);
      }
      for (const h of [0.004, 0.075, 0.16, 0.164, 0.168]) {
        expect(inside(bottom + h).length).toBeGreaterThan(0);
      }
      beam.ray.origin.set(x + 0.11 * dx, bottom - 0.14, z + 0.11 * dz);
      beam.ray.direction.set(0, 1, 0);
      expect(beam.intersectObject(shell)[0]?.distance).toBeCloseTo(0.14, 5);
    }
  },
);

it.each(['sky-gate', 'selene'])('registers each wet slab with its own cut stone in %s', (id) => {
  const { cast, mesh } = deckProbe(id);
  const finish = mesh.geometry.getAttribute('stoneUV');
  const sample = new T.Vector2();
  const at = (i: number) => new T.Vector2(finish.getX(i), finish.getY(i));
  for (const [x, z] of [
    [4.44, -2.136],
    [-4.42, 6.55],
    [-2.543, -9.62],
    [1.93, 7.48],
    [5.32, 4.48],
  ] as const) {
    const hits = cast(x, z);
    const wet = hits.find((hit) => hit.object === mesh)!;
    const dry = hits.find((hit) => hit.object !== mesh && Math.abs(hit.point.y) < 0.0001)!;
    expect(wet.point.y).toBeCloseTo(0.00042, 6);
    const local = mesh.worldToLocal(wet.point.clone());
    const { a, b, c } = wet.face!;
    const tri = new T.Triangle().setFromAttributeAndIndices(
      mesh.geometry.getAttribute('position'),
      a,
      b,
      c,
    );
    tri.getInterpolation(local, at(a), at(b), at(c), sample);
    expect(sample.distanceTo(dry.uv!.clone().divideScalar(1.5))).toBeLessThan(0.00001);
  }
});

it('sees the exterior through the skywalk glazing at normal and oblique incidence', () => {
  const { cast, mesh } = deckProbe('nadir');
  for (const z of [-7.52, 0.85, 5.36]) {
    for (const x of [-6.91, -5.59, -4.33]) {
      const hits = cast(x, z);
      expect(hits).toHaveLength(1);
      expect(hits[0]!.object).toBe(mesh);
      expect(hits[0]!.uv?.x).toBeCloseTo(2, 5);
      expect(hits[0]!.point.y).toBeCloseTo(0.00042, 6);
    }
  }
  expect(cast(-5.523, 1.562, -0.63, -0.82)).toHaveLength(1);
  for (const z of [-4.83, 4.83, -9.68, 7.37])
    expect(cast(-5.5, z).some((h) => h.object !== mesh)).toBe(true);
  expect(cast(-4.95, -4.83)[0]!.object).not.toBe(mesh);
});

it('seats the glass on both sides of every flush skywalk joint', () => {
  const { cast, mesh } = deckProbe('corona');
  expect(expansionJoints).toHaveLength(5);
  for (const z of expansionJoints) {
    expect(cast(-5.52, z).some((h) => h.object === mesh)).toBe(false);
    expect(cast(-5.52, z)[0]!.point.y).toBeCloseTo(0, 3);
    for (const side of [-1, 1]) {
      const pane = cast(-5.52, z + side * (seal + 0.005))[0]!;
      expect(pane.object).toBe(mesh);
      expect(pane.uv!.y).toBeGreaterThan(0.45);
    }
  }
});

it.each([
  ['selene', false],
  ['nadir', true],
] as const)('retains opaque port paving in %s (shaft %s)', (id, shaft) => {
  const { cast, mesh } = deckProbe(id, shaft);
  for (const z of [-7.52, 0.85, 5.36]) {
    const hits = cast(-5.34, z);
    expect(hits.some((h) => h.object !== mesh && Math.abs(h.point.y) < 0.0001)).toBe(true);
    expect(hits.some((h) => h.object === mesh && h.uv && h.uv.x > 1.5)).toBe(false);
  }
});
