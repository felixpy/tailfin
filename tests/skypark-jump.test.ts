import { DisposableBag } from '@engine/core/disposable';
import {
  type BufferGeometry,
  Color,
  CustomBlending,
  Group,
  InstancedMesh,
  Matrix4,
  type Object3D,
  OneMinusSrcAlphaFactor,
  PerspectiveCamera,
  SkinnedMesh,
  Vector3,
  ZeroFactor,
} from 'three/webgpu';
import { expect, it, onTestFinished } from 'vitest';
import { createPark } from '@/plugins/builtin/skypark/activities';
import { layout as corona } from '@/plugins/builtin/skypark/corona-layout';
import { createDeck } from '@/plugins/builtin/skypark/deck';
import { createJump } from '@/plugins/builtin/skypark/jump';
import { createJumpCamera } from '@/plugins/builtin/skypark/jump-camera';
import { jumpSmoke } from '@/plugins/builtin/skypark/jump-smoke';
import { deckWalk } from '@/plugins/builtin/skypark/jump-walk';
import { layout as nadir } from '@/plugins/builtin/skypark/nadir-layout';
import { layout } from '@/plugins/builtin/skypark/sky-gate-layout';
import type { ShipContext } from '@/plugins/builtin/skypark/spec';
import type { ActionPilot, Model } from '@/plugins/sdk';
import { loadTestModel } from './glb';

const forward = { rollAxis: 0, pitchAxis: 1, rudderAxis: 0, throttleAxis: 0, level: false };
const run = { ...forward, sprint: true };

function context(scene = new Group()): ShipContext {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  const byName = new Map<string, Object3D>();
  scene.traverse((node) => byName.set(node.name, node));
  return {
    id: 'sky-gate',
    layout,
    bag,
    model: {
      scene,
      byName,
      getNode: (name) => byName.get(name),
      gltf: {} as Model['gltf'],
      animations: [],
    },
    lighting: { sunAzimuth: 58, sunElevation: 30 },
    sampleElevation: () => 0,
    reduceFlashes: () => false,
  };
}

it.each([30, 60, 120])(
  'opens a sidestep with the leading boot and controls the return at %i Hz',
  (hz) => {
    for (const rollAxis of [-1, 1]) {
      const walk = deckWalk();
      const sideways = { ...forward, pitchAxis: 0, rollAxis };
      const { boots } = walk.gait;
      const separation = () => 0.22 + boots[1]!.anchor.x - boots[0]!.anchor.x;
      let lifted = 0,
        widest = 0,
        closest = Infinity;
      for (let i = 0; i < 2 * hz; i++) {
        walk.step(1 / hz, i < hz ? sideways : { ...sideways, rollAxis: -rollAxis });
        lifted ||= boots.find((b) => b.anchor.z > 0.01)?.sign ?? 0;
        closest = Math.min(closest, separation());
        widest = Math.max(widest, separation());
      }
      expect(lifted).toBe(rollAxis);
      expect(closest).toBeGreaterThan(0.15);
      expect(widest).toBeLessThan(0.74);
      expect(walk.gait.phaseRate / Math.PI).toBeCloseTo(2.88, 1);
      expect(walk.gait.facing * rollAxis).toBeLessThan(-0.9);
      expect(walk.yaw).toBe(0);
      walk.step(1, { ...sideways, rollAxis: 0 });
      expect(walk.gait.facing).toBeCloseTo(0, 2);
      expect(separation()).toBeCloseTo(0.22);
      expect(walk.position.x).toBeCloseTo(0, 2);
    }
  },
);

it.each([30, 60, 120])('absorbs a short lateral tap without a full squat at %i Hz', (hz) => {
  const walk = deckWalk();
  let lift = 0,
    upright = 1;
  for (let i = 0; i < hz; i++) {
    walk.step(1 / hz, { ...forward, pitchAxis: 0, rollAxis: i < hz / 30 ? 1 : 0 });
    upright = Math.min(upright, walk.gait.upright);
    for (const boot of walk.gait.boots) lift = Math.max(lift, boot.anchor.z);
  }
  expect(walk.position.x).toBeCloseTo(0.0245, 3);
  expect(upright).toBeGreaterThan(0.9);
  expect(lift).toBeLessThan(0.01);
  expect(walk.gait.settle).toBe(1);
});

