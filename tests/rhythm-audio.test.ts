import { expect, it, vi } from 'vitest';
import * as synth from '@/audio/engine-synth';
import { createFlightAudio } from '@/audio/flight-audio';
import { createRhythmSound } from '@/audio/rhythm-sound';
import type { FlightTelemetry } from '@/contracts';
import {
  beat,
  hold,
  release,
  Rhythm,
  type Grade,
  type RhythmView,
} from '@/gameplay/challenges/rhythm';
import { DiveSequence } from '@/gameplay/water-sports';

function rig() {
  function param() {
    return {
      value: 0,
      setValueAtTime(value: number) {
        this.value = value;
      },
      linearRampToValueAtTime() {},
      exponentialRampToValueAtTime() {},
      setTargetAtTime() {},
      cancelScheduledValues() {},
      cancelAndHoldAtTime() {},
    };
  }
  function node() {
    return {
      frequency: param(),
      gain: param(),
      pan: param(),
      startAt: Infinity,
      stopAt: Infinity,
      start(when: number) {
        this.startAt = when;
      },
      stop(when: number) {
        this.stopAt = when;
      },
      setPeriodicWave() {},
      connect<T>(next: T) {
        return next;
      },
      disconnect() {},
      addEventListener() {},
    };
  }
  const voices: ReturnType<typeof node>[] = [];
  function source() {
    const voice = node();
    voices.push(voice);
    return voice;
  }
  const ctx = {
    currentTime: 10,
    state: 'running',
    async resume() {},
    createGain: node,
    createOscillator: source,
    createBufferSource: source,
    createStereoPanner: node,
    createPeriodicWave: node,
    createBiquadFilter: node,
  };
  const graph = {
    ctx,
    compressor: node(),
    masterGain: node(),
    whiteBuffer: {},
  } as unknown as synth.AudioGraph;
  const sound = createRhythmSound(graph);
  return { graph, voices, sound, ctx };
}

it.each([0.25, 1, 2])(
  'times the pickup from the game clock at %dx and reschedules only unheard notes',
  (rate) => {
    const { voices, sound, ctx } = rig();
    const rhythm = new Rhythm();
    rhythm.plan('barrel', [beat('X', 3)], 0.8, () => true);
    rhythm.advance(2.6 - 0.05 * rate);
    sound.update(rhythm.view, false, rate);
    expect(voices[0]!.startAt).toBeCloseTo(10.038);
    const pickup = voices.length;
    sound.update(rhythm.view, true, rate);
    expect(voices.every((v) => v.stopAt < v.startAt)).toBe(true);
    ctx.currentTime = 30;
    sound.update(rhythm.view, false, rate);
    expect(voices).toHaveLength(2 * pickup);
    ctx.currentTime += 0.05;
    rhythm.advance(2.6);
    sound.update(rhythm.view, true, rate);
    sound.update(rhythm.view, false, rate);
    expect(voices).toHaveLength(2 * pickup);
    sound.dispose();
  },
);

it('acknowledges an early input once, cancels its scheduled cue and waits for the trick to land', () => {
  const { voices, sound, ctx } = rig();
  const rhythm = new Rhythm();
  rhythm.plan('cork', [hold(1), release(1.5)], 0.5, () => 'pending');
  rhythm.advance(0.95);
  sound.update(rhythm.view, false, 1);
  const cue = voices.slice();
  expect(cue.length).toBeGreaterThan(0);
  rhythm.technique(true);
  sound.update(rhythm.view, false, 1);
  expect(cue.every((v) => v.stopAt < v.startAt)).toBe(true);
  expect(voices.at(-1)!.startAt).toBe(ctx.currentTime);
  rhythm.advance(1.5);
  rhythm.technique(false);
  sound.update(rhythm.view, false, 1);
  sound.update(rhythm.view, false, 1);
  expect(voices).toHaveLength(cue.length + 2);
  rhythm.advance(2.1);
  rhythm.commit(true);
  sound.update(rhythm.view, false, 1);
  const landed = voices.length;
  expect(landed).toBeGreaterThan(cue.length + 2);
  sound.update(rhythm.view, true, 1);
  ctx.currentTime += 4;
  sound.update(rhythm.view, false, 1);
  expect(voices).toHaveLength(landed);
  expect(voices.every((v) => v.stopAt < ctx.currentTime)).toBe(true);
  sound.dispose();
});

