import { effortVoice } from '@/plugins/sdk/effort';
import { bedReactions } from './reactions';
import type { VehicleSound } from '@/plugins/sdk';
import type { Fall } from './bungee-motion';

interface Listener {
  readonly state: Fall;
  readonly active: boolean;
  readonly view: number;
}

export function bungeeSound(listener: Listener): VehicleSound {
  return {
    kind: 'plugin',
    get distanceM() {
      return listener.view === 1 ? 0.58 : listener.view === 2 ? 4.95 : 22.7;
    },
    connect(audioBus) {
      const { ctx, output, brownBuffer, pinkBuffer, whiteBuffer } = audioBus;
      const master = ctx.createGain();
      master.gain.value = 0;
      master.connect(output);
      const athlete = effortVoice(audioBus, master),
        reaction = bedReactions();
      const sources: AudioScheduledSourceNode[] = [];
      const gust = ctx.createStereoPanner();
      gust.connect(master);
      function voice(source: AudioScheduledSourceNode, node: AudioNode, bus: AudioNode) {
        sources.push(source);
        const level = ctx.createGain();
        level.gain.value = 0;
        node.connect(level).connect(bus);
        return level.gain;
      }
      function band(buffer: AudioBuffer, q: number, bus: AudioNode) {
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.Q.value = q;
        source.connect(filter);
        const gain = voice(source, filter, bus);
        source.start(0, (sources.length * 0.783) % buffer.duration);
        return { gain, pitch: filter.frequency };
      }
      const bass = band(brownBuffer, 0.764, gust);
      const air = band(pinkBuffer, 0.758, gust);
      const hiss = band(whiteBuffer, 0.946, gust);
      const step = band(pinkBuffer, 2.14, master);
      const weave = band(pinkBuffer, 5.93, master);
      const drum = ctx.createOscillator();
      const thump = voice(drum, drum, master);
      drum.type = 'sine';
      drum.start();
      let audible = false,
        disposed = false,
        last = -1;
      const previous = new Map<AudioParam, number>();
      function mix(param: AudioParam, value: number, tau = 0.056) {
        if (previous.get(param) === value) return;
        previous.set(param, value);
        param.setTargetAtTime(value, ctx.currentTime, tau);
      }
      return {
        update(paused) {
          if (disposed) return;
          const live = listener.active && !paused;
          const cue = reaction(listener.state);
          athlete.update(
            live && !listener.state.stopping && listener.state.phase !== 'complete',
            listener.view === 1 ? 1 : listener.view === 2 ? 0.79 : 0.36,
            audible ? cue : undefined,
          );
          if (live !== audible) {
            audible = live;
            mix(master.gain, live ? 0.82 : 0, live ? 0.041 : 0.015);
            last = -1;
          }
          if (!live || ctx.currentTime - last < 0.016) return;
          last = ctx.currentTime;
          const {
            clock,
            load,
            lean,
            velocity,
            wallKick,
            landing,
            airwalk,
            stepAngle,
            walk,
            stride,
          } = listener.state;
          const near = listener.view === 1 ? 1 : listener.view === 2 ? 0.79 : 0.413;
          const fall = Math.min(1, velocity.length() / 18);
          const wind = 0.164 + 0.93 * fall;
          const pressure = Math.min(1, load / 7.42);
          const stepHit = Math.max(
            walk * Math.abs(Math.cos(stride)) ** 13,
            wallKick ** 4,
            listener.state.wallStepHit ** 2,
            landing ** 3,
          );
          const fabric = airwalk * Math.abs(Math.cos(stepAngle)) ** 3;
          mix(gust.pan, lean * 0.254);
          mix(bass.pitch, 72 + 51 * wind);
          mix(bass.gain, 0.32 * wind + 0.32 * pressure + 0.04 * Math.sin(clock * 16.8) * fall);
          mix(air.pitch, 253 + 460 * wind);
          mix(air.gain, near * (0.912 * wind + 0.16 * fabric));
          mix(hiss.pitch, 1084 + 1412 * fall);
          mix(hiss.gain, near * (wind * wind * 0.105 + 0.069 * fabric));
          mix(step.pitch, 226 + 175 * stepHit);
          mix(step.gain, 0.48 * near * stepHit, 0.025);
          mix(drum.frequency, 42 + pressure * 43, 0.04);
          mix(thump, near * (0.083 * pressure + 0.035 * stepHit), 0.043);
          mix(weave.pitch, 206 + 478 * pressure);
          mix(weave.gain, near * Math.sqrt(pressure) * (0.14 + 0.65 * fall), 0.046);
        },
        dispose() {
          if (disposed) return;
          disposed = true;
          athlete.stop();
          mix(master.gain, 0, 0.01);
          drum.addEventListener('ended', () => master.disconnect(), { once: true });
          for (const source of sources) source.stop(ctx.currentTime + 0.08);
        },
      };
    },
  };
}
