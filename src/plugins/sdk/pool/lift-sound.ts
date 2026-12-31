import type { VehicleAudioBus } from '../index';

const height = 9.928;
const unit = (v: number) => Math.min(1, Math.max(0, v));

export class LiftMotion {
  active = false;
  time = 0;
  revision = 0;
  inside = 0;
  opening = 0;
  floor = 0;
  velocity = 0;
  sliding = 0;
  stop = -Infinity;
  arrival = -Infinity;
  private moving = false;
  private crossing = false;
  private ear = 0;

  get seal() {
    return this.inside * (1 - this.opening * 0.83);
  }
  get proximity() {
    const outside = 0.68 / (1 + Math.abs(this.ear - this.floor) * 0.26);
    return outside + (1 - outside) * this.inside;
  }

  elevator = (y: number, doorOpen: number, inside: number, dt: number) => {
    const running = dt > 0 && Number.isFinite(dt + y + doorOpen + inside);
    const floor = running ? unit(y / height) * height : 0;
    const opening = running ? unit(doorOpen) : 0;
    const rise = floor - this.floor,
      slide = opening - this.opening;
    const jump = Math.abs(rise) > dt * 3.6 + 0.016 || Math.abs(slide) > dt * 2.55 + 0.009;
    if (!running || !this.active || jump || dt > 0.35) {
      this.revision++;
      this.stop = this.arrival = -Infinity;
      this.velocity = this.sliding = 0;
      this.moving = this.crossing = false;
      this.ear = floor;
    } else {
      this.time += dt;
      this.velocity = rise / dt;
      this.sliding = slide / dt;
      if (floor > 0.16 && floor < height - 0.16) this.moving = true;
      if (this.moving && (floor < 0.000005 || floor > height - 0.000005)) {
        this.arrival = this.time;
        this.moving = false;
      }
      if (opening > 0.08 && opening < 0.92) this.crossing = true;
      if (this.crossing && (opening < 0.00001 || opening > 0.99999)) {
        this.stop = this.time;
        this.crossing = false;
      }
    }
    this.active = running;
    this.inside = running ? unit(inside) : 0;
    if (this.inside > 0.15 || (floor === 0 && this.sliding > 0)) this.ear = floor;
    this.floor = floor;
    this.opening = opening;
  };
}

function contact({ ctx, whiteBuffer }: VehicleAudioBus, landing: boolean) {
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, Math.ceil(rate * (landing ? 0.89 : 0.24)), rate);
  const samples = buffer.getChannelData(0);
  const modes: [hz: number, gain: number, decay: number, delay: number][] = landing
    ? [
        [91, 0.029, 0.041, 0],
        [154, 0.009, 0.04, 0.014],
        [739, 0.016, 0.144, 0.052],
        [1141, 0.0045, 0.083, 0.052],
        [1854, 0.0026, 0.055, 0.052],
      ]
    : [
        [137, 0.034, 0.031, 0],
        [267, 0.016, 0.019, 0.004],
        [610, 0.008, 0.011, 0.008],
        [427, 0.006, 0.02, 0.034],
      ];
  for (const [hz, gain, decay, delay] of modes) {
    const start = Math.round(delay * rate);
    const k = (2 * Math.PI * hz) / rate;
    const span = Math.min(samples.length - start, Math.ceil(7 * decay * rate));
    for (let i = 0; i < span; i++) {
      const t = i / rate;
      const volume = gain * (1 - Math.exp(-t * 280)) * Math.exp(-t / decay);
      samples[start + i] = samples[start + i]! + Math.sin(i * k) * volume;
    }
  }
  const grit = whiteBuffer.getChannelData(0);
  const cutoff = 1 - Math.exp((-2 * Math.PI * (landing ? 760 : 1780)) / rate);
  let rub = 0;
  for (let i = 0; i < rate * 0.14; i++) {
    const t = i / rate;
    rub += (grit[i % grit.length]! - rub) * cutoff;
    samples[i] =
      samples[i]! +
      rub * (1 - Math.exp(-t * 650)) * Math.exp(-t / 0.019) * (landing ? 0.043 : 0.089);
  }
  return buffer;
}

const pads = new WeakMap<AudioContext, { shoe: AudioBuffer; bell: AudioBuffer }>();
function contacts(bus: VehicleAudioBus) {
  const cached = pads.get(bus.ctx);
  if (cached) return cached;
  const pair = { shoe: contact(bus, false), bell: contact(bus, true) };
  pads.set(bus.ctx, pair);
  return pair;
}