it('keeps a changing dive release prediction in time without replaying the hold or the release', () => {
  const { sound, voices, ctx } = rig();
  const dive = new DiveSequence();
  dive.reset('pike');
  const frame = (clock: number, target: number) => {
    ctx.currentTime = 10 + clock;
    sound.update(dive.view(clock, target - clock, 0.05), false, 1);
  };
  frame(0, 1);
  frame(0, 1);
  expect(voices).toHaveLength(0);
  dive.press(0.01);
  frame(0.01, 1);
  frame(0.02, 1.01);
  expect(voices).toHaveLength(1);
  for (let i = 3; i <= 110; i++) frame(i / 100, 1 + Math.min(0.1, i / 500));
  const releaseTone = voices.filter((v) => v.frequency.value > 800);
  expect(releaseTone).toHaveLength(1);
  expect(releaseTone[0]!.startAt).toBeCloseTo(11.088);
  dive.open(0, 0.05);
  frame(1.1, 1.1);
  frame(1.12, 1.1);
  expect(voices.filter((v) => v.frequency.value > 800)).toHaveLength(2);
  sound.dispose();
});

it('drops the queued beat on tab hide, resumes without a burst and cuts tails on replay', ({
  onTestFinished,
}) => {
  const page = Object.assign(new EventTarget(), { hidden: false });
  vi.stubGlobal('document', page);
  const { sound, voices, ctx } = rig();
  onTestFinished(() => {
    sound.dispose();
    vi.unstubAllGlobals();
  });
  const rhythm = new Rhythm();
  rhythm.plan('doubleBack', [beat('S', 1), hold(1.3), release(1.9)], 0.3, () => true);
  rhythm.advance(0.95);
  sound.update(rhythm.view, false, 2);
  page.hidden = true;
  page.dispatchEvent(new Event('visibilitychange'));
  const queued = voices.filter((v) => v.startAt > ctx.currentTime);
  expect(queued.length).toBeGreaterThan(0);
  expect(queued.every((v) => v.stopAt <= ctx.currentTime)).toBe(true);
  expect(voices.every((v) => v.stopAt < ctx.currentTime + 0.02)).toBe(true);
  const before = voices.length;
  sound.update(rhythm.view, false, 2);
  expect(voices).toHaveLength(before);
  page.hidden = false;
  ctx.currentTime += 20;
  rhythm.advance(1);
  sound.update(rhythm.view, false, 2);
  const restarted = voices.slice(before);
  expect(restarted.length).toBeGreaterThan(0);
  expect(restarted.every((v) => v.frequency.value > 0)).toBe(true);
  rhythm.reset();
  sound.update(rhythm.view, false, 2);
  expect(restarted.every((v) => v.stopAt < ctx.currentTime + 0.02)).toBe(true);
});

const empty = { clock: 1, index: 0, held: false, side: 1, streak: 0 } as const;
function result(id: number, grade: Grade, streak: number): RhythmView {
  return { ...empty, streak, last: { id, at: 1, trick: 'barrel', grade, streak, points: 0 } };
}

it('adds harmony on perfects and streaks, keeps a miss short, and ignores stale results', () => {
  const { sound, voices } = rig();
  sound.update(empty, false, 1);
  function count(id: number, grade: Grade, streak: number) {
    const before = voices.length;
    sound.update(result(id, grade, streak), false, 1);
    return voices.length - before;
  }
  const miss = count(1, 'miss', 0);
  const good = count(2, 'good', 1);
  const perfect = count(3, 'perfect', 1);
  expect(miss).toBeGreaterThan(0);
  expect(good).toBeGreaterThan(miss);
  expect(perfect).toBeGreaterThan(good);
  expect(count(4, 'perfect', 4)).toBeGreaterThan(perfect);
  const n = voices.length;
  sound.update({ ...result(5, 'good', 5), clock: 5 }, false, 1);
  expect(voices).toHaveLength(n);
  sound.dispose();
});

it('keeps the audio frame independent of engine throttling and discards muted or abandoned rewards', ({
  onTestFinished,
}) => {
  const { graph, voices } = rig();
  vi.stubGlobal('window', { clearTimeout });
  vi.spyOn(synth, 'createAudioGraph').mockReturnValue(graph);
  vi.spyOn(synth, 'updateAudioGraphParams').mockImplementation(() => {});
  vi.spyOn(synth, 'disposeAudioGraph').mockImplementation(() => {});
  const audio = createFlightAudio();
  onTestFinished(() => {
    audio.dispose();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
  audio.unlock();
  function frame(view?: RhythmView) {
    audio.update(1 / 60, {} as FlightTelemetry, 'chase', 0, 'corona', 0, 0, undefined, view);
  }
  frame(empty);
  frame(result(1, 'perfect', 1));
  expect(voices.length).toBeGreaterThan(0);
  const n = voices.length;
  audio.setMuted(true);
  expect(voices.every((v) => v.stopAt < 10.02)).toBe(true);
  frame(result(2, 'perfect', 2));
  audio.setMuted(false);
  frame(result(2, 'perfect', 2));
  audio.setEffectsVolume(0);
  frame(result(3, 'perfect', 3));
  audio.setEffectsVolume(1);
  frame(result(3, 'perfect', 3));
  expect(voices).toHaveLength(n);
  frame(result(4, 'perfect', 4));
  expect(voices.length).toBeGreaterThan(n);
  frame();
  expect(voices.every((v) => v.stopAt < 10.02)).toBe(true);
});
