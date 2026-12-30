import { effortVoice } from '@/plugins/sdk/effort';
import { jumpReactions } from './reactions';
import type { VehiclePose, VehicleSound } from '@/plugins/sdk';
import type { JumpPose, ShipId } from './spec';

const turbines = {
  'sky-gate': {
    coreHz: 39,
    harmonics: [0, 1, 0.64, 0.28, 0.14, 0.075, 0.08],
    slip: 0.0034,
    inletHz: 507,
    ductHz: 168,
  },
  corona: {
    coreHz: 57,
    harmonics: [0, 1, 0.22, 0.42, 0.07, 0.16],
    slip: 0.0015,
    inletHz: 1197,
    ductHz: 273,
  },
  nadir: {
    coreHz: 31,
    harmonics: [0, 0.78, 0.66, 0.21, 0.4, 0.18, 0.1, 0.09],
    slip: 0.006,
    inletHz: 279,
    ductHz: 127,
  },
};

function pulse(age: number, width: number) {
  return age < 0 ? 0 : (1 - Math.exp(-age * 230)) * Math.exp(-age / width);
}

export function createSound(id: ShipId) {
  const drive = turbines[id];
  let pose: VehiclePose | undefined;
  let jump: JumpPose | undefined;
  let airspeed = 0;
  let distance = 0;
  const sound: VehicleSound = {
    kind: 'plugin',
    get distanceM() {
      return distance;
    },
    connect(audioBus) {
      const { ctx, output, brownBuffer, pinkBuffer, whiteBuffer } = audioBus;
      const master = ctx.createGain();
      master.gain.value = 0;
      master.connect(output);
      const voice = effortVoice(audioBus, master),
        reaction = jumpReactions();
      const sources: AudioScheduledSourceNode[] = [];
      const hull = ctx.createBiquadFilter();
      hull.type = 'lowpass';
      hull.Q.value = 0.2;
      const engines = ctx.createGain();
      engines.gain.value = 0;
      engines.connect(hull).connect(master);

      function noise(buffer: AudioBuffer, hz: number, q: number, bus: AudioNode) {
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = hz;
        filter.Q.value = q;
        const level = ctx.createGain();
        level.gain.value = 0;
        source.connect(filter).connect(level).connect(bus);
        source.start(0, (0.67 + sources.length * 1.37) % buffer.duration);
        sources.push(source);
        return { gain: level.gain, pitch: filter.frequency };
      }

      const wave = ctx.createPeriodicWave(
        new Float32Array(drive.harmonics.length),
        new Float32Array(drive.harmonics),
      );
      const banks = [-1, 1].map((side) => {
        const fan = ctx.createOscillator();
        fan.setPeriodicWave(wave);
        fan.frequency.value = drive.coreHz;
        const level = ctx.createGain();
        level.gain.value = 0.052;
        const image = ctx.createStereoPanner();
        fan.connect(level).connect(image).connect(engines);
        fan.start();
        sources.push(fan);
        return { side, pitch: fan.frequency, pan: image.pan };
      });
      const exhaust = noise(brownBuffer, drive.coreHz * 2.1, 0.79, engines);
      const intake = noise(pinkBuffer, drive.inletHz, 7.8, engines);
      const thrust = noise(pinkBuffer, drive.coreHz * 6, 0.84, engines);
      const vent = noise(pinkBuffer, drive.ductHz, 2.1, master);

      function jumpLayers() {
        const wind = ctx.createStereoPanner();
        wind.connect(master);
        return {
          wind,
          buffet: noise(brownBuffer, 110, 0.8, wind),
          rush: noise(pinkBuffer, 500, 0.69, wind),
          hiss: noise(whiteBuffer, 1840, 0.86, wind),
          nylon: noise(pinkBuffer, 1320, 1.2, master),
        };
      }

      let layers: ReturnType<typeof jumpLayers> | undefined;
      const targets = new Map<AudioParam, number>();
      let now = ctx.currentTime;
      let last = -1;
      let playing = false;
      let disposed = false;
      function send(param: AudioParam, target: number, tau = 0.125) {
        if (targets.get(param) === target) return;
        targets.set(param, target);
        param.setTargetAtTime(target, now, tau);
      }

      function carrier(frame: VehiclePose) {
        const cabin = !jump && frame.cameraMode === 'cockpit';
        const close = jump !== undefined || frame.cameraMode === 'wing';
        const power = Math.min(1, frame.throttle + Math.max(0, frame.verticalSpeedMps) / 155);
        const spool = 0.78 + 0.36 * power;
        const rate = drive.coreHz * spool;
        const near = 1 / Math.hypot(1, distance / 235);
        const level = cabin ? 0.38 : close ? 1 : frame.cameraMode === 'valley' ? 0.54 : 0.76;
        send(engines.gain, level * near * (0.56 + 0.44 * power), 0.17);
        send(hull.frequency, cabin ? 355 : 250 + near * (close ? 3900 : 1550));
        for (const bank of banks) {
          const drift = 0.048 * Math.sin(frame.elapsed * 0.67 + bank.side);
          send(bank.pitch, rate * (1 + bank.side * drive.slip) + drift, 0.78);
          send(bank.pan, bank.side * (cabin ? 0.16 : close ? 0.58 : 0.38));
        }
        send(exhaust.pitch, rate * 2.1, 0.55);
        send(exhaust.gain, 0.58 + 0.18 * power);
        send(intake.pitch, drive.inletHz * spool, 0.78);
        send(intake.gain, 0.62 + 0.48 * power);
        send(thrust.pitch, rate * (5.2 + 3.1 * power), 0.55);
        send(thrust.gain, 0.41 + 0.34 * power);
        send(vent.gain, cabin ? 0.46 : 0);
      }

      function descent(diver: JumpPose | undefined, elapsed: number) {
        if (!diver && !layers) return;
        const { wind, buffet, rush, hiss, nylon } = (layers ??= jumpLayers());
        if (!diver) {
          send(wind.pan, 0);
          send(buffet.gain, 0, 0.07);
          send(rush.gain, 0, 0.07);
          send(hiss.gain, 0, 0.07);
          send(nylon.gain, 0, 0.028);
          return;
        }
        const { phase, turn, brake, wingsuit, deployment } = diver;
        const deck = phase === 'deck';
        const time = deck ? elapsed : diver.time;
        const flow = 1.28 * Math.tanh(airspeed / 60) * (deck ? 0.64 : 1);
        const suit = wingsuit && phase === 'flight';
        const flutter = Math.sin(time * 9.7) * Math.sin(time * 14.4);
        const opening = phase === 'opening' ? deployment : -1;
        const stretch = pulse(opening - 0.31, 0.042);
        const fill = pulse(opening - 0.48, 0.145);
        const load = pulse(opening - 0.82, 0.087);
        const fabric = phase === 'canopy' ? 0.065 + 0.16 * brake + 0.07 * Math.abs(turn) : 0;
        send(wind.pan, turn * 0.19);
        send(buffet.pitch, 81 + 41 * flow - 37 * load, 0.051);
        send(buffet.gain, flow * (0.53 + 0.079 * flutter) + 0.65 * fill + 1.32 * load, 0.026);
        send(rush.pitch, 205 + (suit ? 652 : 476) * flow);
        send(rush.gain, (deck ? 0.74 : 0.96) * flow);
        send(hiss.pitch, 890 + (suit ? 1770 : 1270) * flow);
        send(hiss.gain, 0.16 * flow ** 1.5 + 0.23 * stretch, 0.028);
        send(nylon.pitch, 813 + 1450 * stretch + 586 * fill, 0.043);
        send(
          nylon.gain,
          (fabric + 0.83 * stretch + 0.63 * fill + 0.49 * load) * (1 + 0.24 * flutter),
          0.019,
        );
      }

      return {
        update(paused) {
          if (disposed) return;
          now = ctx.currentTime;
          const complete = jump?.phase === 'complete';
          const cue = reaction(jump);
          voice.update(
            !!pose && !!jump && !paused && !complete,
            1 / Math.hypot(1, distance / 8),
            playing ? cue : undefined,
          );
          if (!pose || paused || complete) {
            if (playing) send(master.gain, 0, complete ? 0.28 : 0.014);
            playing = false;
            return;
          }
          if (playing && now - last < 0.025) return;
          if (!playing) send(master.gain, 1, 0.054);
          playing = true;
          last = now;
          carrier(pose);
          descent(jump, pose.elapsed);
        },
        dispose() {
          if (disposed) return;
          disposed = true;
          voice.stop();
          now = ctx.currentTime;
          send(master.gain, 0, 0.01);
          sources[0]!.addEventListener('ended', () => master.disconnect(), { once: true });
          for (const source of sources) source.stop(now + 0.08);
        },
      };
    },
  };
  return {
    sound,
    update(frame: VehiclePose, diver: JumpPose | undefined, speedMps: number, distanceM: number) {
      pose = frame;
      jump = diver;
      airspeed = diver?.phase === 'deck' ? frame.speedMps : speedMps;
      distance = diver ? Math.max(0, distanceM) : 0;
    },
  };
}
