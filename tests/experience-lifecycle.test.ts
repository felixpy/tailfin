import { Group, PerspectiveCamera, Vector3 } from 'three/webgpu';
import { afterAll, beforeAll, expect, it, onTestFinished, vi } from 'vitest';
import { DisposableBag } from '@engine/core/disposable';
import { createPark } from '@/plugins/builtin/skypark/activities';
import { layout as nadir } from '@/plugins/builtin/skypark/nadir-layout';
import { layout } from '@/plugins/builtin/skypark/sky-gate-layout';
import type { Model, VehicleAction } from '@/plugins/sdk';
import { buttonOf } from '@/plugins/sdk/rhythm';
import { duration } from '@/plugins/sdk/orbital/elevator-ride';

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
vi.mock('@/plugins/builtin/skypark/bungee-rider', () => ({
  bungeeRider: () => ({ root: new Group(), pose() {} }),
}));
vi.mock('@/plugins/builtin/skypark/bungee-platform', () => ({
  bungeePlatform: () => ({ platform: new Group(), update() {} }),
}));
vi.mock('@/plugins/builtin/skypark/promenade-rooms', () => ({
  createPromenadeRooms: () => new Group(),
}));
vi.mock('@/plugins/builtin/skypark/suite-furnishings', () => ({
  furnishings: () => new Group(),
}));
vi.mock('@/plugins/sdk/deck/gallery', () => ({
  gallery: () => () => {},
}));
vi.mock('@/plugins/sdk/pool/shell', () => ({
  createShell: () => new Group(),
  prepareShellLighting() {},
}));
vi.mock('@/plugins/sdk/pool/furniture', () => ({
  createFurniture: () => new Group(),
}));

beforeAll(() => vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) }));
afterAll(() => {
  vi.unstubAllGlobals();
});

function drive(action: VehicleAction) {
  const camera = new PerspectiveCamera(60, 16 / 9);
  const speed = new Vector3(0, 0, -100);
  const step = (dt: number) => action.step(dt, speed, { x: 0, z: 0 }, camera);
  const start = (id: string) => expect(action.startExperience!(id)).toBe(true);
  const use = () => expect(action.trigger(false)).toBe(true);
  return { action, start, step, use, status: action.status };
}

function park(id: 'sky-gate' | 'nadir' = 'sky-gate') {
  const ship = new Group();
  ship.position.y = 4000;
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  const { action } = createPark(
    {
      id,
      layout: id === 'nadir' ? nadir : layout,
      bag,
      model: {
        scene: new Group(),
        animations: [],
        gltf: {} as Model['gltf'],
        byName: new Map(),
        getNode: () => undefined,
      },
      lighting: { sunElevation: 30, sunAzimuth: 55 },
      reduceFlashes: () => false,
      sampleElevation: () => 0,
    },
    ship,
  );
  return { ...drive(action), bag };
}

it('selects the actual suit on a shared deck and banks the descent once, even after review', () => {
  const { action, start, status, use, step } = park();
  start('wingsuit');
  const pilot = action.pilot!;
  expect(action.choose!('pitch', 1)).toBe(true);
  expect(action.pilot).toBe(pilot);
  expect(status()).toMatchObject({
    activeExperience: 'skydive',
    challenge: { activity: 'skydive', started: false },
  });
  expect(status().lastRun).toBeUndefined();
  use();
  step(1.4);
  expect(pilot.locomotion).toBeUndefined();
  expect(status().challenge?.started).toBe(true);
  expect(status().challenge?.seconds).toBeCloseTo(status().elapsedSeconds);
  use();
  const opening = status().challenge;
  expect(opening?.moves.manual?.count).toBe(1);
  expect(action.selectView!(2)).toBe(true);
  pilot.button!('perspective', true);
  step(0);
  expect(status().challenge).toBe(opening);
  step(1500);
  const { lastRun, result } = status();
  expect(lastRun?.seconds).toBeCloseTo(result!.durationS);
  expect(lastRun).toMatchObject({
    activity: 'skydive',
    end: 'complete',
    distanceM: result!.distanceM,
  });
  expect(action.startExperience!('bungee')).toBe(false);
  step(2);
  expect(status().lastRun).toBe(lastRun);
  use();
  expect(status().challenge).toBeUndefined();
  expect(status().lastRun).toBe(lastRun);
  action.releaseView();
  expect(status().lastRun).toBe(lastRun);
});

