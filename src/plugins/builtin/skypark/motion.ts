import {
  speedsFromMps,
  type FlightEnvelope,
  type IntegratedDriver,
  type IntegratedMotion,
  type IntegratedStep,
  type MotionPose,
} from '@/plugins/sdk';
import { parkAltitudeM } from '@/plugins/sdk/orbital/park-stops';
import type { ShipId } from './spec';

const rad = Math.PI / 180;
const response = { gentle: 0.72, standard: 1, quick: 1.32 };
const clamp = (x: number, low: number, high: number) => Math.min(high, Math.max(low, x));
const unit = (x: number) => clamp(x, -1, 1);
const wrap = (x: number) => Math.atan2(Math.sin(x), Math.cos(x));

const ships = {
  'sky-gate': {
    cruise: 1200 / 3.6,
    max: 1700 / 3.6,
    acceleration: 18,
    minimumM: 2000,
    maximumM: 14_000,
    climb: 32,
    descent: 36,
    bank: 5,
    pitch: 3,
    turn: 1.1,
    response: 1,
    radius: 6610,
    underside: (x: number, z: number) => 1130 + 3600 * x + 5400 * z,
    grid: 400,
  },
  corona: {
    cruise: 1500 / 3.6,
    max: 2000 / 3.6,
    acceleration: 24,
    minimumM: 1000,
    maximumM: 12_500,
    climb: 46,
    descent: 50,
    bank: 12,
    pitch: 7,
    turn: 2.35,
    response: 1.65,
    radius: 1680,
    underside: (x: number, z: number) => 65 + 1680 * Math.hypot(x, z),
    grid: 250,
  },
  nadir: {
    cruise: 900 / 3.6,
    max: 1350 / 3.6,
    acceleration: 14,
    minimumM: 1750,
    maximumM: 13_500,
    climb: 36,
    descent: 40,
    bank: 7,
    pitch: 4,
    turn: 1.8,
    response: 1.32,
    radius: 1520,
    underside: (x: number, z: number) => 1220 + 930 * Math.hypot(x, z),
    grid: 225,
  },
} as const;
type Handling = (typeof ships)[ShipId];

export function speedLimitsKmh(id: ShipId) {
  const { cruise, max } = ships[id];
  return { cruise: Math.round(cruise * 3.6), maximum: Math.round(max * 3.6) };
}

function clearance(ship: Handling, bank: number, pitch: number) {
  return ship.underside(Math.abs(Math.sin(bank)), Math.abs(Math.sin(pitch))) + 150;
}

export function shipMotion(id: ShipId): IntegratedMotion {
  const ship = ships[id];
  const minimumAglM = Math.ceil(clearance(ship, ship.bank * rad, ship.pitch * rad) / 50) * 50;
  const envelope: FlightEnvelope = {
    cruiseM: parkAltitudeM[id],
    minimumM: ship.minimumM,
    maximumM: ship.maximumM,
    manualCeilingM: ship.maximumM + 1500,
    stepM: 250,
    minimumAglM,
    terrainClearanceM: ship.minimumM,
    climbMps: ship.climb,
    descentMps: ship.descent,
    captureM: ship.descent * 4,
  };
  return {
    model: 'integrated',
    guidance: 'driver',
    enterAtCruise: true,
    ...speedsFromMps(0, ship.cruise, ship.max),
    instruments: { speed: 'km/h', altitude: 'm', verticalSpeed: 'm/s' },
    turbulence: 0,
    envelope,
    create: () => createDriver(ship, envelope),
  };
}

