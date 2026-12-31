import { Vector3 } from 'three/webgpu';
import { expect, it, onTestFinished, vi } from 'vitest';
import { characterVoice, type VoicePack } from '@/config/character-voices';
import type { JumpPose } from '@/plugins/builtin/skypark/spec';
import { createFall } from '@/plugins/builtin/skypark/bungee-motion';
import { createSwingMotion } from '@/plugins/builtin/skypark/swing-motion';
import { bedReactions, jumpReactions, swingReactions } from '@/plugins/builtin/skypark/reactions';
import { effortVoice, type Effort } from '@/plugins/sdk/effort';
import { deferred } from './deferred';

it.each([24, 30, 60, 120, 144])(
  'keeps effort on the pull and cheers on unloading, even as strokes decay at %i Hz',
  (hz) => {
    const ride = createSwingMotion();
    const react = swingReactions(() => 0);
    const heard: Effort[][] = Array.from({ length: 5 }, () => []);
    const cheers: { climbing: boolean; load: number }[] = [];
    const calls: number[] = [];
    const repeats: Effort[] = [];
    react(ride);
    ride.trigger();
    for (let i = 0; i < 120 * hz && ride.state.pass < heard.length; i++) {
      ride.step(1 / hz);
      const { pass, time, angle, omega } = ride.state;
      const cue = react(ride);
      if (cue) {
        heard[pass]!.push(cue);
        if (cue === 'rise' || cue === 'soar' || cue === 'cheer') {
          cheers.push({ climbing: angle * omega > 0, load: ride.load });
        }
        calls.push(time);
      }
      const repeat = react(ride);
      if (repeat) repeats.push(repeat);
    }
    expect(ride.state.pass).toBe(5);
    expect(heard[0]).toEqual([
      'push',
      'victory',
      'thrill',
      'brace',
      'punch',
      'shout',
      'rise',
      'chuckle',
      'chuff',
    ]);
    expect(heard.slice(1).map((row) => row.length)).toEqual([8, 8, 8, 8]);
    expect(heard[1]![5]).not.toBe(heard[0]![6]);
    expect(cheers).toHaveLength(5);
    expect(cheers.every(({ climbing }) => climbing)).toBe(true);
    expect(cheers[4]!.load).toBeLessThan(cheers[0]!.load);
    expect(repeats).toEqual([]);
    const gaps = calls.slice(1).map((t, i) => t - calls[i]!);
    expect(Math.min(...gaps)).toBeGreaterThan(1.1);
    expect(Math.max(...gaps)).toBeLessThan(4.2);
    ride.trigger();
    expect(react(ride)).toBeUndefined();
  },
);

it('does not replay missed swing cues after a clock jump or a stop', () => {
  const ride = createSwingMotion();
  const react = swingReactions(() => 0);
  react(ride);
  ride.trigger();
  for (let j = 0; j < 7; j++) ride.step(1);
  expect(react(ride)).toBeUndefined();
  ride.step(1 / 60);
  expect(react(ride)).toBeUndefined();
  ride.trigger();
  expect(react(ride)).toBeUndefined();
  ride.trigger();
  expect(react(ride)).toBeUndefined();
  const calls: Effort[] = [];
  for (let i = 0; i < 120; i++) {
    ride.step(1 / 60);
    const cue = react(ride);
    if (cue) calls.push(cue);
  }
  expect(calls).toEqual(['push']);
});

it('separates takeoff, bed contact and repeated wall kicks and falls silent when stopped', () => {
  const bed = createFall(() => 0.5);
  const react = bedReactions(() => 0);
  const wind = new Vector3();
  const input = { rollAxis: 0, pitchAxis: 0, rudderAxis: 0, throttleAxis: 0, level: false };
  const heard: Effort[] = [],
    repeats: Effort[] = [];
  react(bed.state);
  bed.jump(12000);
  for (let i = 0; i < 13 * 120; i++) {
    bed.step(1 / 120, input, wind);
    const voice = react(bed.state);
    if (voice) heard.push(voice);
    const duplicate = react(bed.state);
    if (duplicate) repeats.push(duplicate);
  }
  expect(bed.state.wallKicks).toBe(3);
  expect(heard).toEqual(['doubleWhoop', 'punch', 'victory', 'brace', 'yip', 'punch', 'victory']);
  expect(repeats).toEqual([]);
  bed.stop();
  expect(react(bed.state)).toBeUndefined();
  for (let i = 0; i < 3 * 120; i++) {
    bed.step(1 / 120, input, wind);
    const voice = react(bed.state);
    if (voice) repeats.push(voice);
  }
  expect(repeats).toEqual([]);
});