it('keeps diagonal and sprint footfalls within a reachable cadence', () => {
  for (const sprint of [true, false]) {
    for (const pitchAxis of [0, -1, 1]) {
      const walk = deckWalk();
      walk.step(0.8, { ...forward, rollAxis: 1, pitchAxis, sprint });
      const cadence = walk.gait.phaseRate / Math.PI;
      expect(cadence).toBeGreaterThan(sprint ? 3.5 : 2.7);
      expect(cadence).toBeLessThan(sprint ? 4.6 : 3.3);
    }
  }
});

it('keeps walkers inside the windbreak and lets them stop, look back or start a run', () => {
  const walk = deckWalk();
  const strafe = { ...run, rollAxis: 1, pitchAxis: 0 };
  expect(walk.step(2, strafe)).toBeUndefined();
  expect(walk.position.x).toBeCloseTo(2.09);
  expect(walk.step(3, forward)).toBeUndefined();
  expect(walk.position.x).toBeCloseTo(1.29);
  expect(walk.ready).toBe(true);
  expect(walk.velocity.length()).toBe(0);
  expect(walk.prepare()).toBe(true);
  walk.turn(Math.PI);
  expect(walk.step(4, run)).toBeUndefined();
  expect(walk.position.y).toBeCloseTo(-2.64);
  expect(walk.ready).toBe(false);
  expect(walk.prepare()).toBe(false);
  expect(walk.approaching).toBe(true);
  expect(walk.step(0, strafe)).toBeUndefined();
  expect(walk.position.y).toBeCloseTo(-2.64);
  expect(walk.step(3, strafe)).toBeGreaterThan(0.75);
  expect(walk.position.y).toBeCloseTo(-11.52);
  expect(walk.yaw).toBeCloseTo(0);
});

it.each([24, 30, 60, 120, 144])(
  'preserves the last two walking steps up to a short exit at %i fps',
  (fps) => {
    const walk = deckWalk();
    const pace = 1.18;
    walk.position.y = -9.616;
    const incoming = { ...forward, pitchAxis: pace / 1.68 };
    walk.step(0.6, incoming);
    const initial = walk.gait.phase;
    expect(walk.prepare()).toBe(false);
    let time = 0;
    for (let i = 0; i < 2 * fps; i++) {
      const remaining = walk.step(1 / fps, forward);
      time += 1 / fps;
      expect(walk.gait.fast).toBe(0);
      expect(walk.velocity.length()).toBeLessThan(1.19);
      if (remaining !== undefined) {
        time -= remaining;
        break;
      }
    }
    const final = walk.gait.phase;
    const contacts = Math.floor(final / Math.PI) - Math.floor(initial / Math.PI);
    expect(contacts).toBe(2);
    expect(time).toBeCloseTo(1.09, 2);
    expect(walk.gait.gather).toBeGreaterThan(0.98);
    expect(walk.gait.push).toEqual({ forward: 2.68, up: 1.45 });
    walk.reset();
    walk.position.y = -11.1;
    walk.step(0.3, incoming);
    expect(walk.prepare()).toBe(true);
    expect(walk.gait.push.forward).toBeCloseTo(2.68);
    walk.reset();
    expect(walk.step(2, run)).toBeDefined();
    expect(walk.gait.push.forward).toBeCloseTo(5.2);
  },
);

it('matches automatic and assisted takeoff across frame rates without counting the run as airtime', () => {
  const launch = (fps: number, assist: boolean) => {
    const walk = deckWalk();
    if (assist) walk.prepare();
    for (let i = 1; i <= fps * 2; i++) {
      const remaining = walk.step(1 / fps, assist ? forward : run);
      if (remaining !== undefined) return i / fps - remaining;
    }
    throw new Error('Never left platform');
  };
  const normal = launch(60, false);
  expect(normal).toBeGreaterThan(1);
  expect(normal).toBeLessThan(1.14);
  for (const fps of [1, 24, 30, 60, 120, 144]) {
    expect(Math.abs(launch(fps, true) - normal)).toBeLessThan(0.01);
    expect(Math.abs(launch(fps, false) - normal)).toBeLessThan(0.01);
  }
});

const parkShips = [
  ['sky-gate', layout],
  ['corona', corona],
  ['nadir', nadir],
] as const;

