import { trapeze } from './trapeze';
import { MathUtils } from 'three/webgpu';

const { clamp, smoothstep } = MathUtils;
const { sin, cos, abs, PI } = Math;
export const radius = 460;
export const bankAngle = (86 * PI) / 180;
export const bankX = radius * sin(bankAngle);
export const attachment = 4.57;
export const pivotY = attachment + radius * cos(bankAngle);
export const plunge = radius - pivotY + attachment;
export const seatYaw = -PI / 2;
const gravity = 9.80665;
const stepSeconds = 1 / 180;
const friction = 0.0007;
export const boardingSeconds = 0.78;
const withdrawAfter = 0.72;
const withdrawalSeconds = 0.5;
const pinSeconds = 0.235;
const joulesPerKgMetre = 5.65;
const brakeTravel = 0.76;
const launchRamp = 0.018;
const brakeRamp = 0.11;

const seatedKg = 110;
const movingKg = seatedKg + 100;
export const cableWidth = 0.032;
const hardwareCdA = 0.106 + (cableWidth * radius * 0.05) / 4;
const fanLimitN = 6_200;
const airCompensation = 0.972;
const tropopauseDensity = 1.225 * (216.65 / 288.15) ** 4.25588;

function airDensity(altitude: number) {
  const h = clamp(altitude, 0, 20_000);
  if (h <= 11_000) return 1.225 * (1 - (h * 0.0065) / 288.15) ** 4.25588;
  return tropopauseDensity * Math.exp((-gravity * (h - 11_000)) / (287.05 * 216.65));
}

function driveAcceleration(angle: number, height: number, pass: number) {
  const braking = (pass % 2 === 0 ? angle : -angle) > 0;
  const span = braking ? brakeTravel : 1;
  const edge = braking ? brakeRamp : launchRamp;
  const u = 1 - (radius * (1 - cos(angle))) / (span * height);
  if (u <= 0) return 0;
  const k = 0.72;
  const area = 1 - k / 3 - edge / 2 + (k * edge ** 3) / 15;
  return (
    (-sin(angle) * joulesPerKgMetre * (1 - k * u * u) * smoothstep(u, 0, edge)) / (span * area)
  );
}
const ramp = (t: number) => smoothstep(t, 0, 1);
function crossing(time: number) {
  const u = clamp(time, 0, 1),
    edge = 0.14;
  if (u < edge) return (u * u) / (2 * edge * (1 - edge));
  if (u > 1 - edge) return 1 - (1 - u) ** 2 / (2 * edge * (1 - edge));
  return (u - edge * 0.5) / (1 - edge);
}
const ease = (t: number) => {
  const u = clamp(t, 0, 1);
  return u * u * u * (10 + u * (6 * u - 15));
};

export type SwingPhase = 'ready' | 'locking' | 'swing' | 'complete';

function initial() {
  return {
    phase: 'ready' as SwingPhase,
    angle: -bankAngle,
    omega: 0,
    time: 0,
    pass: 0,
    distance: 0,
    peak: 0,
    maxDrop: 0,
    bridge: 1,
    latch: 1,
    lock: 0,
    sit: 0,
    walk: 0,
    trim: 0,
    strokeHeight: plunge,
    boost: 0,
    thrust: 0,
    airDrag: 0,
    compensation: 0,
    driveWork: 0,
    brakeWork: 0,
    airLoss: 0,
    hingeLoss: 0,
    compensationWork: 0,
    lean: 0,
    leanRate: 0,
    freeTime: 0,
  };
}

function dropAt(angle: number) {
  return radius * (cos(angle) - cos(bankAngle));
}

