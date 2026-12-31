import type { VehicleSound } from '@/plugins/sdk';

interface Listener {
  readonly inside: boolean;
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
}

export function cabinAudio(listener: Listener): VehicleSound {
  return {
    kind: 'plugin',
    distanceM: 0,
    get sheltered() {
      return listener.inside;
    },
    connect({ ctx, output, pinkBuffer, brownBuffer }) {
      const volume = ctx.createGain();
      volume.gain.value = 0;
      volume.connect(output);
      const sources: AudioScheduledSourceNode[] = [];
      function voice(
        buffer: AudioBuffer,
        center: number,
        q: number,
        gain: number,
        route: AudioNode,
      ) {
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = center;
        filter.Q.value = q;
        const level = ctx.createGain();
        level.gain.value = gain;
        source.connect(filter).connect(level).connect(route);
        source.start(0, ((sources.length + 1) * 0.391) % buffer.duration);
        sources.push(source);
        return level.gain;
      }
      const vent = ctx.createStereoPanner();
      vent.connect(volume);
      const air = voice(pinkBuffer, 395, 0.86, 0, vent);
      voice(brownBuffer, 96, 3.4, 0.112, volume);
      const motor = voice(pinkBuffer, 192, 14, 0, vent);
      let audible = false;
      return {
        update(paused) {
          const now = ctx.currentTime;
          const active = listener.inside && !paused;
          if (active !== audible) {
            volume.gain.setTargetAtTime(active ? 0.8 : 0, now, active ? 0.125 : 0.025);
            audible = active;
          }
          if (!active) return;
          const dx = 2.156 - listener.x,
            dz = 3.1 - listener.z;
          const distance = Math.hypot(dx, dz, 1);
          vent.pan.setTargetAtTime(
            (dx * Math.cos(listener.yaw) - dz * Math.sin(listener.yaw)) / distance,
            now,
            0.07,
          );
          air.setTargetAtTime(0.21 / distance, now, 0.13);
          motor.setTargetAtTime(0.15 / distance, now, 0.12);
        },
        dispose() {
          for (const source of sources) {
            source.stop();
            source.disconnect();
          }
          volume.disconnect();
        },
      };
    },
  };
}
