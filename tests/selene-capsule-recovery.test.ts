import { readFile } from 'node:fs/promises';
import { expect, it, onTestFinished, vi } from 'vitest';
import * as T from 'three/webgpu';
import { DisposableBag } from '@engine/core/disposable';
import { disposeObject3D } from '@engine/three/dispose';
import type { Model, VehicleContext } from '@/plugins/sdk';
import * as models from '@/plugins/sdk/model';
import { createCapsule } from '@/plugins/builtin/selene/capsule';
import { CapsuleFlight, shieldDepth } from '@/plugins/builtin/selene/capsule-flight';
import { capturePitch } from '@/plugins/builtin/selene/capsule-berth';
import { createCapsuleModel } from '@/plugins/builtin/selene/capsule-model';
import { createCapsuleView } from '@/plugins/builtin/selene/capsule-view';
import { createDirector, frameDirector } from '@/plugins/builtin/selene/capsule-director';
import { createDeck } from '@/plugins/builtin/selene/capsule-deck';
import { createRecoveryClouds } from '@/plugins/builtin/selene/capsule-clouds';
import { createSilk } from '@/plugins/builtin/selene/capsule-silk';
import { createPassenger, seatPassenger } from '@/plugins/builtin/selene/capsule-passenger';
import { bridle } from '@/plugins/builtin/selene/capsule-bridle';
import { parseGlb } from '../scripts/parse-glb.mjs';

function context(scene = new T.Group()): VehicleContext {
  const bag = new DisposableBag();
  bag.add(() => disposeObject3D(scene));
  onTestFinished(() => bag.dispose());
  const byName = new Map<string, T.Object3D>();
  scene.traverse((n) => {
    if (n.name) byName.set(n.name, n);
  });
  return {
    id: 'selene',
    bag,
    lighting: { sunElevation: 21, sunAzimuth: 110 },
    sampleElevation: () => 0,
    model: {
      scene,
      animations: [],
      gltf: {} as Model['gltf'],
      byName,
      getNode: (key) => byName.get(key),
    },
    reduceFlashes: () => false,
  };
}

function endpoints(lines: T.InstancedMesh, i: number) {
  const matrix = new T.Matrix4();
  lines.getMatrixAt(i, matrix);
  const centre = new T.Vector3().setFromMatrixPosition(matrix);
  const direction = new T.Vector3().setFromMatrixColumn(matrix, 1);
  return {
    a: centre.clone().addScaledVector(direction, -0.5),
    b: centre.addScaledVector(direction, 0.5),
    length: direction.length(),
  };
}

it('holds at the saddle until a park is chosen, lets the player deploy and keeps the landing score before handoff', () => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  const load = vi.spyOn(models, 'loadCompressedGLB').mockRejectedValue(new Error('offline'));
  onTestFinished(() => {
    load.mockRestore();
  });
  const ship = new T.Group(),
    hull = new T.Group();
  ship.add(hull);
  ship.position.y = 380000;
  const action = createCapsule(context(), ship);
  const camera = new T.PerspectiveCamera(55, 1440 / 700);
  const tick = (dt: number) => action.step(dt, new T.Vector3(0, 0, -7680), { x: 0, z: 0 }, camera);
  const steer = (rollAxis: number) =>
    action.pilot!.control({ rollAxis, pitchAxis: 0, rudderAxis: 0, throttleAxis: 0, level: false });
  expect(action.trigger(true)).toBe(true);
  expect(action.trigger(true)).toBe(false);
  tick(2);
  expect(action.status()).toMatchObject({ phase: 'selecting', elapsedSeconds: 0, busy: false });
  expect(action.status().destinations?.map((s) => s.id)).toEqual(['sky-gate', 'corona', 'nadir']);
  expect(action.chooseDestination?.('selene')).toBe(false);
  steer(-1);
  steer(-1);
  expect(action.status().destination).toBe('nadir');
  steer(0);
  expect(action.chooseDestination?.('corona')).toBe(true);
  expect(action.trigger(true)).toBe(true);
  expect(action.chooseDestination?.('nadir')).toBe(false);
  expect(action.status().destinations).toBeUndefined();
  expect(action.pilot?.recoveryMount).toBeDefined();
  for (let i = 0; i < 95 && !action.status().canDeploy; i++) tick(1);
  expect(action.status().busy).toBe(false);
  expect(action.trigger(true)).toBe(true);
  expect(action.status().phase).toBe('canopy');
  for (let i = 0; i < 60 && action.status().phase !== 'complete'; i++) tick(1);
  expect(action.status()).toMatchObject({
    destination: 'corona',
    phase: 'complete',
    transferReady: false,
  });
  expect(action.status().recoveryMissM).toBeLessThan(40);
  expect(action.pilot?.position.y).toBe(10_500 + shieldDepth);
  expect(action.trigger(true)).toBe(false);
  tick(4);
  expect(action.status().transferReady).toBe(true);
  action.releaseView();
  expect(hull.parent).toBe(ship);
  expect(ship.visible).toBe(true);
  expect(action.trigger(true)).toBe(true);
  expect(action.status().destination).toBeUndefined();
  expect(action.pilot?.recoveryMount).toBeUndefined();
});