it('ignores browsing, discards an explicit restart and preserves one early attempt on switching activities', () => {
  const { action, start, status, step, use } = park();
  start('wingsuit');
  step(2);
  action.releaseView();
  expect(status().lastRun).toBeUndefined();
  start('wingsuit');
  use();
  step(4);
  const old = action.pilot!;
  expect(status().challenge?.started).toBe(true);
  start('wingsuit');
  expect(old.button!('perspective', true)).toBe(false);
  expect(status().challenge?.started).toBe(false);
  expect(status().lastRun).toBeUndefined();
  use();
  step(3);
  const first = status().challenge!;
  expect(action.startExperience!('unknown')).toBe(false);
  expect(status().challenge).toBe(first);
  start('skydive');
  const { lastRun } = status();
  expect(lastRun).toMatchObject({ activity: 'wingsuit', end: 'early', seconds: first.seconds });
  expect(status().challenge).toMatchObject({ activity: 'skydive', started: false, seconds: 0 });
  action.releaseView();
  expect(status().lastRun).toBe(lastRun);
  action.reset();
  expect(status().lastRun).toBeUndefined();
});

it('banks a return to the deck separately from a controlled stop, then starts fresh on takeoff', () => {
  const { action, start, step, status, use } = park();
  start('bungee');
  use();
  step(2.53);
  use();
  const first = status().lastRun;
  expect(first).toMatchObject({ activity: 'bungee', end: 'early' });
  expect(first?.moves.landing).toBeUndefined();
  step(0.5);
  expect(status().lastRun).toBe(first);
  use();
  step(2.53);
  expect(status().challenge?.finished).toBe(false);
  expect(action.pilot!.button!('absorb', true)).toBe(true);
  expect(status().phase).toBe('settling');
  expect(status().challenge?.hint).toBeUndefined();
  step(11);
  const second = status().lastRun;
  expect(second).toMatchObject({ activity: 'bungee', end: 'complete' });
  expect(second).not.toBe(first);
  expect(status().phase).toBe('net');
  expect(second?.seconds).toBeCloseTo(status().elapsedSeconds);
  use();
  step(2);
  expect(status().lastRun).toBe(second);
  action.releaseView();
  expect(status().lastRun).toBe(second);
});

it('does not score a cancelled boarding or charge the time spent on the deck', () => {
  const { action, start, step, status, use } = park();
  start('swing');
  use();
  step(0.1);
  use();
  expect(status().lastRun).toBeUndefined();
  use();
  for (let i = 0; i < 8; ++i) step(1);
  expect(status().phase).toBe('swing');
  use();
  const banked = status().lastRun;
  expect(banked).toMatchObject({ activity: 'swing', end: 'early' });
  step(1);
  expect(status().lastRun).toBe(banked);
  use();
  for (let i = 0; i < 8; ++i) step(1);
  const score = status().challenge!;
  action.releaseView();
  expect(status().lastRun).toMatchObject({
    activity: 'swing',
    end: 'early',
    seconds: score.seconds,
  });
  expect(status().lastRun).not.toBe(banked);
  expect(score.seconds).toBeLessThan(8);
});

it('returns to the trapeze after acknowledging a missed catch and landing', () => {
  const { action, start, use, step, status } = park('nadir');
  start('swing');
  use();
  for (let i = 0; i < 1200 && status().activeExperience === 'swing'; i++) {
    step(1 / 30);
    const r = status().rhythm;
    if (!r?.phrase || r.phrase.trick === 'catchBar') continue;
    const n = r.phrase.notes[r.index]!;
    if (r.clock < n.at || (r.partial && r.clock - r.partial.at < 0.12)) continue;
    const key = buttonOf(n);
    const pilot = action.pilot!;
    if (key !== 'right') pilot.button!('trickLeft', n.kind !== 'release');
    if (key !== 'left') pilot.button!('technique', n.kind !== 'release');
    if (n.kind !== 'hold') {
      pilot.button!('trickLeft', false);
      pilot.button!('technique', false);
    }
  }
  expect(status()).toMatchObject({
    activeExperience: 'skydive',
    returnExperience: 'swing',
    lastRun: { activity: 'swing' },
  });
  use();
  step(1500);
  const landing = status().lastRun;
  expect(landing).toMatchObject({ activity: 'skydive', end: 'complete' });
  expect(status().returnExperience).toBe('swing');
  use();
  step(0);
  expect(status()).toMatchObject({ activeExperience: 'swing', phase: 'ready' });
  expect(status().lastRun).toBe(landing);
  expect(status().returnExperience).toBeUndefined();
  use();
  for (let i = 0; i < 34; i++) step(0.1);
  expect(status().phase).toBe('swing');
});

