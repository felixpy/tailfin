import { MathUtils, type Euler, type Vector3 } from 'three/webgpu';
import type { Fall } from './bungee-motion';

const { lerp, smoothstep, clamp } = MathUtils;

const tread = [
  [-0.178, 0.032, 0],
  [-0.104, 0.055, 0],
  [0.033, 0.061, 0],
  [0.045, 0.058, 0.002],
  [0.083, 0.041, 0.012],
  [0.093, 0.012, 0.025],
] as const;

export function toeRise(sin: number, cos: number) {
  let lift = 0;
  for (let i = 2; i < tread.length; i++) {
    const [along, , rise] = tread[i]!;
    lift = Math.max(lift, along * sin - rise * cos);
  }
  return lift;
}

function soleRise(sin: number, cos: number) {
  return sin > 0 ? -tread[0][0] * sin : toeRise(-sin, cos);
}

export function netSupport(state: Fall, foot: Vector3, angle: Euler, heading: number) {
  const right = Math.cos(heading),
    forward = Math.sin(heading);
  const x = state.position.x + right * foot.x - forward * foot.y;
  const z = state.position.z - forward * foot.x - right * foot.y;
  const c = Math.cos(heading + angle.z),
    s = Math.sin(heading + angle.z);
  const sin = Math.sin(angle.x),
    cos = Math.cos(angle.x);
  let height = -Infinity;
  for (const [along, half, rise] of tread) {
    const distance = along * cos - rise * sin;
    const px = x - s * distance,
      pz = z - c * distance;
    const outer = Math.max(
      state.cloth.height(px + half * c, pz - half * s),
      state.cloth.height(px - half * c, pz + half * s),
    );
    height = Math.max(height, outer - along * sin - rise * cos);
  }
  return height - soleRise(sin, cos);
}

