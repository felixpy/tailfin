import { Vector3 } from 'three/webgpu';
import { expect, it } from 'vitest';
import type { MotionControls } from '@/plugins/sdk';
import { buttonOf, type Beat } from '@/plugins/sdk/rhythm';
import { createFall, result } from '@/plugins/builtin/skypark/bungee-motion';

const idle: MotionControls = {
  rollAxis: 0,
  pitchAxis: 0,
  throttleAxis: 0,
  rudderAxis: 0,
  level: false,
};
const calm = new Vector3();
const tau = 2 * Math.PI;

function flight(hz = 60, side = 1, wind = calm) {
  const fall = createFall(() => (side < 0 ? 0.25 : 0.75));
  const { state, rhythm } = fall;
  fall.jump(8600);
  function tick(offset = 0) {
    const { phrase, index, clock } = rhythm.view;
    const note = phrase?.notes[index];
    const due = note && phrase && clock >= note.at + offset * phrase.window - 0.5 / hz;
    if (due) {
      const key = buttonOf(note);
      if (key === 'both') throw new Error('A bed routine needs one button at a time');
      if (!rhythm.view.partial || clock - rhythm.view.partial.at >= 0.115) {
        fall.technique(note.kind !== 'release', key);
        if (note.kind !== 'hold') fall.technique(false, key);
      }
    }
    fall.step(1 / hz, idle, wind);
  }
  function until(successes: number) {
    for (let i = 0; i < hz * 30 && !(rhythm.active && rhythm.view.streak === successes); i++)
      tick();
    const phrase = rhythm.view.phrase;
    if (!phrase) throw new Error('Expected another wall run');
    return phrase;
  }
  function at(note: Beat) {
    fall.step(note.at - state.time, idle, wind);
  }
  return { ...fall, tick, until, at };
}

it.each([
  [24, -1, -0.37, -0.8],
  [60, 1, 0, 0],
  [144, -1, 0.37, 0.8],
  [240, 1, -0.37, 0],
] as const)(
  'plays six wall figures without leaving the practice line at %i Hz',
  (hz, side, drift, offset) => {
    const { state, rhythm, tick } = flight(hz, side, new Vector3(drift, 0, drift));
    const figures: string[] = [];
    const grades: string[] = [];
    let doubleTurns = 0,
      twistTurns = 0,
      earlyTwist = 0,
      firstTuck = 1,
      spread = 0;
    let lead = Infinity;
    let clearance = Infinity,
      air = Infinity,
      last = 0;
    for (let i = 0; i < hz * 27; i++) {
      const phase = state.phase;
      const id = rhythm.view.last?.id;
      tick(offset);
      const phrase = rhythm.view.phrase;
      if (phrase) lead = Math.min(lead, phrase.notes[0]!.at - phrase.announcedAt!);
      if (state.figure) {
        clearance = Math.min(clearance, state.height);
        spread = Math.max(spread, Math.abs(state.pitch), Math.abs(state.lean), state.wallKick);
        if (state.figure === 'doubleBack' || state.figure === 'fullIn') {
          const turns = state.flip.angle / tau;
          doubleTurns = Math.max(doubleTurns, turns);
          if (Math.abs(turns - 1) < 0.05) firstTuck = Math.min(firstTuck, state.flip.tuck);
          if (state.figure === 'fullIn') {
            twistTurns = Math.max(twistTurns, (-side * state.twist.angle) / tau);
            if (turns < 1) earlyTwist = Math.max(earlyTwist, (-side * state.twist.angle) / tau);
          }
        }
      }
      const verdict = rhythm.view.last;
      if (verdict && verdict.id !== id) {
        figures.push(verdict.trick);
        grades.push(verdict.grade);
        last = verdict.at;
      }
      if (last && state.phase === 'compression' && phase !== state.phase) {
        air = Math.min(air, state.time - last);
        if (state.wallKicks === 6) break;
      }
    }
    expect(lead).toBeGreaterThan(1.2);
    expect(figures).toEqual(['frontFlip', 'backFlip', 'fullTwist', 'cork', 'doubleBack', 'fullIn']);
    expect(grades).toEqual(Array(6).fill(offset ? 'good' : 'perfect'));
    expect(rhythm.view.streak).toBe(6);
    expect(result(state)).toMatchObject({ flips: 7, twists: 3, wallKicks: 6 });
    expect(state.wallSteps).toBeGreaterThanOrEqual(24);
    expect(state.backDrop).toBe(1);
    expect(clearance).toBeGreaterThan(6);
    expect(air).toBeGreaterThan(0.5);
    expect(spread).toBeLessThan(0.051);
    expect(doubleTurns).toBeGreaterThan(1.99);
    expect(twistTurns).toBeCloseTo(1);
    expect(earlyTwist).toBeGreaterThan(0.96);
    expect(firstTuck).toBeCloseTo(1);
  },
);

