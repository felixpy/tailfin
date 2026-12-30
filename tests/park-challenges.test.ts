import { describe, expect, it } from 'vitest';
import type { AircraftActionStatus } from '@/gameplay/aircraft-action';
import { ParkRun } from '@/gameplay/challenges/run';
import type { AirMotion } from '@/gameplay/challenges/catalog';

function state(fields: Partial<AircraftActionStatus>): AircraftActionStatus {
  return { busy: false, following: true, elapsedSeconds: 0, ...fields };
}
const air: AirMotion = { yaw: 0, pitch: 0, brake: 0, rolls: 0, rolling: false, canRoll: true };

describe('A single player-controlled attempt', () => {
  it('keeps exploration, lift time and swimming out of the platform score', () => {
    const play = new ParkRun('dive');
    for (const phase of ['walk', 'lift', 'swim', 'ready'])
      play.observe(state({ phase, travelM: 17 }), 4);
    expect(play.view).toMatchObject({ started: false, seconds: 0, hint: 'form' });
    expect(play.finish()).toBeUndefined();
    play.observe(state({ phase: 'flight', diveStage: 'hold' }), 0.72);
    expect(play.view.hint).toBe('hold');
    play.observe(state({ phase: 'flight', diveStage: 'release' }), 0.25);
    expect(play.view.hint).toBe('release');
    play.observe(state({ phase: 'flight', trimDeg: 1 }), 0.88);
    expect(play.view.hint).toBe('line');
    const entry = { diveScore: 96, divePoints: 134 };
    for (let i = 0; i < 30; i++) play.observe(state({ ...entry, phase: 'water' }), 0.1);
    const result = play.observe(state({ ...entry, phase: 'finish', travelM: 17 }), 0.3);
    expect(result).toMatchObject({
      score: 134,
      end: 'complete',
      mastered: true,
      distanceM: 0,
      moves: { entry: { count: 1, points: 96 }, difficulty: { points: 38 } },
    });
    expect(play.observe(state({ phase: 'finish' }), 3)).toBeUndefined();
    expect(play.replay(state({ phase: 'swim' }))).toBe(false);
    expect(play.finish()).toBe(result);
    expect(play.replay(state({ phase: 'ready' }))).toBe(true);
  });
  it('does not count the difficulty bonus as entry accuracy', () => {
    const play = new ParkRun('dive');
    play.observe(state({ phase: 'flight' }), 0.3);
    expect(
      play.observe(state({ phase: 'finish', diveScore: 72, divePoints: 101 }), 0.1),
    ).toMatchObject({ score: 101, mastered: false });
  });
  it.each([24, 60, 120])(
    'scores real changes of heading across the yaw wrap, and a dive with recovery at %i Hz',
    (fps) => {
      const play = new ParkRun('wingsuit');
      let yaw = -Math.PI + 0.1;
      function leg(turn: number, pitch = 0, brake = 0) {
        for (let n = 0; n < fps; n++) {
          yaw = Math.atan2(Math.sin(yaw + turn / fps), Math.cos(yaw + turn / fps));
          play.observe(state({ phase: 'flight', aerial: { ...air, yaw, pitch, brake } }), 1 / fps);
        }
      }
      leg(-1.2);
      leg(-1.3);
      leg(-1.3);
      expect(play.view.moves.carve).toEqual({ count: 1, points: 80 });
      leg(1.3);
      expect(play.view.moves.switchback).toEqual({ count: 1, points: 225 });
      leg(0, -0.86);
      expect(play.view.hint).toBe('recover');
      leg(0, -0.21, 0.64);
      const result = play.finish();
      expect(result).toMatchObject({ score: 530, mastered: true, end: 'early', bestChain: 3 });
      play.observe(state({ phase: 'flight', aerial: { ...air, rolls: 1 } }), 1);
      expect(play.finish()).toBe(result);
    },
  );
  it('cycles the suggestion if the player skips a roll during free fall', () => {
    const play = new ParkRun('skydive');
    const flight = state({ phase: 'flight', aerial: air });
    for (let i = 0; i < 60; i++) play.observe(flight, 0.1);
    expect(play.view.hint).toBe('roll');
    for (let i = 0; i < 50; i++) play.observe(flight, 0.1);
    expect(play.view.hint).toBe('dive');
  });
  it('acknowledges completed rolls and manual deployment once, including across phase changes', () => {
    const play = new ParkRun('skydive');
    play.observe(state({ phase: 'flight', aerial: { ...air, rolling: true } }), 1);
    expect(play.view.score).toBe(0);
    for (const phase of ['flight', 'opening', 'canopy', 'canopy']) {
      play.observe(
        state({
          phase,
          aerial: { ...air, rolls: 1, ...(phase === 'flight' ? {} : { manualM: 1140 }) },
        }),
        0.4,
      );
    }
    expect(play.finish()).toMatchObject({
      score: 460,
      mastered: true,
      moves: { roll: { count: 1 }, precision: { count: 1 } },
    });
  });
  it('makes a stand and a successful recatch the swing goal without credit for passive speed', () => {
    const play = new ParkRun('swing');
    const frame = {
      phase: 'swing',
      swingArc: { angle: 0, trim: 0, pass: 2 },
      prompt: { speedMps: 114, label: { en: 'Swing' } },
    };
    const rhythm = { clock: 30, held: false, index: 0, streak: 0, side: 1 as const };
    const hit = (
      id: number,
      trick: 'standBar' | 'swingTurn' | 'catchBar',
      grade: 'good' | 'miss',
    ) => {
      const last = { id, trick, grade, at: 30, streak: 0, points: grade === 'good' ? 120 : 0 };
      for (let i = 0; i < 20; i++)
        play.observe(state({ ...frame, rhythm: { ...rhythm, last } }), 0.02);
    };
    play.observe(state({ ...frame, rhythm }), 20);
    expect(play.view.score).toBe(0);
    expect(play.view.topSpeedMps).toBe(114);
    hit(1, 'standBar', 'good');
    hit(2, 'catchBar', 'miss');
    hit(3, 'catchBar', 'good');
    expect(play.view.mastered).toBe(false);
    hit(4, 'standBar', 'good');
    hit(5, 'swingTurn', 'good');
    hit(6, 'catchBar', 'good');
    expect(play.view.mastered).toBe(true);
    expect(play.view.moves.pump).toEqual({ points: 180, count: 1 });
    expect(play.view.score).toBe(780);
    expect(play.view.trickAward).toEqual({ id: 6, points: 300 });
  });
  it.each([
    ['wingsuit', 120],
    ['skydive', 160],
  ] as const)(
    'uses the actual %s roll credit, including the repeated-move discount',
    (id, base) => {
      const play = new ParkRun(id);
      const roll = (count: number, points: number) => {
        const last = {
          id: count,
          at: count,
          streak: count,
          grade: 'perfect',
          trick: 'barrel',
          points,
        } as const;
        play.observe(
          state({
            phase: 'flight',
            aerial: { ...air, rolls: count },
            rhythm: { clock: count, held: false, index: 0, side: 1, streak: count, last },
          }),
          1,
        );
      };
      roll(1, 100);
      expect(play.view.trickAward?.points).toBe(base + 100);
      roll(2, 125);
      expect(play.view.trickAward?.points).toBe(base / 4 + 125);
      expect(play.view.score).toBe(base * 1.25 + 225);
      expect(play.finish()).not.toHaveProperty('trickAward');
    },
  );
  it('keeps simultaneous precision deployment points out of a roll verdict', () => {
    const play = new ParkRun('skydive');
    const last = { id: 1, at: 4, streak: 1, grade: 'good', trick: 'barrel', points: 60 } as const;
    play.observe(
      state({
        phase: 'opening',
        aerial: { ...air, rolls: 1, manualM: 1100 },
        rhythm: { clock: 4, held: false, index: 0, side: 1, streak: 1, last },
      }),
      4,
    );
    expect(play.view).toMatchObject({
      score: 560,
      trickAward: { id: 1, points: 260 },
      moves: { roll: { points: 200 }, precision: { points: 300 }, good: { points: 60 } },
    });
  });
  it('only credits the pump when the load and release belong to the same sweep', () => {
    const play = new ParkRun('swing');
    const step = (angle: number, trim: number, pass: number) =>
      play.observe(state({ phase: 'swing', swingArc: { angle, trim, pass } }), 0.15);
    step(-1, 0, 0);
    step(0.06, 1, 0);
    step(0.95, 0, 1);
    step(-0.12, 0, 1);
    step(-1, -1, 2);
    expect(play.view.moves.pump).toBeUndefined();
    step(0.05, 1, 2);
    step(0.97, -1, 3);
    step(0.89, -1, 3);
    expect(play.view.moves.pump).toEqual({ points: 180, count: 1 });
    expect(play.view.mastered).toBe(true);
  });
  it('caps guided wall repetitions, leaves tricks available, and adds one landing', () => {
    const play = new ParkRun('bungee');
    const t = {
      bounces: 20,
      wallSteps: 99,
      wallKicks: 8,
      steps: 0,
      flips: 0,
      twists: 0,
      landed: false,
      atExit: false,
      heightM: 0,
      maxHeightM: 12,
      score: 0,
    };
    for (let i = 0; i < 15; i++) play.observe(state({ phase: 'rebound', trampoline: t }), 0.1);
    expect(play.view).toMatchObject({ score: 855, mastered: false, hint: 'trick' });
    play.observe(state({ phase: 'rebound', trampoline: { ...t, flips: 1 } }), 0.7);
    expect(play.view).toMatchObject({ score: 955, mastered: true, hint: 'settle' });
    expect(
      play.observe(state({ phase: 'net', trampoline: { ...t, flips: 1, landed: true } }), 0.2)
        ?.score,
    ).toBe(1455);
  });
  it('combines both rotations of a full-in and excludes a simultaneous rebound', () => {
    const play = new ParkRun('bungee');
    const last = {
      id: 1,
      at: 4,
      streak: 1,
      grade: 'perfect',
      trick: 'fullIn',
      points: 300,
    } as const;
    const trampoline = {
      bounces: 1,
      wallKicks: 0,
      steps: 0,
      flips: 2,
      twists: 1,
      landed: false,
      atExit: false,
      heightM: 6,
      maxHeightM: 12,
      score: 300,
    };
    const rhythm = { clock: 4, held: false, index: 0, side: 1, streak: 1, last } as const;
    play.observe(state({ phase: 'fall', trampoline, rhythm }), 4);
    expect(play.view).toMatchObject({ score: 600, trickAward: { id: 1, points: 575 } });
    const miss = { ...last, id: 2, grade: 'miss', points: 0, streak: 0 } as const;
    play.observe(
      state({
        phase: 'fall',
        trampoline: { ...trampoline, flips: 3, score: 400 },
        rhythm: { ...rhythm, last: miss, streak: 0 },
      }),
      0.5,
    );
    expect(play.view).toMatchObject({ score: 700, trickAward: { id: 2, points: 0 } });
  });
  it('requires uninterrupted lengths for all three strokes and a real resurfacing', () => {
    const play = new ParkRun('pool');
    const leg = (
      stroke: NonNullable<AircraftActionStatus['stroke']>,
      travelM: number,
      depthM = 0,
    ) =>
      play.observe(
        state({
          phase: 'swim',
          pool: { swimming: true, rim: false },
          stroke,
          travelM,
          depthM,
        }),
        0.25,
      );
    leg('crawl', 1.9);
    leg('breast', 2.4);
    leg('crawl', 3.6);
    expect(play.view.score).toBe(0);
    leg('crawl', 5.6);
    leg('crawl', 10);
    expect(play.view.hint).toBe('stroke');
    leg('breast', 13);
    leg('butterfly', 16);
    expect(play.view.hint).toBe('submerge');
    leg('butterfly', 16, 1.12);
    expect(play.view.hint).toBe('rise');
    leg('butterfly', 16, 0.14);
    expect(play.finish()).toMatchObject({ score: 390, mastered: true, distanceM: 16 });
  });
  it('requires dwelling at distinct overlooks rather than tapping through views', () => {
    const play = new ParkRun('promenade');
    for (const overlook of ['panorama', 'lounge', 'panorama', 'lounge'] as const) {
      play.observe(state({ overlook, travelM: 16 }), 0.7);
    }
    expect(play.view.score).toBe(100);
    play.observe(state({ overlook: 'lounge', travelM: 16 }), 0.65);
    play.observe(state({ overlook: 'tea', travelM: 16 }), 1.26);
    expect(play.finish()).toMatchObject({ score: 300, mastered: true });
  });
});