it('banks the elevator while docked, before transfer, and never counts the automatic room arrival', () => {
  const { action, start, use, step, status } = park();
  start('elevator');
  step(10);
  expect(status().challenge?.started).toBe(false);
  use();
  expect(status().challenge?.started).toBe(true);
  step(2);
  for (const view of [1, 2, 3]) {
    expect(action.selectView!(view)).toBe(true);
    step(0);
    step(1.5);
  }
  step(duration - 7);
  const { lastRun, transferReady } = status();
  expect(transferReady).toBe(false);
  expect(lastRun).toMatchObject({ activity: 'elevator', end: 'complete', mastered: true });
  step(0.5);
  expect(status().transferReady).toBe(true);
  expect(status().lastRun).toBe(lastRun);
  expect(action.startExperience!('quarters', 'elevator')).toBe(true);
  step(0.5);
  expect(status().challenge?.started).toBe(false);
  action.releaseView();
  expect(status().lastRun).toBe(lastRun);
});

it('credits a scope interaction before the next frame and hands the room run to the selected lift stop', () => {
  const { action, start, step, status, use } = park();
  start('quarters');
  expect(action.selectView!(2)).toBe(true);
  step(0);
  expect(status().challenge?.started).toBe(false);
  use();
  expect(status().challenge?.moves.scope?.count).toBe(1);
  const pilot = action.pilot!;
  expect(pilot.button!('back', true)).toBe(true);
  expect(status().challenge?.moves.scope?.count).toBe(1);
  expect(action.selectView!(1)).toBe(true);
  const walk = (rollAxis: number, pitchAxis: number, until: () => boolean) => {
    pilot.control({
      rollAxis,
      pitchAxis,
      rudderAxis: 0,
      throttleAxis: 0,
      sprint: true,
      level: false,
    });
    for (let i = 0; i < 100 && !until(); i++) step(0.05);
    expect(until()).toBe(true);
  };
  walk(0, -1, () => status().habitat!.z > 9.6);
  walk(1, 0, () => status().habitat!.x > 5.4);
  walk(0, -1, () => status().habitat!.place === 'lift');
  use();
  expect(action.chooseDestination!('wingsuit')).toBe(true);
  use();
  step(2);
  const room = status().lastRun;
  expect(room).toMatchObject({ activity: 'quarters', end: 'early', mastered: true });
  expect(status().challenge).toMatchObject({ activity: 'wingsuit', started: false });
  expect(pilot.button!('perspective', true)).toBe(false);
  action.releaseView();
  expect(status().lastRun).toBe(room);
});

it('drops an uncommitted trip when the vehicle is disposed instead of treating teardown as a player exit', () => {
  const { action, start, use, step, status, bag } = park();
  start('elevator');
  use();
  step(3);
  expect(status().challenge?.started).toBe(true);
  bag.dispose();
  expect(action.following).toBe(false);
  step(0);
  action.releaseView();
  expect(status().lastRun).toBeUndefined();
  expect(status().challenge).toBeUndefined();
});

it('preserves an overlook score when F closes the room immediately and resets its own state', () => {
  const { action, start, step, status, use } = park('nadir');
  start('promenade');
  for (const id of [2, 3, 4, 2]) {
    action.selectView!(id);
    step(0);
  }
  expect(status().challenge?.started).toBe(false);
  step(1.5);
  const visit = status().challenge!;
  expect(visit.moves.panorama?.count).toBe(1);
  expect(visit.distanceM).toBe(0);
  use();
  const last = status().lastRun;
  expect(last).toMatchObject({
    activity: 'promenade',
    end: 'early',
    score: visit.score,
    seconds: 1.5,
  });
  expect(status().following).toBe(false);
  expect(status().challenge).toBeUndefined();
  action.releaseView();
  expect(status().lastRun).toBe(last);
});

