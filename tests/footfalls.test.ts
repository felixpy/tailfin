import { expect, it, vi } from 'vitest';
import type { VehicleAudioBus, VehicleSound } from '@/plugins/sdk';
import { deckWalk } from '@/plugins/builtin/skypark/jump-walk';
import { Footfalls } from '@/plugins/sdk/footfalls';

type Surface = Parameters<Footfalls['advance']>[2];

function rig() {
  const edges = new Map<object, object>();
  function node() {
    return {
      gain: { value: 1, setTargetAtTime: vi.fn<() => void>() },
      pan: { value: 0 },
      connect(to: object) {
        edges.set(this, to);
        return to;
      },
      disconnect() {
        edges.delete(this);
      },
    };
  }
  function source() {
    return Object.assign(new EventTarget(), node(), {
      buffer: null as AudioBuffer | null,
      playbackRate: { value: 1 },
      start: vi.fn<() => void>(),
      stop: vi.fn<() => void>(),
    });
  }
  const sources: ReturnType<typeof source>[] = [];
  const gains: ReturnType<typeof node>[] = [];
  const pans: ReturnType<typeof node>[] = [];
  const ctx = {
    currentTime: 0,
    sampleRate: 48000,
    createGain() {
      const gain = node();
      gains.push(gain);
      return gain;
    },
    createStereoPanner() {
      const pan = node();
      pans.push(pan);
      return pan;
    },
    createBufferSource() {
      const src = source();
      sources.push(src);
      return src;
    },
    createBuffer(channels: number, count: number, rate: number) {
      const data = Array.from({ length: channels }, () => new Float32Array(count));
      return { sampleRate: rate, getChannelData: (i: number) => data[i] };
    },
  };
  let seed = 8080;
  const noise = Float32Array.from({ length: 48000 }, () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647 - 0.5;
  });
  const bus = {
    ctx,
    output: node(),
    whiteBuffer: { getChannelData: () => noise },
  } as unknown as VehicleAudioBus;
  const feet = new Footfalls();
  function walk(
    voice?: ReturnType<VehicleSound['connect']>,
    count = 25,
    surface: Surface = 'stone',
    paused = false,
  ) {
    for (let i = 0; i < count; i++) {
      ctx.currentTime += 1 / 60;
      feet.advance(0.57 / 25, 1 / 60, surface);
      voice?.update(paused);
    }
  }
  return { bus, feet, walk, sources, gains, pans, edges };
}

it('locks eye movement to travelled metres, alternates sides and settles on contact with a wall', () => {
  for (const hz of [30, 60, 144]) {
    const feet = new Footfalls();
    let peak = 0,
      side = 0;
    const advance = (seconds: number) => {
      for (let i = 0; i < Math.round(seconds * hz); i++) {
        feet.advance(1.14 / hz, 1 / hz, 'rubber');
        peak = Math.max(peak, Math.abs(feet.lift));
        side = Math.max(side, Math.abs(feet.sway));
      }
    };
    advance(1);
    expect(feet.lift).toBeLessThan(-0.01);
    expect(feet.sway).toBeCloseTo(0, 8);
    advance(0.2);
    expect(feet.sway).toBeGreaterThan(0);
    advance(0.5);
    expect(feet.sway).toBeLessThan(0);
    expect(peak).toBeLessThanOrEqual(0.02);
    expect(side).toBeLessThan(0.01);
    const atRest = feet.sway;
    feet.advance(0, 0, 'carpet');
    expect(feet.sway).toBe(atRest);
    feet.advance(0, 0.05, 'carpet');
    expect(feet.sway).toBeLessThan(0);
    expect(feet.sway).toBeGreaterThan(atRest);
    for (let i = 0; i < hz; i++) feet.advance(0, 1 / hz, 'carpet');
    expect(feet.lift).toBe(0);
    expect(feet.sway).toBe(0);
  }
});

