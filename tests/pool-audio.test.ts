import { afterEach, expect, it, vi } from 'vitest';
import * as synth from '@/audio/engine-synth';
import { createFlightAudio } from '@/audio/flight-audio';
import * as thunder from '@/audio/thunder';
import type { FlightTelemetry } from '@/contracts';
import type { VehicleSound } from '@/plugins/sdk';
import { activitySound } from '@/plugins/sdk/experiences';
import { createPoolSound } from '@/plugins/sdk/pool/ambience';

const storm = {
  weather: 'imc-storm',
  iasKt: 315,
  rpm: 0,
  throttle: 0.7,
  rollDeg: 0,
  inCloud: 1,
  stall: false,
  altFt: 33000,
} as FlightTelemetry;

function parameter() {
  return {
    value: 1,
    setValueAtTime(value: number) {
      this.value = value;
    },
    setTargetAtTime(value: number) {
      this.value = value;
    },
    linearRampToValueAtTime(value: number) {
      this.value = value;
    },
    exponentialRampToValueAtTime(value: number) {
      this.value = value;
    },
    cancelScheduledValues() {},
  };
}

function rig() {
  const edges = new Map<object, object>();
  const sources: ReturnType<typeof node>[] = [];
  function node() {
    return {
      frequency: parameter(),
      gain: parameter(),
      Q: parameter(),
      pan: parameter(),
      playbackRate: parameter(),
      threshold: parameter(),
      knee: parameter(),
      ratio: parameter(),
      attack: parameter(),
      release: parameter(),
      connect(to: object) {
        edges.set(this, to);
        return to;
      },
      disconnect() {
        edges.delete(this);
      },
      setPeriodicWave() {},
      start() {},
      stop: vi.fn<(when?: number) => void>(),
      addEventListener() {},
    };
  }
  class Context {
    sampleRate = 8000;
    currentTime = 1;
    state = 'suspended';
    destination = node();
    async resume() {
      this.state = 'running';
    }
    async close() {
      this.state = 'closed';
    }
    createBuffer(channels: number, length: number, rate: number) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return {
        duration: length / rate,
        numberOfChannels: channels,
        getChannelData: (i: number) => data[i],
      };
    }
    createBufferSource() {
      const source = node();
      sources.push(source);
      return source;
    }
    createDynamicsCompressor = node;
    createBiquadFilter = node;
    createGain = node;
    createOscillator = node;
    createConvolver = node;
    createWaveShaper = node;
    createPeriodicWave = node;
    createStereoPanner = node;
  }
  vi.stubGlobal('window', { AudioContext: Context, clearTimeout });
  const built = vi.spyOn(synth, 'createAudioGraph');
  const sound = createFlightAudio();
  sound.unlock();
  const graph = built.mock.results[0]!.value as synth.AudioGraph;
  const update = (action?: VehicleSound, dt = 1 / 60) =>
    sound.update(dt, storm, 'chase', 1, 'corona', 0, 0, action);
  return { sound, graph, edges, sources, update };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('shelters the pool immediately and restores exterior sound through the same activity wrapper', () => {
  const { sound, graph, edges, update, sources } = rig();
  const pool = createPoolSound();
  const dispose = vi.fn<() => void>();
  const outside = {
    kind: 'plugin',
    distanceM: 0,
    connect: vi.fn<VehicleSound['connect']>(() => ({
      update: vi.fn<(paused: boolean) => void>(),
      dispose,
    })),
  } as const;
  let selected: VehicleSound = outside;
  const action = activitySound(() => selected);
  update(action);
  expect(graph.windGain.gain.value).toBeGreaterThan(0);
  expect(edges.get(graph.windGain)).toBe(graph.isolationFilter);
  expect(edges.get(graph.cloudGain)).toBe(graph.isolationFilter);
  expect(edges.get(graph.isolationFilter)).toBe(graph.cabinResonance);
  expect(edges.get(graph.cabinResonance)).toBe(graph.flightBus);
  expect(edges.get(graph.rainGain)).toBe(graph.flightBus);
  expect(edges.get(graph.flightBus)).toBe(graph.compressor);
  expect(graph.flightBus.gain.value).toBe(1);

  const connect = vi.spyOn(pool.sound, 'connect');
  const first = sources.length;
  selected = pool.sound;
  update(action);
  expect(graph.flightBus.gain.value).toBe(0);
  expect(connect.mock.calls[0]![0].output).toBe(graph.compressor);
  expect(dispose).toHaveBeenCalledOnce();
  const loops = sources.slice(first);
  expect(loops.length).toBeGreaterThan(0);
  pool.update(1 / 60, true, 14, true);
  update(action);
  const transient = sources.slice(first + loops.length);
  expect(transient.length).toBeGreaterThan(0);
  update(action, 0);
  expect(transient.every((src) => src.stop.mock.calls.length === 1)).toBe(true);
  expect(graph.flightBus.gain.value).toBe(0);
  selected = outside;
  update(action);
  expect(graph.flightBus.gain.value).toBe(1);
  expect(loops.every((src) => src.stop.mock.calls.length === 1)).toBe(true);
  expect(outside.connect).toHaveBeenCalledTimes(2);
  sound.dispose();
});

it('drops delayed thunder indoors and restores weather when leaving the plugin altogether', () => {
  const { sound, graph, update } = rig();
  const peal = vi.spyOn(thunder, 'playThunderBurst');
  const pool = createPoolSound();
  sound.triggerThunder(200);
  update(pool.sound);
  sound.triggerThunder(200);
  update(undefined, 1);
  expect(graph.flightBus.gain.value).toBe(1);
  expect(peal).not.toHaveBeenCalled();
  sound.triggerThunder(200);
  update(undefined, 1);
  expect(peal).toHaveBeenCalledOnce();
  sound.dispose();
});

it('keeps plugin audio behind the shared master and the final peak guard', () => {
  const { sound, graph, edges, update } = rig();
  const connect = vi.fn<VehicleSound['connect']>(() => ({
    update: vi.fn<(paused: boolean) => void>(),
    dispose: vi.fn<() => void>(),
  }));
  update({ kind: 'plugin', distanceM: 0, connect });
  expect(connect.mock.calls[0]![0].output).toBe(graph.compressor);
  const shelf = edges.get(graph.compressor)!;
  expect(shelf).toMatchObject({ type: 'highshelf' });
  expect(edges.get(shelf)).toBe(graph.masterGain);
  expect(edges.get(graph.masterGain)).toBe(graph.output);
  expect(edges.get(graph.output)).toBe(graph.ceiling);
  expect(edges.get(graph.ceiling)).toBe(graph.ctx.destination);
  sound.setEffectsVolume(0);
  expect(graph.masterGain.gain.value).toBe(0);
  sound.setEffectsVolume(1);
  expect(graph.masterGain.gain.value).toBe(synth.MASTER_VOLUME);
  sound.dispose();
  expect(edges.has(graph.ceiling)).toBe(false);
});