it('round trips through the lift without charging for riding or launching on a repeated command', () => {
  const { action, start, step, status, use } = park('nadir');
  start('wingsuit');
  const backToDoor = () => {
    const pilot = action.pilot!;
    pilot.control({
      rollAxis: 0,
      pitchAxis: -1,
      rudderAxis: 0,
      throttleAxis: 0,
      sprint: false,
      level: false,
    });
    for (let i = 0; i < 90 && !status().atReturnDoor; i++) step(0.05);
    expect(status()).toMatchObject({
      atReturnDoor: true,
      busy: false,
      prompt: { label: { en: 'Return to cabin deck' } },
    });
    expect(status().prompt?.choices).toBeUndefined();
    use();
    expect(action.trigger(false)).toBe(false);
    expect(action.selectView!(2)).toBe(false);
    expect(status()).toMatchObject({ busy: true, transitioning: true });
    step(0.14);
    const dim = pilot.blackout;
    expect(dim).toBeGreaterThan(0.32);
    expect(dim).toBeLessThan(0.72);
    step(0);
    expect(pilot.blackout).toBe(dim);
    expect(status().activeExperience).not.toBe('quarters');
    expect(step(0.16)).toBe(true);
    expect(pilot.button!('perspective', true)).toBe(false);
    expect(status()).toMatchObject({
      activeExperience: 'quarters',
      habitat: { place: 'lift' },
      transitioning: true,
    });
    expect(action.pilot!.blackout).toBe(1);
    expect(action.trigger(false)).toBe(false);
    for (let i = 0; i < 20; i++) step(0.05);
    expect(action.pilot!.blackout).toBe(0);
    expect(status().transitioning).toBeUndefined();
    expect(status().challenge?.started).toBe(false);
  };
  backToDoor();
  for (const id of ['skydive', 'swing', 'bungee', 'pool', 'promenade']) {
    use();
    expect(action.chooseDestination!(id)).toBe(true);
    use();
    for (let i = 0; i < 48; i++) step(0.05);
    expect(status().activeExperience).toBe(id);
    expect(status().lastRun).toBeUndefined();
    if (id === 'pool') {
      const pilot = action.pilot!;
      const walk = (pitchAxis: number) => {
        pilot.control({
          rollAxis: 0,
          pitchAxis,
          rudderAxis: 0,
          throttleAxis: 0,
          sprint: false,
          level: false,
        });
        for (let i = 0; i < 36; i++) step(0.05);
      };
      walk(1);
    }
    expect(status().atReturnDoor).toBeUndefined();
    expect(status().pool?.swimming).toBe(id === 'pool' ? false : undefined);
    backToDoor();
    expect(status().lastRun?.activity).toBe(id === 'promenade' ? id : undefined);
  }
});

it('cancels the lift fade on exit and banks an actual visit once', () => {
  const { action, start, step, status, use } = park('nadir');
  start('promenade');
  const pilot = action.pilot!;
  for (const [rollAxis, pitchAxis, ticks] of [
    [0, -1, 58],
    [0, 0, 3],
    [1, 0, 16],
    [0, 0, 3],
  ] as const) {
    pilot.control({
      rollAxis,
      pitchAxis,
      rudderAxis: 0,
      throttleAxis: 0,
      sprint: false,
      level: false,
    });
    for (let i = 0; i < ticks; i++) step(0.091);
  }
  expect(status().atReturnDoor).toBe(true);
  const visit = status().challenge!;
  expect(visit.score).toBeGreaterThan(0);
  use();
  step(0.16);
  expect(status().lastRun).toBeUndefined();
  step(0.19);
  const banked = status().lastRun;
  expect(banked).toMatchObject({
    activity: 'promenade',
    score: visit.score,
    seconds: visit.seconds,
    end: 'early',
  });
  step(1);
  expect(status().challenge?.started).toBe(false);
  action.releaseView();
  start('wingsuit');
  action.pilot!.control({
    rollAxis: 0,
    pitchAxis: -1,
    rudderAxis: 0,
    throttleAxis: 0,
    sprint: false,
    level: false,
  });
  for (let i = 0; i < 60; i++) step(0.05);
  expect(status().atReturnDoor).toBe(true);
  use();
  step(0.1);
  action.releaseView();
  start('quarters');
  step(1);
  expect(status().habitat?.place).toBe('room');
  expect(status().transitioning).toBeUndefined();
  expect(action.pilot?.blackout).toBe(0);
  expect(status().lastRun).toBe(banked);
});