it('keeps all three suspension fans under tension from the moving hardpoints to the reefed skirts', () => {
  const { root, animate } = createSilk(context());
  const lines = root.getObjectByName('Selene · suspension lines') as T.InstancedMesh;
  const silk = root.getObjectByName('Selene · ring sails') as T.InstancedMesh;
  const f = new CapsuleFlight();
  f.altitude = f.choice.stop.altitudeM + shieldDepth + 710;
  f.elapsed = 98.1;
  f.orientation.y = 1.93;
  f.sink = 17;
  f.velocity.set(4, -17, 2);
  const attitude = new T.Quaternion().setFromEuler(new T.Euler(0.16, -0.37, -0.19));
  const fan = lines.count / bridle.count;
  const skirt = silk.geometry.getAttribute('position');
  const hems: T.Vector3[] = [];
  for (let i = 0; i < skirt.count; i++) {
    if (skirt.getY(i) < 0.15) hems.push(new T.Vector3().fromBufferAttribute(skirt, i));
  }
  expect(fan).toBe(49);
  for (const [extraction, chute] of [
    [0.27, 0],
    [1, 0.35],
    [1, 0.71],
    [1, 1],
  ] as const) {
    f.extraction = extraction;
    f.chute = chute;
    animate(f, attitude, { x: -1, z: 1.2 });
    const centres: T.Vector3[] = [];
    for (let i = 0; i < bridle.count; i++) {
      const riser = endpoints(lines, i * fan);
      const theta = (2 * Math.PI * i) / bridle.count;
      const lug = new T.Vector3(
        Math.sin(theta) * bridle.radius,
        bridle.height,
        -Math.cos(theta) * bridle.radius,
      ).applyQuaternion(attitude);
      expect(lug.distanceTo(riser.a)).toBeLessThan(1e-5);
      expect(riser.length).toBeCloseTo(bridle.riser * extraction, 5);
      const transform = new T.Matrix4();
      silk.getMatrixAt(i, transform);
      const hooks = hems.map((v) => v.clone().applyMatrix4(transform));
      for (let j = 1; j < fan; j++) {
        const line = endpoints(lines, i * fan + j);
        expect(line.length).toBeCloseTo(bridle.line * extraction, 5);
        expect(line.a.distanceTo(riser.b)).toBeLessThan(1e-5);
        expect(hooks.some((endpoint) => endpoint.distanceTo(line.b) < 1e-5)).toBe(true);
      }
      const centre = new T.Vector3().setFromMatrixPosition(transform);
      for (const c of centres) expect(c.distanceTo(centre)).toBeGreaterThan(17.3 * chute);
      centres.push(centre);
    }
  }
  const camera = new T.PerspectiveCamera(50, 1440 / 700);
  createCapsuleView().frame(camera, new T.Group(), new T.Group(), new T.Vector3(), f, true);
  const screen: T.Vector3[] = [];
  for (let i = 0; i < silk.count; i++) {
    const matrix = new T.Matrix4();
    silk.getMatrixAt(i, matrix);
    const c = new T.Vector3(0, 3.3, 0).applyMatrix4(matrix).project(camera);
    expect(Math.abs(c.x)).toBeLessThan(0.9);
    expect(Math.abs(c.y)).toBeLessThan(0.9);
    for (const other of screen)
      expect(Math.hypot((c.x - other.x) * camera.aspect, c.y - other.y)).toBeGreaterThan(0.24);
    screen.push(c);
  }
});

