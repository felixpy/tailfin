import {
  buttonOf,
  type Beat,
  type Pattern,
  type RhythmView,
  type Verdict,
} from '@/gameplay/challenges/rhythm';
import type { AudioGraph } from './engine-synth';

const chords = [
  [38, 57, 64, 66, 69],
  [35, 57, 62, 66, 71],
  [43, 59, 62, 66, 69],
  [45, 57, 62, 64, 66],
] as const;
const pitches = { A: 69, D: 71, W: 74, S: 66, X: 76 };
const pitch = (note: Beat) =>
  note.kind === 'hold' ? 64 : note.kind === 'release' ? 81 : pitches[note.key];
const pan = (note: Beat) => ({ left: -0.34, right: 0.34, both: 0 })[buttonOf(note)];

interface Pulse {
  lead: number;
  index: number;
  beat: number;
  upbeat: boolean;
  target?: Beat;
  when?: number;
}

function samePhrase(a?: Pattern, b?: Pattern) {
  if (a === b) return true;
  if (!a || !b || a.trick !== b.trick || a.step !== b.step || a.notes.length !== b.notes.length)
    return false;
  return a.notes.every((note, i) => {
    const next = b.notes[i]!;
    return (
      note.key === next.key &&
      note.kind === next.kind &&
      note.button === next.button &&
      (note.kind === 'release' ||
        (a.trick === 'twistingDive' && i === a.notes.length - 1) ||
        note.at === next.at)
    );
  });
}

function arrange({ notes, step }: Pattern) {
  const pulses: Pulse[] = [];
  let beat = 0;
  for (const [index, note] of notes.entries()) {
    const gap = index ? note.at - notes[index - 1]!.at : 4 * step;
    const count = Math.min(8, Math.max(1, Math.round(gap / step)));
    for (let i = count - 1; i >= 0; i--, beat++) {
      const pulse = { index, beat, ...(i === 0 && { target: note }) };
      pulses.push({ ...pulse, lead: (i + 0.5) / count, upbeat: true });
      pulses.push({ ...pulse, lead: i / count, upbeat: false });
    }
  }
  return pulses;
}

