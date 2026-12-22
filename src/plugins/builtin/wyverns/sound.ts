import type { VehicleSound } from '@/plugins/sdk';

export interface WingAndBreath {
  distanceM: number;
  phase: number;
  power: number;
  inhale: number;
  fire: number;
  age: number;
}

export function createSound(state: WingAndBreath): VehicleSound {
  return {
    kind: 'plugin',
    get distanceM() {
      return state.distanceM;
    },
    connect({ ctx, output, brownBuffer, pinkBuffer, whiteBuffer }) {
      const master = ctx.createGain();
      master.gain.value = 0;
      master.connect(output);
      const sources: AudioScheduledSourceNode[] = [];
      function noise(buffer: AudioBuffer, hz: number, q: number, pan = 0) {
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        const eq = ctx.createBiquadFilter();
        eq.type = 'bandpass';
        eq.frequency.value = hz;
        eq.Q.value = q;
        const gain = ctx.createGain();
        gain.gain.value = 0;
        const stereo = ctx.createStereoPanner();
        stereo.pan.value = pan;
        source.connect(eq).connect(gain).connect(stereo).connect(master);
        source.start(0, 0.98 * sources.length);
        sources.push(source);
        return { amp: gain.gain, hz: eq.frequency };
      }
      const beat = noise(brownBuffer, 64, 0.72);
      const left = noise(pinkBuffer, 177, 0.79, -0.69),
        right = noise(pinkBuffer, 176, 0.79, 0.69);
      const rasp = noise(pinkBuffer, 412, 1.21),
        fire = noise(brownBuffer, 96, 0.58),
        hiss = noise(whiteBuffer, 2244, 0.81);
      function resonator() {
        const carrier = ctx.createOscillator();
        carrier.type = 'triangle';
        const gain = ctx.createGain();
        gain.gain.value = 0;
        carrier.connect(gain).connect(master);
        carrier.start();
        sources.push(carrier);
        return { amp: gain.gain, hz: carrier.frequency };
      }
      const throat = resonator(),
        chest = resonator();
      function send(param: AudioParam, target: number, tau = 0.041) {
        param.setTargetAtTime(target, ctx.currentTime, tau);
      }
      return {
        update(paused) {
          const { phase, power, inhale, fire: burn, age } = state;
          send(master.gain, paused ? 0 : 1 / Math.hypot(1, state.distanceM / 77), 0.021);
          if (paused) return;
          const down = Math.max(0, Math.sin(phase - 0.312)) ** 2 * power;
          const hush = Math.max(0, -Math.sin(phase - 0.681)) * power;
          send(beat.amp, down * 1.21);
          send(beat.hz, 53 + down * 37);
          send(left.amp, 0.744 * down + 0.218 * hush);
          send(right.amp, 0.744 * down + 0.241 * hush, 0.069);
          send(left.hz, 142 + 203 * down + 75 * hush);
          send(right.hz, 153 + 198 * down + 81 * hush);
          const growl = burn * (0.93 + 0.056 * Math.sin(age * 25) + 0.076 * Math.sin(age * 43));
          send(rasp.amp, inhale * 0.873 + growl * 0.736);
          send(fire.amp, growl * 2.49);
          send(hiss.amp, burn * 0.241);
          const tone = 45 + inhale * 17 + growl * 6 + Math.sin(age * 43) * 3.1;
          send(chest.hz, tone);
          send(throat.hz, tone * 1.491);
          send(chest.amp, inhale * 0.073 + growl * 0.095);
          send(throat.amp, inhale * 0.035 + growl * 0.04);
        },
        dispose() {
          send(master.gain, 0, 0.012);
          for (const source of sources) source.stop(ctx.currentTime + 0.066);
          sources[0]!.addEventListener('ended', () => master.disconnect(), { once: true });
        },
      };
    },
  };
}