it.each([30, 60, 120])(
  'matches metal deck impacts to the first boot and the gather at %i Hz',
  (hz) => {
    for (const side of [-1, 1]) {
      const { bus, pans } = rig();
      const deck = deckWalk();
      const voice = deck.footfalls.wrap().connect(bus);
      let highestImpact = 0;
      const move = (rollAxis: number, seconds: number) => {
        for (let i = 0; i < Math.round(seconds * hz); i++) {
          deck.step(1 / hz, {
            rollAxis,
            pitchAxis: 0,
            rudderAxis: 0,
            throttleAxis: 0,
            level: false,
          });
          const count = pans.length;
          voice.update(false);
          if (pans.length > count) {
            const impact = Math.sign(pans.at(-1)!.pan.value);
            const boot = deck.gait.boots.find((b) => b.sign === impact)!;
            highestImpact = Math.max(highestImpact, boot.anchor.z);
          }
        }
      };
      move(side, 1 / 30);
      move(0, 0.7);
      expect(pans).toHaveLength(0);
      deck.reset();
      voice.update(false);
      move(side, 1.25);
      expect(pans.map((p) => Math.sign(p.pan.value))).toEqual([side, -side, side]);
      move(0, 0.8);
      const stopped = pans.length;
      expect(stopped).toBeGreaterThan(3);
      move(0, 0.8);
      expect(pans).toHaveLength(stopped);
      move(side, 3.5);
      const atRail = pans.length;
      move(side, 1);
      expect(pans).toHaveLength(atRail);
      expect(highestImpact).toBeLessThan(0.006);
      voice.dispose();
    }
  },
);

it('uses planted feet from the rig for timing, pan and directional catches', () => {
  const { feet, bus, sources, pans } = rig();
  const voice = feet.wrap().connect(bus);
  function step(phase: number, delta: number, landing = 0) {
    feet.advance(1.6 / 60, 1 / 60, 'metal', { phase, delta, landing });
    voice.update(false);
  }
  step(0.488, 0.013);
  expect(sources).toHaveLength(0);
  step(0.5, 0.012);
  expect(pans[0]!.pan.value).toBeLessThan(0);
  for (let i = 1; i <= 48; i++) step(0.5 + i * 0.01, 0.01);
  step(0.001, 0.021);
  expect(pans[1]!.pan.value).toBeGreaterThan(0);
  for (let i = 1; i < 12; i++) step(0.001 + i * 0.01, 0.01);
  step(0.125, 0.014, -1);
  expect(pans[2]!.pan.value).toBeLessThan(0);
  expect(sources).toHaveLength(3);
  voice.dispose();
});
it('lengthens the running stride, raises impact level and leaves no repeated steps after braking', () => {
  function traverse(speed: number, hz: number) {
    const { feet, bus, sources, gains, pans } = rig();
    const voice = feet.wrap().connect(bus);
    for (let frame = 1; frame <= hz * 3; frame++) {
      feet.advance(speed / hz, 1 / hz, 'metal');
      if (frame % 3 === 0) voice.update(false);
    }
    const count = sources.length;
    const mean = gains.reduce((sum, gain) => sum + gain.gain.value, 0) / count;
    for (let frame = 1; frame <= hz; frame++) {
      feet.advance((speed * Math.exp((-32 * frame) / hz)) / hz, 1 / hz, 'metal');
      voice.update(false);
    }
    expect(sources.length - count).toBeLessThanOrEqual(1);
    expect(pans.every((node, i) => i === 0 || node.pan.value * pans[i - 1]!.pan.value < 0)).toBe(
      true,
    );
    expect(feet.lift).toBe(0);
    expect(feet.sway).toBe(0);
    voice.dispose();
    return { count, mean };
  }
  for (const hz of [30, 120]) {
    const walk = traverse(1.14, hz);
    const run = traverse(2.9, hz);
    expect(walk.count).toBe(6);
    expect(run.count).toBe(9);
    expect(run.mean).toBeGreaterThan(walk.mean);
  }
});

it('does not turn view cuts, teleports, long gaps or invalid distances into foot contacts', () => {
  const { feet, walk, bus, sources } = rig();
  const voice = feet.wrap().connect(bus);
  for (const [d, dt] of [
    [20, 1 / 60],
    [0.3, 1 / 60],
    [0.6, 1.4],
    [NaN, 0.02],
    [-0.1, 0.01],
    [0.1, 0],
    [0.04, Infinity],
  ] as const) {
    walk(voice, 24);
    feet.advance(d, dt, 'stone');
    voice.update(false);
    expect([feet.lift, feet.sway]).toEqual([0, 0]);
  }
  walk(undefined);
  feet.reset();
  voice.update(false);
  expect(sources).toHaveLength(0);
  walk(voice);
  expect(sources).toHaveLength(1);
  voice.dispose();
});

