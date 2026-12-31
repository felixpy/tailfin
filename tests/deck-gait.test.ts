import { DisposableBag } from '@engine/core/disposable';
import { Group, MathUtils, Vector3, type Object3D } from 'three/webgpu';
import { expect, it, onTestFinished } from 'vitest';
import type { Model } from '@/plugins/sdk';
import { board } from '@/plugins/sdk/deck/floor';
import { Navigation } from '@/plugins/sdk/deck/navigation';
import { CrewSteps } from '@/plugins/sdk/deck/locomotion';
import { operator } from '@/plugins/sdk/deck/operator';
import { loadTestModel } from './glb';
import {
  handClearance,
  limbAngles,
  compareRun,
  runningTrials,
  insideGap,
} from './crew-measurements';

async function crew() {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  const scene = await loadTestModel('sky-gate');
  const byName = new Map<string, Object3D>();
  scene.traverse((n) => byName.set(n.name, n));
  const stage = new Group();
  const nav = new Navigation(false, board(false, []), ['pool'], () => {});
  nav.placeAt(0, 1.45, 0, 0, 66);
  const steps = new CrewSteps();
  const draw = operator(
    {
      id: 'sky-gate',
      bag,
      model: {
        scene,
        byName,
        getNode: (name) => byName.get(name),
        gltf: {} as Model['gltf'],
        animations: [],
      },
      lighting: { sunElevation: 21, sunAzimuth: 30 },
      sampleElevation: () => 0,
      reduceFlashes: () => false,
    },
    stage,
  );
  const tick = (dt: number, distance = 0) => {
    nav.board.foot.y -= distance;
    steps.update(dt, distance, nav);
    draw(dt, steps, nav, true);
    stage.updateMatrixWorld(true);
  };
  tick(0);
  function leg(side: 'R' | 'L') {
    const centre = (name: string) =>
      stage.getObjectByName(name + side)!.getWorldPosition(new Vector3());
    const hip = centre('Hip'),
      knee = centre('Knee'),
      ankle = centre('Ankle');
    const foot = stage.getObjectByName('Foot' + side)!;
    const heel = foot.localToWorld(new Vector3(0, -0.17756, 0));
    const sole = foot.localToWorld(new Vector3(0, 0.029, 0));
    const toe = foot.localToWorld(new Vector3(0, 0.08326, 0.01204));
    const front = foot.localToWorld(new Vector3(0, 0.0928, 0.0255));
    const bend = MathUtils.radToDeg(hip.clone().sub(knee).angleTo(knee.clone().sub(ankle)));
    const deviation = knee.x - MathUtils.lerp(hip.x, ankle.x, (hip.y - knee.y) / (hip.y - ankle.y));
    return {
      hip,
      knee,
      ankle,
      heel,
      sole,
      bend,
      deviation,
      height: Math.min(heel.y, sole.y, toe.y, front.y),
    };
  }
  return { stage, tick, steps, nav, leg };
}

it('returns both knees to the hip–ankle line without locking or clipping the suit', async () => {
  const { stage, tick, leg } = await crew();
  const straps = insideGap(stage, 'Harness', /^Hip/),
    trousers = insideGap(stage, 'Suit', /^Hip/);
  const standing = () => {
    const right = leg('R'),
      left = leg('L');
    for (const foot of [right, left]) {
      expect(Math.abs(foot.deviation)).toBeLessThan(0.004);
      expect(foot.bend).toBeGreaterThan(5);
      expect(foot.bend).toBeLessThan(15);
      expect(foot.heel.y).toBeCloseTo(0.002, 3);
      expect(foot.sole.y).toBeCloseTo(foot.heel.y, 4);
    }
    const hips = right.hip.x - left.hip.x;
    expect(Math.abs(right.knee.x - left.knee.x - hips)).toBeLessThan(0.012);
    expect(right.heel.x - left.heel.x).toBeLessThan(hips + 0.01);
    expect(right.heel.x - left.heel.x).toBeGreaterThan(0.165);
    expect(straps()).toBeGreaterThan(0.008);
    expect(trousers()).toBeGreaterThan(0.008);
  };
  standing();
  for (let i = 0; i < 94; i++) tick(1 / 60, 1.6 / 60);
  for (let i = 0; i < 56; i++) tick(1 / 60);
  standing();
});