export function stridePose() {
  let cycle = 0,
    run = 0,
    length = 0,
    weight = 0,
    travel = 0,
    footfall = 0,
    cadence = 0,
    departure = 0,
    pace = 0,
    yaw = 0,
    departureYaw = 0,
    backwards = false,
    offset = 0,
    lastStride = 0,
    previous = -1;
  function update(state: Fall, turn: number, first: boolean) {
    const dt = state.clock - previous;
    if (dt < 0) departure = departureYaw = offset = 0;
    previous = state.clock;
    if (state.standing) {
      const { x, z } = state.velocity;
      const speed = Math.hypot(x, z);
      const stride = state.stride / (2 * Math.PI);
      let bearing = 0;
      if (first && speed > 0.12) {
        const angle = Math.atan2(-x, -z) - turn;
        const front = Math.cos(angle);
        if (Math.abs(front) > 0.1) backwards = front < 0;
        const direction = backwards ? -1 : 1;
        bearing = Math.atan2(direction * Math.sin(angle), Math.max(0, direction * front));
      } else backwards = false;
      if (stride < lastStride) offset = 0;
      else if (backwards) offset -= 2 * (stride - lastStride);
      lastStride = stride;
      cycle = footfall = stride + offset;
      weight = departure = smoothstep(state.walk, 0, 0.73);
      if (dt >= 0 && dt < 0.3) {
        yaw = clamp(bearing, yaw - 6.2 * dt, yaw + 6.2 * dt);
        pace = clamp(speed, pace - 12 * dt, pace + 12 * dt);
      } else {
        yaw = bearing;
        pace = speed;
      }
      departureYaw = yaw;
      const sprint = smoothstep(pace, 1.85, 4.4);
      run = dt > 0 && dt < 0.3 ? clamp(sprint, run - 5 * dt, run + 4 * dt) : sprint;
      length = lerp(1.48, 1.99, run);
      travel = smoothstep(pace, 0, 1.07);
      cadence = (backwards ? -speed : speed) / length;
    } else {
      const t = Math.min(1, state.time / 0.22);
      cycle = footfall + cadence * 0.22 * t * (1 - 0.5 * t);
      const carry = 1 - smoothstep(t, 0, 1);
      weight = departure * carry;
      yaw = departureYaw * carry;
    }
  }

  function leg(s: number, foot: Vector3, angle: Euler) {
    const phase = (((cycle + (s < 0 ? 0.5 : 0)) % 1) + 1) % 1;
    const duty = lerp(0.603, 0.358, run);
    const swing = smoothstep(phase, duty, 1);
    const transfer = Math.max(0, (phase - duty) / (1 - duty));
    const lift = Math.sin(Math.PI * transfer);
    const strike = phase < 0.5 ? 1 - smoothstep(phase, 0, 0.084) : smoothstep(phase, 0.88, 0.995);
    const peel = lerp(11.6 * Math.max(phase - 0.35, 0) ** 2, 1.1, smoothstep(phase, 0.607, 0.666));
    const heel = peel * (1 - smoothstep(phase, 0.67, 0.914));
    const sprint =
      smoothstep(phase, duty - 0.172, duty + 0.09) * (1 - smoothstep(phase, duty + 0.09, 0.94));
    const pitch = lerp(0.31 * strike - heel, 0.158 * strike - 0.947 * sprint, run) * travel;
    const sin = Math.sin(pitch * weight),
      cos = Math.cos(pitch * weight);
    const roll = soleRise(sin, cos);
    const pivot = pitch > 0 ? tread[0][0] * (1 - cos) : 0.074 * (1 - cos) + 0.006 * sin;
    const pass = (lerp(0.357, (duty / 2) * length, run) + (swing - phase) * length) * travel;
    foot.x = lerp(foot.x, s * (lerp(0.121, 0.089, travel) + 0.013 * lift + pivot * 0.084), weight);
    foot.y = lerp(foot.y, 0.105 + pass + pivot, weight);
    const clearance =
      0.024 * lift +
      0.033 * smoothstep(phase, duty, 0.675) * (1 - smoothstep(phase, 0.71, 0.798)) +
      0.012 * smoothstep(phase, 0.85, 0.94) * (1 - smoothstep(phase, 0.94, 1));
    foot.z += roll + lerp(clearance, 0.243 * lift * lift + 0.024 * lift, run) * weight;
    angle.x = lerp(angle.x, pitch, weight);
  }
  function arm(s: number, goal: Vector3, angle: Euler, elbow: Vector3) {
    const swing = -s * Math.cos(2 * Math.PI * cycle + 0.26 + 0.19 * run) * travel;
    goal.x = lerp(goal.x, s * (0.261 + run * 0.029), weight);
    goal.y = lerp(goal.y, 0.071 + 0.154 * run + swing * (0.206 + 0.071 * run), weight);
    const height = lerp(
      0.784 + 0.016 * swing ** 2,
      0.946 + 0.089 * swing + 0.073 * swing ** 2,
      run,
    );
    goal.z = lerp(goal.z, height, weight);
    angle.x = lerp(angle.x, lerp(0.315 + 0.246 * swing, 1.04 + 0.56 * swing, run), weight);
    angle.y = lerp(angle.y, -s * (0.398 + run * (0.062 - 0.119 * swing)), weight);
    elbow.x = lerp(elbow.x, s * 0.175, weight);
    elbow.y = lerp(elbow.y, -1, weight);
    elbow.z = lerp(elbow.z, -0.37, weight);
  }
  return {
    update,
    leg,
    arm,
    get yaw() {
      return yaw;
    },
    get walk() {
      return weight;
    },
    get sprint() {
      return weight * run;
    },
    get pelvisLift() {
      const wave = Math.cos(cycle * 2 * Math.PI);
      return (
        weight *
        lerp(
          0.007 -
            0.017 * Math.cos((cycle - 0.021) * 4 * Math.PI) -
            0.0045 * Math.sin(cycle * 4 * Math.PI) ** 2,
          -0.055 * wave * wave,
          run,
        )
      );
    },
    get stride() {
      return cycle * 2 * Math.PI;
    },
  };
}