it.each(parkShips)(
  'keeps both %s cabin doors reachable without intercepting launch',
  async (id, shipLayout) => {
    const ship = new Group();
    ship.position.set(815, 10800, -240);
    ship.rotation.y = 0.63;
    const { action } = createJump(
      { ...context(await loadTestModel(id)), id, layout: shipLayout },
      ship,
    );
    const camera = new PerspectiveCamera(50, 16 / 9);
    const step = (dt: number, pitchAxis = 0, rollAxis = 0) => {
      action.pilot!.control({ ...forward, pitchAxis, rollAxis });
      action.step(dt, new Vector3(), { x: 0, z: 0 }, camera);
    };
    for (const exit of [0, 1] as const) {
      const deck = ship.children[exit]!;
      const local = () => deck.worldToLocal(action.pilot!.position.clone());
      expect(deck.getObjectByName('Cabin lift call station')).toBeDefined();
      expect(action.atReturnDoor).toBe(false);
      action.trigger(true);
      action.choose!('roll', exit);
      action.choose!('pitch', exit);
      step(0);
      expect(local().z).toBeCloseTo(-6.94);
      step(2, -1);
      expect(action.atReturnDoor).toBe(false);
      step(0.44, -1);
      expect(action.atReturnDoor).toBe(true);
      step(1.9, 0, -1);
      expect(local().x).toBeCloseTo(-1.35, 1);
      expect(local().z).toBeCloseTo(-2.84, 1);
      expect(action.atReturnDoor).toBe(true);
      step(1.3, 0, -1);
      expect(action.atReturnDoor).toBe(false);
      step(5.9, 0, 1);
      expect(action.atReturnDoor).toBe(false);
      step(3, 0, -1);
      expect(action.atReturnDoor).toBe(true);
      action.releaseView();
      expect(action.atReturnDoor).toBe(false);

      action.trigger(true, 'lift');
      step(0);
      expect(local().z).toBeCloseTo(-4.3);
      expect(local().x).toBeCloseTo(0);
      expect(action.atReturnDoor).toBe(false);
      step(0.8, -1);
      expect(action.atReturnDoor).toBe(true);
      step(1.14, 1);
      expect(action.atReturnDoor).toBe(false);
      expect(action.trigger(true)).toBe(true);
      step(0.2);
      expect(action.status()).toMatchObject({ phase: 'deck', busy: true });
      expect(action.atReturnDoor).toBe(false);
      step(1.86);
      expect(action.status()).toMatchObject({ phase: 'flight', wingsuit: exit === 0 });
      expect(action.atReturnDoor).toBe(false);
      action.releaseView();
    }
  },
);

it.each(parkShips)(
  'routes the %s signal through both jump cards and clears it on restart and landing',
  async (id, shipLayout) => {
    const ship = new Group();
    ship.position.y = 12000;
    let ground = 0;
    const ctx = context(await loadTestModel(id));
    const { action } = createPark(
      { ...ctx, id, layout: shipLayout, sampleElevation: () => ground },
      ship,
    );
    const camera = new PerspectiveCamera(50, 16 / 9);
    const step = (dt: number) => action.step(dt, new Vector3(), { x: 0, z: 0 }, camera);
    const signal = () => action.world.getObjectByName('Skydiver · signal smoke');
    expect(action.pilot).toBeUndefined();
    expect(action.status().smoke).toBeUndefined();
    function toggle(pilot: ActionPilot) {
      expect(pilot.button!('light', true)).toBe(true);
      expect(pilot.button!('light', false)).toBe(true);
      step(0.02);
    }
    function launch(mode: 'wingsuit' | 'skydive') {
      expect(action.startExperience!(mode)).toBe(true);
      const pilot = action.pilot!;
      expect(pilot.button!('light', true)).toBe(false);
      expect(action.trigger(true)).toBe(true);
      step(0.2);
      expect(action.status().phase).toBe('deck');
      expect(action.status().smoke).toBeUndefined();
      expect(pilot.button!('light', true)).toBe(false);
      step(1.9);
      expect(action.status()).toMatchObject({
        activeExperience: mode,
        phase: 'flight',
        smoke: false,
      });
      return pilot;
    }
    const wing = launch('wingsuit');
    expect(signal()).toBeUndefined();
    toggle(wing);
    const plume = signal();
    expect(plume).toMatchObject({ count: 2, visible: true });
    expect(action.status().smoke).toBe(true);

    const pilot = launch('skydive');
    expect(plume).toMatchObject({ count: 0, visible: false });
    expect(wing.button!('light', true)).toBe(false);
    toggle(pilot);
    expect(signal()).toBe(plume);
    expect(plume).toMatchObject({ count: 2, visible: true });
    expect(action.trigger(true)).toBe(true);
    step(0.42);
    toggle(pilot);
    expect(action.status()).toMatchObject({ phase: 'opening', smoke: false });
    step(2.3);
    toggle(pilot);
    expect(action.status()).toMatchObject({ phase: 'canopy', smoke: true });
    expect(plume?.visible).toBe(true);
    ground = pilot.position.y - 150;
    step(0.02);
    expect(action.status().phase).toBe('complete');
    expect(action.status().smoke).toBeUndefined();
    expect(plume).toMatchObject({ count: 0, visible: false });
    expect(pilot.button!('light', true)).toBe(false);
    expect(action.trigger(true)).toBe(true);
    expect(action.pilot).toBeUndefined();
    expect(pilot.button!('light', true)).toBe(false);

    ground = 0;
    const pull = launch('wingsuit');
    toggle(pull);
    ground = pull.position.y - 150;
    expect(action.trigger(true)).toBe(true);
    expect(action.status().phase).toBe('complete');
    expect(plume).toMatchObject({ count: 0, visible: false });
    action.reset();

    ground = 0;
    const last = launch('skydive');
    toggle(last);
    expect(plume?.visible).toBe(true);
    ctx.bag.dispose();
    expect(last.button!('light', true)).toBe(false);
    expect(plume).toMatchObject({ count: 0, visible: false });
  },
);