export function createRhythmSound({
  ctx,
  compressor,
  whiteBuffer,
}: Pick<AudioGraph, 'ctx' | 'compressor' | 'whiteBuffer'>) {
  const keys = ctx.createPeriodicWave(
    new Float32Array(7),
    new Float32Array([0, 1, 0.31, 0.12, 0.055, 0.062, 0.018]),
  );
  const voices = new Map<
    AudioScheduledSourceNode,
    { level: GainNode; when: number; pulse?: Pulse }
  >();
  let previous: RhythmView | undefined;
  let pulses: Pulse[] = [];

  function play(
    source: AudioScheduledSourceNode,
    when: number,
    gain: number,
    decay: number,
    image: number,
    pulse?: Pulse,
    filter?: BiquadFilterNode,
  ) {
    const level = ctx.createGain();
    const stereo = ctx.createStereoPanner();
    stereo.pan.value = image;
    const attack = when + (filter ? 0.009 : 0.004);
    level.gain.setValueAtTime(0, when);
    level.gain.linearRampToValueAtTime(gain, attack);
    level.gain.setTargetAtTime(0, attack, decay);
    if (filter) source.connect(filter);
    (filter ?? source).connect(level).connect(stereo).connect(compressor);
    voices.set(source, { level, when, ...(pulse && { pulse }) });
    source.addEventListener(
      'ended',
      () => {
        voices.delete(source);
        stereo.disconnect();
      },
      { once: true },
    );
    source.start(when);
    source.stop(attack + 7 * decay);
  }

  function pluck(
    when: number,
    midi: number,
    gain: number,
    decay: number,
    image = 0,
    pulse?: Pulse,
  ) {
    const osc = ctx.createOscillator();
    osc.setPeriodicWave(keys);
    osc.frequency.value = 440 * 2 ** ((midi - 69) / 12);
    play(osc, when, gain, decay, image, pulse);
  }

  function drum(when: number, pulse?: Pulse) {
    const osc = ctx.createOscillator();
    if (!pulse) osc.setPeriodicWave(keys);
    osc.frequency.setValueAtTime(pulse ? 152 : 242, when);
    osc.frequency.exponentialRampToValueAtTime(pulse ? 57 : 103, when + (pulse ? 0.066 : 0.135));
    play(osc, when, pulse ? 0.13 : 0.107, pulse ? 0.055 : 0.066, 0, pulse);
  }

  function accompany(pulse: Pulse, when: number, view: RhythmView) {
    const { upbeat, target, beat } = pulse;
    const chord = chords[(view.last?.id ?? 0) % chords.length]!;
    const { streak } = view;
    if (upbeat) {
      const brush = ctx.createBufferSource();
      brush.buffer = whiteBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = beat % 2 ? 3800 : 2700;
      play(brush, when, 0.14, 0.027, 0.22, pulse, filter);
      const melody = beat % 4 === 2 ? chord[4] : beat % 2 ? chord[3] : chord[2];
      pluck(when, melody, target ? 0.092 : 0.08, 0.081, target ? pan(target) : -0.17, pulse);
      if (streak >= 2)
        pluck(when, melody === chord[4] ? chord[2] : chord[4], 0.043, 0.116, 0.24, pulse);
      return;
    }
    drum(when, pulse);
    pluck(when, chord[0] + (beat % 2 ? 12 : 0), 0.109, 0.129, 0, pulse);
    if (streak >= 4) pluck(when, chord[1], 0.05, 0.13, -0.24, pulse);
    if (target) pluck(when, pitch(target), 0.103, 0.052, pan(target), pulse);
  }

  function reward({ grade, streak }: Verdict, now: number) {
    if (grade === 'miss') {
      drum(now);
      return;
    }
    const perfect = grade === 'perfect';
    pluck(now, 69, perfect ? 0.15 : 0.105, 0.135, -0.12);
    pluck(now + 0.04, 74, perfect ? 0.148 : 0.084, perfect ? 0.19 : 0.095, 0.14);
    if (perfect) pluck(now + 0.091, 81, 0.115, 0.161, 0.19);
    if (streak >= 2) pluck(now, 50, 0.1, 0.165);
    if (streak >= 4) pluck(now + 0.126, 78, 0.067, 0.177, -0.25);
  }

  function stop(beforeIndex?: number) {
    const now = ctx.currentTime;
    for (const [source, { level, when, pulse }] of voices) {
      if (beforeIndex !== undefined && (!pulse || pulse.index >= beforeIndex || when <= now))
        continue;
      if (when > now) source.stop(now);
      else {
        level.gain.cancelAndHoldAtTime(now);
        level.gain.linearRampToValueAtTime(0, now + 0.012);
        source.stop(now + 0.013);
      }
      voices.delete(source);
    }
  }

  function pause() {
    stop();
    for (const pulse of pulses) {
      if (pulse.when !== undefined && pulse.when > ctx.currentTime) delete pulse.when;
    }
  }

  function update(view: RhythmView, paused: boolean, rate: number) {
    const { clock, phrase, index, last } = view;
    const prev = previous;
    previous = view;
    const reset = !prev || clock < prev.clock || (!!prev.last && !last);
    if (reset || !samePhrase(prev.phrase, phrase)) {
      if (reset || (phrase && prev.phrase)) stop();
      else stop(Infinity);
      pulses = phrase ? arrange(phrase) : [];
    }
    if (paused || clock === 0 || (typeof document !== 'undefined' && document.hidden)) {
      pause();
      return;
    }
    const now = ctx.currentTime;
    if (!reset && phrase && view.partial && view.partial !== prev.partial) {
      pluck(
        now,
        pitch(phrase.notes[index]!) - 5,
        0.12,
        0.043,
        view.partial.button === 'left' ? -0.34 : 0.34,
      );
    }
    if (!reset && last && last.id !== prev.last?.id && clock - last.at < 0.25) {
      reward(last, now);
    } else if (!reset && view.grade && view.grade !== 'miss') {
      const note =
        index > prev.index
          ? (phrase ?? prev.phrase)?.notes[index - 1]
          : !phrase && prev.held && !view.held
            ? prev.phrase?.notes[prev.index]
            : undefined;
      if (note) pluck(now, pitch(note), view.grade === 'perfect' ? 0.151 : 0.092, 0.092, pan(note));
      if (index > prev.index) stop(index);
    }
    if (!phrase) return;
    if (view.grade === 'miss') {
      stop(Infinity);
      return;
    }
    const latency = Math.min(0.045, 0.012 + (ctx.baseLatency || 0) + (ctx.outputLatency || 0));
    const late = Math.min(0.115, phrase.step / (2 * rate));
    for (const pulse of pulses) {
      if (pulse.when !== undefined || pulse.index < index) continue;
      const at = phrase.notes[pulse.index]!.at;
      const gap = pulse.index ? at - phrase.notes[pulse.index - 1]!.at : 4 * phrase.step;
      const until = (at - pulse.lead * gap - clock) / rate - latency;
      if (until > 0.06) break;
      if (until < -late) continue;
      pulse.when = now + Math.max(0, until);
      accompany(pulse, pulse.when, view);
    }
  }

  function visibility() {
    if (document.hidden) pause();
  }
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', visibility);
  return {
    update,
    pause,
    dispose() {
      if (typeof document !== 'undefined')
        document.removeEventListener('visibilitychange', visibility);
      pause();
    },
  };
}