it('returns to the platform silently and still calls on the next immediate jump', () => {
  const bed = createFall(() => 0.5);
  const react = bedReactions(() => 0);
  react(bed.state);
  bed.jump(12000);
  expect(react(bed.state)).toBe('doubleWhoop');
  bed.home();
  expect(bed.state.phase).toBe('complete');
  expect(react(bed.state)).toBeUndefined();
  bed.jump(12000);
  expect(react(bed.state)).toBe('victory');
});

it.each([true, false])(
  'responds to a fresh dive or bank, not sustained input, jitter or elapsed time jumps (wingsuit %s)',
  (wingsuit) => {
    const jump = jumpReactions(() => 0);
    const frame = (phase: JumpPose['phase'], time: number, turn = 0, pitch = 0, deployment = 0) =>
      jump({ phase, time, deployment, dt: 1 / 60, brake: 0, turn, pitch, wingsuit });
    expect(frame('deck', -1)).toBeUndefined();
    expect(frame('flight', 0)).toBe('push');
    expect(frame('flight', 2.07)).toBeUndefined();
    expect(frame('flight', 2.09)).toBe('rise');
    expect(frame('flight', 2.09)).toBeUndefined();
    expect(frame('flight', 5.43)).toBeUndefined();
    expect(frame('flight', 5.45)).toBe('chuckle');
    expect(frame('flight', 9.55)).toBeUndefined();
    expect(frame('flight', 9.62)).toBe('soar');
    expect(frame('flight', 10.05, 1)).toBeUndefined();
    expect(frame('flight', 17, 1)).toBeUndefined();
    expect(frame('flight', 17.05, 0.76)).toBeUndefined();
    expect(frame('flight', 17.1, 0.8)).toBeUndefined();
    expect(frame('flight', 17.15)).toBeUndefined();
    expect(frame('flight', 17.2, 0, -0.88)).toBe('victory');
    expect(frame('flight', 17.25)).toBeUndefined();
    expect(frame('flight', 17.3, -1)).toBeUndefined();
    expect(frame('opening', 19, 0, 0, 0.6)).toBeUndefined();
    expect(frame('opening', 19.05, 0, 0, 0.63)).toBe('brace');
    expect(frame('opening', 19.95, 0, 0, 0.99)).toBeUndefined();
    expect(frame('canopy', 20, 0, 0, 1)).toBe('chuckle');
    expect(frame('canopy', 21, 0, 0, 1)).toBeUndefined();
    expect(frame('canopy', 31, 0, 0, 1)).toBeUndefined();
    expect(frame('canopy', 31.05, -0.9, 0, 1)).toBe('doubleWhoop');
    jump();
    expect(frame('opening', 12, 0, 0, 0.3)).toBeUndefined();
    expect(frame('opening', 12.1, 1, 0, 0.34)).toBeUndefined();
    jump();
    expect(frame('flight', 4)).toBeUndefined();
  },
);

function voiceRig() {
  const fetchBank = vi.fn<(url: string) => Promise<Response>>(
    async () => new Response(new Uint8Array(1)),
  );
  vi.stubGlobal('window', {});
  vi.stubGlobal('fetch', fetchBank);
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  const source = () =>
    Object.assign(new EventTarget(), {
      playbackRate: { value: 1 },
      connect: (node: AudioNode) => node,
      disconnect: vi.fn<() => void>(),
      start: vi.fn<AudioBufferSourceNode['start']>(),
      stop: vi.fn<AudioBufferSourceNode['stop']>(),
    });
  const sources: ReturnType<typeof source>[] = [];
  const automation = vi.fn<AudioParam['setTargetAtTime']>();
  const clock = {
    currentTime: 0,
    decodeAudioData: vi.fn<() => Promise<{ duration: number }>>(async () => ({ duration: 27.2 })),
    createGain: () => ({
      connect() {},
      disconnect() {},
      gain: { value: 0, setTargetAtTime: automation },
    }),
    createBufferSource: () => {
      const node = source();
      sources.push(node);
      return node;
    },
  };
  return {
    clock,
    ctx: clock as unknown as AudioContext,
    output: {} as AudioNode,
    automation,
    sources,
    fetchBank,
  };
}

