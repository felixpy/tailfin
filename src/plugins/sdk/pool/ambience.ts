import { effortVoice } from '../effort';
import type { VehicleAudioBus, VehicleSound } from '../index';
import { swimSound } from './swim-sound';
import type { SwimCycle, Catch } from './swim-cycle';
import type { Stroke } from '@/gameplay/water-sports';
import { connectLift, LiftMotion } from './lift-sound';

const between = (lo: number, hi: number) => lo + (hi - lo) * Math.random();
const bank = new WeakMap<AudioContext, { foam: AudioBuffer; room: AudioBuffer }>();

function textures({ ctx, whiteBuffer }: VehicleAudioBus) {
  const cached = bank.get(ctx);
  if (cached) return cached;
  const rate = ctx.sampleRate;
  const foam = ctx.createBuffer(1, Math.ceil(2.7 * rate), rate);
  const samples = foam.getChannelData(0);
  const spray = whiteBuffer.getChannelData(0);
  for (let n = 0; n < 470; n++) {
    const start = Math.floor(Math.random() * samples.length);
    const hz = 410 * 2 ** between(0, 2.86);
    const decay = between(0.0037, 0.0106) * Math.sqrt(900 / hz);
    const chirp = between(0.075, 0.39);
    const level = between(0.021, 0.112) * Math.sqrt(710 / hz);
    for (let i = 0; i < rate * decay * 6 && start + i < samples.length; i++) {
      const t = i / rate;
      const phase = 2 * Math.PI * hz * t * (1 + (chirp * t) / decay);
      const edge = spray[(start + i) % spray.length]!;
      const envelope = (1 - Math.exp(-t * 4800)) * Math.exp(-t / decay);
      samples[start + i] = samples[start + i]! + level * envelope * (Math.sin(phase) + edge * 0.23);
    }
  }

  const room = ctx.createBuffer(2, Math.ceil(rate * 0.87), rate);
  for (let side = 0; side < 2; side++) {
    const channel = room.getChannelData(side);
    const noise = whiteBuffer.getChannelData(side % whiteBuffer.numberOfChannels);
    let wall = 0;
    for (let i = Math.ceil(rate * 0.027); i < channel.length; i++) {
      const t = i / rate - 0.027;
      wall += (noise[i % noise.length]! - wall) * (0.42 * Math.exp(-t * 3) + 0.09);
      channel[i] =
        wall * (1 - Math.exp(-t * 55)) * Math.exp(-t * 6.4) * 0.042 * Math.sqrt(48000 / rate);
    }
    for (const [delay, gain] of [
      [0.014, 0.23],
      [0.033, 0.17],
      [0.052, 0.105],
      [0.089, 0.065],
    ] as const) {
      channel[Math.round(rate * (delay + side * 0.004))] = gain;
    }
  }
  const result = { foam, room };
  bank.set(ctx, result);
  return result;
}