it('announces the wall routine on descent and preserves it through bed contact and takeoff', () => {
  const { state, rhythm, tick, until } = flight();
  const cue = until(5);
  expect(state.phase).toBe('fall');
  const keys = (notes: readonly Beat[]) => notes.map((n) => [buttonOf(n), n.kind]);
  let phase = state.phase;
  let at = cue.notes[0]!.at;
  const phases = [phase];
  const adjustments: number[] = [];
  while (state.time < cue.notes[0]!.at - 0.05) {
    tick();
    if (state.phase !== phase) phases.push((phase = state.phase));
    const scheduled = rhythm.view.phrase!;
    expect(scheduled.announcedAt).toBe(cue.announcedAt);
    expect(keys(scheduled.notes)).toEqual(keys(cue.notes));
    adjustments.push(Math.abs(scheduled.notes[0]!.at - at));
    at = scheduled.notes[0]!.at;
  }
  expect(phases).toEqual(['fall', 'compression', 'rebound']);
  expect(Math.max(...adjustments)).toBeLessThan(0.025);
});

it('keeps a double unscored through its first rotation and discards it on return', () => {
  const { state, rhythm, tick, until, home, jump, step } = flight();
  expect(until(4).trick).toBe('doubleBack');
  const flips = state.flip.count;
  for (let i = 0; i < 180 && state.flip.angle < tau; i++) tick();
  expect(state.figure).toBe('doubleBack');
  expect(state.flip.count).toBe(flips);
  expect(rhythm.pending).toBe(true);
  expect(rhythm.view.streak).toBe(4);
  const before = rhythm.view;
  step(0, idle, calm);
  expect(rhythm.view).toEqual(before);
  home();
  expect(state.flip.count).toBe(flips);
  expect(rhythm.pending).toBe(false);
  expect(state.figure).toBeUndefined();
  jump(8600);
  expect(until(0).level).toBe(1);
  expect(result(state).flips).toBe(0);
});

it('rejects a wrong button and lets the next wall teach the same move', () => {
  const { state, rhythm, until, at, step, technique } = flight();
  const phrase = until(0);
  at(phrase.notes[0]!);
  technique(true, 'right');
  technique(false, 'right');
  step(0.44, idle, calm);
  expect(rhythm.view.last).toMatchObject({ reason: 'wrong', points: 0 });
  expect(state.pitch).toBe(0);
  expect(until(0).trick).toBe(phrase.trick);
  expect(state.wallKicks).toBe(1);
  expect(state.flip.count).toBe(0);
});

it('does not count a pre-held backflip note or let it take the rider over the lip', () => {
  const { state, rhythm, until, step, technique } = flight();
  const cue = until(1);
  expect(cue.trick).toBe('backFlip');
  const pressAt = cue.notes[0]!.at - cue.window - 0.08;
  step(pressAt - state.time, idle, calm);
  technique(true, 'left');
  step(0.75, idle, calm);
  technique(false, 'left');
  step(1.6, idle, calm);
  expect(rhythm.view.last).toMatchObject({ grade: 'miss', points: 0 });
  expect(state.wallKicks).toBe(2);
  expect(state.flip.count).toBe(1);
  expect(state.standing).toBe(false);
  expect(until(0).trick).toBe('frontFlip');
});

it('preserves a deliberate return and offers no trick when steering away on the bed', () => {
  const { state, rhythm, jump, step } = flight();
  step(2.73, idle, calm);
  step(2.6, { ...idle, pitchAxis: -1 }, calm);
  expect(result(state).landed).toBe(true);
  expect(rhythm.view.last).toBeUndefined();
  jump(8600);
  step(2.23, idle, calm);
  step(0.78, { ...idle, pitchAxis: 1 }, calm);
  expect(rhythm.active).toBe(false);
});

it.each(['drop', 'late', 'stop'])('does not launch a double on %s', (action) => {
  const { state, rhythm, until, tick, step, technique, stop } = flight();
  const cue = until(4);
  expect(cue.trick).toBe('doubleBack');
  const before = result(state);
  const deadline = cue.notes.find((n) => n.kind === 'hold')!.at + cue.window;
  while (state.time < deadline && !rhythm.view.held) tick();
  expect(rhythm.view.held).toBe(true);
  if (action === 'drop') technique(false);
  if (action === 'stop') stop();
  step(1.1, idle, calm);
  expect(rhythm.pending || rhythm.active).toBe(false);
  step(1.3, idle, calm);
  expect(rhythm.pending).toBe(false);
  const next = rhythm.view.phrase;
  expect(rhythm.active).toBe(action !== 'stop');
  expect(rhythm.view.last?.grade).toBe(action === 'stop' ? 'perfect' : 'miss');
  expect(next?.level).toBe(action === 'stop' ? undefined : 2);
  expect(next && next.announcedAt! > cue.notes.at(-1)!.at).toBe(
    action === 'stop' ? undefined : true,
  );
  expect(rhythm.view.streak).toBe(action === 'stop' ? 4 : 0);
  expect(state.figure).toBeUndefined();
  expect(result(state)).toMatchObject({ flips: before.flips, twists: before.twists });
});
