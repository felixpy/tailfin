import { effortVoice } from '@/plugins/sdk/effort';
import { swingReactions } from './reactions';
import type { VehicleSound } from '@/plugins/sdk';
import type { SwingMotion } from './swing-motion';

export function swingSound(
  ride: SwingMotion,
  active: () => boolean,
  distance: () => number,
): VehicleSound {
  return {
    kind: 'plugin',
    get distanceM() {
      return distance();
    },
    connect(audioBus) {
      const { ctx, output, brownBuffer, pinkBuffer, whiteBuffer } = audioBus;
      const master = ctx.createGain();
      master.gain.value = 0;
      master.connect(output);
      const voice = effortVoice(audioBus, master),
        reaction = swingReactions();
      const flow = ctx.createStereoPanner();
      flow.connect(master);
      const sources: AudioScheduledSourceNode[] = [];
      function channel(node: AudioNode, bus: AudioNode) {
        const level = ctx.createGain();
        level.gain.value = 0;
        node.connect(level).connect(bus);
        return level.gain;
      }
      function noise(buffer: AudioBuffer, hz: number, q: number, bus: AudioNode = master) {
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.loop = true;
        const band = ctx.createBiquadFilter();
        band.type = 'bandpass';
        band.frequency.value = hz;
        band.Q.value = q;
        src.connect(band);
        const gain = channel(band, bus);
        sources.push(src);
        src.start(0, (sources.length * 0.821) % buffer.duration);
        return { freq: band.frequency, gain };
      }
      function rotor(hz: number) {
        const osc = ctx.createOscillator();
        osc.frequency.value = hz;
        const gain = channel(osc, master);
        sources.push(osc);
        osc.start();
        return { freq: osc.frequency, gain };
      }
      const drive = rotor(51);
      const mesh = rotor(311);
      const fan = rotor(184);
      const duct = noise(pinkBuffer, 395, 1.6, flow);
      const shroud = noise(brownBuffer, 98, 1.2);
      const wind = noise(pinkBuffer, 670, 0.81, flow);
      const slip = noise(whiteBuffer, 1380, 0.72, flow);
      const slide = noise(pinkBuffer, 558, 3.4);
      const knock = noise(brownBuffer, 146, 0.87);
      const latch = noise(whiteBuffer, 1900, 1.8);
      function impact(weight: number, frequency: number, now: number) {
        latch.freq.setValueAtTime(frequency, now);
        for (const part of [knock, latch]) {
          const param = part.gain;
          param.cancelScheduledValues(now);
          param.setValueAtTime(0, now);
          param.linearRampToValueAtTime(weight * (part === knock ? 1.45 : 0.55), now + 0.004);
          param.exponentialRampToValueAtTime(0.00001, now + (part === knock ? 0.41 : 0.14));
        }
      }
      const state = ride.state;
      const targets = new Map<AudioParam, number>();
      let lock = state.lock,
        bridge = state.bridge,
        catchPin = state.latch;
      let live = false,
        disposed = false,
        last = -1;
      function send(param: AudioParam, v: number, tau = 0.063) {
        if (targets.get(param) === v) return;
        targets.set(param, v);
        param.setTargetAtTime(v, ctx.currentTime, tau);
      }
      return {
        update(paused) {
          if (disposed) return;
          const now = ctx.currentTime;
          const running = active() && !paused;
          const close = distance() < 2;
          const speed = Math.min(1, ride.speed / 114);
          const presence = (close ? 1 : 0.73) * (1 + 0.36 * speed * speed);
          const cue = reaction(ride);
          voice.update(running && !ride.parked(), presence, live ? cue : undefined);
          if (running && live) {
            if (lock < 1 && state.lock === 1) impact(0.94, 2410, now);
            else if (lock === 1 && state.lock < 1) impact(0.56, 3120, now);
            else if (bridge !== state.bridge && (state.bridge === 1 || state.bridge === 0))
              impact(0.7, 1090, now);
            else if (catchPin !== state.latch && (state.latch === 1 || state.latch === 0))
              impact(0.44, 890, now);
          }
          lock = state.lock;
          bridge = state.bridge;
          catchPin = state.latch;
          if (!running) {
            if (live) send(master.gain, 0, 0.014);
            live = false;
            return;
          }
          if (live && now - last < 0.022) return;
          live = true;
          last = now;
          const travel = Math.max(
            4 * lock * (1 - lock),
            4 * bridge * (1 - bridge),
            4 * catchPin * (1 - catchPin),
          );
          const thrust = Math.sqrt(Math.min(1, Math.abs(state.thrust) / 12));
          const braking = state.thrust * state.omega < 0;
          const load = Math.max(ride.load - 1, 0);
          const shaft = 43 + travel * 26;
          const proximity = 1 / Math.hypot(1, distance() / 16);
          send(master.gain, 0.85 * proximity, 0.061);
          send(flow.pan, 0.108 * Math.sin(state.time * 1.86) * speed);
          send(drive.freq, shaft, 0.12);
          send(drive.gain, 0.021 * travel);
          send(mesh.freq, shaft * 5.96, 0.113);
          send(mesh.gain, 0.011 * travel);
          send(fan.freq, 97 + 219 * thrust + 48 * speed);
          send(fan.gain, 0.021 * thrust, 0.12);
          send(duct.freq, 240 + (braking ? 635 : 455) * thrust);
          send(duct.gain, 0.38 * thrust, 0.13);
          send(shroud.freq, 84 + 45 * load + 28 * travel);
          send(shroud.gain, 0.029 + 0.19 * load + 0.31 * travel);
          send(wind.freq, 287 + (close ? 740 : 831) * speed);
          send(wind.gain, 0.074 + (0.81 - 0.16 * state.trim) * speed ** 1.5);
          send(slip.freq, 1260 + 1660 * speed);
          send(slip.gain, (close ? 0.096 : 0.118) * speed ** 2);
          send(slide.gain, 0.33 * travel);
        },
        dispose() {
          if (disposed) return;
          disposed = true;
          voice.stop();
          const now = ctx.currentTime;
          master.gain.setTargetAtTime(0, now, 0.009);
          sources[0]!.addEventListener('ended', () => master.disconnect(), { once: true });
          for (const src of sources) src.stop(now + 0.067);
        },
      };
    },
  };
}
