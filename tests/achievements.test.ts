import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { awards, completedActivity, progressOf } from '@/gameplay/achievements';
import type { ActionResult, AircraftActionStatus } from '@/gameplay/aircraft-action';
import { parkActivities, type RunResult } from '@/gameplay/challenges/catalog';
import { readProgress, recordMilestone, recordRun } from '@/platform/storage/achievements';
import { storageCatalog } from '@/platform/storage/catalog';

const [key] = storageCatalog.settings.achievements;
const data = new Map<string, string>();
const read = vi.fn<Storage['getItem']>((name) => data.get(name) ?? null);
const write = vi.fn<Storage['setItem']>((name, value) => {
  data.set(name, value);
});

beforeEach(() => {
  data.clear();
  write.mockClear();
  vi.stubGlobal('localStorage', { getItem: read, setItem: write });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function jump(overrides: Partial<ActionResult> = {}, aircraft = 'sky-gate') {
  return {
    type: 'jump' as const,
    aircraft,
    result: Object.freeze({
      exit: 0 as const,
      wingsuit: true,
      durationS: 80,
      dropM: 4200,
      distanceM: 3200,
      maxSpeedMps: 65,
      deploymentM: 800,
      automatic: true,
      ...overrides,
    }),
  };
}

describe('Jump records', () => {
  it('counts each result once and keeps the first unlock time', () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(500);
    const event = jump();
    expect(recordMilestone(event)).toMatchObject({
      earned: ['first'],
      personalBest: true,
      previousBest: 0,
    });
    clock.mockReturnValue(900);
    expect(recordMilestone({ ...event })).toMatchObject({ earned: [], personalBest: false });
    expect(write).toHaveBeenCalledTimes(1);
    expect(recordMilestone(jump())).toMatchObject({
      earned: [],
      personalBest: false,
      previousBest: 3200,
    });
    expect(readProgress()).toMatchObject({ jumps: 2, unlocked: { first: 500 } });
  });

  it('keeps separate bests and counts only a single wingsuit flight for distance', () => {
    recordMilestone(jump());
    expect(recordMilestone(jump({ wingsuit: false, distanceM: 6100 }))).toMatchObject({
      earned: ['both'],
      personalBest: true,
      previousBest: 0,
    });
    expect(recordMilestone(jump({ distanceM: 3000 })).earned).toEqual([]);
    expect(progressOf(readProgress(), 'distance')).toEqual({ value: 3200, target: 5000 });
    expect(recordMilestone(jump({ distanceM: 5000 }))).toMatchObject({
      earned: ['distance'],
      personalBest: true,
      previousBest: 3200,
    });
    expect(readProgress().best).toEqual({ wing: 5000, dive: 6100 });
  });

  it('counts vertical dives and compares unrounded wingsuit distances', () => {
    recordMilestone(jump({ wingsuit: false, distanceM: 0 }, 'nadir'));
    expect(recordMilestone(jump({ distanceM: 4999.99 })).earned).toEqual(['both']);
    const record = recordMilestone(jump({ distanceM: 5000.1 }));
    expect(record.earned).toEqual(['distance']);
    expect(record.progress.best).toEqual({ dive: 0, wing: 5000.1 });
    expect(readProgress()).toEqual(record.progress);
  });

  it.each([1000, 1200])('includes the manual deployment boundary at %d m', (deploymentM) => {
    expect(recordMilestone(jump({ automatic: false, deploymentM })).earned).toEqual([
      'first',
      'manual',
      'precision',
    ]);
  });

  it('excludes auto-open, missing and out-of-band deployment heights', () => {
    recordMilestone(jump({ deploymentM: 1100 }));
    recordMilestone(jump({ automatic: false, deploymentM: null }));
    expect(Object.keys(readProgress().unlocked)).toEqual(['first']);
    expect(recordMilestone(jump({ automatic: false, deploymentM: 999 })).earned).toEqual([
      'manual',
    ]);
    expect(recordMilestone(jump({ automatic: false, deploymentM: 1201 })).earned).toEqual([]);
  });

  it('counts distinct exits per ship and unlocks the tenth landing once', () => {
    for (const aircraft of ['nadir', 'sky-gate', 'corona']) {
      recordMilestone(jump({}, aircraft));
      recordMilestone(jump({}, aircraft));
    }
    expect(progressOf(readProgress(), 'fleet')).toEqual({ value: 3, target: 3 });
    expect(progressOf(readProgress(), 'exits')).toEqual({ value: 3, target: 6 });
    for (const aircraft of ['nadir', 'sky-gate', 'corona'])
      recordMilestone(jump({ exit: 1 }, aircraft));
    expect(Object.keys(readProgress().unlocked)).toEqual(['first', 'fleet', 'exits']);
    expect(recordMilestone(jump()).earned).toEqual(['ten']);
    expect(recordMilestone(jump()).earned).toEqual([]);
    expect(progressOf(readProgress(), 'ten')).toEqual({ value: 10, target: 10 });
    expect(readProgress().jumps).toBe(11);
  });
});

describe('Activity records', () => {
  const label = { en: 'Result' };
  function observe(
    aircraft: string,
    activeExperience: string,
    status: Partial<AircraftActionStatus>,
  ) {
    const result = completedActivity(aircraft, {
      following: true,
      busy: false,
      elapsedSeconds: 45,
      phase: 'complete',
      activeExperience,
      ...status,
    });
    if (!result) return;
    expect(recordMilestone({ type: 'activity', result }).earned).toEqual([]);
  }

  it('ignores selection, unfinished runs and results from unrelated activities or aircraft', () => {
    observe('selene', 'dive', { phase: 'water', diveScore: 90, entryErrorDeg: 5 });
    observe('selene', 'elevator', { phase: 'boarding', destination: 'sky-gate' });
    observe('selene', 'elevator', { phase: 'descending', destination: 'corona' });
    observe('selene', 'elevator', { phase: 'docked', destination: 'unknown' });
    observe('selene', 'capsule', { phase: 'canopy', recoveryMissM: 25 });
    observe('selene', 'capsule', { prompt: { label, distanceM: 0 } });
    observe('nadir', 'swing', { phase: 'docking', swingPeakDeg: 68 });
    observe('nadir', 'bungee', { phase: 'recovery', prompt: { label, dropM: 54 } });
    observe('sky-gate', 'freedive', { phase: 'return', maxDepthM: 30.5 });
    observe('nadir', 'freedive', { following: false, maxDepthM: 23 });
    observe('selene', 'freedive', { maxDepthM: 22 });
    observe('nadir', 'capsule', { recoveryMissM: 100 });
    observe('corona', 'skydive', { prompt: { label, dropM: 3500 } });
    expect(write).not.toHaveBeenCalled();
    expect(readProgress().activities).toBeUndefined();
  });

  it('keeps each voluntary figure separate even when the straight entry has a higher score', () => {
    const finish = (
      diveForm: NonNullable<AircraftActionStatus['diveForm']>,
      diveScore: number,
      entryErrorDeg: number,
    ) => {
      observe('selene', 'dive', { phase: 'finish', diveForm, diveScore, entryErrorDeg });
    };
    finish('layout', 99, 1);
    finish('tuck', 82, 17);
    finish('pike', 85, 10);
    finish('tuck', 82, 12);
    finish('pike', 56, 25);
    expect(readProgress().activities).toEqual({
      stations: [],
      platform: { score: 99, errorDeg: 1 },
      figures: {
        layout: { score: 99, errorDeg: 1 },
        pike: { score: 85, errorDeg: 10 },
        tuck: { score: 82, errorDeg: 12 },
      },
    });
  });

  it('keeps score and error from the same dive and preserves legacy freefall records', () => {
    const legacy = recordMilestone(jump({ wingsuit: false })).progress;
    const dive = (diveScore: number, entryErrorDeg: number) =>
      observe('selene', 'dive', { phase: 'finish', diveScore, entryErrorDeg });
    dive(0, 110);
    expect(readProgress().activities?.platform).toEqual({ score: 0, errorDeg: 110 });
    dive(91, 5);
    dive(90, 1);
    dive(91, 6);
    dive(91, 4);
    dive(91, 4);
    expect(readProgress()).toEqual({
      ...legacy,
      activities: { stations: [], platform: { score: 91, errorDeg: 4 } },
    });
    expect(write).toHaveBeenCalledTimes(4);
  });

  it('records each elevator arrival once before automatic transfer, separately from bridge visits', () => {
    for (const destination of ['sky-gate', 'nadir', 'nadir', 'corona', 'sky-gate']) {
      observe('selene', 'elevator', {
        phase: 'docked',
        busy: true,
        destination,
        transferReady: false,
      });
    }
    expect(readProgress()).toMatchObject({
      activities: { stations: ['sky-gate', 'nadir', 'corona'] },
      bridges: [],
      unlocked: {},
    });
    expect(write).toHaveBeenCalledTimes(3);
  });

  const tricks = (score: number) => ({
    bounces: 2,
    flips: 1,
    twists: 0,
    steps: 3,
    wallKicks: 0,
    heightM: 0,
    maxHeightM: 21,
    landed: true,
    atExit: false,
    score,
  });
  it('keeps top crossing speed and scores only on the net or the deck', () => {
    observe('corona', 'bungee', { phase: 'rebound', trampoline: tricks(1500) });
    for (const n of [303, 303, 301, 306]) {
      observe('corona', 'bungee', { phase: n === 306 ? 'complete' : 'net', trampoline: tricks(n) });
      observe('sky-gate', 'swing', { swingSpeedMps: n / 10 });
    }
    expect(write).toHaveBeenCalledTimes(4);
    expect(readProgress().activities).toEqual({
      stations: [],
      trampolineScore: 306,
      swingSpeedMps: 30.6,
    });
    recordMilestone(jump());
    expect(readProgress().activities?.trampolineScore).toBe(306);
    expect(readProgress().jumps).toBe(1);
  });

  it('rejects malformed samples and sanitises stored activities independently', () => {
    observe('selene', 'dive', { phase: 'finish', diveScore: 101, entryErrorDeg: 0 });
    observe('selene', 'dive', { phase: 'finish', diveScore: 80, entryErrorDeg: NaN });
    observe('nadir', 'swing', { swingSpeedMps: Infinity });
    observe('corona', 'bungee', { trampoline: tricks(0.5) });
    observe('nadir', 'freedive', { maxDepthM: -1 });
    observe('selene', 'capsule', { recoveryMissM: -4 });
    expect(write).not.toHaveBeenCalled();
    data.set(
      key,
      JSON.stringify({
        jumps: 7,
        unlocked: { first: 50 },
        activities: {
          stations: ['nadir', 'nadir', 'unknown'],
          platform: { score: 101, errorDeg: 0 },
          maxDepthM: 0,
          bungeeDropM: '55',
          swingSpeedMps: 200,
          trampolineScore: -5,
          recoveryMissM: 0,
        },
      }),
    );
    expect(readProgress()).toMatchObject({ jumps: 7, unlocked: { first: 50 } });
    expect(readProgress().activities).toEqual({ stations: ['nadir'] });
  });
});

describe('Local achievement storage', () => {
  it('ignores retired activities and awards without rewriting a saved flight log on read', () => {
    const current = {
      jumps: 5,
      best: { wing: 3412, dive: 382 },
      modes: ['wing', 'dive'],
      exits: ['corona:1'],
      bridges: ['nadir'],
      unlocked: { first: 500 },
      activities: {
        trampolineScore: 310,
        platform: { score: 83, errorDeg: 7 },
        swingSpeedMps: 91,
        stations: ['sky-gate'],
      },
    };
    data.set(
      key,
      JSON.stringify({
        ...current,
        unlocked: { ...current.unlocked, retired: 600 },
        activities: { ...current.activities, retired: { score: 8901 } },
      }),
    );
    expect(readProgress()).toEqual(current);
    expect(write).not.toHaveBeenCalled();
    vi.spyOn(Date, 'now').mockReturnValue(700);
    expect(recordMilestone({ type: 'window' }).earned).toEqual(['window']);
    expect(readProgress()).toEqual({
      ...current,
      unlocked: { ...current.unlocked, window: 700 },
    });
  });

  it('writes each distinct visit once, including partial bridge progress', () => {
    for (const aircraft of ['selene', 'sky-gate', 'sky-gate', 'corona', 'nadir', 'nadir']) {
      recordMilestone({ type: 'bridge', aircraft });
    }
    expect(write).toHaveBeenCalledTimes(3);
    expect(Object.keys(readProgress().unlocked)).toEqual(['bridges']);
    for (const type of ['quarters', 'window', 'photo'] as const) {
      expect(recordMilestone({ type }).earned).toEqual([type]);
      expect(recordMilestone({ type }).earned).toEqual([]);
      expect(progressOf(readProgress(), type)).toEqual({ value: 1, target: 1 });
    }
    expect(write).toHaveBeenCalledTimes(6);
  });

  it('uses fresh defaults for malformed JSON and retains only known, valid fields', () => {
    data.set(key, '{');
    const blank = readProgress();
    expect(awards.every((id) => progressOf(blank, id).value === 0)).toBe(true);
    data.set(
      key,
      JSON.stringify({
        jumps: -3,
        unlocked: { first: -1, manual: 'old', unknown: 1, photo: 50 },
        modes: ['dive', 'dive', 'extra'],
        exits: ['nadir:0', 'nadir:0', 'nadir:2'],
        bridges: ['selene', 'nadir', 'nadir'],
        best: { wing: -5, dive: 180 },
      }),
    );
    expect(readProgress()).toEqual({
      jumps: 0,
      unlocked: { photo: 50 },
      modes: ['dive'],
      exits: ['nadir:0'],
      bridges: ['nadir'],
      best: { wing: 0, dive: 180 },
    });
  });

  it('keeps progress in memory while storage is blocked and saves on the next change', () => {
    read.mockImplementationOnce(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });
    write.mockImplementationOnce(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });
    const record = recordMilestone({ type: 'window' });
    expect(record.saved).toBe(false);
    record.progress.unlocked = {};
    expect(recordMilestone({ type: 'window' })).toMatchObject({ saved: false, earned: [] });
    expect(write).toHaveBeenCalledTimes(1);
    expect(recordMilestone(jump()).saved).toBe(true);
    expect(Object.keys(readProgress().unlocked)).toEqual(['first', 'window']);
    expect(data.get(key)).toContain('window');
  });
});

