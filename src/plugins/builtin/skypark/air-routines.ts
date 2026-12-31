import { SportRhythm, shuffleBag } from './phrasing';
import {
  beat,
  doubleBeat,
  hold,
  release,
  type BeatKey,
  type TrickButton,
} from '@/plugins/sdk/rhythm';
import type { JumpPose } from './spec';

type Roll = 'barrel' | 'reverseRoll' | 'doubleRoll' | 'switchRoll';
type Cue = BeatKey | 'hold' | 'release';
type Side = -1 | 1;

const circle = Math.PI * 2;
const floorM = 1500;
const ease = (t: number) => t * t * (3 - 2 * t);

function routine(wing: boolean, level: number, streak: number, last: Side, variation: number) {
  const sequence = (trick: Roll, step: number, ...keys: Cue[]) => ({ trick, step, keys });
  const opposite = last === 1 ? 'A' : 'D';
  const same = last === 1 ? 'D' : 'A';
  if (level === 1) {
    if (streak) return sequence('barrel', 0.78, 'X', opposite);
    if (variation < 0) return sequence('barrel', 0.85, 'X');
    if (variation % 3 === 0) return sequence('barrel', 0.72, 'hold', 'release');
    if (variation % 3 === 1) return sequence('barrel', 0.65, opposite, 'X');
    return sequence('barrel', 0.81, 'X', same);
  }
  if (streak >= 6) {
    const step = wing ? 0.48 : 0.43;
    switch (variation) {
      case 0:
        return sequence('switchRoll', step, 'X', same, opposite, 'hold', 'release');
      case 1:
        return sequence('reverseRoll', step, 'hold', 'release', opposite, 'W');
      case 2:
        return sequence('doubleRoll', step, 'X', same, 'S', 'hold', 'release');
      case 3:
        return sequence('switchRoll', step, 'X', opposite, 'W', same);
      case 4:
        return sequence('doubleRoll', step, 'X', opposite, 'S', 'W');
      default:
        return sequence('reverseRoll', step, same, 'hold', 'release', opposite);
    }
  }

  if (wing) {
    if (level === 2)
      return streak % 2
        ? sequence('reverseRoll', 0.64, 'X', same, opposite, 'hold', 'release')
        : sequence('barrel', 0.68, 'X', same, 'W', 'hold', 'release');
    return streak % 2
      ? sequence('switchRoll', 0.48, 'X', same, opposite, 'hold', 'release')
      : sequence('switchRoll', 0.52, 'X', opposite, same, 'hold', 'release');
  }

  if (level === 2)
    return streak % 2
      ? sequence('doubleRoll', 0.55, 'X', opposite, 'S', 'hold', 'release')
      : sequence('reverseRoll', 0.6, 'X', opposite, 'hold', 'release');
  return streak % 2
    ? sequence('switchRoll', 0.43, 'X', opposite, same, 'hold', 'release')
    : sequence('doubleRoll', 0.45, 'X', same, 'S', 'hold', 'release');
}

