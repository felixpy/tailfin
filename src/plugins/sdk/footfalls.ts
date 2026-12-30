import type { VehicleAudioBus, VehicleSound } from './index';

type Surface = keyof typeof floors;
interface Contact {
  time: number;
  surface: Surface;
  side: number;
  power: number;
}

const floors = {
  stone: { body: 122, resonance: 458, decay: 0.016, edge: 3140, rub: 0.16, echo: 0.24 },
  tile: { body: 111, resonance: 402, decay: 0.021, edge: 2180, rub: 0.121, echo: 0.15 },
  glass: { body: 108, resonance: 684, decay: 0.044, edge: 2670, rub: 0.115, echo: 0.19 },
  rubber: { body: 88, resonance: 193, decay: 0.012, edge: 980, rub: 0.108, echo: 0.095 },
  carpet: { body: 76, resonance: 136, decay: 0.009, edge: 570, rub: 0.082, echo: 0.04 },
  metal: { body: 103, resonance: 317, decay: 0.052, edge: 3590, rub: 0.146, echo: 0.17 },
};

const samples = new WeakMap<AudioContext, Map<string, AudioBuffer>>();
const tau = Math.PI * 2;

function stepSample(bus: VehicleAudioBus, surface: Surface, variant: number) {
  const { ctx, whiteBuffer } = bus;
  let cache = samples.get(ctx);
  if (!cache) {
    cache = new Map();
    samples.set(ctx, cache);
  }
  const key = surface + variant;
  const cached = cache.get(key);
  if (cached) return cached;

  const floor = floors[surface];
  const rate = Math.min(24000, ctx.sampleRate);
  const buffer = ctx.createBuffer(2, Math.ceil(rate * 0.34), rate);
  const dry = new Float32Array(buffer.getChannelData(0).length);
  const noise = whiteBuffer.getChannelData(0);
  const highFilter = 1 - Math.exp((-tau * floor.edge) / rate);
  const attack = surface === 'carpet' ? 190 : surface === 'rubber' ? 340 : 870;
  const wet = surface === 'stone';
  const roll = (wet ? 0.077 : 0.074) + variant * 0.009;

  function impact(start: number, heel: boolean) {
    const weight = heel ? 0.92 : wet ? 0.91 : 0.7;
    const dragLevel = heel ? 0.048 : surface === 'carpet' ? 0.31 : 0.18;
    const thud = floor.body * (heel ? 1 : 1.31) * (0.964 + variant * 0.036);
    const mode = floor.resonance * tau;
    const resonant = surface === 'glass' || surface === 'metal';
    const index = Math.round(start * rate);
    const offset = variant * 9713 + (heel ? 0 : 4139);
    let friction = 0,
      medium = 0,
      padding = 0;
    const soleFilter = 1 - Math.exp((-tau * (surface === 'carpet' ? 405 : 710)) / rate);
    const padFilter = 1 - Math.exp((-tau * 139) / rate);
    const slide = surface === 'carpet' ? 0.08 : wet ? 0.058 : 0.067;
    for (let i = 0; i < dry.length - index; i++) {
      const t = i / rate;
      const edge = 1 - Math.exp(-attack * (heel ? 0.32 : 0.15) * t);
      const load = Math.exp(-t / (heel ? 0.018 : 0.021));
      const body = Math.sin(tau * thud * t + 1.74 * (1 - load)) * load;
      friction += (noise[(i + offset) % noise.length]! - friction) * highFilter;
      medium += (friction - medium) * soleFilter;
      padding += (medium - padding) * padFilter;
      const scuff = (friction * 0.45 + medium * 0.54) * (heel ? load * load : load);
      const pulse = 0.75 + 0.25 * Math.cos((111 + variant * 22) * t);
      const drag =
        (medium - padding + (friction - medium) * 0.07) * (1 - load) * Math.exp(-t / slide) * pulse;
      const rumble = (padding * 1.2 + medium * 0.2) * (heel ? load : Math.sqrt(load));
      const ring = Math.sin(mode * t) + 0.38 * Math.sin(2.63 * mode * t);
      const tone = ring * Math.exp(-t / floor.decay) * (resonant ? 0.0095 : 0.0052);
      const energy =
        weight *
        edge *
        (0.043 * body + 0.68 * floor.rub * scuff + tone + 0.19 * rumble + dragLevel * drag);
      if (heel && t < 0.038)
        dry[i] = dry[i]! + Math.sin((Math.PI * t) / 0.038) * (0.012 * friction + 0.056 * medium);
      dry[index + i] = dry[index + i]! + energy;
    }
  }
  impact(0.021, true);
  impact(roll, false);
  if (wet) {
    for (let n = 0; n < 5; n++) {
      const seed = noise[(variant * 101 + n * 29) % noise.length]! + 0.5;
      const start = Math.round(rate * (roll + 0.005 + 0.037 * seed));
      const hz = 880 + 1670 * seed;
      for (let i = 0; i < 0.023 * rate; i++) {
        const t = i / rate;
        const bubble = Math.sin(tau * hz * t * (1 + t * 12));
        const envelope = (1 - Math.exp(-2200 * t)) * Math.exp(-293 * t);
        dry[start + i] = dry[start + i]! + bubble * envelope * 0.012;
      }
    }
  }

  for (let side = 0; side < 2; side++) {
    const out = buffer.getChannelData(side);
    const a = Math.round(rate * (0.011 + side * 0.003));
    const b = Math.round(rate * (0.025 - side * 0.004));
    const c = Math.round(rate * (0.043 + side * 0.006));
    let wall = 0;
    for (let i = 0; i < out.length; i++) {
      const reflections = (dry[i - a] ?? 0) + 0.68 * (dry[i - b] ?? 0) + 0.41 * (dry[i - c] ?? 0);
      wall += (reflections - wall) * highFilter;
      out[i] = (dry[i]! + wall * floor.echo) * Math.min(1, (out.length - i - 1) / (0.018 * rate));
    }
  }
  cache.set(key, buffer);
  return buffer;
}

