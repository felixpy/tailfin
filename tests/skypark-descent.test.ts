import { describe, expect, it } from 'vitest';
import type { MotionControls } from '@/plugins/sdk';
import { layout as corona } from '@/plugins/builtin/skypark/corona-layout';
import { createDescent } from '@/plugins/builtin/skypark/descent';
import { layout as nadir } from '@/plugins/builtin/skypark/nadir-layout';
import { layout as gate } from '@/plugins/builtin/skypark/sky-gate-layout';

const level = () => 0;
const calm = { x: 0, z: 0 };
const idle: MotionControls = {
  rollAxis: 0,
  pitchAxis: 0,
  rudderAxis: 0,
  throttleAxis: 0,
  level: false,
};
const launch = { x: 0, y: 5000, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, wingsuit: true };
type Descent = ReturnType<typeof createDescent>;

function fly(
  s: Descent,
  seconds: number,
  input: Partial<MotionControls> = {},
  wind = calm,
  fps = 60,
) {
  const controls = { ...idle, ...input };
  for (let i = 0; i < Math.round(seconds * fps); i++) s.step(1 / fps, controls, wind);
}

describe('Skypark descent', () => {
  const exits = [
    { layout: gate, speed: 1200 / 3.6 },
    { layout: corona, speed: 1500 / 3.6 },
    { layout: nadir, speed: 900 / 3.6 },
  ].flatMap(({ layout, speed }) => layout.exits.map((exit) => ({ ...exit, speed })));

  it.each(exits)(
    'clears the moving $label deck while retaining the ship velocity',
    ({ yawRad, speed }) => {
      const heading = 0.82;
      const yaw = heading + yawRad;
      const vx = -Math.sin(heading) * speed,
        vz = -Math.cos(heading) * speed;
      const dx = -Math.sin(yaw),
        dz = -Math.cos(yaw);
      for (const wingsuit of [false, true]) {
        const s = createDescent(
          { ...launch, x: dx * 11.52, z: dz * 11.52, yaw, vx, vz, wingsuit },
          level,
        );
        const p = s.state;
        const offset = () => (p.x - p.time * vx) * dx + (p.z - p.time * vz) * dz;
        expect(Math.hypot(p.vx - vx, p.vz - vz)).toBeLessThan(6);
        expect(p.yaw).toBe(yaw);
        fly(s, 0.25);
        expect(p.y).toBeGreaterThan(launch.y);
        expect(offset()).toBeGreaterThan(12.7);
        fly(s, 1);
        expect(p.y).toBeLessThan(launch.y - 3);
        expect(offset()).toBeGreaterThan(17);
        expect(p.yaw).toBe(yaw);
      }
    },
  );

  it.each(corona.exits)(
    'keeps an early canopy clear of the opposite rim from $label',
    ({ origin, yawRad }) => {
      const [x, y, z] = origin;
      const speed = 2000 / 3.6;
      const s = createDescent(
        {
          ...launch,
          x: x - 11.52 * Math.sin(yawRad),
          y: launch.y + y + 0.96,
          z: z - 11.52 * Math.cos(yawRad),
          vz: -speed,
          yaw: yawRad,
        },
        level,
      );
      s.deploy();
      const p = s.state;
      let radius = 0;
      for (let frame = 0; frame < 1200 && p.y > launch.y - 28; frame++) {
        radius = Math.max(radius, Math.hypot(p.x, p.z + speed * p.time));
        s.step(1 / 60, { ...idle, pitchAxis: 1 }, { x: 52, z: -34 });
      }
      expect(p.phase).toBe('canopy');
      expect(p.y).toBeLessThanOrEqual(launch.y - 28);
      expect(radius).toBeLessThan(Math.hypot(x, z) - 4);
    },
  );

  it('builds glide speed from height after a hovering release', () => {
    const wing = createDescent(launch, level);
    const free = createDescent({ ...launch, wingsuit: false }, level);
    const energy = () => {
      const { vx, vy, vz, y } = wing.state;
      return (vx * vx + vy * vy + vz * vz) / 2 + 9.80665 * (y - launch.y);
    };
    const initial = energy();
    for (let i = 0; i < 12; i++) {
      fly(wing, 1);
      fly(free, 1);
      expect(energy()).toBeLessThan(initial + 0.01);
    }
    expect(wing.state.pitch).toBeCloseTo(-0.3);
    expect(free.state.pitch).toBeCloseTo(-0.2);
    expect(wing.state.vz).toBeLessThan(-38);
    expect(free.state.vz).toBeGreaterThan(-11);
    expect(wing.state.vy).toBeCloseTo(-16, 1);
    expect(free.state.vy).toBeLessThan(-50);
  });

  it.each([true, false])('dives, flares and levels with wingsuit=%s', (wingsuit) => {
    const s = createDescent({ ...launch, wingsuit }, level);
    fly(s, 15, { pitchAxis: -1, rollAxis: 1 });
    const dive = { ...s.state };
    expect(dive.pitch).toBeCloseTo(-0.9);
    expect(dive.bank).toBeGreaterThan(0.6);
    expect(dive.yaw).toBeLessThan(0);
    fly(s, 5, { pitchAxis: 1, rudderAxis: -1 });
    expect(s.state.brake).toBeCloseTo(1);
    expect(s.state.vy).toBeGreaterThan(dive.vy + 20);
    expect(s.state.bank).toBeLessThan(0);
    expect(s.state.yaw).toBeGreaterThan(dive.yaw);
    fly(s, 2, { pitchAxis: -1, rollAxis: 1, level: true });
    expect(s.state.pitch).toBeCloseTo(wingsuit ? -0.3 : -0.2);
    expect(s.state.bank).toBeCloseTo(0);
  });

  it('inflates once in 2.5 s and keeps control through the transition', () => {
    const s = createDescent({ ...launch, wingsuit: false }, level);
    fly(s, 12);
    s.deploy();
    expect(s.state).toMatchObject({ phase: 'opening', deployment: 0 });
    fly(s, 1.25);
    expect(s.state.deployment).toBeCloseTo(0.5);
    s.deploy();
    fly(s, 1.25);
    expect(s.state).toMatchObject({ phase: 'canopy', deployment: 1 });
    expect(s.state.time).toBeCloseTo(14.5);
    expect(Math.abs(s.state.vy)).toBeLessThan(6);
    s.deploy();
    fly(s, 2, { rollAxis: 1, pitchAxis: 1 });
    expect(s.state.vx).toBeGreaterThan(2);
    expect(s.state.vy).toBeGreaterThan(-3.5);
    expect(s.state.bank).toBeCloseTo(0.5);
  });

  it('keeps upwind control under canopy in storm winds', () => {
    const s = createDescent(launch, level);
    s.deploy();
    fly(s, 8, {}, { x: 34, z: 52 });
    expect(s.state.vx).toBeGreaterThan(2);
    expect(s.state.vz).toBeLessThan(-3);
    expect(s.state.yaw).toBe(0);
  });

  it('accounts for the entire opening interval across a long simulation step', () => {
    const s = createDescent(launch, level);
    s.deploy();
    s.step(2.5, idle, calm);
    expect(s.state).toMatchObject({ time: 2.5, phase: 'canopy', deployment: 1 });
  });

  it('does not advance on paused or invalid redraws and retains momentum through a rebase', () => {
    const simulate = () => createDescent({ ...launch, vz: -100 }, level);
    const a = simulate(),
      b = simulate();
    for (const s of [a, b]) {
      fly(s, 1);
      s.deploy();
      fly(s, 1);
    }
    const before = { ...a.state };
    for (const dt of [0, -1, NaN, Infinity, Number.MAX_VALUE]) {
      a.step(dt, { ...idle, rollAxis: 1 }, { x: 30, z: -20 });
      expect(a.state).toEqual({ ...before, dt: 0 });
    }
    a.rebase((x, z) => ({ x: x + 1234, z: z - 6789 }));
    for (const s of [a, b]) fly(s, 2, { rudderAxis: -1 });
    expect(a.state.x - b.state.x).toBeCloseTo(1234, 8);
    expect(a.state.z - b.state.z).toBeCloseTo(-6789, 8);
    expect({ ...a.state, x: b.state.x, z: b.state.z }).toEqual(b.state);
  });

  it('replays a turning deployment at different frame rates', () => {
    const replay = (fps: number) => {
      const s = createDescent({ ...launch, yaw: 1.4, vz: -100 }, level);
      fly(s, 4, { rollAxis: 0.7, pitchAxis: -0.8, rapidPitch: true }, calm, fps);
      s.deploy();
      fly(s, 3, { rudderAxis: -0.4, pitchAxis: 0.5 }, calm, fps);
      return s.state;
    };
    const reference = replay(120);
    for (const fps of [15, 30, 60, 90, 240]) {
      const actual = replay(fps);
      expect(actual.yaw).toBeCloseTo(reference.yaw, 2);
      expect(
        Math.hypot(actual.x - reference.x, actual.y - reference.y, actual.z - reference.z),
      ).toBeLessThan(0.4);
    }
  });

  it('waits for 1000 m AGL and stops at 200 m on rising terrain, independent of frame rate', () => {
    const ground = (_x: number, z: number) => 1200 - 0.5 * z;
    const start = { ...launch, y: 2400.96, vz: -100, vy: -50, wingsuit: false, exit: 1 as const };
    const s = createDescent(start, ground);
    fly(s, 1);
    expect(s.state.phase).toBe('flight');
    expect(s.altitudeM).toBeGreaterThan(1000);
    expect(s.result).toBeUndefined();
    fly(s, 2);
    expect(s.state.phase).toBe('opening');
    expect(s.altitudeM).toBeLessThan(1000);
    const pullTime = s.state.time - s.state.deployment * 2.5;
    s.deploy();
    fly(s, 3);
    expect(s.state.phase).toBe('canopy');
    const dive = { ...idle, pitchAxis: -1 };
    s.step(600, dive, calm);
    const { x, y, z, time } = s.state;
    expect(s.state.phase).toBe('complete');
    expect(s.altitudeM).toBeCloseTo(200, 6);
    expect(y).toBeCloseTo(ground(x, z) + 200.96, 6);
    expect(time).toBeLessThan(100);
    expect(s.result).toMatchObject({
      exit: 1,
      durationS: time,
      deploymentM: 1000,
      automatic: true,
      dropM: start.y - y,
      wingsuit: false,
    });
    expect(s.result!.distanceM).toBeCloseTo(-z, 6);
    expect(s.result!.deploymentS).toBeCloseTo(pullTime, 8);
    expect(s.result!.profile).toContainEqual([s.result!.deploymentS, 1000]);
    expect(s.result!.profile![0]![1]).toBeCloseTo(1200);
    expect(s.result!.profile!.at(-1)).toEqual([time, s.altitudeM]);
    const replay = createDescent(start, ground);
    fly(replay, 6);
    fly(replay, 100, dive, calm, 15);
    expect(replay.result!.durationS).toBeCloseTo(time, 7);
    expect(replay.result!.distanceM).toBeCloseTo(s.result!.distanceM, 7);
  });

  it('retains a manual opening and integrates horizontal turns without origin jumps', () => {
    const start = { ...launch, y: 1220.96, vx: 21, vz: -110, vy: -10 };
    const s = createDescent(start, level);
    const { vx, vy, vz } = s.state;
    fly(s, 1);
    const openingHeight = s.state.y - 0.96;
    s.deploy();
    s.step(2.5, idle, calm);
    const turn = { ...idle, rollAxis: 1 };
    s.step(5, turn, calm);
    s.rebase((x, z) => ({ x: x + 50000, z: z - 90000 }));
    s.step(1000, turn, calm);
    const result = s.result!;
    expect(result.deploymentM).toBeCloseTo(openingHeight, 8);
    expect(result.deploymentS).toBeCloseTo(1, 8);
    expect(result.profile).toContainEqual([result.deploymentS, openingHeight]);
    expect(result.automatic).toBe(false);
    expect(result.dropM).toBeCloseTo(1020, 6);
    expect(result.maxSpeedMps).toBeCloseTo(Math.hypot(vx, vy, vz), 6);
    expect(result.distanceM).toBeGreaterThan(2000);
    expect(result.distanceM).toBeLessThan(3200);
    const reference = createDescent(start, level);
    reference.step(1, idle, calm);
    reference.deploy();
    reference.step(2.5, idle, calm);
    reference.step(1000, turn, calm);
    expect(reference.result!.distanceM).toBeCloseTo(result.distanceM, 6);
    expect(reference.result!.durationS).toBeCloseTo(result.durationS, 6);
    const final = { ...s.state };
    s.deploy();
    fly(s, 5, { pitchAxis: 1, rollAxis: -1 }, { x: 52, z: -34 });
    expect(s.state).toEqual(final);
    expect(s.result).toBe(result);
  });

  it('limits long profiles while keeping the true heights, opening instant and final frame', () => {
    const s = createDescent({ ...launch, y: 6600.96 }, () => 600);
    s.step(0.375, idle, calm);
    const pull = [s.state.time, s.altitudeM];
    s.deploy();
    s.step(5000, idle, calm);
    const { profile, durationS, deploymentS } = s.result!;
    expect(durationS).toBeGreaterThan(1200);
    expect(deploymentS).toBe(0.375);
    expect(profile!.length).toBeLessThanOrEqual(120);
    expect(profile!.length).toBeGreaterThan(50);
    expect(profile![0]).toEqual([0, 6000]);
    expect(profile).toContainEqual(pull);
    expect(profile!.at(-1)).toEqual([durationS, s.altitudeM]);
    expect(profile!.every(([t], i) => !i || t > profile![i - 1]![0])).toBe(true);
    expect(Object.isFrozen(profile)).toBe(true);
    expect(profile!.every(Object.isFrozen)).toBe(true);
  });

  it('samples terrain under the path and excludes pauses and origin shifts', () => {
    let shift = 0;
    const s = createDescent({ ...launch, y: 380.96 }, (_x, z) => 120 + 8 * Math.sin(z - shift));
    const points = [[0, s.altitudeM]];
    for (let i = 0; i < 8; i++) {
      s.step(0.25, idle, calm);
      s.step(0, idle, calm);
      const { time, y, z } = s.state;
      points.push([time, y - 0.96 - (120 + 8 * Math.sin(z - shift))]);
      if (i === 3) {
        shift = 2000;
        s.rebase((x, before) => ({ x, z: before + shift }));
      }
    }
    s.step(50, idle, calm);
    expect(s.result!.profile!.slice(0, points.length)).toEqual(points);
    expect(s.result!.deploymentS).toBe(0);
  });

  it('keeps the deployment marker inside a frame crossing both altitude limits', () => {
    const s = createDescent({ ...launch, y: 1600.96, vx: 100 }, (x) => (x > 0.05 ? 1550 : 0));
    s.step(1, idle, calm);
    const { durationS, deploymentS, profile } = s.result!;
    expect(deploymentS).toBeGreaterThan(0);
    expect(deploymentS).toBeLessThan(durationS);
    expect(profile).toEqual([
      [0, 1600],
      [deploymentS, 1000],
      [durationS, s.altitudeM],
    ]);
  });

  it.each([12, 200])('finishes immediately at %s m AGL without inventing a deployment', (agl) => {
    const s = createDescent({ ...launch, y: 800.96 + agl }, () => 800);
    expect(s.state).toMatchObject({ phase: 'complete', time: 0, deployment: 0 });
    expect(s.result).toMatchObject({
      durationS: 0,
      dropM: 0,
      distanceM: 0,
      deploymentM: null,
      automatic: false,
    });
    expect(s.result!.deploymentS).toBeUndefined();
    expect(s.result!.profile).toEqual([[0, s.altitudeM]]);
    const frozen = { ...s.state };
    s.step(1000, idle, calm);
    expect(s.state).toEqual(frozen);
  });

  it.each([201, 450, 1000])('opens immediately from %s m and never touches down', (agl) => {
    const s = createDescent({ ...launch, y: agl + 0.96, vy: -60 }, () => -100);
    expect(s.state.phase).toBe('opening');
    s.step(10000, idle, calm);
    expect(s.state.phase).toBe('complete');
    expect(s.state.y).toBeCloseTo(200.96, 6);
    expect(s.result!.deploymentM).toBeCloseTo(agl, 6);
    expect(s.result!.deploymentS).toBe(0);
    expect(s.result!.profile![0]).toEqual([0, s.result!.deploymentM]);
    expect(s.result!.automatic).toBe(true);
    expect(s.result!.durationS).toBeLessThan(200);
  });

  it('uses sea level until terrain arrives and ignores subsequent updates after completion', () => {
    let terrain = NaN;
    const s = createDescent({ ...launch, y: 1600.96 }, () => terrain);
    expect(s.state.phase).toBe('flight');
    terrain = 900;
    s.step(0.1, idle, calm);
    expect(s.state.phase).toBe('opening');
    terrain = 1500;
    s.step(0.1, idle, calm);
    expect(s.state.phase).toBe('complete');
    expect(s.result).toMatchObject({ deploymentM: 700, durationS: 0.1, automatic: true });
    expect(s.result!.profile).toEqual([
      [0, 1600],
      [0, 700],
      [0.1, s.altitudeM],
    ]);
    const final = { ...s.state };
    terrain = 0;
    s.step(1, idle, calm);
    expect(s.state).toEqual(final);
  });
});