export function connectLift(
  bus: VehicleAudioBus,
  master: AudioNode,
  room: AudioNode,
  motion: LiftMotion,
) {
  const { ctx, pinkBuffer } = bus;
  const cabin = ctx.createGain();
  cabin.gain.value = 0;
  cabin.connect(master);
  const send = ctx.createGain();
  send.gain.value = 0.16;
  cabin.connect(send).connect(room);
  const loops: AudioScheduledSourceNode[] = [];
  const events = new Map<AudioBufferSourceNode, GainNode>();
  const { shoe, bell } = contacts(bus);
  function voice(src: AudioScheduledSourceNode, filter?: AudioNode) {
    const level = ctx.createGain();
    level.gain.value = 0;
    (filter ? src.connect(filter) : src).connect(level).connect(cabin);
    loops.push(src);
    src.start();
    return level.gain;
  }
  function band(hz: number, q: number, rate: number) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = hz;
    filter.Q.value = q;
    const src = ctx.createBufferSource();
    src.buffer = pinkBuffer;
    src.playbackRate.value = rate;
    src.loop = true;
    return { gain: voice(src, filter), hz: filter.frequency };
  }
  const rotor = ctx.createOscillator();
  rotor.setPeriodicWave(
    ctx.createPeriodicWave(
      new Float32Array(7),
      new Float32Array([0, 0.78, 0.18, 0.065, 0.044, 0, 0.023]),
    ),
  );
  rotor.frequency.value = 66;
  const drive = voice(rotor);
  const air = band(289, 0.81, 0.91);
  const rollers = band(215, 1.69, 0.72);
  const track = band(674, 1.42, 1.08);
  const wheel = band(315, 3.4, 0.84);

  function strike(buffer: AudioBuffer, rate: number) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    const release = ctx.createGain();
    src.connect(release).connect(cabin);
    events.set(src, release);
    src.addEventListener(
      'ended',
      () => {
        events.delete(src);
        src.disconnect();
        release.disconnect();
      },
      { once: true },
    );
    src.start();
  }
  let revision = motion.revision;
  let stamp = motion.time;
  let active = false,
    idle = false,
    last = -Infinity;
  function silence(now: number) {
    cabin.gain.setTargetAtTime(0, now, 0.009);
    for (const v of [drive, air.gain, rollers.gain, track.gain, wheel.gain])
      v.setTargetAtTime(0, now, 0.012);
    for (const [source, release] of events) {
      release.gain.setTargetAtTime(0, now, 0.008);
      source.stop(now + 0.063);
    }
    active = false;
  }
  return {
    update(paused: boolean) {
      const now = ctx.currentTime;
      if (paused || !motion.active || revision !== motion.revision) {
        if (active) silence(now);
        stamp = motion.time;
        revision = motion.revision;
        return;
      }
      if (active) {
        if (motion.stop > stamp && motion.time - motion.stop < 0.12)
          strike(shoe, motion.opening > 0.5 ? 0.82 : 1.05);
        if (motion.arrival > stamp && motion.time - motion.arrival < 0.12) strike(bell, 1);
      }
      stamp = motion.time;
      const quiet = motion.velocity === 0 && motion.sliding === 0 && motion.inside === 0;
      if (active && ((idle && quiet) || now - last < 0.029)) return;
      active = true;
      idle = quiet;
      last = now;
      const travel = motion.floor / height;
      const speed = unit(Math.abs(motion.velocity) / 1.97);
      const slide = unit(Math.abs(motion.sliding) / 1.82);
      const load = (motion.velocity > 0 ? 1 : 0.78) * (0.88 + 0.12 * travel);
      const power = Math.sqrt(speed) * load;
      cabin.gain.setTargetAtTime(motion.proximity, now, 0.06);
      rotor.frequency.setTargetAtTime(66 + 47 * speed + 5 * travel, now, 0.087);
      drive.setTargetAtTime(0.0107 * power, now, 0.105);
      rollers.hz.setTargetAtTime(152 + speed * 171 + travel * 34, now, 0.083);
      rollers.gain.setTargetAtTime(0.077 * power, now, 0.097);
      air.gain.setTargetAtTime(0.029 * motion.inside + 0.019 * speed, now, 0.164);
      const bearing = 0.88 + 0.12 * Math.cos(motion.opening * Math.PI * 10);
      wheel.hz.setTargetAtTime(249 + slide * 187, now, 0.048);
      wheel.gain.setTargetAtTime(0.103 * bearing * slide, now, 0.027);
      track.hz.setTargetAtTime(433 + slide * 376, now, 0.06);
      track.gain.setTargetAtTime(0.094 * Math.sqrt(slide), now, 0.055);
    },
    dispose() {
      const now = ctx.currentTime;
      silence(now);
      rotor.addEventListener(
        'ended',
        () => {
          cabin.disconnect();
          send.disconnect();
        },
        { once: true },
      );
      for (const src of loops) src.stop(now + 0.063);
    },
  };
}
