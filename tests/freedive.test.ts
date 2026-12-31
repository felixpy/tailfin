import { readFile } from 'node:fs/promises';
import { DisposableBag } from '@engine/core/disposable';
import { loadCompressedGLB, type LoadedGLB } from '@engine/three/asset-loader';
import { disposeObject3D } from '@engine/three/dispose';
import {
  Box3,
  Group,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  Vector3,
  SkinnedMesh,
  type Object3D,
} from 'three/webgpu';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { createFreedive } from '@/plugins/builtin/skypark/freedive';
import { depthBerths } from '@/plugins/builtin/skypark/pool-berths';
import {
  breathHold,
  guideX,
  guideZ,
  startAngle,
  initialPitch,
  initialYaw,
  swimSpeed,
  targetDepth,
} from '@/plugins/builtin/skypark/freedive-motion';
import { diveCamera } from '@/plugins/builtin/skypark/freedive-camera';
import { diveBodyOffset } from '@/plugins/builtin/skypark/freedive-attitude';
import { diveGuide } from '@/plugins/builtin/skypark/freedive-guide';
import { freediveSwimmer } from '@/plugins/builtin/skypark/freedive-swimmer';
import { pitch as spacing, shoulder, wetFace } from '@/plugins/sdk/pool/shaft-parts';
import { apertures, sill, windowTop } from '@/plugins/sdk/pool/shell-dimensions';
import { layout } from '@/plugins/builtin/skypark/sky-gate-layout';
import type { ShipContext } from '@/plugins/builtin/skypark/spec';
import { parseGlb } from '../scripts/parse-glb.mjs';

vi.mock('@engine/three/asset-loader', () => ({
  loadCompressedGLB: vi.fn<typeof loadCompressedGLB>(),
}));
const water = -0.072;
const idle = { rollAxis: 0, pitchAxis: 0, rudderAxis: 0, throttleAxis: 0 };
const forward = { ...idle, pitchAxis: 1 };
const down = { ...idle, throttleAxis: -1 };
const up = { ...idle, throttleAxis: 1 };
function isMesh(node: Object3D): node is Mesh {
  return node instanceof Mesh;
}
function model(scene: Group): LoadedGLB {
  const byName = new Map<string, Object3D>();
  scene.traverse((node) => byName.set(node.name, node));
  return {
    scene,
    byName,
    getNode: (name) => byName.get(name),
    animations: [],
    gltf: {} as LoadedGLB['gltf'],
  };
}
function context(): ShipContext {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  return {
    bag,
    id: 'sky-gate',
    layout,
    lighting: { sunElevation: 30, sunAzimuth: 160 },
    sampleElevation: () => 0,
    model: model(new Group()),
    reduceFlashes: () => false,
  };
}

async function fittedSwimmer() {
  const ctx = context();
  const assets = await parseGlb(await readFile('public/assets/plugins/pool/diver.glb'));
  ctx.bag.add(() => disposeObject3D(assets));
  vi.mocked(loadCompressedGLB).mockResolvedValueOnce(model(assets));
  const diver = freediveSwimmer(ctx);
  await vi.waitFor(() => expect(diver.root.getObjectByName('Streamline')).toBeDefined());
  return { ctx, assets, diver };
}