it('uses the host bus, keeps live ambience settings, drops muted steps, and disposes each voice once', () => {
  const { feet, walk, bus, sources, gains, pans, edges } = rig();
  const original = { update: vi.fn<(paused: boolean) => void>(), dispose: vi.fn<() => void>() };
  const base = {
    kind: 'plugin',
    distanceM: 23,
    sheltered: false,
    connect: vi.fn<VehicleSound['connect']>(() => original),
  } as const;
  let sheltered = false;
  let distance = 23;
  const sound = feet.wrap({
    ...base,
    get sheltered() {
      return sheltered;
    },
    get distanceM() {
      return distance;
    },
  });
  expect(feet.wrap().sheltered).toBe(true);
  expect(sound.sheltered).toBe(false);
  expect(sound.distanceM).toBe(23);
  sheltered = true;
  distance = 8;
  expect(sound.sheltered).toBe(true);
  expect(sound.distanceM).toBe(8);
  walk();
  const first = sound.connect(bus);
  expect(base.connect).toHaveBeenCalledWith(bus);
  first.update(false);
  expect(sources).toHaveLength(0);
  walk(first);
  first.update(false);
  expect(sources).toHaveLength(1);
  expect(edges.get(sources[0]!)).toBe(gains[0]);
  expect(edges.get(gains[0]!)).toBe(pans[0]);
  expect(edges.get(pans[0]!)).toBe(bus.output);
  first.update(true);
  expect(original.update).toHaveBeenLastCalledWith(true);
  expect(sources[0]!.stop).toHaveBeenCalledTimes(1);
  walk(first, 25, 'rubber', true);
  first.update(false);
  walk();
  first.update(false);
  expect(sources).toHaveLength(1);
  walk(first);
  first.dispose();
  first.dispose();
  expect(original.dispose).toHaveBeenCalledOnce();
  expect(sources[1]!.stop).toHaveBeenCalledOnce();
  for (const src of sources) src.dispatchEvent(new Event('ended'));
  expect(edges.size).toBe(0);
  const second = feet.wrap().connect(bus);
  second.update(false);
  walk(first);
  second.update(false);
  expect(sources).toHaveLength(2);
  walk(second, 50);
  expect(sources).toHaveLength(4);
  expect(pans[2]!.pan.value).toBe(-pans[3]!.pan.value);
  expect(sources[2]!.buffer).toBe(sources[0]!.buffer);
  expect(sources[3]!.buffer).not.toBe(sources[2]!.buffer);
  sources[2]!.dispatchEvent(new Event('ended'));
  second.dispose();
  expect(sources[2]!.stop).not.toHaveBeenCalled();
  expect(sources[3]!.stop).toHaveBeenCalledOnce();
});

it('renders separated heel and sole pulses with material-dependent high frequencies and early reflections', () => {
  function measure(surface: Surface) {
    const { feet, walk, bus, sources } = rig();
    const voice = feet.wrap().connect(bus);
    walk(voice, 25, surface);
    const sample = sources[0]!.buffer!;
    const left = sample.getChannelData(0),
      right = sample.getChannelData(1);
    const energy = (from: number, to: number, signal: (i: number) => number) => {
      const a = Math.round(from * sample.sampleRate),
        b = Math.round(to * sample.sampleRate);
      let sum = 0;
      for (let i = a; i < b; i++) sum += signal(i) ** 2;
      return Math.sqrt(sum / (b - a));
    };
    const direct = (i: number) => left[i]!;
    const heel = energy(0.018, 0.046, direct),
      sole = energy(0.077, 0.117, direct);
    const floor = energy(0.061, 0.073, direct);
    const reflected = energy(0.015, 0.15, (i) => left[i]! - right[i]!);
    const treble = energy(0.07, 0.125, (i) => left[i]! - left[i - 1]!);
    expect(heel).toBeGreaterThan(floor);
    expect(sole).toBeGreaterThan(floor);
    expect(energy(0, 0.01, (i) => left[i]! - right[i]!)).toBe(0);
    expect(reflected).toBeGreaterThan(0);
    expect(Math.abs(left.at(-1)!)).toBe(0);
    expect(left.every((v) => Number.isFinite(v) && Math.abs(v) < 0.3)).toBe(true);
    voice.dispose();
    return { sole, treble, reflected, tail: energy(0.18, 0.31, direct) };
  }
  const wet = measure('stone'),
    tile = measure('tile'),
    glass = measure('glass');
  const rubber = measure('rubber'),
    carpet = measure('carpet'),
    metal = measure('metal');
  expect(wet.sole).toBeGreaterThan(tile.sole * 1.2);
  expect(wet.treble).toBeGreaterThan(tile.treble * 1.5);
  expect(metal.treble).toBeGreaterThan(rubber.treble);
  expect(rubber.treble).toBeGreaterThan(carpet.treble);
  expect(glass.reflected).toBeGreaterThan(carpet.reflected * 2);
  expect(metal.tail).toBeGreaterThan(tile.tail);
});
