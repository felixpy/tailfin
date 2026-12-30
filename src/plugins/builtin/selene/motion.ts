import { speedsFromMps, type FlightEnvelope, type IntegratedMotion } from '@/plugins/sdk';

const rad = Math.PI / 180;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const unit = (x: number) => clamp(x, -1, 1);
const wrap = (x: number) => Math.atan2(Math.sin(x), Math.cos(x));
const response = { gentle: 0.72, standard: 1, quick: 1.35 };
const minSpeed = 7200;
const speedRange = 960;
const maxBank = 12 * rad;
const maxPitch = 7 * rad;
const maxTurn = 2.6 * rad;

const envelope: FlightEnvelope = {
  minimumM: 250_000,
  cruiseM: 380_000,
  maximumM: 650_000,
  manualCeilingM: 650_000,
  stepM: 10_000,
  minimumAglM: 200_000,
  terrainClearanceM: 200_000,
  climbMps: 240,
  descentMps: 240,
  captureM: 2400,
};

function attitude(limit: number) {
  let rate = 0;
  let levelling = false;
  return {
    reset() {
      rate = 0;
      levelling = false;
    },
    move(angle: number, target: number | null, frequency: number, dt: number) {
      if (target !== null) levelling = target === 0;
      const goal = levelling ? 0 : clamp(target ?? angle + rate / (2 * frequency), -limit, limit);
      const offset = angle - goal;
      const drift = (rate + frequency * offset) * dt;
      const decay = Math.exp(-frequency * dt);
      rate = (rate - frequency * drift) * decay;
      return clamp(goal + (offset + drift) * decay, -limit, limit);
    },
  };
}

export const orbitalMotion: IntegratedMotion = {
  model: 'integrated',
  environment: 'orbit',
  guidance: 'driver',
  ...speedsFromMps(minSpeed, 7680, minSpeed + speedRange),
  instruments: { speed: 'km/s', altitude: 'km', verticalSpeed: 'm/s' },
  envelope,
  turbulence: 0,
  create() {
    const roll = attitude(maxBank);
    const pitch = attitude(maxPitch);
    let throttle = 0.5;
    let turnRate = 0;
    let heading: number | null = null;
    let aileron = 0;
    let elevator = 0;
    let rudder = 0;
    return {
      get throttle() {
        return throttle;
      },
      get aileron() {
        return aileron;
      },
      get elevator() {
        return elevator;
      },
      get rudder() {
        return rudder;
      },
      loadFactor: 0,
      reset() {
        roll.reset();
        pitch.reset();
        throttle = 0.5;
        heading = null;
        turnRate = aileron = elevator = rudder = 0;
      },
      advance(input, pose) {
        const { dt, level, autoLevel, airspaceIntent: intent } = input;
        if (dt <= 0) return;
        if (!input.autopilot || level) heading = null;
        else if (intent) heading = -intent.headingDeg * rad;
        else heading ??= pose.yawRad;

        const guided = input.altitudeHold && !level;
        const altitude = clamp(
          intent?.altitudeM ?? input.targetAltitudeM,
          envelope.minimumM,
          envelope.maximumM,
        );
        const responseRate = 1.45 * response[input.turnResponse];
        const rapid = input.rapidPitch && input.pitchAxis && !level;
        const count = Math.ceil(dt * 120);
        const h = dt / count;
        const steering = -Math.expm1(-responseRate * h);
        const drift = -Math.expm1(-0.32 * h);
        const liftRate = -Math.expm1(-0.8 * h);
        const speedRate = -Math.expm1(-0.65 * h);
        const capture = envelope.climbMps / envelope.captureM;
        const rollAxis = level ? 0 : input.rollAxis;
        const pitchAxis = level ? 0 : input.pitchAxis;
        const pedal = level || heading !== null ? 0 : input.rudderAxis;
        const limit = (rapid ? 42 : 26) * h;
        for (let i = 0; i < count; i++) {
          const { vx, vy, vz, yawRad, bankRightRad, pitchRad } = pose;
          const speed = Math.hypot(vx, vy, vz);
          const course = vx || vz ? Math.atan2(-vx, -vz) : yawRad;
          const turn = heading === null ? null : unit(wrap(yawRad - heading) / (8 * rad));
          const bank = turn ?? (rollAxis || autoLevel || level ? rollAxis : null);
          pose.bankRightRad = roll.move(
            bankRightRad,
            bank === null ? null : bank * maxBank,
            responseRate,
            h,
          );
          const meanBank = (bankRightRad + pose.bankRightRad) / 2;
          const command = turn ?? unit((0.6 * meanBank) / maxBank + 0.85 * pedal);
          const lastTurn = turnRate;
          turnRate += (command * maxTurn - turnRate) * steering;
          const yawChange = -((lastTurn + turnRate) * h) / 2;
          pose.yawRad = wrap(yawRad + yawChange);
          rudder += (pedal - rudder) * steering;
          aileron += ((bank ?? 0) - aileron) * steering;

          const lift = guided
            ? unit((altitude - pose.y) / envelope.captureM)
            : pitchAxis || autoLevel || level
              ? pitchAxis
              : null;
          const tilt = guided ? Math.atan2(envelope.climbMps, speed) : maxPitch;
          pose.pitchRad = pitch.move(
            pitchRad,
            lift === null ? null : lift * tilt,
            responseRate * (rapid ? 1.65 : 1),
            h,
          );
          elevator += ((lift ?? 0) - elevator) * steering;
          const meanPitch = (pitchRad + pose.pitchRad) / 2;
          const demand = guided
            ? (altitude - pose.y - (vy * h) / 2) * capture
            : (meanPitch / maxPitch) * envelope.climbMps;
          const desiredVy = clamp(
            clamp(
              demand,
              (envelope.minimumM - pose.y) * capture,
              (envelope.maximumM - pose.y) * capture,
            ),
            -envelope.descentMps,
            envelope.climbMps,
          );
          pose.vy += clamp((desiredVy - vy) * liftRate, -limit, limit);
          pose.y = clamp(pose.y + ((vy + pose.vy) * h) / 2, envelope.minimumM, envelope.maximumM);
          if (pose.y === envelope.minimumM) pose.vy = Math.max(0, pose.vy);
          if (pose.y === envelope.maximumM) pose.vy = Math.min(0, pose.vy);

          const lastThrottle = throttle;
          throttle = clamp(
            intent
              ? (intent.speedMps - minSpeed) / speedRange
              : throttle + input.throttleAxis * h * 0.2,
            0,
            1,
          );
          const target = intent
            ? minSpeed + throttle * speedRange
            : minSpeed + ((lastThrottle + throttle) * speedRange) / 2;
          const nextSpeed = speed + clamp((target - speed) * speedRate, -20 * h, 20 * h);
          const horizontal = Math.sqrt(Math.max(0, nextSpeed ** 2 - pose.vy ** 2));
          const track = course + wrap(yawRad + yawChange / 2 - course) * drift;
          pose.vx = -Math.sin(track) * horizontal;
          pose.vz = -Math.cos(track) * horizontal;
          pose.x += ((vx + pose.vx) * h) / 2;
          pose.z += ((vz + pose.vz) * h) / 2;
        }
      },
    };
  },
};