function terrainScanner(ship: Handling, minimumAglM: number) {
  let gridX = 0,
    gridZ = 0,
    remaining = 0;
  let speedLimit: number = ship.max;
  let braking: number = ship.acceleration;
  let under = 0,
    ahead = 0;
  const cell = ship.grid;
  return {
    reset() {
      gridX = gridZ = remaining = 0;
    },
    rebase(dx: number, dz: number) {
      gridX = (gridX - dx) % cell;
      gridZ = (gridZ - dz) % cell;
    },
    sample(input: IntegratedStep, pose: MotionPose, throttle: number) {
      remaining -= input.dt;
      if (remaining <= 0) {
        remaining = 0.35;
        const speed = Math.hypot(pose.vx, pose.vz);
        const scanSpeed = Math.max(speed, throttle * ship.max);
        const fx = speed > 0 ? pose.vx / speed : -Math.sin(pose.yawRad);
        const fz = speed > 0 ? pose.vz / speed : -Math.cos(pose.yawRad);
        const radius = ship.radius + cell * Math.SQRT1_2 + speed * 0.6;
        const stoppingDistance = (scanSpeed * scanSpeed) / (2 * ship.acceleration);
        const lookahead = Math.min(
          scanSpeed * 36,
          Math.max(5200, stoppingDistance + scanSpeed * 3),
        );
        const reach = radius + lookahead;
        const x0 = gridX + Math.ceil((pose.x - reach - gridX) / cell) * cell;
        const z0 = gridZ + Math.ceil((pose.z - reach - gridZ) / cell) * cell;
        under = ahead = 0;
        speedLimit = ship.max;
        braking = ship.acceleration;
        for (let x = x0; x <= pose.x + reach; x += cell) {
          const dx = x - pose.x;
          for (let z = z0; z <= pose.z + reach; z += cell) {
            const dz = z - pose.z;
            const distance = Math.sqrt(dx * dx + dz * dz);
            if (distance > reach) continue;
            let travel = 0;
            if (distance > radius) {
              const closing = (dx * fx + dz * fz) / distance;
              if (closing <= 0) continue;
              travel = (distance - radius) / closing;
              if (travel > lookahead) continue;
            }
            const terrain = input.sampleElevation(x, z);
            if (!Number.isFinite(terrain)) continue;
            if (travel === 0) under = Math.max(under, terrain);
            else {
              const seconds = travel / scanSpeed;
              const budget = Math.max(0, seconds - 8) * ship.climb * 0.7;
              ahead = Math.max(ahead, terrain - budget);
              const rise = terrain + minimumAglM - pose.y;
              if (rise > 0) {
                const climbTime = rise / (ship.climb * 0.85) + 5 + Math.max(0, -pose.vy) / 6;
                speedLimit = Math.min(speedLimit, travel / climbTime);
                if (speed * speed > 2 * braking * travel) {
                  const t = Math.min(climbTime, (2 * travel) / speed);
                  const required = (2 * (speed - travel / t)) / t;
                  braking = Math.max(braking, Math.min(ship.acceleration * 1.5, required * 1.05));
                }
              }
            }
          }
        }
      }
      const peak = Number.isFinite(input.groundM) ? Math.max(under, input.groundM) : under;
      const reserve = clamp(ahead - peak, 0, ship.climb);
      return {
        peak,
        forecast: Math.max(peak, ahead + reserve),
        speedLimit: ahead > peak ? speedLimit : ship.max,
        braking: ahead > peak ? braking : ship.acceleration,
      };
    },
  };
}

function attitudeAxis(limit: number) {
  let rate = 0,
    hold: number | null = null;
  return {
    reset() {
      rate = 0;
      hold = null;
    },
    move(angle: number, request: number | null, frequency: number, dt: number) {
      if (request === null) hold ??= angle + rate / (2 * frequency);
      else hold = request === 0 ? 0 : null;
      const goal = clamp(request ?? hold ?? 0, -limit, limit);
      const desired = clamp((goal - angle) * 0.5, -limit, limit) * frequency;
      const previous = rate;
      rate += (desired - rate) * -Math.expm1(-2 * frequency * dt);
      const next = angle + (previous + rate) * dt * 0.5;
      const bound = Math.max(limit, Math.abs(angle));
      if (Math.abs(next) > bound) rate = 0;
      return clamp(next, -bound, bound);
    },
  };
}

function advanceThrust(
  pose: MotionPose,
  speed: number,
  acceleration: number,
  dt: number,
  maximum: number,
) {
  const { vx, vz } = pose;
  const dx = -Math.sin(pose.yawRad) * speed - vx;
  const dz = -Math.cos(pose.yawRad) * speed - vz;
  const gain = Math.min(
    -Math.expm1(-1.15 * dt),
    (acceleration * dt) / Math.max(0.001, Math.hypot(dx, dz)),
  );
  pose.vx += dx * gain;
  pose.vz += dz * gain;
  const horizontalSq = pose.vx * pose.vx + pose.vz * pose.vz;
  const budget = Math.max(0, maximum * maximum - pose.vy * pose.vy);
  if (horizontalSq > budget) {
    const trim = Math.sqrt(budget / horizontalSq);
    pose.vx *= trim;
    pose.vz *= trim;
  }
  if (speed === 0 && Math.hypot(pose.vx, pose.vz) < 0.05) pose.vx = pose.vz = 0;
  pose.x += (vx + pose.vx) * dt * 0.5;
  pose.z += (vz + pose.vz) * dt * 0.5;
}

function advanceLift(pose: MotionPose, target: number, rapid: boolean, dt: number) {
  const vy = pose.vy;
  const authority = rapid ? 1.5 : 1;
  const change = (target - vy) * -Math.expm1(-1.4 * authority * dt);
  pose.vy += clamp(change, -6 * authority * dt, 9 * authority * dt);
  pose.y += (vy + pose.vy) * dt * 0.5;
}