it('sheds the bridles into the wind at cutaway and clears them on the next launch', () => {
  const { root, animate } = createSilk(context());
  const lines = root.getObjectByName('Selene · suspension lines') as T.InstancedMesh;
  const f = new CapsuleFlight();
  f.altitude = f.choice.stop.altitudeM + shieldDepth;
  f.extraction = f.chute = 1;
  f.landed = true;
  const attitude = new T.Quaternion();
  const wind = { x: 3, z: -1 };
  f.released = 3;
  animate(f, attitude, wind);
  const initial = endpoints(lines, 0).a;
  f.released = 10;
  animate(f, attitude, wind);
  const later = endpoints(lines, 0).a;
  expect(later.y).toBeLessThan(initial.y);
  expect(later.x - initial.x).toBeGreaterThan(19);
  f.launch(new T.Group());
  animate(f, attitude, wind);
  expect(root.visible).toBe(false);
});

it('keeps the astronaut seated at the calibrated sightline with palms and heels braced during entry', async () => {
  const ctx = context(
    await parseGlb(await readFile('public/assets/plugins/astronaut/astronaut.glb')),
  );
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  const cabin = createCapsuleModel(ctx);
  const { model } = ctx;
  const rider = seatPassenger(model, ctx);
  cabin.root.add(rider.root);
  const at = (name: string, local = new T.Vector3()) => model.getNode(name)!.localToWorld(local);
  const camera = new T.PerspectiveCamera(50, 1440 / 700);
  const view = createCapsuleView();
  const f = new CapsuleFlight();
  f.altitude = 380000;
  cabin.root.rotation.x = capturePitch;
  cabin.root.updateMatrixWorld(true);
  view.frame(camera, new T.Group(), cabin.root, cabin.eye, f, true);
  const window = cabin.root.getObjectByName('Selene · fused silica');
  const shell: T.Object3D[] = [];
  cabin.root.traverseVisible((n) => {
    if (n instanceof T.Mesh && !(n instanceof T.SkinnedMesh)) shell.push(n);
  });
  for (const depth of [0.015, 0.105, 0.231]) {
    const head = at('Helmet', new T.Vector3(0, -0.022, depth));
    const ray = new T.Raycaster(
      camera.position,
      head.clone().sub(camera.position).normalize(),
      0,
      head.distanceTo(camera.position),
    );
    const hits = ray.intersectObjects(shell, false);
    expect(hits).toHaveLength(1);
    expect(hits[0]!.object).toBe(window);
  }
  cabin.root.rotation.x = 0;
  view.select(2);
  view.frame(camera, new T.Group(), cabin.root, cabin.eye, new CapsuleFlight(), true);
  expect(new T.Vector3(0, -0.281, -1.354).project(camera).y).toBeGreaterThan(-1);
  for (const inside of [false, true, false]) {
    rider.animate(inside ? 1.1 : 2, inside ? 1 : 0, inside);
    cabin.root.updateMatrixWorld(true);
    expect(model.getNode('Visor')?.visible).toBe(!inside);
    expect(at('Helmet', new T.Vector3(0, -0.022, 0.105)).distanceTo(camera.position)).toBeLessThan(
      0.013,
    );
    for (const s of ['L', 'R']) {
      const hand = at('Palm' + s);
      const foot = at('Foot' + s);
      expect(Math.abs(hand.x)).toBeCloseTo(0.334, 2);
      expect(hand.z).toBeCloseTo(-1.126, 2);
      expect(hand.y).toBeCloseTo(-0.285, 2);
      expect(Math.abs(foot.x)).toBeCloseTo(0.183, 2);
      expect(foot.y).toBeCloseTo(-0.962, 2);
      expect(foot.z).toBeCloseTo(-1.628, 2);
    }
  }
});