it('keeps the signal unavailable when the jump host omits its provider', async () => {
  const ctx = context(await loadTestModel('sky-gate'));
  const ship = new Group();
  ship.position.y = 12000;
  const { action } = createJump(ctx, ship);
  const camera = new PerspectiveCamera();
  action.trigger(false);
  action.pilot!.control(run);
  for (let i = 0; i < 44; i++) action.step(0.05, new Vector3(), { x: 0, z: 0 }, camera);
  expect(action.status().phase).toBe('flight');
  expect(action.pilot!.button!('light', true)).toBe(false);
  expect(action.status().smoke).toBeUndefined();
  expect(action.world.getObjectByName('Skydiver · signal smoke')).toBeUndefined();
  action.releaseView();
});

it('switches helmet and chase views and leaves the moving carrier with two ankle plumes', async () => {
  const ctx = context(await loadTestModel('sky-gate'));
  const ship = new Group();
  ship.position.y = 12000;
  const { action } = createJump(ctx, ship, jumpSmoke);
  const camera = new PerspectiveCamera(50, 16 / 9);
  const carrier = new Vector3(0, 0, -1200 / 3.6);
  function step(dt: number) {
    ship.position.addScaledVector(carrier, dt);
    return action.step(dt, carrier, { x: 4, z: -8 }, camera);
  }
  action.trigger(false);
  const pilot = action.pilot!;
  const button = pilot.button!;
  step(0);
  expect(button('light', true)).toBe(false);
  expect(button('perspective', true)).toBe(true);
  button('perspective', false);
  expect(step(0)).toBe(true);
  expect(action.status()).toMatchObject({ phase: 'deck', perspective: 'first', canJump: false });
  expect(camera.position.distanceTo(pilot.position)).toBeLessThan(1);
  const before = pilot.position.clone();
  action.orbit(190, 0);
  pilot.control(forward);
  step(0.48);
  const motion = pilot.position.clone().sub(before).addScaledVector(carrier, -0.48);
  expect(motion.dot(camera.getWorldDirection(new Vector3()).normalize())).toBeGreaterThan(0.55);
  expect(pilot.locomotion).toBe('walk');
  action.orbit(-190, 0);
  button('perspective', true);
  pilot.control(run);
  step(1.05);
  expect(action.status()).toMatchObject({ phase: 'flight', smoke: false, perspective: 'third' });
  expect(action.status().elapsedSeconds).toBeLessThan(0.25);
  expect(pilot.velocity.z).toBeLessThan(-320);
  expect(pilot.locomotion).toBeUndefined();
  expect(button('light', true)).toBe(true);
  button('light', false);
  step(0.01);
  const mesh = action.world.getObjectByName('Skydiver · signal smoke');
  if (!(mesh instanceof InstancedMesh)) throw new Error('Missing smoke');
  expect(mesh.count).toBe(2);
  const frozen = action.status().elapsedSeconds;
  const away = camera.clone().rotateY(Math.PI);
  pilot.photoLens!(away);
  expect(mesh.visible).toBe(false);
  pilot.photoLens!(camera);
  expect(action.status().elapsedSeconds).toBe(frozen);
  expect(mesh).toMatchObject({ count: 2, visible: true });
  const matrix = new Matrix4();
  const boots = ctx.model.getNode('Boots');
  if (!(boots instanceof SkinnedMesh)) throw new Error('Missing skinned boots');
  const vertices = (boots.geometry as BufferGeometry).getAttribute('position');
  action.world.updateMatrixWorld(true);
  const vertex = new Vector3();
  for (const [i, label] of ['AnkleL', 'AnkleR'].entries()) {
    mesh.getMatrixAt(i, matrix);
    const source = new Vector3().setFromMatrixPosition(matrix);
    expect(ctx.model.getNode(label)!.getWorldPosition(vertex).distanceTo(source)).toBeLessThan(
      0.14,
    );
    let nearest = Infinity;
    for (let k = 0; k < vertices.count; k++) {
      boots.getVertexPosition(k, vertex).applyMatrix4(boots.matrixWorld);
      nearest = Math.min(nearest, source.distanceTo(vertex));
    }
    expect(nearest).toBeLessThan(0.005);
  }
  expect(action.trigger(false)).toBe(true);
  step(0.42);
  expect(action.status()).toMatchObject({ phase: 'opening', smoke: true });
  expect(mesh.count).toBeGreaterThan(20);
  step(2.3);
  expect(action.status()).toMatchObject({ phase: 'canopy', smoke: true });
  expect(button('light', true)).toBe(true);
  step(0.1);
  expect(action.status().smoke).toBe(false);
  expect(mesh.visible).toBe(true);
  step(6);
  expect(mesh.visible).toBe(false);
  button('light', true);
  step(0.1);
  expect(mesh.visible).toBe(true);
  action.releaseView();
  expect(mesh.visible).toBe(false);
  expect(action.status().smoke).toBeUndefined();
});