function createDriver(ship: Handling, envelope: FlightEnvelope): IntegratedDriver {
  const scan = terrainScanner(ship, envelope.minimumAglM);
  const maxBank = ship.bank * rad,
    maxPitch = ship.pitch * rad;
  const roll = attitudeAxis(maxBank),
    pitch = attitudeAxis(maxPitch);
  let heading: number | null = null;
  let throttle = ship.cruise / ship.max;
  let aileron = 0,
    elevator = 0,
    rudder = 0,
    load = 1;

  function clearHull(pose: MotionPose, peak: number) {
    const below = Math.max(envelope.minimumAglM, clearance(ship, pose.bankRightRad, pose.pitchRad));
    if (pose.y < peak + below) {
      pose.y = peak + below;
      pose.vy = Math.max(0, pose.vy);
    }
  }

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
    get loadFactor() {
      return load;
    },
    reset() {
      roll.reset();
      pitch.reset();
      scan.reset();
      heading = null;
      throttle = ship.cruise / ship.max;
      aileron = elevator = rudder = 0;
      load = 1;
    },
    rebase: scan.rebase,
    advance(input, pose) {
      const { dt, level, autoLevel, airspaceIntent, throttleAxis } = input;
      if (dt <= 0) return;
      const { peak, forecast, speedLimit, braking } = scan.sample(input, pose, throttle);
      clearHull(pose, peak);
      const floor = forecast + envelope.minimumAglM;
      const ceiling = Math.max(envelope.manualCeilingM, floor);
      const altitude = clamp(airspaceIntent?.altitudeM ?? input.targetAltitudeM, floor, ceiling);
      const capture = ship.descent / envelope.captureM;
      const frequency = ship.response * response[input.turnResponse];
      const rollAxis = level ? 0 : input.rollAxis;
      const pitchAxis = level ? 0 : input.pitchAxis;
      const manualBank = rollAxis || autoLevel || level ? maxBank * rollAxis : null;
      const manualLift = pitchAxis || autoLevel || level ? pitchAxis : null;
      const rapid = input.rapidPitch === true && pitchAxis !== 0;
      const guided = input.altitudeHold && !level;
      const steering = input.autopilot && !level;
      const pedal = level || steering ? 0 : input.rudderAxis;
      if (!steering) heading = null;
      else if (airspaceIntent) heading = -airspaceIntent.headingDeg * rad;
      else heading ??= pose.yawRad;
      const count = Math.ceil(dt * 120);
      const h = dt / count;
      const previousVy = pose.vy;
      for (let i = 0; i < count; i++) {
        let bankGoal = manualBank;
        if (heading !== null) {
          const error = wrap(pose.yawRad - heading);
          const courseBank = maxBank * unit((error * 0.24) / (ship.turn * rad));
          bankGoal = airspaceIntent ? courseBank : (input.targetBankRad ?? courseBank);
        }
        pose.bankRightRad = roll.move(pose.bankRightRad, bankGoal, frequency, h);
        rudder += (pedal - rudder) * -Math.expm1(-2 * frequency * h);
        const turn = unit(pose.bankRightRad / maxBank + rudder * 0.78);
        pose.yawRad = wrap(pose.yawRad - turn * ship.turn * rad * h);

        throttle = clamp(
          airspaceIntent ? airspaceIntent.speedMps / ship.max : throttle + throttleAxis * h * 0.25,
          0,
          1,
        );
        const demand = guided ? unit((altitude - pose.y) / envelope.captureM) : manualLift;
        const tilt = demand === null ? null : demand * maxPitch * (guided ? 0.62 : 1);
        pose.pitchRad = pitch.move(pose.pitchRad, tilt, frequency * (rapid ? 1.6 : 1), h);
        const lift = demand ?? unit(pose.pitchRad / maxPitch);
        const requested = lift * (lift >= 0 ? ship.climb : ship.descent);
        const target = clamp(
          clamp(requested, (floor - pose.y) * capture, (ceiling - pose.y) * capture),
          -ship.descent,
          ship.climb,
        );
        advanceLift(pose, target, rapid, h);
        advanceThrust(pose, Math.min(speedLimit, throttle * ship.max), braking, h, ship.max);
        aileron +=
          (unit((bankGoal ?? pose.bankRightRad) / maxBank) - aileron) * -Math.expm1(-4 * h);
        elevator += (lift - elevator) * -Math.expm1(-4 * h);
      }
      clearHull(pose, peak);
      load = Math.hypot(
        1 + clamp((pose.vy - previousVy) / dt, -9, 14) / 9.80665,
        Math.tan(pose.bankRightRad),
      );
    },
  };
}