describe('Freediving well', () => {
  it.each(['sky-gate', 'corona', 'nadir'] as const)(
    'keeps the pilot in the %s berth during a full dive and restores the shell on exit',
    (id) => {
      vi.mocked(loadCompressedGLB).mockRejectedValueOnce(new Error('offline'));
      const ship = new Group();
      ship.rotation.set(0.031, 2.43, -0.022, 'YXZ');
      ship.position.set(3130, 2480, -1820);
      const shell = new Group();
      shell.name = 'Dive shaft shell';
      const visible = id !== 'nadir';
      shell.visible = visible;
      ship.add(shell);
      const dive = createFreedive({ ...context(), id }, ship);
      const camera = new PerspectiveCamera(72, 16 / 9);
      const carrier = new Vector3(50, 0, 4);
      const frame = (dt: number) => dive.step(dt, carrier, { x: 0, z: 0 }, camera);
      expect(dive.selectView?.(1)).toBe(false);
      expect(dive.trigger(true)).toBe(true);
      expect(shell.visible).toBe(false);
      expect(frame(0)).toBe(true);
      expect(dive.status()).toMatchObject({ phase: 'ready', depthM: 0, activeView: 1 });
      const origin = new Vector3().fromArray(depthBerths[id].origin);
      expect(dive.world.position.distanceTo(ship.localToWorld(origin))).toBeLessThan(1e-8);
      const medium = dive.pilot!.waterVolume!;
      expect(medium.radius).toBeCloseTo(9.04, 2);
      expect(medium.wet).toBe(0);
      expect(dive.pilot!.locomotion).toBe('swim');
      expect(dive.status().prompt).toMatchObject({
        detail: { en: 'WASD move · C dive · R rise · Shift sprint' },
        gamepadDetail: { en: 'LS move · RS look · LT dive · RT rise' },
      });
      dive.pilot!.control({ ...down, level: false });
      expect(frame(24)).toBe(false);
      expect(medium.wet).toBe(1);
      expect(dive.status().phase).toBe('return');
      dive.orbit?.(0, -180);
      frame(0);
      const mark = dive.world.getObjectByName('Thirty metre marker')!;
      const screen = mark.getWorldPosition(new Vector3()).project(camera);
      expect(Math.max(Math.abs(screen.x), Math.abs(screen.y))).toBeLessThan(0.42);
      const shift = new Vector3(-1500, 0, 2250);
      const newEye = camera.position.clone().add(shift);
      ship.position.add(shift);
      dive.rebase((x, z) => ({ x: x + shift.x, z: z + shift.z }));
      frame(0);
      expect(camera.position.distanceTo(newEye)).toBeLessThan(1e-8);
      expect(dive.selectView?.(99)).toBe(false);
      expect(dive.selectView?.(2)).toBe(true);
      expect(frame(0)).toBe(true);
      expect(dive.status().activeView).toBe(2);
      dive.selectView?.(1);
      dive.pilot!.control({ ...up, level: false });
      frame(24);
      expect(dive.status()).toMatchObject({ phase: 'complete', depthM: 0 });
      expect(dive.status().maxDepthM).toBeGreaterThanOrEqual(30);
      expect(medium.wet).toBe(0);
      const eye = camera.position.clone();
      const gaze = camera.quaternion.clone();
      dive.trigger(true);
      expect(frame(0)).toBe(false);
      expect(dive.status()).toMatchObject({ phase: 'ready', maxDepthM: 0 });
      expect(camera.position.distanceTo(eye)).toBeLessThan(1e-8);
      expect(camera.quaternion.angleTo(gaze)).toBeLessThan(1e-6);
      dive.orbit?.(-420, 180);
      dive.pilot!.control({ ...forward, level: false, sprint: true });
      expect(frame(0.6)).toBe(false);
      const relative = dive.pilot!.velocity.clone().sub(carrier);
      expect(relative.length()).toBeGreaterThan(3);
      expect(relative.angleTo(camera.getWorldDirection(new Vector3()))).toBeLessThan(1e-6);
      expect(dive.status().maxDepthM).toBeLessThan(1);
      expect(medium.wet).toBe(1);
      expect(dive.trigger(false)).toBe(true);
      expect(shell.visible).toBe(visible);
      expect(dive.following).toBe(false);
      expect(dive.pilot).toBeUndefined();
      expect(frame(0)).toBe(true);
    },
  );
  it('requires the target and a return through the surface in the same attempt', () => {
    const dive = breathHold(water);
    const s = dive.state;
    expect(s.eye.y).toBeGreaterThan(water);
    dive.step(0.54, down);
    expect(s.eye.y).toBeLessThan(water);
    dive.step(5, down);
    expect(s.depth).toBeGreaterThan(6);
    dive.step(9, up);
    expect(s.phase).toBe('ready');
    dive.step(0.2, down);
    expect(s.maxDepth).toBeLessThan(1);
    dive.step(23, down);
    expect(s.phase).toBe('return');
    expect(s.depth).toBeGreaterThanOrEqual(targetDepth);
    expect(s.depth).toBeLessThan(31);
    dive.step(9, up);
    expect(s.phase).toBe('return');
    dive.step(15, up);
    expect(s.eye.y).toBeGreaterThan(water);
    expect(s.phase).toBe('complete');
    const stopped = s.elapsed;
    dive.step(2, idle);
    expect(s.elapsed).toBe(stopped);
    expect(s.maxDepth).toBeGreaterThanOrEqual(30);
    dive.rearm();
    expect(s.maxDepth).toBe(0);
  });
  it('swims past the float on the initial forward stroke without changing the gaze', () => {
    const { step, state } = breathHold(water);
    const lens = diveCamera(water);
    const camera = new PerspectiveCamera();
    const world = new Group();
    for (let i = 0; i < 180; i++) {
      step(1 / 60, forward, lens.bearing, lens.tilt);
      lens.frame(camera, world, state, 1 / 60);
      expect(state.radius).toBeGreaterThanOrEqual(0.87);
    }
    expect(state.eye.z).toBeLessThan(guideZ - 1);
    expect(state.depth).toBeGreaterThan(2);
    expect(lens.bearing).toBe(initialYaw);
    expect(lens.tilt).toBe(initialPitch);
  });
  it('brakes to a stable three-dimensional hover after a released stroke', () => {
    const { step, state } = breathHold(water);
    step(3, { ...down, rollAxis: 0.4 });
    const at = state.eye.clone();
    for (const dt of [0, -1, Infinity, NaN]) step(dt, up);
    expect(state.eye.equals(at)).toBe(true);
    step(0.12, idle);
    expect(state.eye.y).toBeLessThan(at.y);
    expect(state.eye.x).toBeGreaterThan(at.x);
    step(2, idle);
    expect(state.eye.distanceTo(at)).toBeLessThan(0.3);
    expect(state.velocity.length()).toBe(0);
    const stopped = state.eye.clone();
    step(20, idle);
    expect(state.eye.equals(stopped)).toBe(true);
  });
  it('moves forward and back along the gaze, strafes on a level plane and caps combined thrust', () => {
    const { step, state } = breathHold(water);
    const lens = diveCamera(water);
    const camera = new PerspectiveCamera();
    const world = new Group();
    step(6, down);
    step(2, idle);
    const start = state.eye.clone();
    lens.orbit(420, 53);
    lens.frame(camera, world, state, 0);
    const gaze = camera.getWorldDirection(new Vector3());
    step(1, forward, lens.bearing, lens.tilt);
    expect(state.velocity.clone().normalize().angleTo(gaze)).toBeLessThan(1e-6);
    step(1, { ...idle, pitchAxis: -1 }, lens.bearing, lens.tilt);
    step(2, idle);
    expect(state.eye.distanceTo(start)).toBeLessThan(0.001);
    const height = state.eye.y;
    const side = new Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    step(0.5, { ...idle, rollAxis: 1 }, lens.bearing, lens.tilt);
    expect(state.velocity.clone().normalize().angleTo(side)).toBeLessThan(1e-6);
    expect(state.eye.y).toBe(height);
    step(0.5, { ...idle, rollAxis: -1 }, lens.bearing, lens.tilt);
    step(2, idle);
    expect(state.eye.distanceTo(start)).toBeLessThan(0.001);
    step(1.4, { ...down, pitchAxis: 1, rollAxis: 1, sprint: true }, lens.bearing, lens.tilt);
    expect(state.velocity.length()).toBeCloseTo(3.3, 3);
  });
  it('holds the selected mask direction throughout a dive, hover and ascent', () => {
    const { state, step } = breathHold(water);
    const lens = diveCamera(water);
    const world = new Group();
    const camera = new PerspectiveCamera();
    lens.orbit(138, -53);
    const before = lens.bearing;
    lens.turn(0.4, 1);
    expect(lens.bearing).toBeLessThan(before);
    lens.frame(camera, world, state, 0);
    const q = camera.quaternion.clone();
    const bearing = lens.bearing;
    for (const action of [down, idle, up, idle]) {
      step(21, action);
      lens.frame(camera, world, state, 21);
      expect(q.angleTo(camera.quaternion)).toBeLessThan(1e-6);
      expect(lens.bearing).toBe(bearing);
    }
    expect(state.phase).toBe('complete');
  });
  it('can swim to all five windows and hold at the glass without automatic alignment', () => {
    for (let i = 0; i < 5; i++) {
      const { state: s, step } = breathHold(water);
      const row = shoulder - (i + 0.5) * spacing;
      step((water - row + 0.142) / swimSpeed, down);
      step(2, idle);
      const heading = Math.atan2(s.eye.x + 8.2, s.eye.z - guideZ);
      step(5.1, forward, heading, 0);
      step(2, idle);
      expect(wetFace + s.eye.x).toBeLessThan(0.95);
      expect(s.eye.z).toBeCloseTo(guideZ, 1);
      expect(s.eye.y).toBeCloseTo(row, 1);
      expect(s.nearGlass).toBe(1);
      expect(s.phase).toBe(i === 4 ? 'return' : 'descent');
      step(1.5, { ...idle, pitchAxis: -1 }, heading, 0);
      expect(s.nearGlass).toBe(0);
    }
  });
  it('can frame the first port by diving, looking left and swimming forward', () => {
    const { step, state } = breathHold(water);
    const lens = diveCamera(water);
    const camera = new PerspectiveCamera(75, 16 / 9);
    step(5.72, down);
    step(1, idle);
    lens.orbit(-264, -106);
    step(3.1, { ...forward, sprint: true }, lens.bearing, lens.tilt);
    step(1, idle, lens.bearing, lens.tilt);
    lens.frame(camera, new Group(), state, 1);
    const centre = new Vector3(-wetFace, shoulder - spacing / 2, guideZ);
    expect(centre.distanceTo(state.eye)).toBeLessThan(1);
    centre.project(camera);
    expect(Math.max(Math.abs(centre.x), Math.abs(centre.y))).toBeLessThan(0.23);
  });
  it.each([4 / 3, 16 / 9, 1440 / 700])(
    'keeps the float and guide line in the initial field at aspect %f',
    (aspect) => {
      const { state, step } = breathHold(water);
      const lens = diveCamera(water);
      const camera = new PerspectiveCamera(75, aspect),
        world = new Group();
      const position = new Vector3();
      for (const dt of [0, 0.1, 1.1]) {
        step(dt, idle);
        lens.frame(camera, world, state, dt);
        position.set(guideX, water, guideZ).project(camera);
        expect(position.x).toBeLessThan(-0.1);
        expect(position.x).toBeGreaterThan(-0.27);
        expect(position.y).toBeCloseTo(0.47, 1);
        position.set(guideX, water - 1.31, guideZ).project(camera);
        expect(Math.abs(position.x)).toBeLessThan(0.27);
        expect(position.y).toBeCloseTo(-0.38, 1);
        const [front, back] = apertures[0];
        position.set(-7.16, (sill + windowTop(5.3)) / 2, (front + back) / 2).project(camera);
        expect(position.x).toBeGreaterThan(-0.96);
        expect(position.x).toBeLessThan(-0.4);
        expect(position.y).toBeGreaterThan(0.72);
        expect(position.y).toBeLessThan(1);
      }
      expect(state.phase).toBe('ready');
      expect(lens.bearing).toBe(initialYaw);
      expect(lens.tilt).toBe(initialPitch);
    },
  );
  it.each([1440 / 700, 9 / 19.5])(
    'keeps the plate, clamps and tag in the mask on first arrival at aspect %f',
    (aspect) => {
      const { state, step } = breathHold(water);
      const lens = diveCamera(water);
      const camera = new PerspectiveCamera(72, aspect);
      const world = new Group();
      lens.orbit((lens.bearing - startAngle) / 0.00415, -125);
      const line = diveGuide(context(), water);
      world.add(line.root);
      world.updateMatrixWorld(true);
      const shape: Vector3[] = [];
      line.root.getObjectByName('Plate and rope clamps')!.traverse((node) => {
        if (!isMesh(node)) return;
        const positions = node.geometry.getAttribute('position');
        for (let i = 0; i < positions.count; i++) {
          shape.push(
            new Vector3().fromBufferAttribute(positions, i).applyMatrix4(node.matrixWorld),
          );
        }
      });
      const projection = new Matrix4();
      const point = new Vector3();
      let extent = 0;
      for (let i = 0; i < 1400; i++) {
        step(1 / 60, down);
        lens.frame(camera, world, state, 1 / 60);
        if (state.depth < 29.9) continue;
        projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        for (const vertex of shape) {
          point.copy(vertex).applyMatrix4(projection);
          extent = Math.max(extent, Math.abs(point.x), Math.abs(point.y));
        }
      }
      expect(state.phase).toBe('return');
      expect(extent).toBeLessThan(0.91);
      expect(extent).toBeGreaterThan(0.2);
    },
  );
  it('returns through the taper from the deep glass even against continued outward input', () => {
    const { state: s, step } = breathHold(water);
    step(22, down);
    step(7, forward, Math.PI / 2, 0);
    expect(s.phase).toBe('return');
    expect(s.eye.x).toBeLessThan(-7.9);
    const lens = diveCamera(water);
    const world = new Group();
    const camera = new PerspectiveCamera();
    lens.select(2);
    lens.orbit(-4500, -300);
    const clearance = (p: Vector3) =>
      3.5 + 5.5 * Math.min(1, Math.max(0, (-2 - p.y) / 6)) - Math.hypot(p.x, p.z + 1.5);
    let room = Infinity;
    for (let i = 0; i < 710; i++) {
      step(1 / 30, { ...up, pitchAxis: 0.84, sprint: true }, Math.PI / 2, 0);
      lens.frame(camera, world, s, 1 / 30);
      room = Math.min(room, clearance(lens.local), clearance(s.eye));
    }
    expect(room).toBeGreaterThan(0.32);
    expect(s.radius).toBeLessThan(2.6);
    expect(s.phase).toBe('complete');
  });
  it('keeps the observation lens and the pilot stationary between inputs', () => {
    const { state, step } = breathHold(water);
    const lens = diveCamera(water);
    const world = new Group();
    const camera = new PerspectiveCamera();
    lens.select(3);
    lens.frame(camera, world, state, 0);
    expect(lens.local.x).toBeCloseTo(-7.82);
    expect(lens.local.y).toBeCloseTo(-15.522, 2);
    const at = lens.local.clone();
    const yaw = lens.bearing;
    lens.orbit(50, 20);
    step(30, idle);
    lens.frame(camera, world, state, 30);
    expect(lens.local.equals(at)).toBe(true);
    expect(lens.bearing).toBe(yaw);
    expect(state.phase).toBe('ready');
    expect(state.maxDepth).toBe(0);
  });
  it.each([24, 60, 144])('stays clear of the rope and outer wall at %i Hz', (fps) => {
    const { state, step } = breathHold(water);
    let room = Infinity;
    for (let i = 0; i < fps * 10; i++) {
      step(1 / fps, { ...forward, sprint: true }, startAngle, -1.23);
      room = Math.min(room, state.radius);
    }
    expect(room).toBeCloseTo(0.87, 5);
    expect(state.phase).toBe('return');
    for (let i = 0; i < fps * 5; i++) {
      step(1 / fps, { ...idle, rollAxis: 1, sprint: true });
      expect(state.radius).toBeLessThan(8.3);
    }
    expect(state.radius).toBeGreaterThan(8);
  });
  it('keeps all lenses inside and remembers the framing after switching stations', () => {
    const { state, step } = breathHold(water);
    const lens = diveCamera(water);
    const world = new Group(),
      camera = new PerspectiveCamera(64, 390 / 844);
    world.position.set(2500, 2875, -5410);
    world.rotation.set(-0.04, 2.1, 0.04, 'YXZ');
    step(13, down);
    for (const id of [1, 2, 3, 4]) {
      expect(lens.select(id)).toBe(true);
      lens.frame(camera, world, state, 0);
      expect(Math.hypot(lens.local.x, lens.local.z + 1.5)).toBeLessThan(8.6);
      expect(camera.quaternion.length()).toBeCloseTo(1);
      expect(camera.fov).toBeLessThan(110);
    }
    lens.select(1);
    lens.orbit(124, 71);
    lens.zoom(-125);
    lens.frame(camera, world, state, 0);
    const q = camera.quaternion.clone();
    lens.select(3);
    lens.frame(camera, world, state, 0);
    lens.select(1);
    lens.frame(camera, world, state, 0);
    expect(q.angleTo(camera.quaternion)).toBeLessThan(1e-6);
  });
  it('keeps the mask above the water at rest and a clear tracking distance during a turn', () => {
    const { state, step } = breathHold(water);
    const world = new Group();
    const camera = new PerspectiveCamera(70, 16 / 9);
    const lens = diveCamera(water);
    for (const id of [1, 2]) {
      lens.select(id);
      lens.frame(camera, world, state, 0);
      expect(lens.local.y).toBeGreaterThan(water + 0.1);
    }
    lens.select(1);
    step(7, down);
    lens.frame(camera, world, state, 7);
    expect(lens.local.equals(state.eye)).toBe(true);
    lens.select(2);
    for (const dx of [-3400, 6800]) {
      lens.orbit(dx, 0);
      for (let i = 0; i < 180; i++) {
        step(1 / 17, { ...idle, rollAxis: 1 });
        lens.frame(camera, world, state, 1 / 17);
        expect(lens.local.distanceTo(state.eye)).toBeGreaterThan(1.72);
      }
    }
  });
  it('pins the eyes, touches the rubber rim head first and turns before surfacing', async () => {
    const { diver, assets } = await fittedSwimmer();
    const { state, step } = breathHold(water);
    const world = new Group(),
      camera = new PerspectiveCamera(76, 16 / 9);
    const lens = diveCamera(water);
    world.add(diver.root);
    const body = assets.getObjectByName('Streamline');
    function isSkin(node: Object3D | undefined): node is SkinnedMesh {
      return node instanceof SkinnedMesh;
    }
    if (!isSkin(body)) throw new Error('Missing diver skin');
    const hands: number[] = [],
      contactHand: number[] = [];
    const index = body.geometry.getAttribute('skinIndex');
    for (let i = 0; i < index.count; i++) {
      const name = body.skeleton.bones[index.getX(i)]?.name;
      if (name === 'WristL' || name === 'WristR') hands.push(i);
      if (name === 'WristL') contactHand.push(i);
    }
    const eye = assets.getObjectByName('Helmet')!;
    const ankle = assets.getObjectByName('AnkleL')!;
    const point = new Vector3();
    function animate(dt: number) {
      step(dt, down);
      lens.frame(camera, world, state, dt);
      diver.pose(state, lens.view === 1, lens.bearing, lens.tilt);
      world.updateMatrixWorld(true);
    }
    animate(0);
    let outside = Infinity;
    for (const id of hands) {
      body.getVertexPosition(id, point).applyMatrix4(body.matrixWorld).project(camera);
      outside = Math.min(
        outside,
        Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z)),
      );
    }
    expect(outside).toBeGreaterThan(1);
    lens.orbit((lens.bearing - startAngle) / 0.00415, 0);
    lens.select(2);
    step(1, forward, startAngle, 0);
    step(1.3, idle);
    animate(26.2 / swimSpeed);
    expect(diveBodyOffset(state)).toBeGreaterThan(0.8);
    let closest = Infinity,
      firstContact = Infinity,
      feetAbove = 0,
      lensDrift = 0;
    for (let i = 0; i < 265; i++) {
      animate(1 / 60);
      lensDrift = Math.max(
        lensDrift,
        eye.localToWorld(point.set(0, 0.131, 0.096)).distanceTo(state.eye),
      );
      if (Math.abs(state.depth - targetDepth) > 0.22) continue;
      for (const id of contactHand) {
        body.getVertexPosition(id, point).applyMatrix4(body.matrixWorld);
        const radial = Math.hypot(point.x - guideX, point.z - guideZ);
        const gap = Math.hypot(radial - 0.302, point.y - water + targetDepth) - 0.016;
        if (gap < 0.003 && firstContact === Infinity) {
          firstContact = state.depth;
          feetAbove = ankle.getWorldPosition(point).y - state.eye.y;
        }
        closest = Math.min(closest, gap);
      }
    }
    expect(firstContact).toBeGreaterThan(29.82);
    expect(firstContact).toBeLessThan(30.04);
    expect(Math.abs(closest)).toBeLessThan(0.001);
    expect(feetAbove).toBeGreaterThan(1.14);
    expect(lensDrift).toBeLessThan(0.001);
    expect(diveBodyOffset(state)).toBeLessThan(-0.93);
    expect(ankle.getWorldPosition(point).y).toBeLessThan(state.eye.y - 1.05);
    step(8, forward, Math.PI / 2, 0);
    lens.select(1);
    lens.orbit((lens.bearing - Math.PI / 2) / 0.00415, lens.tilt / 0.00415);
    lens.frame(camera, world, state, 10);
    diver.pose(state, false, lens.bearing, lens.tilt);
    world.updateMatrixWorld(true);
    const bounds = new Box3().setFromObject(diver.root, true);
    expect(state.nearGlass).toBe(1);
    expect(bounds.min.x).toBeGreaterThan(-8.84);
    expect(bounds.min.y).toBeGreaterThan(water - 32.83);
  });
  it('keeps the suit and long fins off the glass, shoulder and floor while reversing at speed', async () => {
    const { diver } = await fittedSwimmer();
    const point = new Vector3();
    const meshes: Mesh[] = [];
    const { state, step } = breathHold(water);
    diver.pose(state, false, startAngle, 0);
    diver.root.traverseVisible((node) => {
      if (isMesh(node)) meshes.push(node);
    });
    expect(meshes.some((mesh) => mesh.name === 'Left long fin')).toBe(true);
    let clearance = Infinity;
    function check() {
      diver.root.updateMatrixWorld(true);
      for (const mesh of meshes) {
        const stride = mesh.name.includes('long fin') ? 1 : 20;
        for (let i = 0; i < mesh.geometry.getAttribute('position').count; i += stride) {
          mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld);
          const r = Math.hypot(point.x - guideX, point.z - guideZ);
          const wall = 3.41 + 5.45 * Math.min(1, Math.max(0, (-2 - point.y) / 6));
          clearance = Math.min(clearance, wall - r, point.y - water + 33);
        }
      }
    }
    for (const [seconds, input] of [
      [10, { ...down, sprint: true }],
      [4, { ...idle, pitchAxis: -1, sprint: true }],
      [15, { ...up, pitchAxis: -0.62, sprint: true }],
    ] as const) {
      for (let i = 0; i < seconds * 20; i++) {
        step(1 / 20, input, startAngle, 0);
        diver.pose(state, false, startAngle, 0);
        if (i % 2 === 0) check();
      }
    }
    expect(state.phase).toBe('complete');
    expect(clearance).toBeGreaterThan(0.05);
  });
  it('retains the complete suit and animates the wrists of the real diver', async () => {
    const { ctx, diver, assets } = await fittedSwimmer();
    const guide = diveGuide(ctx, water);
    const { state, step } = breathHold(water);
    const wrist = assets.getObjectByName('WristL')!;
    const point = () => wrist.getWorldPosition(new Vector3()).sub(state.eye);
    step(8, down);
    diver.pose(state, true, 0, -0.72);
    const mask = assets.getObjectByName('Low volume mask')!;
    expect(mask.visible).toBe(false);
    const before = point();
    expect(before.z).toBeLessThan(-0.12);
    step(0.48, down);
    diver.pose(state, false, 0, -0.72);
    expect(mask.visible).toBe(true);
    expect(assets.getObjectByName('Swim_goggles')?.visible).toBe(false);
    expect(point().distanceTo(before)).toBeGreaterThan(0.11);
    step(16, down);
    guide.animate(state, 0.4);
    diver.pose(state, false, 0, -0.15);
    const foot = assets.getObjectByName('AnkleR')!.getWorldPosition(new Vector3());
    expect(foot.y).toBeGreaterThan(water - 32.72);
    const left = assets.getObjectByName('Left long fin')!;
    const right = assets.getObjectByName('Right long fin')!;
    if (!isMesh(left) || !isMesh(right)) throw new Error('Missing fin blades');
    const vertex = new Vector3();
    const inverse = new Matrix4();
    let low = Infinity;
    function inside(mesh: Mesh, side: number) {
      const vertices = mesh.geometry.getAttribute('position');
      let edge = Infinity;
      for (let i = 0; i < vertices.count; i++) {
        vertex.fromBufferAttribute(vertices, i).applyMatrix4(mesh.matrixWorld);
        low = Math.min(low, vertex.y);
        edge = Math.min(edge, side * vertex.applyMatrix4(inverse).x);
      }
      return edge;
    }
    for (let index = 0; index < 40; index++) {
      step(1 / 30, down);
      diver.pose(state, false, 0, -0.15);
      diver.root.updateMatrixWorld(true);
      inverse.copy(diver.root.matrixWorld).invert();
      expect(inside(left, -1) + inside(right, 1)).toBeGreaterThan(0.1);
    }
    expect(low).toBeGreaterThan(water - 32.83);
    const marker = guide.root
      .getObjectByName('Thirty metre marker')!
      .getWorldPosition(new Vector3());
    expect(marker.y).toBeCloseTo(water - 30);
  });
});