export function createPoolSound() {
  const lift = new LiftMotion();
  let elapsed = 0;
  let speed = 0;
  let under = false;
  let entry = -Infinity;
  let force = 0;
  let hitting = false;
  let catchTime = -Infinity;
  let catchSide: Catch = 0;
  let stroke: Stroke | undefined;

  const sound: VehicleSound = {
    kind: 'plugin',
    distanceM: 0,
    sheltered: true,
    connect(bus) {
      const { ctx, output, pinkBuffer, brownBuffer, whiteBuffer } = bus;
      const { foam, room } = textures(bus);
      const master = ctx.createGain();
      master.gain.value = 0;
      master.connect(output);
      const surface = ctx.createBiquadFilter();
      surface.type = 'lowpass';
      surface.Q.value = -2;
      surface.frequency.value = under ? 310 : 7600;
      surface.connect(master);
      const echo = ctx.createConvolver();
      echo.normalize = false;
      echo.buffer = room;
      const wet = ctx.createGain();
      wet.gain.value = 0.59;
      surface.connect(echo).connect(wet).connect(master);

      let elevator: ReturnType<typeof connectLift> | undefined;
      const loops: AudioBufferSourceNode[] = [];
      const events = new Set<AudioBufferSourceNode>();
      function band(buffer: AudioBuffer, hz: number, q: number, route: AudioNode) {
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.playbackRate.value = between(0.83, 1.04);
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = hz;
        filter.Q.value = q;
        const gain = ctx.createGain();
        gain.gain.value = 0;
        source.connect(filter).connect(gain).connect(route);
        source.start(0, Math.random() * buffer.duration);
        loops.push(source);
        return gain.gain;
      }
      const gallery = band(pinkBuffer, 285, 0.81, surface);
      const ripple = band(pinkBuffer, 1030, 0.96, surface);
      const current = band(brownBuffer, 145, 0.73, master);

      function burst(
        buffer: AudioBuffer,
        route: AudioNode,
        pan: number,
        gain: number,
        attack: number,
        decay: number,
        rate: number,
        delay = 0,
      ) {
        const when = ctx.currentTime + delay;
        const life = Math.min((attack + decay * 7) * rate, buffer.duration);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = rate;
        const level = ctx.createGain();
        level.gain.setValueAtTime(0, when);
        level.gain.linearRampToValueAtTime(gain, when + attack);
        level.gain.setTargetAtTime(0, when + attack, decay);
        const image = ctx.createStereoPanner();
        image.pan.value = pan;
        source.connect(level).connect(image).connect(route);
        events.add(source);
        source.addEventListener(
          'ended',
          () => {
            events.delete(source);
            source.disconnect();
            image.disconnect();
          },
          { once: true },
        );
        source.start(when, Math.random() * (buffer.duration - life), life);
      }

      function splash(power: number) {
        burst(brownBuffer, master, 0, power * 0.36, 0.019, 0.175, 0.71);
        burst(whiteBuffer, surface, 0, power * 0.09, 0.012, 0.078, 0.74);
        burst(pinkBuffer, surface, 0, power * 0.27, 0.067, 0.19, 0.77, 0.014);
        for (const side of [-1, 1]) {
          burst(
            foam,
            master,
            side * 0.41,
            power * 0.88,
            0.04,
            0.365,
            between(0.54, 0.85),
            between(0.02, 0.085),
          );
          burst(
            foam,
            surface,
            side * 0.68,
            power * 0.61,
            0.072,
            0.16,
            between(1.1, 1.42),
            between(0.01, 0.09),
          );
        }
      }
      const water = swimSound(ctx, events, surface, master);
      const athlete = effortVoice(bus, surface);
      let submergedAt = elapsed,
        lastBreath = -Infinity;
      let lastCatch = catchTime;
      let side = 1;
      function lap(strength: number, pan: number) {
        burst(
          pinkBuffer,
          surface,
          pan,
          0.06 * strength,
          between(0.045, 0.095),
          between(0.105, 0.16),
          between(0.5, 0.93),
        );
        burst(
          foam,
          under ? master : surface,
          pan,
          0.56 * strength,
          between(0.029, 0.115),
          between(0.114, 0.224),
          under ? between(0.43, 0.58) : between(0.84, 1.31),
        );
        if (!under)
          burst(
            foam,
            surface,
            pan * 0.58,
            0.35 * strength,
            0.039,
            0.1,
            between(1.25, 1.74),
            between(0.09, 0.22),
          );
      }

      let active = false;
      let disposed = false;
      let below = under;
      let lastEntry = entry;
      let lastCrossing = -Infinity;
      let last = elapsed;
      let lastMix = -1;
      let isolation = 0;
      let lapTime = 0;
      let nextRipple = elapsed + between(0.2, 1.2);
      return {
        update(paused) {
          if (disposed) return;
          const now = ctx.currentTime;
          if (!paused && lift.active && !elevator && (lift.inside || lift.sliding || lift.velocity))
            elevator = connectLift(bus, master, echo, lift);
          elevator?.update(paused);
          if (!active || !below || paused) submergedAt = elapsed;
          const resurface =
            active && below && !under && elapsed - submergedAt > 1.25 && elapsed - lastBreath > 5.5;
          if (resurface) lastBreath = elapsed;
          athlete.update(
            !paused && !under && !lift.active,
            0.66,
            resurface ? 'recover' : undefined,
          );
          if (paused) {
            if (active) {
              master.gain.setTargetAtTime(0, now, 0.012);
              for (const event of events) event.stop(now + 0.066);
            }
            active = false;
            lastEntry = entry;
            below = under;
            last = elapsed;
            return;
          }
          if (!active) {
            master.gain.setTargetAtTime(1, now, 0.055);
            lastMix = -1;
            last = elapsed;
            active = true;
          }
          const dt = Math.min(0.1, elapsed - last);
          last = elapsed;
          const hit = entry !== lastEntry && elapsed - entry < 0.105;
          lastEntry = entry;
          if (hit) {
            const power = 0.36 + 0.64 * Math.min(1, force / 14);
            splash(power * (water.splash(power) ? 0.55 : 1));
            nextRipple = elapsed + 1.1;
            lapTime = 0;
          }
          if (below !== under) {
            if (!hit && elapsed - entry > 0.34 && elapsed - lastCrossing > 0.24) {
              lastCrossing = elapsed;
              water.cross(under);
              if (under) {
                burst(brownBuffer, master, 0, 0.27, 0.023, 0.14, 0.76);
                burst(foam, master, 0.08, 0.46, 0.033, 0.18, 0.59);
              } else {
                burst(pinkBuffer, surface, 0, 0.086, 0.065, 0.12, 0.86);
                for (const s of [-1, 1])
                  burst(
                    foam,
                    surface,
                    s * 0.47,
                    0.5,
                    0.026,
                    0.105,
                    between(1, 1.42),
                    between(0.04, 0.21),
                  );
              }
            }
            below = under;
            lastMix = -1;
          }
          const seal = under ? 0 : lift.seal;
          const motion = Math.min(1, speed / 3);
          if (stroke) {
            if (
              catchTime !== lastCatch &&
              elapsed - catchTime < 0.11 &&
              elapsed - entry > 0.42 &&
              motion > 0.062
            ) {
              const power = 0.31 + motion * 0.89;
              const heard = water.stroke(stroke, catchSide, power, under);
              lap(power * (heard ? 0.38 : 1) * (under ? 0.53 : 1), catchSide * 0.43);
            }
            lastCatch = catchTime;
          } else if (motion > 0.045 && elapsed - entry > 0.45) {
            lapTime += dt * (0.635 + 1.3 * motion);
            if (lapTime >= 1) {
              side = -side;
              lapTime = between(-0.12, 0.13);
              lap((under ? 0.53 : 1) * (0.3 + 0.72 * motion), side * between(0.25, 0.46));
            }
          } else lapTime = 0.71;
          if (elapsed >= nextRipple) {
            nextRipple = elapsed + (under ? between(1.42, 2.58) : between(0.24, 0.97));
            burst(
              foam,
              under ? master : surface,
              between(-0.67, 0.67),
              between(0.054, 0.12) * (1 - 0.72 * seal),
              between(0.08, 0.19),
              between(0.14, 0.3),
              under ? between(0.36, 0.56) : between(0.92, 1.53),
            );
          }
          if (now - lastMix < 0.048) return;
          const swell = 0.76 + 0.15 * Math.sin(elapsed * 1.39) + 0.075 * Math.sin(elapsed * 3.147);
          gallery.setTargetAtTime(under ? 0.018 : 0.046 * (1 - 0.51 * seal), now, 0.18);
          ripple.setTargetAtTime((0.031 + motion * 0.052) * swell * (1 - 0.78 * seal), now, 0.115);
          current.setTargetAtTime(
            (under ? 0.096 : 0.023 * (1 - 0.36 * seal)) * swell + motion * 0.063,
            now,
            0.091,
          );
          if (lastMix < 0 || seal !== isolation) {
            isolation = seal;
            surface.frequency.setTargetAtTime(
              under ? 310 : 7600 / (1 + 5.2 * seal),
              now,
              under ? 0.029 : 0.075,
            );
            wet.gain.setTargetAtTime(under ? 0.09 : 0.59 * (1 - 0.61 * seal), now, 0.071);
          }
          lastMix = now;
        },
        dispose() {
          if (disposed) return;
          disposed = true;
          athlete.stop();
          elevator?.dispose();
          const now = ctx.currentTime;
          master.gain.setTargetAtTime(0, now, 0.009);
          loops[0]!.addEventListener(
            'ended',
            () => {
              master.disconnect();
              echo.disconnect();
            },
            { once: true },
          );
          for (const src of loops) src.stop(now + 0.063);
          for (const src of events) src.stop(now + 0.063);
        },
      };
    },
  };
  return {
    sound,
    elevator: lift.elevator,
    update(dt: number, submerged: boolean, speedMps: number, impact: boolean, rhythm?: SwimCycle) {
      if (!(dt > 0) || !Number.isFinite(dt)) return;
      elapsed += dt;
      stroke = rhythm?.style;
      if (rhythm?.catch !== undefined) {
        catchTime = elapsed;
        catchSide = rhythm.catch;
      }
      under = submerged;
      speed = Number.isFinite(speedMps) ? Math.max(0, speedMps) : 0;
      if (impact && !hitting) {
        entry = elapsed;
        force = speed;
      }
      hitting = impact;
    },
  };
}