it('loads the stance leg, rolls off the toe and clears the floor on the return swing', async () => {
  const { tick, leg, steps, stage } = await crew();
  const hz = 120,
    speed = 1.127611;
  const tickOnce = () => tick(1 / hz, speed / hz);
  for (let i = 0; i < hz; i++) tickOnce();
  for (let i = 0; i < 2 * hz && steps.phase > 0.01; i++) tickOnce();
  const straps = insideGap(stage, 'Harness', /^Hip/);
  let grounded = 0,
    frames = 0,
    peakBend = 0,
    flat = 0,
    drift = 0;
  let last: Vector3 | undefined;
  let minGap = Infinity;
  let phase = steps.phase;
  do {
    phase = steps.phase;
    const foot = leg('R');
    expect(foot.height).toBeGreaterThan(-0.001);
    expect(Math.min(foot.height, leg('L').height)).toBeLessThan(0.008);
    if (foot.height < 0.004) grounded++;
    if (foot.heel.y < 0.004 && foot.sole.y < 0.004) {
      if (last) drift += foot.heel.distanceTo(last);
      last = foot.heel;
      flat++;
    } else last = undefined;
    if (frames % 15 === 0) minGap = Math.min(minGap, straps());
    peakBend = Math.max(peakBend, foot.bend);
    frames++;
    tickOnce();
  } while (steps.phase > phase && frames < 2 * hz);
  const cadence = (120 * hz) / frames;
  expect(minGap).toBeGreaterThan(0);
  expect(cadence).toBeGreaterThan(93);
  expect(cadence).toBeLessThan(102);
  expect(flat).toBeGreaterThan(0.2 * frames);
  expect(drift).toBeLessThan(0.002);
  expect(grounded / frames).toBeGreaterThan(0.6);
  expect(grounded / frames).toBeLessThan(0.66);
  expect(peakBend).toBeGreaterThan(62);
  expect(peakBend).toBeLessThan(77);
});

it.each([
  [1.127611, 206, 18, 8.8],
  [1.24256, 227, 16.7, 10.9],
])(
  'coordinates torso, elbow and wrist throughout a stride at %f m/s',
  async (speed, travel, bend, yaw) => {
    const { stage, tick, steps } = await crew();
    const hz = 120;
    const point = (name: string) => stage.getObjectByName(name)!.getWorldPosition(new Vector3());
    for (let i = 0; i < hz * 1.5; i++) tick(1 / hz, speed / hz);
    const samples: {
      phase: number;
      right: number;
      left: number;
      flexion: number;
      shoulder: number;
    }[] = [];
    for (let i = 0; i < hz * 1.5; i++) {
      tick(1 / hz, speed / hz);
      const r = point('ArmR'),
        l = point('ArmL'),
        e = point('ElbowR'),
        w = point('WristR');
      samples.push({
        phase: steps.phase,
        right: (r.z - w.z) * 1000,
        left: (l.z - point('WristL').z) * 1000,
        flexion: MathUtils.radToDeg(e.clone().sub(r).angleTo(w.clone().sub(e))),
        shoulder: MathUtils.radToDeg(Math.atan2(l.z - r.z, r.x - l.x)),
      });
    }
    for (const [k, target, tolerance] of [
      ['right', travel, 24],
      ['left', travel, 24],
      ['flexion', bend, 3],
      ['shoulder', yaw, 2.35],
    ] as const) {
      const range = samples.map((v) => v[k]);
      expect(Math.abs(Math.max(...range) - Math.min(...range) - target), k).toBeLessThan(tolerance);
    }
    const peak = (k: 'left' | 'right' | 'shoulder') =>
      samples.reduce((a, b) => (a[k] > b[k] ? a : b)).phase;
    expect(peak('right')).toBeGreaterThan(0.34);
    expect(peak('right')).toBeLessThan(0.5);
    expect(peak('left') - peak('right')).toBeCloseTo(0.5, 1);
    expect(peak('shoulder')).toBeLessThan(peak('right'));
  },
);

it.each([30, 60, 120])('plants the boots for small looks and turns in two steps at %i Hz', (hz) => {
  const steps = new CrewSteps();
  const nav = { x: 0, z: 0, yaw: 0 };
  steps.update(0, 0, nav);
  const start = steps.right.goal.clone();
  nav.yaw = 0.25;
  steps.update(1 / hz, 0, nav);
  expect(steps.bearing).toBeCloseTo(-0.25, 5);
  expect(steps.right.goal.distanceTo(start)).toBeLessThan(0.00001);
  nav.yaw = 0.79;
  const lifted = new Set<number>();
  for (let i = 0; i < hz; i++) {
    steps.update(1 / hz, 0, nav);
    const { right, left } = steps;
    expect(Math.min(right.goal.z, left.goal.z)).toBeLessThan(0.004);
    if (right.goal.z > 0.01) lifted.add(1);
    if (left.goal.z > 0.01) lifted.add(-1);
  }
  expect(lifted.size).toBe(2);
  expect(steps.bearing).toBeCloseTo(0, 5);
  expect(steps.right.goal.distanceTo(start)).toBeLessThan(0.00001);
});

it.each(runningTrials)(
  'loads the leg after touchdown and clears the flight kit at $speed m/s',
  async (trial) => {
    const { stage, steps, tick } = await crew();
    const point = (name: string) => stage.getObjectByName(name)!.getWorldPosition(new Vector3());
    const check = handClearance(stage);
    const next = () => tick(1 / 120, trial.speed / 120);
    for (let i = 0; i < 240; i++) next();
    let gap = Infinity;
    const samples = Array.from({ length: 100 }, (_, i) => {
      next();
      if (i % 4 === 0) gap = Math.min(gap, check());
      return { phase: steps.phase, ...limbAngles(point) };
    });
    expect(gap).toBeGreaterThan(0.04);
    compareRun(trial, samples);
  },
);