export function createSwingMotion(altitudeAt = (_x: number, y: number) => 12_000 + y) {
  const state = initial(),
    committed = initial();
  let pending = 0,
    approach = 0;
  let pulse = -10;
  const bar = trapeze(predict, () => {
    pulse = state.freeTime;
  });
  function boost(angle: number, time: number) {
    const t = clamp((time - pulse) / 1.45, 0, 1);
    const assist = (state.pass % 2 ? -1 : 1) * 1.63 * sin(PI * t) ** 2;
    return driveAcceleration(angle, state.strokeHeight, state.pass) + assist;
  }
  const parked = () => state.phase === 'ready' || state.phase === 'complete';
  function reset() {
    Object.assign(state, initial());
    pending = approach = 0;
    bar.reset();
    pulse = -10;
  }
  function trigger(walkTime = boardingSeconds) {
    if (parked()) {
      reset();
      approach = clamp(walkTime, 0.31, 3.2);
      state.phase = 'locking';
    } else {
      const { time, pass, distance, peak, maxDrop } = state;
      reset();
      if (distance > 0)
        Object.assign(state, { phase: 'complete', time, pass, distance, peak, maxDrop });
    }
    return true;
  }

  function secure() {
    const t = state.time - approach;
    state.walk = crossing(state.time / approach);
    state.sit = ease(t / 0.56);
    state.lock = ramp((t - 0.31) / 0.39);
    const remaining = withdrawAfter + withdrawalSeconds - t;
    state.bridge = clamp(remaining / withdrawalSeconds, 0, 1);
    state.latch = ramp(remaining / pinSeconds);
    if (remaining > 1e-10) return 0;
    state.bridge = state.latch = 0;
    state.phase = 'swing';
    return Math.max(0, -remaining);
  }

  function swingSeat(dt: number, seatedDrag: number) {
    const { angle, omega, lean, leanRate, thrust, airDrag } = state;
    const normal = gravity * cos(angle) + radius * omega * omega;
    const v = radius * omega;
    const tangential = friction * v + airDrag - thrust - seatedDrag;
    const effectiveLength = attachment - 0.74;
    const torque = normal * sin(angle - lean) + tangential * cos(angle - lean);
    const stop = Math.max(0, abs(lean) - 1.17);
    const rate = Math.sqrt(Math.hypot(normal, tangential) / effectiveLength);
    const damping = 2.49 * (rate + 2.8 * stop) + 1.25 * abs(leanRate);
    const acceleration =
      torque / effectiveLength - damping * leanRate - 155 * stop * stop * Math.sign(lean);
    state.lean += dt * (leanRate + 0.5 * acceleration * dt);
    state.leanRate += acceleration * dt;
  }

  function advance(dt: number, input: number) {
    state.time += dt;
    if (state.phase === 'locking') {
      dt = secure();
      if (dt <= 0) return;
    }
    const { angle, omega } = state;
    state.freeTime += dt;
    state.trim += (input - state.trim) * -Math.expm1(-1.9 * dt);
    const half = 0.5 * dt;
    const startSpeed = omega * radius;
    const v = startSpeed + half * (state.boost - gravity * sin(angle));
    const middle = angle + (half * v) / radius;
    const command = boost(middle, state.freeTime - half);
    const altitude = altitudeAt(radius * sin(middle), attachment - dropAt(middle));
    const density = airDensity(altitude);
    const bodyCdA = 0.425 - 0.136 * state.trim;
    const area = bodyCdA + hardwareCdA;
    const limit = fanLimitN / movingKg;
    let speedMid = v;
    for (let i = 0; i < 2; i++) {
      state.airDrag = (0.5 * density * area * speedMid * abs(speedMid)) / movingKg;
      state.compensation = clamp(
        airCompensation * state.airDrag,
        -limit - command,
        limit - command,
      );
      speedMid = v - half * (friction * speedMid + state.airDrag - state.compensation);
    }
    const slowed = 2 * speedMid - v;
    const travel = dt * speedMid;
    state.angle += travel / radius;
    const next = boost(state.angle, state.freeTime);
    const speed = slowed + half * (next - gravity * sin(state.angle));
    state.omega = speed / radius;
    const work = dt * 0.25 * (state.boost * (startSpeed + v) + next * (slowed + speed));
    state.driveWork += Math.max(0, work);
    state.brakeWork += Math.max(0, -work);
    state.hingeLoss += friction * speedMid * travel;
    state.airLoss += state.airDrag * travel;
    state.compensationWork += state.compensation * travel;
    state.boost = next;
    state.thrust = command + state.compensation;
    if (omega * state.omega < 0) {
      state.pass++;
      state.strokeHeight = Math.max(0.01, radius * (1 - cos(state.angle)));
    }
    swingSeat(dt, state.airDrag * (bodyCdA / area) * (movingKg / seatedKg));
    state.distance += abs(state.angle - angle) * radius;
    state.peak = Math.max(state.peak, abs(state.omega) * radius);
    state.maxDrop =
      angle * state.angle <= 0 ? plunge : Math.max(state.maxDrop, dropAt(state.angle));
  }

  function predict(event: 'pass' | 'crest') {
    const snapshot = { ...state };
    const stride = 1 / 30;
    let result = 0;
    const direction = state.pass % 2 ? -1 : 1;
    for (let i = 0; i < 900; i++) {
      const before = event === 'pass' ? state.angle * direction : -state.omega * direction;
      advance(stride, state.trim);
      const after = event === 'pass' ? state.angle * direction : -state.omega * direction;
      if (before < 0 && after >= 0) {
        result = (i - before / (after - before)) * stride;
        break;
      }
    }
    Object.assign(state, snapshot);
    return result;
  }
  function step(dt: number, input = 0, right = 0) {
    if (!(dt > 0) || !Number.isFinite(dt) || parked()) return;
    if (pending > 0) Object.assign(state, committed);
    pending += Math.min(dt, 1);
    const trim = Number.isFinite(input) ? clamp(input, -1, 1) : 0;
    while (pending + 1e-10 >= stepSeconds) {
      advance(stepSeconds, trim);
      pending -= stepSeconds;
    }
    if (pending > 1e-10) {
      Object.assign(committed, state);
      advance(pending, trim);
    } else pending = 0;
    if (state.phase === 'swing' && !bar.lost) bar.advance(state.freeTime, state.pass, right);
  }
  return {
    state,
    bar,
    step,
    reset,
    trigger,
    parked,
    get angle() {
      return state.angle;
    },
    get lean() {
      return state.lean;
    },
    get x() {
      return radius * sin(state.angle);
    },
    get drop() {
      return dropAt(state.angle);
    },
    get speed() {
      return abs(state.omega) * radius;
    },
    get load() {
      return cos(state.angle) + (state.omega ** 2 * radius) / gravity;
    },
  };
}
export type SwingMotion = ReturnType<typeof createSwingMotion>;