export function createAirRoutines(state: JumpPose & { vy: number }, random = Math.random) {
  const wing = state.wingsuit;
  const rhythm = new SportRhythm(random);
  const variation = shuffleBag(6, random);
  let taught = false;
  let clearance = 0;
  let nextCue = 2.25;
  let ready = 1.25;
  let lastSide: Side = 1;
  let rolls = 0;
  let rotation: { trick: Roll; side: Side; start: number; duration: number } | undefined;
  let recovery = 0;
  let stopped = 0;
  const trim = { bank: 0, pitch: 0, rotation: 0 };

  function durationOf(trick: Roll) {
    const single = wing ? 1.48 : 1.16;
    return single * (trick === 'switchRoll' ? 1.84 : trick === 'doubleRoll' ? 1.6 : 1);
  }

  function hasRoom(seconds: number) {
    return clearance >= seconds * Math.max(wing ? 25 : 58, -state.vy);
  }

  function start(trick: Roll, side: Side) {
    const duration = durationOf(trick);
    rotation = { trick, side, start: state.time, duration };
    ready = state.time + duration + 0.85;
    nextCue = ready + 0.1;
  }

  function plan() {
    const { trick, step, keys } = routine(
      wing,
      rhythm.level,
      rhythm.view.streak,
      lastSide,
      taught ? variation() : -1,
    );
    const first = state.time + (rhythm.level === 1 ? 2.2 : 1.9);
    const remaining = first - state.time + (keys.length - 1) * step + durationOf(trick) + 0.3;
    if (!hasRoom(remaining)) {
      nextCue = state.time + 0.5;
      return;
    }
    taught = true;
    const notes = keys.map((key, i) => {
      const at = first + i * step;
      if (i === 0 && (trick === 'doubleRoll' || trick === 'switchRoll')) return doubleBeat('X', at);
      return key === 'hold' ? hold(at) : key === 'release' ? release(at) : beat(key, at);
    });
    rhythm.plan(trick, notes, step, (side) => {
      start(trick, keys.length === 1 && state.turn < -0.1 ? -1 : side);
      return 'pending';
    });
  }

  function canRoll() {
    return (
      state.time >= ready &&
      rhythm.level === 1 &&
      !rhythm.active &&
      !rhythm.busy &&
      hasRoom(durationOf('barrel'))
    );
  }

  function roll() {
    if (!canRoll()) return false;
    rhythm.cancel();
    start('barrel', state.turn < -0.1 ? -1 : 1);
    return true;
  }

  function technique(pressed: boolean, button: TrickButton = 'right') {
    const consumed = rhythm.technique(pressed, button);
    if (pressed && button === 'right' && !consumed && canRoll()) roll();
    else if (consumed && !rhythm.active && !rotation) retry();
  }

  function retry() {
    ready = state.time + 0.6;
    nextCue = state.time + 1.15;
  }

  function check(aglM: number) {
    const remaining = state.phase === 'flight' ? Math.max(0, aglM - floorM) : 0;
    if (clearance && !remaining) {
      const angle = state.rollRad ?? 0;
      stopped = state.time;
      recovery = Math.atan2(Math.sin(angle), Math.cos(angle));
      rotation = undefined;
      rhythm.cancel();
      retry();
    }
    clearance = remaining;
    if (!rotation || state.time < rotation.start + rotation.duration) return;
    rolls += rotation.trick === 'switchRoll' || rotation.trick === 'doubleRoll' ? 2 : 1;
    lastSide = rotation.side;
    rotation = undefined;
    state.rollRad = 0;
    rhythm.commit(true);
  }

  function advance(h: number) {
    trim.bank = trim.pitch = trim.rotation = 0;
    let drive = 0;
    let tuck = 0;
    if (!clearance || (recovery && state.time - stopped <= 0.32)) {
      state.rollRad = recovery * (1 - ease(Math.min(1, (state.time - stopped) / 0.32)));
    } else {
      state.rollRad = 0;
      if (!rotation && !rhythm.active && state.time >= nextCue) plan();
      const active = rhythm.active;
      rhythm.advance(state.time);
      if (active && !rhythm.active && !rotation) retry();
      if (rotation) {
        const { duration, side, trick } = rotation;
        const u = Math.min(1, (state.time - rotation.start) / duration);
        const reversal = trick === 'switchRoll';
        const turn = reversal ? 1 - Math.abs(2 * u - 1) : u;
        const count = reversal ? -1 : trick === 'doubleRoll' ? 2 : 1;
        state.rollRad = side * circle * count * ease(turn);
        tuck = Math.sin(Math.PI * turn) ** 2;
        drive =
          side * (reversal && u < 0.5 ? -1 : 1) * Math.sin(2 * Math.PI * u * (reversal ? 2 : 1));
        if (wing) trim.bank = 0.55 * Math.sin(state.rollRad);
        trim.rotation = 0.72 * Math.sin(state.rollRad * 0.5) ** 2 + 0.28 * tuck;
      } else if (rhythm.busy && rhythm.view.index > 0) {
        const { phrase, index, held, side } = rhythm.view;
        const notes = phrase!.notes;
        const current = notes[index - 1]!;
        const key = current.kind === 'hold' ? notes[index - 2]?.key : current.key;
        const hasSide = notes.some(
          (note, i) => i < index && (note.key === 'A' || note.key === 'D'),
        );
        if (wing) {
          if (hasSide) trim.bank = side * (key === 'W' ? 0.16 : 0.8);
          trim.pitch = key === 'W' ? 0.65 : key === 'S' ? -0.72 : 0;
        }
        drive = hasSide ? side * (held || key === 'A' || key === 'D' ? 0.75 : 0.38) : 0;
        tuck = held ? (key === 'W' ? 0.27 : key === 'S' ? 0.9 : 0.58) : 0;
        trim.rotation = tuck * (wing ? 0.14 : 0.52);
      }
    }
    const response = -Math.expm1(-h * 16);
    state.rollDrive = (state.rollDrive ?? 0) * (1 - response) + response * drive;
    state.rollTuck = (state.rollTuck ?? 0) * (1 - response) + response * tuck;
    return trim;
  }

  return {
    advance,
    check,
    technique,
    roll,
    get aerial() {
      return { rolls, rolling: !!rotation, canRoll: canRoll() };
    },
    get rhythm() {
      return clearance ? rhythm.view : undefined;
    },
  };
}