describe('Challenge log', () => {
  function attempt(overrides: Partial<RunResult> = {}): RunResult {
    return Object.freeze({
      activity: 'wingsuit',
      score: 80,
      moves: { carve: { count: 1, points: 80 } },
      bestChain: 1,
      seconds: 48.125,
      topSpeedMps: 78.25,
      distanceM: 5391.5,
      mastered: false,
      end: 'early',
      ...overrides,
    });
  }

  it('banks early exits once without awarding completions or replacing legacy records', () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(500);
    recordMilestone(jump());
    const legacy = recordMilestone({
      type: 'activity',
      result: { kind: 'station', value: 'nadir' },
    }).progress;
    expect(legacy.runs).toBeUndefined();
    const run = attempt();
    const first = recordRun('sky-gate', run);
    expect(first).toMatchObject({ personalBest: true, previousBest: 0, saved: true });
    expect(readProgress()).toEqual({
      ...legacy,
      runs: {
        best: { wingsuit: 80 },
        mastered: {},
        recent: [{ ...run, aircraft: 'sky-gate', at: 500 }],
      },
    });
    clock.mockReturnValue(900);
    expect(recordRun('corona', run)).toMatchObject({
      progress: first.progress,
      personalBest: false,
    });
    expect(write).toHaveBeenCalledTimes(3);
    const elevator = attempt({
      activity: 'elevator',
      moves: { port: { count: 1, points: 100 } },
      score: 100,
    });
    recordRun('selene', elevator);
    expect(readProgress()).toMatchObject(legacy);
    const beforeVisit = readProgress().runs;
    recordMilestone({ type: 'activity', result: { kind: 'station', value: 'corona' } });
    expect(readProgress().runs).toEqual(beforeVisit);
    expect(readProgress().activities?.stations).toEqual(['nadir', 'corona']);
  });

  it('compares attempts across aircraft and keeps the first mastery independently of the best score', () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1000);
    const mastered = attempt({
      mastered: true,
      score: 330,
      bestChain: 2,
      moves: { switchback: { count: 1, points: 180 }, pullout: { count: 1, points: 150 } },
    });
    expect(recordRun('corona', mastered)).toMatchObject({ firstMastery: true, personalBest: true });
    clock.mockReturnValue(2000);
    expect(recordRun('nadir', { ...mastered, end: 'complete' })).toMatchObject({
      firstMastery: false,
      personalBest: false,
      previousBest: 330,
    });
    clock.mockReturnValue(3000);
    recordRun('nadir', attempt({ score: 400, moves: { carve: { count: 5, points: 400 } } }));
    expect(readProgress().runs).toEqual({
      best: { wingsuit: 400 },
      mastered: { wingsuit: 1000 },
      recent: [
        expect.objectContaining({ score: 400, at: 3000 }),
        { ...mastered, end: 'complete', aircraft: 'nadir', at: 2000 },
        { ...mastered, aircraft: 'corona', at: 1000 },
      ],
    });
  });

  it('logs scoreless play for every activity and caps recent attempts without losing older records', () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(500);
    const dive = attempt({
      activity: 'dive',
      score: 90,
      moves: { entry: { count: 1, points: 90 } },
      end: 'complete',
      mastered: true,
    });
    recordRun('selene', dive);
    for (let i = 1; i <= 24; i++) {
      clock.mockReturnValue(500 + i);
      const activity = parkActivities[i % parkActivities.length]!;
      const empty = attempt({ activity, score: 0, bestChain: 0, moves: {} });
      expect(recordRun('sky-gate', empty).personalBest).toBe(false);
    }
    recordRun('selene', dive);
    const runs = readProgress().runs;
    expect(runs?.recent.map((run) => run.at)).toEqual(
      Array.from({ length: 20 }, (_, i) => 524 - i),
    );
    expect(runs?.mastered).toEqual({ dive: 500 });
    expect(runs?.best).toEqual(
      Object.fromEntries(parkActivities.map((id) => [id, id === 'dive' ? 90 : 0])),
    );
    expect(write).toHaveBeenCalledTimes(25);
  });

  it('filters damaged summaries, attempts and moves without rewriting good data on read', () => {
    const row = { ...attempt(), at: 500, aircraft: 'old-ship' };
    const invalid = [
      { activity: 'retired' },
      { aircraft: 'constructor' },
      { at: 0 },
      { at: 9e15 },
      { end: 'lost' },
      { score: -1 },
      { score: 0.1 },
      { seconds: null },
      { distanceM: '1' },
      { topSpeedMps: -80 },
      { mastered: 1 },
      { bestChain: 6 },
      { moves: [] },
    ];
    data.set(
      key,
      JSON.stringify({
        jumps: 5,
        runs: {
          best: { retired: 200, wingsuit: -8, pool: 300, dive: '100' },
          mastered: { pool: 100, unknown: 234, skydive: -1, wingsuit: 3.5 },
          recent: [
            null,
            ...invalid.map((values) => ({ ...row, ...values })),
            {
              ...row,
              moves: {
                ...row.moves,
                old: { count: 1, points: 150 },
                roll: { count: 0, points: 100 },
                manual: { count: 1, points: -20 },
              },
            },
            ...Array.from({ length: 22 }, (_, i) => ({ ...row, at: 499 - i })),
          ],
        },
      }),
    );
    const progress = readProgress();
    expect(progress.jumps).toBe(5);
    expect(progress.runs?.best).toEqual({ wingsuit: 80, pool: 300 });
    expect(progress.runs?.mastered).toEqual({ pool: 100 });
    expect(progress.runs?.recent).toHaveLength(20);
    expect(progress.runs?.recent[0]).toEqual(row);
    expect(progress.runs?.recent[19]?.at).toBe(481);
    expect(write).not.toHaveBeenCalled();
  });

  it('never awards a bad sample or consumes a result before its aircraft is valid', () => {
    const run = attempt();
    expect(recordRun('', run).saved).toBe(false);
    expect(recordRun('corona', attempt({ score: NaN, mastered: true })).firstMastery).toBe(false);
    expect(recordRun('corona', attempt({ seconds: Infinity })).saved).toBe(false);
    expect(readProgress().runs).toBeUndefined();
    expect(write).not.toHaveBeenCalled();
    expect(recordRun('corona', run).personalBest).toBe(true);
    expect(write).toHaveBeenCalledTimes(1);
  });

  it('preserves distinct attempts made with storage disabled and persists both when it returns', () => {
    const blocked = (): never => {
      throw new DOMException('Blocked', 'SecurityError');
    };
    read.mockImplementationOnce(blocked);
    write.mockImplementationOnce(blocked);
    const first = attempt();
    expect(recordRun('corona', first).saved).toBe(false);
    expect(data.has(key)).toBe(false);
    expect(readProgress().runs?.recent).toHaveLength(1);
    expect(recordRun('corona', { ...first })).toMatchObject({
      saved: true,
      previousBest: 80,
      personalBest: false,
    });
    expect(readProgress().runs?.recent).toHaveLength(2);
    expect(data.get(key)).toContain('"wingsuit"');
  });

  it('keeps one immutable snapshot while storage is full and flushes it with the next milestone', () => {
    recordMilestone(jump());
    write.mockImplementationOnce(() => {
      throw new DOMException('Full', 'QuotaExceededError');
    });
    const run = attempt();
    const first = recordRun('corona', run);
    expect(first.saved).toBe(false);
    run.moves.carve!.points = 999;
    first.progress.runs!.recent.length = 0;
    expect(recordRun('corona', run).saved).toBe(false);
    expect(write).toHaveBeenCalledTimes(2);
    expect(readProgress().runs?.recent[0]).toMatchObject(attempt());
    expect(recordMilestone({ type: 'window' }).saved).toBe(true);
    expect(readProgress().runs?.recent).toHaveLength(1);
    expect(readProgress().jumps).toBe(1);
    expect(data.get(key)).toContain('"wingsuit"');
  });
});
