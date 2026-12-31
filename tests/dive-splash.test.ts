import { DisposableBag } from '@engine/core/disposable';
import {
  CustomBlending,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  OneFactor,
  Vector3,
  ZeroFactor,
} from 'three/webgpu';
import { expect, it, onTestFinished } from 'vitest';
import type { Model, VehicleContext } from '@/plugins/sdk';
import { createDive } from '@/plugins/sdk/pool/dive';
import { waterDatum } from '@/plugins/sdk/pool/pool-entry';
import { createSplash } from '@/plugins/sdk/pool/splash';

const idle = { pitchAxis: 0, rollAxis: 0 };
function build(id = 'selene') {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  const ctx: VehicleContext = {
    id,
    bag,
    lighting: { sunElevation: -19, sunAzimuth: 232 },
    sampleElevation: () => 0,
    reduceFlashes: () => false,
    model: {
      scene: new Group(),
      animations: [],
      gltf: {} as Model['gltf'],
      byName: new Map(),
      getNode: () => undefined,
    },
  };
  const splash = createSplash(ctx);
  const clouds = splash.root.children.filter((m): m is InstancedMesh => m instanceof InstancedMesh);
  const [bubbles, spray] = clouds;
  if (!bubbles || !spray) throw Error('Missing water effects');
  const position = new Vector3(),
    matrix = new Matrix4();
  function points(m: InstancedMesh) {
    return Array.from({ length: m.count }, (_, i) => {
      m.getMatrixAt(i, matrix);
      return position.setFromMatrixPosition(matrix).clone();
    });
  }
  return { splash, bubbles, spray, points };
}

it('preserves the submerged limb depth while drawing bubbles before the surface', () => {
  const { bubbles } = build('corona');
  expect(bubbles.material).toMatchObject({
    blending: CustomBlending,
    blendSrcAlpha: ZeroFactor,
    blendDstAlpha: OneFactor,
    depthWrite: false,
  });
});

it('moves along the diagonal entry, then leaves the air behind during the turn', () => {
  const { splash, bubbles, spray, points } = build();
  const jump = createDive();
  const avatar = new Group();
  avatar.visible = false;
  const rings: Vector3[] = [];
  const ripple = (x: number, z: number) => rings.push(new Vector3(x, waterDatum, z));
  function step(dt: number) {
    splash.dive(jump, avatar, ripple, jump.step(dt, idle));
  }
  jump.cycleForm();
  jump.start();
  step(0.08);
  jump.compress(true);
  step(0.1);
  jump.compress(false);
  expect(splash.root.visible).toBe(false);
  for (let i = 0; i < 120 && jump.pose.phase === 'flight'; i++) step(1 / 60);
  expect(splash.root.visible).toBe(true);
  expect(rings[0]!.distanceTo(splash.root.position)).toBeLessThan(0.001);
  function advance(time: number) {
    while (jump.pose.phase === 'water' && jump.pose.time < time)
      step(Math.min(1 / 60, time - jump.pose.time));
  }
  advance(0.32);
  expect(rings).toHaveLength(2);
  expect(spray.count).toBeGreaterThan(50);
  expect(points(spray).every((p) => p.y > 0)).toBe(true);
  const air = points(bubbles);
  expect(air.length).toBeGreaterThan(420);
  expect(air.every((p) => p.y < 0)).toBe(true);
  const span = rings[1]!.z - rings[0]!.z;
  expect(span).toBeLessThan(-1.5);
  for (const f of [0.12, 0.52, 0.92]) {
    expect(air.filter((p) => Math.abs(p.z - span * f) < 0.215).length).toBeGreaterThan(32);
  }
  const paused = bubbles.instanceMatrix.version;
  step(0);
  expect(bubbles.instanceMatrix.version).toBe(paused);
  const wake = splash.root.getObjectByName('Pool · aerated wake') as Mesh;
  const density = () => {
    if (!wake.visible) return 0;
    const weights = wake.geometry.getAttribute('aeration');
    let result = 0;
    for (let i = 0; i < wake.geometry.drawRange.count / 6; i++) result += weights.getX(4 * i);
    return result;
  };
  advance(0.748);
  const peak = density();
  expect(peak).toBeGreaterThan(0);
  let lastDensity = peak;
  for (let i = 1; i <= 14; i++) {
    advance(0.748 + i * 0.052);
    const current = density();
    expect(current).toBeLessThanOrEqual(lastDensity);
    expect(lastDensity - current).toBeLessThan(0.22 * peak);
    lastDensity = current;
  }
  expect(lastDensity).toBeLessThan(0.15 * peak);
  advance(1.51);
  expect(spray.visible).toBe(false);
  const first = points(bubbles);
  expect(first.length).toBeGreaterThan(180);
  advance(2.7);
  const last = points(bubbles);
  expect(last.length).toBeLessThan(first.length);
  const depth = (samples: Vector3[]) => Math.min(...samples.map((p) => p.y));
  expect(depth(last)).toBeGreaterThan(depth(first));
  advance(3.26);
  expect(splash.root.visible).toBe(false);
  expect(rings).toHaveLength(2);
});