it('inherits the moving gallery velocity when a long carrier levels out during a turn', async () => {
  const ship = new Group();
  ship.position.y = 12000;
  const { action } = createJump(context(await loadTestModel('sky-gate')), ship);
  const carrier = new Vector3(0, 0, -1200 / 3.6);
  const camera = new PerspectiveCamera();
  const wind = { x: 0, z: 0 };
  action.trigger(false);
  const pilot = action.pilot!;
  pilot.control(forward);
  action.step(3.2, carrier, wind, camera);
  expect(action.status().canJump).toBe(true);
  const deck = ship.children[0]!;
  const frame = 1 / 60;
  function advance(rate = 1) {
    ship.position.addScaledVector(carrier, frame);
    ship.rotation.y -= 0.0125 * frame * rate;
    ship.rotation.z += 0.008 * frame * rate;
    action.step(frame, carrier, wind, camera);
  }
  advance();
  advance();
  const lip = deck.worldToLocal(pilot.position.clone());
  action.trigger(false);
  advance();
  const delta = deck.worldToLocal(pilot.position.clone()).sub(lip);
  expect(delta.z).toBeLessThan(-0.07);
  expect(Math.abs(delta.x)).toBeLessThan(0.01);
  expect(delta.y).toBeCloseTo(0.034, 2);
  for (let i = 1; i <= 22; i++) advance(1 - i / 22);
  const clear = deck.worldToLocal(pilot.position.clone());
  expect(clear.y).toBeGreaterThan(0.6);
  expect(clear.z).toBeLessThan(-13.2);
  expect(Math.abs(clear.x)).toBeLessThan(1.9);
  const before = pilot.position.clone();
  ship.rotation.y += 2;
  ship.position.x += 15000;
  advance(0);
  expect(pilot.position.distanceTo(before)).toBeLessThan(6);
});

it('lets the player look above the deck while still inside the jump prompt', async () => {
  const ctx = context(await loadTestModel('sky-gate'));
  const ship = new Group();
  ship.position.y = 12000;
  const { action } = createJump(ctx, ship, jumpSmoke);
  const lens = new PerspectiveCamera(50, 1440 / 700);
  const step = () => action.step(1 / 60, new Vector3(), { x: 0, z: 0 }, lens);
  action.trigger(false);
  const pilot = action.pilot!;
  pilot.control(forward);
  for (let i = 0; i < 200; i++) step();
  expect(action.status().canJump).toBe(true);
  action.orbit(0, -270);
  for (let i = 0; i < 45; i++) step();
  expect(lens.getWorldDirection(new Vector3()).y).toBeGreaterThan(0.3);
  expect(action.status().canJump).toBe(true);
  action.releaseView();
});

