import type { VehicleSound } from '@/plugins/sdk';
import { arrivalTime, lockTime, type ElevatorRide } from './elevator-ride';

export function elevatorAudio(ride: ElevatorRide, active: () => boolean): VehicleSound {
  return {
    kind: 'plugin',
    distanceM: 0,
    get sheltered() {
      return active();
    },
    connect({ ctx, output, pinkBuffer }) {
      const mix = ctx.createGain();
      mix.gain.value = 0;
      mix.connect(output);
      function voice(input: AudioNode) {
        const level = ctx.createGain();
        level.gain.value = 0;
        input.connect(level).connect(mix);
        return level.gain;
      }
      const air = ctx.createBufferSource(),
        filter = ctx.createBiquadFilter();
      air.buffer = pinkBuffer;
      air.loop = true;
      filter.type = 'bandpass';
      filter.frequency.value = 238;
      filter.Q.value = 1.12;
      air.connect(filter);
      const motor = ctx.createOscillator(),
        bell = ctx.createOscillator();
      motor.type = 'triangle';
      const fan = voice(filter),
        power = voice(motor),
        chime = voice(bell);
      for (const source of [motor, air, bell]) source.start();
      function ring(now: number, hz: number, decay: number) {
        bell.frequency.setValueAtTime(hz, now);
        chime.cancelScheduledValues(now);
        chime.setValueAtTime(0, now);
        chime.linearRampToValueAtTime(0.025, now + 0.012);
        chime.exponentialRampToValueAtTime(0.00001, now + decay);
      }
      let live = false,
        previous = -1,
        route = ride.selected ? ride.destination : -1;
      return {
        update(paused) {
          const audible = active() && !paused;
          const now = ctx.currentTime;
          if (audible !== live) {
            live = audible;
            mix.gain.setTargetAtTime(live ? 0.72 : 0, now, 0.045);
          }
          if (!live) return;
          const t = ride.tripTime;
          if (ride.selected && route !== ride.destination)
            ring(now, [523.25, 659.25, 783.99][ride.destination]!, 0.3);
          if (previous <= 0 && t > 0) ring(now, 523.25, 0.7);
          if (previous < arrivalTime && t >= arrivalTime) ring(now, 783.99, 0.86);
          if (previous < lockTime && t >= lockTime) ring(now, 659.25, 0.96);
          previous = t;
          route = ride.selected ? ride.destination : -1;
          const ratio = Math.min(1, ride.speed / 300);
          const sliding = 4 * ride.doors * (1 - ride.doors);
          motor.frequency.setTargetAtTime(53 + 63 * ratio, now, 0.16);
          power.setTargetAtTime(0.006 + 0.018 * ratio, now, 0.2);
          filter.frequency.setTargetAtTime(212 + 232 * ratio + 460 * sliding, now, 0.1);
          fan.setTargetAtTime(0.074 * (0.36 + ratio + 1.4 * sliding), now, 0.11);
        },
        dispose() {
          for (const source of [motor, air, bell]) {
            source.stop();
            source.disconnect();
          }
          mix.disconnect();
        },
      };
    },
  };
}
