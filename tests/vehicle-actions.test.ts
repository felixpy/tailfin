import { DisposableBag } from '@engine/core/disposable';
import { Group, PerspectiveCamera, Vector3 } from 'three/webgpu';
import { describe, expect, it, vi } from 'vitest';
import { createActionView } from '@/app/action-view';
import { DEFAULT_FLIGHT_SETTINGS } from '@/config/constants';
import { createQuarters } from '@/plugins/builtin/selene/quarters';
import { createPark } from '@/plugins/builtin/skypark/activities';
import { layout as corona } from '@/plugins/builtin/skypark/corona-layout';
import { createJump } from '@/plugins/builtin/skypark/jump';
import { layout as nadir } from '@/plugins/builtin/skypark/nadir-layout';
import { layout as gate } from '@/plugins/builtin/skypark/sky-gate-layout';
import type { Model, VehicleAction, VehicleContext } from '@/plugins/sdk';

vi.mock('@/plugins/builtin/selene/room', () => ({
  createRoom: () => ({ root: new Group(), animate() {} }),
}));
vi.mock('@/plugins/builtin/selene/furniture', () => ({
  createFurniture: () => ({ root: new Group(), animate() {} }),
}));
vi.mock(import('@/plugins/builtin/skypark/deck'), async (original) => ({
  ...(await original()),
  createDeck: () => new Group(),
}));
vi.mock('@/plugins/builtin/skypark/poses', () => ({
  createJumper: () => ({ root: new Group(), animate() {} }),
}));
vi.mock('@/plugins/builtin/skypark/canopy', () => ({
  createCanopy: () => ({ root: new Group(), animate() {} }),
}));

function context(): VehicleContext {
  return {
    id: 'selene',
    model: {
      scene: new Group(),
      animations: [],
      gltf: {} as Model['gltf'],
      getNode: () => undefined,
      byName: new Map(),
    },
    bag: new DisposableBag(),
    sampleElevation: () => 60,
    lighting: { sunElevation: 14, sunAzimuth: 95 },
    reduceFlashes: () => false,
  };
}

const wind = { x: 0, z: 0 };
function command(
  action: VehicleAction,
  rollAxis = 0,
  pitchAxis = 0,
  rudderAxis = 0,
  sprint = false,
) {
  action.pilot!.control({ rollAxis, pitchAxis, rudderAxis, sprint, throttleAxis: 0, level: false });
}

function cabin() {
  const ship = new Group();
  ship.position.set(8220, 380000, -16900);
  ship.rotation.set(-0.11, 0.59, 0.1, 'YXZ');
  const action = createQuarters(context(), ship);
  const speed = new Vector3(-4000, 0, -6500);
  const camera = new PerspectiveCamera(50, 16 / 9);
  const step = (dt = 1 / 60) => action.step(dt, speed, wind, camera);
  const local = () => action.world.worldToLocal(camera.position.clone());
  const foot = () => {
    const state = action.status();
    if (!(
      'x' in state &&
      typeof state.x === 'number' &&
      'z' in state &&
      typeof state.z === 'number'
    ))
      throw new Error('Missing cabin position');
    return new Vector3(state.x, 0, state.z);
  };
  return { ship, action, speed, camera, step, local, foot };
}