it('keeps the chase camera outside the pack when turning at the doors and tapered rails', () => {
  const ctx = context();
  const platform = createDeck(ctx, 0);
  platform.position.y = 11334;
  const lens = createJumpCamera(ctx.sampleElevation);
  const camera = new PerspectiveCamera(50, 1440 / 700);
  for (const [x, z] of [
    [-2.09, -2.64],
    [-2.09, -10.52],
    [2.09, -10.52],
    [-1.29, -11.52],
  ] as const) {
    const pelvis = new Vector3(x, 11334.96, z);
    const previous = new Vector3();
    let peak = 0;
    for (let i = 0; i < 72; i++) {
      lens.frame(
        camera,
        {
          x,
          y: pelvis.y,
          z,
          vx: 0,
          vy: 0,
          vz: -1200 / 3.6,
          yaw: (i * Math.PI) / 36,
          bank: 0,
          phase: 'deck',
          time: -1,
          dt: 1 / 60,
          turn: 0,
          pitch: 0,
          brake: 0,
          deployment: 0,
          wingsuit: true,
        },
        platform,
      );
      const eye = camera.position;
      expect(eye.distanceTo(pelvis)).toBeGreaterThan(1.8);
      expect(eye.z).toBeLessThan(-2.3);
      if (i) peak = Math.max(peak, eye.distanceTo(previous));
      previous.copy(eye);
    }
    expect(peak).toBeLessThan(0.45);
  }
});

function smokeRig() {
  const world = new Group(),
    body = new Group(),
    camera = new PerspectiveCamera();
  camera.position.z = 20;
  const smoke = jumpSmoke(context(), world);
  const calm = { x: 0, z: 0 };
  expect(world.children.length).toBe(0);
  smoke.toggle();
  const mesh = world.children[0];
  if (!(mesh instanceof InstancedMesh)) throw new Error('Missing smoke');
  const matrix = new Matrix4();
  const point = (i: number) => {
    mesh.getMatrixAt(i, matrix);
    return new Vector3().setFromMatrixPosition(matrix);
  };
  smoke.step(0, body, calm, camera);
  return { body, camera, smoke, calm, mesh, matrix, point };
}

it('preserves both fresh streams at chase distance and reprojects the frozen wake for side shots', () => {
  const { body, camera, smoke, calm, mesh, point } = smokeRig();
  expect(mesh.material).toMatchObject({
    blending: CustomBlending,
    blendSrcAlpha: ZeroFactor,
    blendDstAlpha: OneMinusSrcAlphaFactor,
    depthWrite: false,
  });
  for (let i = 0; i < 42; i++) {
    body.position.z -= 0.6;
    camera.position.z = body.position.z + 3.75;
    smoke.step(1 / 60, body, calm, camera);
  }
  const count = mesh.count;
  const density = (mesh.geometry as BufferGeometry).getAttribute('density');
  const colours = new Set<string>();
  const tint = new Color();
  for (let i = 0; i < count; i++) {
    const depth = camera.position.z - point(i).z;
    if (depth < 1.4 || depth > 2 || density.getX(i) < 0.1) continue;
    mesh.getColorAt(i, tint);
    colours.add(tint.r > tint.b ? 'red' : 'blue');
  }
  expect(colours.size).toBe(2);
  const side = camera.clone();
  side.position.set(6, 0, body.position.z);
  side.lookAt(body.position);
  smoke.frame(side, body);
  expect(mesh.count).toBeGreaterThan(count);
  smoke.frame(camera, body);
  expect(mesh.count).toBe(count);
});

it('carries fresh smoke with the boots, then lets wind move the released cloud', () => {
  function release(x: number, z: number) {
    const { body, camera, smoke, calm, mesh, point } = smokeRig();
    body.position.x = 10;
    smoke.step(0.1, body, calm, camera);
    const oldest = point(0);
    expect(oldest.x).toBeGreaterThan(4);
    expect(oldest.x).toBeLessThan(8);
    smoke.toggle();
    smoke.step(0.5, body, { x, z }, camera);
    return point(mesh.count - 1);
  }
  const calm = release(0, 0);
  const drift = release(10, -5).sub(calm);
  expect(drift.x).toBeCloseTo(5);
  expect(drift.z).toBeCloseTo(-2.5);
});

