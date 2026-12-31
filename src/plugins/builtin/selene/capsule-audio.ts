import type { VehicleSound } from '@/plugins/sdk';
import type { CapsuleFlight } from './capsule-flight';

export function capsuleSound(
  f: CapsuleFlight,
  active: () => boolean,
  interior: () => boolean,
): VehicleSound {
  return {
    kind: 'plugin',
    distanceM: 0,
    connect({ ctx, output, pinkBuffer, brownBuffer, whiteBuffer }) {
      const master = ctx.createGain();
      master.gain.value = 0;
      master.connect(output);
      const sources: AudioScheduledSourceNode[] = [];
      function channel(source: AudioScheduledSourceNode) {
        const level = ctx.createGain();
        level.gain.value = 0;
        level.connect(master);
        sources.push(source);
        return level;
      }
      function noise(buffer: AudioBuffer, hz: number, q: number) {
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = hz;
        filter.Q.value = q;
        const level = channel(source);
        source.connect(filter).connect(level);
        source.start(0, ((sources.length + 1) * 0.591) % buffer.duration);
        return level.gain;
      }
      const wind = noise(pinkBuffer, 590, 0.78);
      const jets = noise(whiteBuffer, 1600, 1.1);
      const rumble = noise(brownBuffer, 95, 1.44);
      const ribs = noise(pinkBuffer, 222, 5.1);
      const thump = noise(brownBuffer, 114, 0.74);
      const fabric = noise(pinkBuffer, 1524, 0.89);
      const beep = ctx.createOscillator();
      const signal = channel(beep);
      beep.connect(signal);
      beep.start();
      const pulse = (gain: AudioParam, peak: number, age: number, now: number) => {
        gain.cancelScheduledValues(now);
        gain.setValueAtTime(0, now);
        gain.linearRampToValueAtTime(peak, now + 0.018);
        gain.exponentialRampToValueAtTime(0.00001, now + age);
      };
      let audible = false,
        previous = 0,
        stage = -1;
      return {
        update(paused) {
          const now = ctx.currentTime;
          const running = active();
          if (!running || previous > f.elapsed) stage = -1;
          previous = f.elapsed;
          const live = running && !paused;
          if (live !== audible) {
            audible = live;
            master.gain.setTargetAtTime(live ? 0.74 : 0, now, live ? 0.09 : 0.024);
          }
          if (!live) return;
          const cabin = interior();
          const atmosphere = Math.max(0, 1 - f.range / 64000);
          const slipstream = Math.min(1, f.speed / 105) * atmosphere;
          wind.setTargetAtTime((cabin ? 0.09 : 0.24) * (slipstream + f.heat), now, 0.14);
          const burn = f.elapsed > 3 && f.elapsed < 10 ? 0.42 : 0;
          jets.setTargetAtTime((cabin ? 0.07 : 0.14) * (burn + f.thrust), now, 0.13);
          const hull = (cabin ? 0.086 : 0.011) + f.heat * 0.21 + f.thrust * 0.37 + burn * 0.19;
          rumble.setTargetAtTime(hull, now, 0.13);
          ribs.setTargetAtTime(hull * (0.42 + 0.14 * Math.sin(f.elapsed * 23.5)), now, 0.08);
          const next = f.landed
            ? 5
            : f.chute > 0.72
              ? 4
              : f.deployed
                ? 3
                : f.canDeploy
                  ? 2
                  : f.heat > 0.25
                    ? 1
                    : 0;
          if (next <= stage) return;
          stage = next;
          if (next === 2 || next === 5) {
            beep.frequency.setValueAtTime(next === 2 ? 845 : 632, now);
            pulse(signal.gain, 0.042, 0.31, now);
          }
          if (next === 3 || next === 4) pulse(fabric, 0.35, 1.3, now);
          if (next === 0 || next >= 3) pulse(thump, next === 5 ? 0.59 : 0.4, 0.77, now);
        },
        dispose() {
          for (const source of sources) {
            source.stop();
            source.disconnect();
          }
          master.disconnect();
        },
      };
    },
  };
}