it('starts each splash at its own sole, then tracks each shin to the waterline', () => {
  const { splash } = build('sky-gate');
  const pool = new Group(),
    avatar = new Group();
  pool.add(avatar, splash.root);
  pool.position.set(27000, 10950, -8140);
  pool.rotation.set(0.14, 0.9, -0.28);
  function bone(name: string, x: number, y: number, z: number) {
    const node = new Group();
    node.name = name;
    node.position.set(x, waterDatum + y, z);
    avatar.add(node);
    return node;
  }
  function leg(side: string, x: number) {
    const foot = bone('Ankle' + side, x, 0.077, 0);
    foot.rotation.x = -Math.PI / 2;
    bone('Knee' + side, x, 0.22, -0.2);
    bone('Hip' + side, x, 0.64, -0.18);
    return foot;
  }
  const left = leg('L', -0.089),
    right = leg('R', 0.089);
  bone('Chest', 0, 0.93, 0);
  bone('Nape', 0, 1.23, 0);
  const film = splash.root.getObjectByName('Pool · ejected film') as Mesh;
  const eye = new Vector3(0, 1.43, 0);
  const rings: Vector3[] = [];
  const advance = (dt: number) =>
    splash.walk(dt, { place: 'entry', impactSpeed: 0 }, eye, 0, avatar, (x, z) =>
      rings.push(new Vector3(x, waterDatum, z)),
    );
  advance(0.01);
  expect(splash.root.visible).toBe(false);
  right.position.y = waterDatum + 0.067;
  advance(0.006);
  expect(splash.root.visible).toBe(true);
  expect(rings).toHaveLength(1);
  expect(rings[0]!.x).toBeCloseTo(0.089);
  expect(rings[0]!.z).toBeLessThan(-0.09);
  const one = film.geometry.drawRange.count;
  expect(one).toBeGreaterThan(0);
  left.position.y = waterDatum + 0.057;
  advance(0);
  expect(rings).toHaveLength(1);
  advance(0.011);
  expect(rings).toHaveLength(2);
  expect(rings[1]!.x).toBeCloseTo(-0.089);
  expect(film.geometry.drawRange.count).toEqual(2 * one);
  left.position.y = right.position.y = waterDatum - 0.22;
  eye.y = 1.1;
  advance(0.1);
  expect(film.position.z).toBeCloseTo(-0.1);
  eye.y = 0.51;
  advance(0.12);
  expect(film.geometry.drawRange.count).toBe(one);
  expect(rings).toHaveLength(2);
});

it('follows the eye if the rig is culled and keeps shallow bubbles off the floor on reentry', () => {
  const { splash, bubbles, spray, points } = build('corona');
  const { root } = splash;
  root.scale.setScalar(0.605);
  const avatar = new Group();
  avatar.visible = false;
  const film = root.getObjectByName('Pool · ejected film')!;
  for (const x of [-1.7, 1.18]) {
    const eye = new Vector3(x, 1.562, 3.14);
    const rings: Vector3[] = [];
    const advance = (dt: number, place: 'entry' | 'swim' = 'entry') =>
      splash.walk(dt, { place, impactSpeed: 0 }, eye, 0.9, avatar, (u, v) =>
        rings.push(new Vector3(u, waterDatum, v)),
      );
    advance(0.01);
    eye.y = 1.428;
    advance(0.01);
    expect(root.visible).toBe(false);
    eye.y = 1.417;
    advance(0.009);
    expect(root.visible).toBe(true);
    expect(rings).toHaveLength(2);
    expect(rings[0]!.distanceTo(rings[1]!)).toBeCloseTo(0.114, 3);
    expect(root.position.toArray()).toEqual([x, waterDatum, 3.14]);
    eye.set(x - 0.128, 0.824, 2.982);
    advance(0.16);
    expect(spray.visible).toBe(true);
    expect(bubbles.visible).toBe(true);
    const atWaterline = () => film.getWorldPosition(new Vector3());
    expect(atWaterline().distanceTo(new Vector3(eye.x, waterDatum, eye.z))).toBeLessThan(0.001);
    eye.set(x - 0.31, 0.115, 2.688);
    advance(0.219, 'swim');
    const seal = atWaterline();
    eye.x += 0.21;
    advance(0.081, 'swim');
    expect(atWaterline().distanceTo(seal)).toBeLessThan(0.001);
    advance(0.58, 'swim');
    for (const { y } of points(bubbles)) {
      if (y >= 0 || y * root.scale.y + waterDatum < -1.45)
        throw Error('Air outside the shallow pool');
    }
    advance(3, 'swim');
    expect(root.visible).toBe(false);
  }
});
