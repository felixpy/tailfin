import { describe, expect, it, vi } from 'vitest';
import { airspace } from '@/plugins/catalog';
import { compileFormations, offsetPose } from '@/gameplay/airspace/formations';
import { createEncounterClock, type Observer } from '@/gameplay/airspace/encounters';
import { cruisePose, encounterStations, localTrack } from '@/gameplay/airspace/routes';
import { createWingman, intercept, conflictOffset } from '@/simulation/wingman';
import { FLEET } from '@/config/fleet.catalog';
import { KT_TO_MPS } from '@/config/units';

const point: Observer = {
  lat: 46.55,
  lon: 7.982,
  altitudeM: 5600,
  vehicle: 'sr22t',
  weather: 'sky-clear',
  sunElevation: 35,
  speedMps: 100,
  headingDeg: 0,
};
const leader = () => cruisePose(0, 5600, 0, 0, 100);
type Sink = Parameters<typeof createEncounterClock>[1];

describe('Flight formations', () => {
  it('expands independent aircraft and parent groups in dependency order', () => {
    const roster = compileFormations(
      [
        { id: 'jets', vehicle: 'c-17', parent: 'dragons', offset: [0, -500, 0], count: 5 },
        {
          id: 'dragons',
          vehicle: 'vesper',
          includePlayer: true,
          count: 3,
          members: [{}, { livery: 'rime', rider: 'robot' }],
        },
      ],
      'vesper',
      airspace,
    );
    expect(roster).toHaveLength(7);
    expect(roster[0]).toMatchObject({ id: 'dragons/2', livery: 'rime', rider: 'robot' });
    expect(roster[2]).toMatchObject({ id: 'jets/1', parent: 'player', offset: [0, -500, 0] });
    expect(roster[3]!.parent).toBe('jets/1');
    expect(new Set(roster.map((s) => s.seed)).size).toBe(7);
    const facingEast = cruisePose(0, 7000, 0, -Math.PI / 2, 200);
    const goal = offsetPose(facingEast, [50, -200, 100]);
    expect(goal.x).toBeCloseTo(-100);
    expect(goal.z).toBeCloseTo(50);
  });
  it('keeps each subgroup with its own lead even if the lead changes course', () => {
    const cast = compileFormations(
      [
        {
          id: 'low',
          vehicle: 'sr22t',
          count: 2,
          parent: 'high',
          offset: [3, -300, 20],
          members: [{ offset: [5, 10, -2] }, { offset: [90, 10, 90] }],
        },
        { id: 'high', vehicle: 'c-17', count: 2, spacingM: 150, offset: [30, 100, 200] },
      ],
      'vesper',
      airspace,
    );
    expect(cast.map((s) => s.parent)).toEqual(['player', 'high/1', 'high/1', 'low/1']);
    expect(cast.map((s) => s.offset)).toEqual([
      [30, 100, 200],
      [-150, 0, 150],
      [8, -290, 18],
      [85, 0, 92],
    ]);
  });
  it('rejects bad cast plans before creating any models', () => {
    const base = { id: 'a', vehicle: 'vesper', count: 1 };
    const compile = (change: Partial<typeof base> & Record<string, unknown>) =>
      compileFormations([{ ...base, ...change }], 'vesper', airspace);
    for (const change of [
      { parent: 'a' },
      { parent: 'lost' },
      { vehicle: 'unknown' },
      { count: Infinity },
      { count: -1 },
      { rider: 'absent' },
      { pattern: 'none' },
      { livery: 'bad' },
      { offset: [0, NaN, 3] },
    ])
      expect(() => compile(change)).toThrow(/Invalid|Unknown|Missing/);
  });
  it('uses real motion drivers, maintains separation and changes altitude without snapping', () => {
    const p = leader();
    const agent = createWingman(FLEET['c-17'].motion, cruisePose(180, 5540, 360, 0, 230), () => 0);
    const goal = offsetPose(p, [180, 0, 200]);
    goal.vz = -220;
    let initialClimb = 0;
    for (let i = 0; i < 3600; i++) {
      agent.step(intercept(agent.pose, goal), 1 / 60, i / 60, 'sky-clear');
      goal.z += goal.vz / 60;
      if (i === 10) initialClimb = agent.pose.y;
    }
    expect(initialClimb).toBeGreaterThanOrEqual(5540);
    expect(initialClimb).toBeLessThan(5550);
    expect(Math.abs(agent.pose.z - goal.z)).toBeLessThan(10);
    expect(Math.abs(agent.pose.y - goal.y)).toBeLessThan(8);
    expect(conflictOffset(p, cruisePose(0, 5600, -600, Math.PI, 100), 120, true)).toBeGreaterThan(
      0,
    );
    expect(conflictOffset(p, cruisePose(300, 5600, -600, Math.PI, 100), 120, true)).toBe(0);
  });
  it('guides a wingman over rising terrain and enforces its hard floor', () => {
    const f = createWingman(FLEET.vesper.motion, leader(), (_x, z) => (z < -400 ? 5800 : 0));
    for (let i = 0; i < 130; i++)
      f.step({ speedMps: 230, headingDeg: 0, altitudeM: 5300 }, 1 / 60, i / 60, 'sky-clear');
    expect(f.pose.y).toBeGreaterThanOrEqual(5865);
  });
});