it('never queues a missed reaction, overlaps the previous take or leaves sound on pause', async () => {
  const { clock, ctx, output, automation, sources, fetchBank } = voiceRig();
  let level = 0;
  const voice = effortVoice({ ctx, reactionVolume: () => level }, output);
  voice.update(true, 1, 'shout');
  expect(fetchBank).not.toHaveBeenCalled();
  level = 1;
  voice.update(true, 1, 'push');
  await vi.waitFor(() => expect(clock.decodeAudioData).toHaveBeenCalledOnce());
  voice.update(true, 1);
  expect(sources).toHaveLength(0);
  voice.update(true, 1, 'laugh');
  expect(sources).toHaveLength(1);
  const first = sources[0]!;
  first.dispatchEvent(new Event('ended'));
  expect(first.disconnect).toHaveBeenCalledOnce();
  clock.currentTime = 0.5;
  voice.update(true, 1, 'rise');
  expect(sources).toHaveLength(1);
  clock.currentTime = 2;
  voice.update(true, 1, 'rise');
  expect(sources).toHaveLength(2);
  level = 0.3;
  voice.update(true, 1, 'laugh');
  expect(sources).toHaveLength(2);
  expect(automation).toHaveBeenCalledWith(expect.closeTo(0.3 * 0.58), 2, expect.any(Number));
  level = 0;
  voice.update(true, 1);
  expect(sources[1]!.stop).toHaveBeenCalledOnce();
  level = 1;
  voice.update(true, 1);
  expect(sources).toHaveLength(2);
  clock.currentTime = 4;
  voice.update(true, 1, 'punch');
  sources[1]!.dispatchEvent(new Event('ended'));
  voice.update(false, 1);
  voice.stop();
  expect(sources[2]!.stop).toHaveBeenCalledOnce();
  expect(fetchBank).toHaveBeenCalledOnce();
});

it('switches packs mid-activity without replaying stale cues or decoding either bank twice', async () => {
  const { clock, ctx, output, sources, fetchBank, automation } = voiceRig();
  const first = characterVoice();
  const other: VoicePack = {
    recording: 'swimming',
    cuts: { ...first.cuts, rise: [0.085, 0.31, 0.33] },
  };
  let current = first;
  const bus = { ctx, reactionVolume: () => 1, reactionVoice: () => current };
  const voice = effortVoice(bus, output);
  voice.update(true, 1);
  await vi.waitFor(() => expect(clock.decodeAudioData).toHaveBeenCalledOnce());
  voice.update(true, 1, 'rise');
  expect(sources[0]!.start).toHaveBeenCalledWith(0, 2.128, 1.956);

  const loading = deferred<Response>();
  fetchBank.mockReturnValueOnce(loading.promise);
  clock.currentTime = 0.25;
  current = other;
  voice.update(true, 1, 'rise');
  expect(sources[0]!.stop).toHaveBeenCalledOnce();
  expect(sources).toHaveLength(1);
  expect(fetchBank.mock.calls[0]![0]).not.toBe(fetchBank.mock.calls[1]![0]);

  clock.currentTime = 0.5;
  current = first;
  voice.update(true, 1, 'rise');
  expect(sources[1]!.start).toHaveBeenCalledWith(0.5, 2.128, 1.956);
  loading.resolve(new Response(new Uint8Array(1)));
  await vi.waitFor(() => expect(clock.decodeAudioData).toHaveBeenCalledTimes(2));
  voice.update(true, 1);
  expect(sources[1]!.stop).not.toHaveBeenCalled();

  clock.currentTime = 0.9;
  current = other;
  voice.update(true, 1, 'rise');
  expect(sources[1]!.stop).toHaveBeenCalledOnce();
  expect(sources).toHaveLength(2);
  clock.currentTime = 0.91;
  current = first;
  voice.update(true, 1, 'rise');
  clock.currentTime = 0.92;
  current = other;
  voice.update(true, 1, 'rise');
  expect(sources).toHaveLength(2);
  clock.currentTime = 1;
  voice.update(true, 1);
  expect(sources).toHaveLength(2);
  voice.update(true, 1, 'rise');
  expect(sources[2]!.start).toHaveBeenCalledWith(1, 0.085, 0.31);
  voice.update(true, 0.5);
  expect(automation).toHaveBeenLastCalledWith(expect.closeTo(0.5 * 0.33), 1, expect.any(Number));
  voice.stop();
  const nextActivity = effortVoice(bus, output);
  clock.currentTime = 2;
  nextActivity.update(true, 1, 'rise');
  expect(sources[3]!.start).toHaveBeenCalledWith(2, 0.085, 0.31);
  expect(fetchBank).toHaveBeenCalledTimes(2);
  nextActivity.stop();
});