it.each([1 / 60, 0.1, 0.3])('keeps high-speed dye soft and connected at %f s per frame', (dt) => {
  const { body, camera, smoke, calm, mesh, matrix, point } = smokeRig();
  for (let frame = 0; frame < Math.round(0.3 / dt); frame++) {
    body.position.x += (2000 / 3.6) * dt;
    camera.position.x = body.position.x;
    smoke.step(dt, body, calm, camera);
  }
  const tint = new Color();
  const density = (mesh.geometry as BufferGeometry).getAttribute('density');
  const wisps: { center: Vector3; width: number }[] = [];
  for (let i = 0; i < mesh.count; i++) {
    const center = point(i);
    mesh.getColorAt(i, tint);
    if (center.x < body.position.x - 6 || tint.b < tint.r) continue;
    expect(Math.max(...tint.toArray())).toBeLessThan(0.6);
    expect(density.getX(i)).toBeLessThan(0.6);
    const width = new Vector3().setFromMatrixScale(matrix).y;
    wisps.push({ center, width });
  }
  for (let i = 1; i < wisps.length; i++) {
    const previous = wisps[i - 1]!;
    const { center, width } = wisps[i]!;
    expect(center.distanceTo(previous.center)).toBeLessThan(0.4 * (width + previous.width));
  }
  const heights = wisps.map(({ center }) => center.y);
  expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.04);
  expect(wisps.at(-1)!.center.x).toBeCloseTo(body.position.x + 0.16);
  expect(wisps.at(-1)!.width).toBeLessThan(0.16);
});

it('connects the live feet at high speed, follows the turn, and never joins separate passes', () => {
  const { body, camera, smoke, calm, mesh, matrix, point } = smokeRig();
  body.position.x = 4.8;
  smoke.step(1 / 60, body, calm, camera);
  expect(point(mesh.count - 1).x).toBeCloseTo(4.96);
  expect(new Vector3().setFromMatrixScale(matrix).x).toBeLessThan(0.75);
  camera.position.z = 0.13;
  smoke.step(0, body, calm, camera);
  expect(mesh.visible).toBe(false);
  camera.position.z = 20;
  smoke.step(0, body, calm, camera);
  expect(mesh.visible).toBe(true);
  for (let i = 1; i <= 480; i++) {
    body.position.set(4.8 + 70 * Math.sin(i / 70), 0, -70 * (1 - Math.cos(i / 70)));
    smoke.step(1 / 60, body, calm, camera);
  }
  expect(mesh.count).toBeLessThanOrEqual(1536);
  expect(mesh.count).toBeGreaterThan(350);
  const tail = point(0),
    bend = point(Math.floor(mesh.count / 2)),
    tip = point(mesh.count - 1);
  expect(tip.clone().sub(tail).cross(bend.sub(tail)).length()).toBeGreaterThan(1000);
  const shift = (x: number, z: number) => ({ x: x + 1800, z: z - 2600 });
  smoke.rebase(shift);
  body.position.add(new Vector3(1800, 0, -2600));
  camera.position.add(new Vector3(1800, 0, -2600));
  smoke.step(0, body, calm, camera);
  expect(point(0).x).toBeCloseTo(tail.x + 1800);
  expect(point(mesh.count - 1).z).toBeCloseTo(tip.z - 2600);
  smoke.toggle();
  smoke.step(0.5, body, { x: 10, z: 0 }, camera);
  smoke.toggle();
  body.position.x += 600;
  smoke.step(0.01, body, calm, camera);
  expect(point(mesh.count - 1).x).toBeCloseTo(body.position.x + 0.16);
  expect(new Vector3().setFromMatrixScale(matrix).x).toBeLessThan(0.5);
  smoke.reset();
  expect(mesh.count).toBe(0);
  expect(mesh.visible).toBe(false);
  smoke.toggle();
  smoke.step(0, body, calm, camera);
  body.position.x += (2 * 2000) / 3.6;
  smoke.step(2, body, calm, camera);
  expect(mesh.count).toBeLessThanOrEqual(1536);
  expect(point(mesh.count - 1).x).toBeCloseTo(body.position.x + 0.16);
  expect(new Vector3().setFromMatrixScale(matrix).x).toBeLessThan(0.8);
});