describe('Selene quarters', () => {
  it('separates the metre-scale eye from the moving geographic observer and restores the ship', () => {
    const { ship, action, speed, step, local } = cabin();
    expect(action.pilot).toBeUndefined();
    expect(action.trigger(false)).toBe(true);
    expect(step()).toBe(true);
    expect(ship.visible).toBe(false);
    expect(action.world.visible).toBe(true);
    expect(action.status().perspective).toBe('third');
    expect(local().y).toBeGreaterThan(1.56);
    expect(action.pilot!.button?.('perspective', true)).toBe(true);
    expect(step()).toBe(true);
    expect(action.status().perspective).toBe('first');
    const eye = local();
    expect(eye.y).toBeCloseTo(1.56);
    expect(eye.z).toBeCloseTo(1.56);
    ship.position.set(-11700, 650000, 8020);
    expect(step()).toBe(false);
    expect(local().distanceTo(eye)).toBeLessThan(1e-6);
    expect(action.pilot!.position).toEqual(ship.position);
    expect(action.pilot!.velocity).toEqual(speed);
    expect(action.trigger(false)).toBe(false);
    expect(action.following).toBe(true);
    action.releaseView();
    expect(step()).toBe(true);
    expect(ship.visible).toBe(true);
    expect(action.pilot).toBeUndefined();
    expect(action.world.visible).toBe(false);
    expect(action.status()).toMatchObject({ following: false, elapsedSeconds: 0 });
  });

  it('respects the window, berth and workshop bounds and clears motion on re-entry', () => {
    const { action, step, local, camera } = cabin();
    action.trigger(true);
    action.pilot!.button?.('perspective', true);
    step();
    command(action, 1, 1);
    for (let i = 0; i < 480; i++) step();
    expect(local().x).toBeCloseTo(1.9);
    expect(local().z).toBeCloseTo(-2.94);
    const saved = local();
    command(action, -1, -1);
    step(0);
    expect(local().distanceTo(saved)).toBeLessThan(1e-6);
    for (let i = 0; i < 480; i++) step();
    expect(local().x).toBeCloseTo(-1.9);
    expect(local().z).toBeCloseTo(2.1);
    action.orbit(100, -3000);
    action.zoom(-1e4);
    step();
    expect(camera.fov).toBeCloseTo(26);
    action.reset();
    action.trigger(false);
    step();
    expect(camera.fov).toBeCloseTo(65);
    expect(action.status().perspective).toBe('third');
    action.pilot!.button?.('perspective', true);
    step();
    expect(local().x).toBeCloseTo(0);
    expect(local().z).toBeCloseTo(1.56);
    expect(camera.quaternion.angleTo(action.world.quaternion)).toBeLessThan(1e-6);
  });

  it('walks in the direction of gaze at any frame rate and runs without diagonal speed gain', () => {
    const travel = (hz: number, sprint: boolean, diagonal = false) => {
      const { action, step, local, foot } = cabin();
      action.trigger(true);
      expect(action.pilot?.locomotion).toBe('walk');
      action.orbit(Math.PI / (2 * 65 * 0.000047), 0);
      step(0);
      const start = foot();
      command(action, diagonal ? -1 : 0, 1, 0, sprint);
      for (let i = 0; i < hz / 2; i++) step(1 / hz);
      const delta = foot().sub(start);
      expect(delta.x / delta.length()).toBeCloseTo(diagonal ? Math.SQRT1_2 : 1, 7);
      command(action);
      const released = local();
      step(0.5);
      expect(local().distanceTo(released)).toBeLessThan(0.1);
      return delta.length();
    };
    const run = travel(24, true);
    expect(travel(120, true, true)).toBeCloseTo(run, 6);
    expect(run).toBeGreaterThan(1.7 * travel(60, false));
  });

  const caseStop = 2.378 - 0.748 / 2 - 0.238;
  it('slides past the workshop stool and backs away from the case on the first input frame', () => {
    const { action, step, local, foot } = cabin();
    action.trigger(true);
    command(action, 1);
    step(2);
    expect(local().x).toBeCloseTo(caseStop);
    command(action, -1);
    step();
    expect(local().x).toBeLessThan(caseStop);
    command(action, 0.25, 1, 0, true);
    let clearance = Infinity;
    for (let i = 0; i < 120; i++) {
      step();
      const { x, z } = foot();
      clearance = Math.min(clearance, Math.hypot(x - 2.258, z + 1.456));
    }
    expect(clearance).toBeCloseTo(0.48, 3);
    expect(local().z).toBeCloseTo(-2.94);
  });

  it('bobs on actual steps, freezes on pause and resets on a camera cut', () => {
    const { action, step, local, foot } = cabin();
    expect(action.sound.sheltered).toBe(false);
    action.trigger(true);
    expect(action.sound.sheltered).toBe(true);
    action.pilot!.button?.('perspective', true);
    command(action, 1);
    step(2);
    command(action, 0, -1);
    for (let i = 0; i < 60; i++) step();
    expect(local().distanceTo(new Vector3(caseStop, 1.56, 2.1))).toBeLessThan(1e-8);
    action.selectView!(1);
    command(action, 0, 1);
    let lift = 0,
      sway = 0;
    for (let i = 0; i < 45; i++) {
      step();
      const eye = local();
      lift = Math.max(lift, Math.abs(eye.y - 1.56));
      sway = Math.max(sway, Math.abs(eye.x - foot().x));
    }
    expect(lift).toBeGreaterThan(0.005);
    expect(lift).toBeLessThanOrEqual(0.0161);
    expect(sway).toBeGreaterThan(0.002);
    expect(sway).toBeLessThanOrEqual(0.0081);
    const paused = local();
    step(0);
    expect(local()).toEqual(paused);
    action.selectView!(2);
    step(0);
    expect(local().distanceTo(new Vector3(0, 1.56, -2.55))).toBeLessThan(1e-8);
    action.releaseView();
    expect(action.sound.sheltered).toBe(false);
  });

  it('keeps manual camera input in the room and releases the camera once on a shot change', () => {
    const { action, step, camera } = cabin();
    let ownship = false;
    const onCut = vi.fn<() => void>();
    const view = createActionView(
      { ...DEFAULT_FLIGHT_SETTINGS, aircraft: 'selene', autopilot: false, actionCamera: false },
      { action },
      () => ownship,
      () => false,
      onCut,
    );
    expect(view.triggerAircraftAction()).toBe(false);
    ownship = true;
    expect(view.inputs.onAircraftAction()).toBe(true);
    step();
    const previous = camera.quaternion.clone();
    expect(view.inputs.onActionDrag(110, 30)).toBe(true);
    expect(view.inputs.onActionZoom(30)).toBe(true);
    step();
    expect(camera.quaternion.angleTo(previous)).toBeGreaterThan(0.1);
    expect(view.inputs.actionPilot()).toBeDefined();
    view.releaseView();
    view.releaseView();
    expect(onCut).toHaveBeenCalledOnce();
    expect(view.inputs.onActionDrag(110, 30)).toBe(false);
    expect(view.inputs.actionPilot()).toBeUndefined();
  });
});