export type StepSampler = (
  ctx: AudioContext,
) => (
  surface: Surface,
  side: number,
) => { clip: AudioBuffer; offset: number; duration: number; gain: number } | undefined;

function impacts(bus: VehicleAudioBus, sampler?: StepSampler) {
  const read = sampler?.(bus.ctx);
  const { ctx } = bus;
  const voices = new Map<AudioBufferSourceNode, GainNode>();
  let variation = 0;
  return {
    play(hit: Contact) {
      const source = ctx.createBufferSource();
      const sample = read?.(hit.surface, hit.side);
      source.buffer = sample?.clip ?? stepSample(bus, hit.surface, variation);
      variation = (variation + 1) % 3;
      source.playbackRate.value = 0.948 + hit.power * 0.079 + Math.random() * 0.046;
      const gain = ctx.createGain();
      const pan = ctx.createStereoPanner();
      pan.pan.value = hit.side * 0.115;
      gain.gain.value =
        (sample?.gain ?? 1) *
        (0.34 + 1.07 * hit.power) *
        (0.94 + Math.random() * 0.12 + hit.side * 0.049);
      source.connect(gain).connect(pan).connect(bus.output);
      voices.set(source, gain);
      source.addEventListener(
        'ended',
        () => {
          voices.delete(source);
          source.disconnect();
          gain.disconnect();
          pan.disconnect();
        },
        { once: true },
      );
      if (sample) source.start(ctx.currentTime, sample.offset, sample.duration);
      else source.start();
    },
    silence() {
      const now = ctx.currentTime;
      for (const [source, gain] of voices) {
        gain.gain.setTargetAtTime(0, now, 0.004);
        source.stop(now + 0.03);
      }
      voices.clear();
    },
  };
}

export class Footfalls {
  private phase = 0;
  private strength = 0;
  private time = 0;
  private revision = 0;
  private contact: Contact | undefined;

  reset() {
    this.phase = this.strength = this.time = 0;
    this.contact = undefined;
    this.revision++;
  }

  advance(
    distance: number,
    dt: number,
    surface: Surface,
    cycle?: { phase: number; delta: number; landing: number },
  ) {
    if (dt === 0 && distance === 0) return;
    if (
      !Number.isFinite(distance + dt) ||
      dt <= 0 ||
      dt > 0.32 ||
      distance < 0 ||
      distance > 5 * dt ||
      distance > 0.8
    ) {
      this.reset();
      return;
    }
    this.time += dt;
    const speed = distance / dt;
    const moving = speed > 0.045;
    const target = moving ? Math.min(1, Math.sqrt(speed / 1.92)) : 0;
    this.strength += (target - this.strength) * -Math.expm1(-dt / (moving ? 0.064 : 0.084));
    if (!moving && !cycle?.landing) {
      if (this.strength < 0.003) this.strength = 0;
      return;
    }

    const delta = cycle ? cycle.delta * 2 : distance / (0.57 + Math.max(0, speed - 1.5) * 0.24);
    const progress = cycle ? cycle.phase * 2 : this.phase + delta;
    const snap = (x: number) => (Math.abs(x - Math.round(x)) < 1e-10 ? Math.round(x) : x);
    const next = snap(progress);
    if (cycle?.landing || (delta > 0 && Math.floor(next) !== Math.floor(snap(progress - delta)))) {
      this.contact = {
        time: cycle?.landing ? this.time : this.time - ((next % 1) * dt) / delta,
        surface,
        side: cycle?.landing || (Math.floor(next) % 2 ? -1 : 1),
        power: target,
      };
    }
    this.phase = next % 2;
  }

  get lastPlant(): Readonly<Contact> | undefined {
    return this.contact;
  }

  get lift() {
    return this.strength === 0 ? 0 : -0.016 * this.strength * Math.cos(tau * this.phase);
  }

  get sway() {
    return this.strength === 0 ? 0 : 0.008 * this.strength * Math.sin(Math.PI * this.phase);
  }

  wrap(base?: VehicleSound, sampler?: StepSampler): VehicleSound {
    return {
      kind: 'plugin',
      get distanceM() {
        return base?.distanceM ?? 0;
      },
      get sheltered() {
        return base ? (base.sheltered ?? false) : true;
      },
      connect: (bus) => {
        const ambience = base?.connect(bus);
        const steps = impacts(bus, sampler);
        let revision = this.revision;
        let seen = this.contact;
        let last = this.time;
        let clock = bus.ctx.currentTime;
        let idle = false;
        let disposed = false;
        return {
          update: (paused) => {
            if (disposed) return;
            ambience?.update(paused);
            const now = bus.ctx.currentTime;
            const gap = this.time - last > 0.2 || now - clock > 0.2;
            if (paused || idle || gap || revision !== this.revision) steps.silence();
            else if (this.contact && seen !== this.contact && this.time - this.contact.time < 0.105)
              steps.play(this.contact);
            last = this.time;
            clock = now;
            revision = this.revision;
            seen = this.contact;
            idle = paused;
          },
          dispose() {
            if (disposed) return;
            disposed = true;
            steps.silence();
            ambience?.dispose();
          },
        };
      },
    };
  }
}