it('allows reboarding after a failed suit download and ignores a late load after teardown', async () => {
  const ctx = context();
  const frame = new T.Group();
  const load = vi
    .spyOn(models, 'loadCompressedGLB')
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(ctx.model);
  onTestFinished(() => {
    load.mockRestore();
  });
  const crew = createPassenger(ctx, frame);
  crew.board();
  crew.board();
  crew.animate(1, 0, 0, true);
  await new Promise<void>((resolve) => setImmediate(resolve));
  expect(load).toHaveBeenCalledTimes(1);
  expect(frame.children).toHaveLength(0);
  crew.board();
  ctx.bag.dispose();
  await new Promise<void>((resolve) => setImmediate(resolve));
  crew.board();
  expect(load).toHaveBeenCalledTimes(2);
  expect(frame.children).toHaveLength(0);
});

it('projects the pad on the correct side of the footprint while banking, turning and flaring', () => {
  const camera = new T.PerspectiveCamera(60, 512 / 240, 0.25, 3700);
  const zAxis = new T.Vector3(0, 0, -1),
    up = new T.Vector3(0, 1, 0);
  for (const yaw of [0, 0.21, 1.57, -1.57, Math.PI]) {
    const attitude = new T.Quaternion().setFromEuler(new T.Euler(0.08, yaw, -0.1, 'YXZ'));
    const forward = zAxis.clone().applyQuaternion(attitude).setY(0).normalize();
    const right = forward.clone().cross(up);
    for (const clearance of [0, 3, 49.6, 380, 1000]) {
      for (const [x, z] of [
        [-10, 21.8],
        [17, -13],
        [0, 0],
        [0, -26],
        [29, 0],
      ] as const) {
        const pad = new T.Vector3(x, -clearance - shieldDepth, z);
        const scale = frameDirector(camera, pad, attitude);
        const centre = new T.Vector3().project(camera);
        const pipper = new T.Vector3(-x, 0, -z).project(camera);
        expect(pipper.x).toBeCloseTo(0, 5);
        expect(pipper.y).toBeCloseTo(0, 5);
        expect(centre.x * 256).toBeCloseTo(pad.dot(right) * scale, 4);
        expect(centre.y * 120).toBeCloseTo(pad.dot(forward) * scale, 4);
        expect(Math.abs(centre.y) * 120 + 8.7 * scale).toBeLessThan(120);
      }
    }
  }
});

it('displays a separate deck view on the console only inside terminal guidance range', () => {
  const ctx = context();
  const deck = createDeck(ctx);
  const director = createDirector(ctx, deck.root);
  const f = new CapsuleFlight();
  f.altitude = f.choice.stop.altitudeM + shieldDepth + 49.6;
  const attitude = new T.Quaternion();
  deck.animate(f);
  expect(director.update(f, attitude)).toBe(false);
  f.chute = 1;
  const before = deck.root.position.clone();
  expect(director.update(f, attitude)).toBe(true);
  expect(director.screen.visible).toBe(true);
  expect(deck.root.position.equals(before)).toBe(true);
  f.launch(new T.Group());
  expect(director.update(f, attitude)).toBe(false);
  expect(director.screen.visible).toBe(false);
});

it('fades the local cloud relief out above the atmosphere and does not move the ground track', () => {
  const clouds = createRecoveryClouds(context());
  const f = new CapsuleFlight();
  f.launch(new T.Group());
  clouds.animate(f);
  expect(clouds.root.visible).toBe(false);
  f.advance(8);
  f.altitude = f.choice.stop.altitudeM + shieldDepth + 58;
  const track = f.groundTrack.clone();
  clouds.animate(f);
  expect(clouds.root.visible).toBe(true);
  expect(clouds.root.material.depthWrite).toBe(false);
  expect(f.groundTrack.equals(track)).toBe(true);
  f.launch(new T.Group());
  clouds.animate(f);
  expect(clouds.root.visible).toBe(false);
});