it('selects the sheltered promenade bus only while the gallery is open', () => {
  const ctx = context();
  const park = createPark({ ...ctx, id: 'nadir', layout: nadir }, new Group());
  try {
    expect(park.sound()).toBeUndefined();
    expect(park.action.startExperience?.('promenade')).toBe(true);
    const gallery = park.sound();
    expect(gallery).toMatchObject({ kind: 'plugin', sheltered: true });
    park.action.releaseView();
    expect(park.sound()).toBeUndefined();
    park.action.startExperience?.('promenade');
    expect(park.sound()).toBe(gallery);
  } finally {
    ctx.bag.dispose();
  }
});

describe.each([
  ['sky-gate', gate],
  ['nadir', nadir],
  ['corona', corona],
] as const)('%s jump deck', (id, layout) => {
  it('keeps exit and suit choices independent of walking input and runs up on command', () => {
    const ship = new Group();
    ship.position.y = 6000;
    const { action } = createJump({ ...context(), id, layout }, ship);
    expect(action.choose!('roll', 1)).toBe(false);
    expect(action.status().prompt?.choices).toBeUndefined();
    action.trigger(false);
    const deck = action.status().prompt!;
    expect(deck.label.en).toBe('Run and jump');
    expect(deck.detail?.en).toContain('Shift sprint');
    expect(deck.detail?.en).not.toContain('F jump');
    expect(deck.gamepadDetail?.en).toContain('L3');
    expect(action.pilot!.locomotion).toBe('walk');
    expect(deck.choices).toMatchObject([
      {
        axis: 'roll',
        options: layout.exits.map(({ label, zh }) => ({ en: label, 'zh-CN': zh })),
        selected: 0,
      },
      { axis: 'pitch', options: [{ en: 'Wingsuit' }, { en: 'Skydive' }], selected: 0 },
    ]);
    const selections = () => action.status().prompt?.choices?.map((choice) => choice.selected);
    expect(action.choose!('roll', 1)).toBe(true);
    expect(selections()).toEqual([1, 0]);
    expect(action.choose!('pitch', 1)).toBe(true);
    expect(selections()).toEqual([1, 1]);
    command(action, -1, 1);
    expect(selections()).toEqual([1, 1]);
    command(action, 1, -1);
    expect(selections()).toEqual([1, 1]);
    action.trigger(false);
    expect(action.choose!('pitch', 0)).toBe(false);
    expect(action.choose!('roll', 0)).toBe(false);
    expect(action.status()).toMatchObject({ phase: 'deck', busy: true, canJump: false });
    expect(action.trigger(false)).toBe(false);
    action.step(1.2, new Vector3(), wind, new PerspectiveCamera());
    expect(action.pilot!.locomotion).toBeUndefined();
    expect(selections()).toBeUndefined();
    expect(action.status()).toMatchObject({
      exit: 1,
      wingsuit: false,
      canDeploy: true,
      prompt: { label: { en: 'Open canopy' }, detail: { en: 'Skydive' } },
    });
  });

  it('transforms both exits into world space and hands off from carrier motion to freefall', () => {
    const ship = new Group();
    ship.position.set(-830, 6000, 410);
    ship.rotation.set(0.02, -1.3, 0.11, 'YXZ');
    const { action } = createJump({ ...context(), id, layout }, ship);
    const camera = new PerspectiveCamera(52, 16 / 9);
    const speed = new Vector3(68, 1, -42);
    const step = () => action.step(1 / 60, speed, wind, camera);
    expect(action.trigger(false)).toBe(true);
    for (const i of [0, 1] as const) {
      action.choose!('roll', i);
      action.choose!('pitch', i);
      step();
      const exit = layout.exits[i];
      const point = new Vector3(0, 0.96, -6.94).applyAxisAngle(new Vector3(0, 1, 0), exit.yawRad);
      point.add(new Vector3(...exit.origin));
      expect(action.pilot!.position.distanceTo(ship.localToWorld(point))).toBeLessThan(1e-6);
      expect(action.pilot!.velocity).toEqual(speed);
      expect(action.status()).toMatchObject({ phase: 'deck', exit: i, wingsuit: !i });
      expect(ship.children.map((x) => x.visible)).toEqual([i === 0, i === 1]);
    }
    command(action, 0, 1);
    for (let i = 0; i < 190; i++) step();
    expect(action.status()).toMatchObject({ phase: 'deck', canJump: true });
    action.trigger(false);
    step();
    expect(action.status()).toMatchObject({ phase: 'flight', wingsuit: false });
    const last = action.pilot!.position.clone();
    ship.position.x += 5000;
    step();
    expect(action.pilot!.position.distanceTo(last)).toBeLessThan(2);
    expect(ship.children.every((x) => !x.visible)).toBe(true);
    expect(action.trigger(false)).toBe(true);
    expect(action.status()).toMatchObject({ phase: 'opening', busy: true, canDeploy: false });
    expect(action.trigger(false)).toBe(false);
    for (let i = 0; i < 180; i++) step();
    expect(action.status()).toMatchObject({
      phase: 'canopy',
      busy: true,
      canDeploy: false,
      prompt: { label: { en: 'Under canopy', 'zh-CN': '伞降中' } },
    });
    expect(action.status().prompt!.altitudeM).toBeCloseTo(action.pilot!.position.y - 60.96);
    expect(action.status().prompt!.speedMps).toBeCloseTo(action.pilot!.velocity.length());
    expect(action.trigger(false)).toBe(false);
    expect(action.status().result).toBeUndefined();
    action.step(3000, speed, wind, camera);
    const status = action.status();
    expect(status).toMatchObject({
      phase: 'complete',
      busy: false,
      canDeploy: false,
      following: true,
      prompt: { label: { en: 'Return to aircraft' } },
      result: { exit: 1, automatic: false, wingsuit: false, durationS: status.elapsedSeconds },
    });
    expect(status.result!.deploymentM).toBeGreaterThan(1000);
    const final = action.pilot!.position.clone();
    expect(final.y).toBeCloseTo(260.96, 6);
    ship.position.y += 1000;
    command(action, 1, -1);
    step();
    expect(action.pilot!.position).toEqual(final);
    expect(action.status().result).toBe(status.result);
    expect(action.status()).toEqual(status);
    expect(action.trigger(false)).toBe(true);
    expect(action.status().result).toBeUndefined();
    expect(action.pilot).toBeUndefined();
    expect(action.following).toBe(false);
    action.reset();
    expect(action.status()).toMatchObject({ phase: 'cruise', exit: 0, wingsuit: true });
  });

  it('automatically opens and clears the result on an external camera change', () => {
    const ship = new Group();
    ship.position.y = 1200 - layout.exits[0].origin[1];
    const { action } = createJump({ ...context(), id, layout }, ship);
    const step = (dt: number) => action.step(dt, new Vector3(), wind, new PerspectiveCamera());
    action.trigger(false);
    step(0);
    action.trigger(false);
    step(1.2);
    expect(action.status()).toMatchObject({ phase: 'flight', busy: false });
    step(600);
    expect(action.status()).toMatchObject({
      phase: 'complete',
      result: { exit: 0, wingsuit: true, automatic: true, deploymentM: 1000 },
    });
    action.releaseView();
    expect(action.status().result).toBeUndefined();
    action.trigger(false);
    expect(action.status().result).toBeUndefined();
    expect(action.status()).toMatchObject({ phase: 'deck' });
  });
});