describe('Ambient traffic', () => {
  it('uses simulation time, stays quiet when off and replays the same region on reset', () => {
    const offer = vi.fn<Sink['offer']>(() => true),
      traffic = vi.fn<Sink['traffic']>(),
      fault = vi.fn<Sink['fault']>();
    const clock = createEncounterClock(airspace, { offer, traffic, fault }, 'high');
    const run = () => {
      for (let i = 0; i < 30 * 60 * 10; i++) clock.step(0.1, () => point);
    };
    run();
    const calls = offer.mock.calls.slice();
    expect(calls.length).toBeGreaterThan(30);
    expect(traffic).toHaveBeenCalled();
    expect(fault).not.toHaveBeenCalled();
    clock.step(0, () => point);
    expect(offer.mock.calls).toEqual(calls);
    clock.restart();
    offer.mockClear();
    run();
    expect(offer.mock.calls).toEqual(calls);
    clock.select('off');
    traffic.mockClear();
    run();
    expect(traffic).not.toHaveBeenCalled();
    expect(offer.mock.calls).toEqual(calls);
  });
  it('isolates a failed provider, keeps the other schedules active and wraps the date line', () => {
    const fault = vi.fn<Sink['fault']>(),
      traffic = vi.fn<Sink['traffic']>();
    const clock = createEncounterClock(
      {
        ...airspace,
        trafficProviders: {
          ...airspace.trafficProviders,
          broken: {
            sample() {
              throw new Error('failed');
            },
          },
        },
      },
      { traffic, offer: () => true, fault },
      'normal',
    );
    for (let i = 0; i < 500; i++) clock.step(1 / 30, () => ({ ...point, lon: 179.999 }));
    expect(fault).toHaveBeenCalledTimes(1);
    expect(traffic.mock.calls[0]![0].size).toBeGreaterThan(0);
    const pose = localTrack(
      { ...point, id: 'jet', lon: -179.999, lat: 0 },
      { lat: 0, lon: 179.999 },
      leader(),
    );
    expect(pose.x).toBeCloseTo(222.39);
  });
  it('predicts a crossing ahead of a moving player and respects remaining capacity', () => {
    const [member] = encounterStations(
      { kind: 'cross', vehicle: 'c-17', count: 5 },
      10,
      1,
      'sr22t',
      leader(),
      airspace,
    );
    const { origin } = member!;
    expect(Math.hypot(origin.vx, origin.vz)).toBeCloseTo(450 * KT_TO_MPS);
    expect(origin.z).toBeLessThan(-1500);
    expect(Math.abs(origin.y - 5600)).toBeGreaterThanOrEqual(155);
    expect(origin.x + origin.vx * 12).toBeCloseTo(0);
    expect(origin.z + origin.vz * 12).toBeLessThan(leader().vz * 12 - 600);
  });
  it('crosses the forward view from either side, including when the player heads west', () => {
    for (const seed of [0, 64, 128, 192]) {
      const player = cruisePose(3210, 5500, 700, Math.PI / 2, 100);
      const [member] = encounterStations(
        { kind: 'cross', vehicle: 'a350-1000' },
        seed,
        2,
        'sr22t',
        player,
        airspace,
      );
      const { origin } = member!;
      const time = (player.z - origin.z) / (origin.vz - player.vz);
      const ahead = player.x + player.vx * time - (origin.x + origin.vx * time);
      expect(time).toBeGreaterThan(10);
      expect(time).toBeLessThan(16);
      expect(ahead).toBeGreaterThanOrEqual(650);
      expect((origin.y - player.y) / ahead).toBeLessThan(0.15);
    }
  });
});
