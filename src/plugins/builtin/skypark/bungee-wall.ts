import { MathUtils } from 'three/webgpu';
import { channel, gravity, rim, stance, target, timeToFall, wall } from './bungee-bed';
import type { Fall } from './bungee-motion';

export const stepRise = 0.28;
export const stepHeight = 0.76;
export const padFace = wall - 0.02;
export const footReach = 0.652;
export const strideTime = 0.17;
const { clamp, smoothstep } = MathUtils;

export function wallSteps(state: Fall) {
  const p = state.position,
    v = state.velocity;
  let count = 0,
    stride = 0,
    interval = 0,
    braking = 0,
    departing = false,
    armed = true,
    push = 0,
    start = 0,
    extension = 0;
  function reset() {
    count = 0;
    armed = true;
    departing = false;
    push = extension = 0;
    state.wallPhase = state.wallFoot = state.wallTrail = state.wallRun = state.wallKick = 0;
  }
  function plant() {
    state.wallFoot = count % 2 === 0 ? 1 : -1;
    state.wallTrail = 0;
    state.wallY = p.y + stepRise;
    state.wallPhase = 0;
    state.wallStepHit = 1;
    count++;
    state.wallSteps++;
    stride = 0;
    const rise = -1.08 - p.y;
    const speed = Math.sqrt(Math.max(0, v.y * v.y - 2 * gravity * rise));
    const time = (2 * rise) / (v.y + speed);
    interval = count < 4 ? clamp(time / (4 - count), 0.14, 0.19) : 0;
    if (p.y + v.y * interval - 0.5 * gravity * interval ** 2 >= -0.59) interval = 0;
  }
  function leave(over: boolean) {
    state.wallFoot = state.wallTrail = 0;
    state.wallPhase = 0;
    state.wallKick = 1;
    state.wallKicks++;
    count = 0;
    armed = false;
    start = v.z;
    if (over) {
      const rise = (v.y - Math.sqrt(v.y * v.y - 2 * gravity * (stance + 0.12 - p.y))) / gravity;
      push = Math.min(1.35, (wall - p.z - 0.08) / rise);
    } else {
      const flight = timeToFall(v.y, p.y - rim);
      const recoil = (target - p.z) / (flight * 0.9);
      push = clamp(recoil - 1.65 * Math.max(0, state.pitch), -4.25, -1.6);
    }
    extension = 0;
  }
  function step(dt: number, airborne: boolean) {
    const front = Math.abs(p.x) <= channel;
    const aligned = Math.abs(p.x) < channel - 0.1;
    const clear = p.y >= stance && front && state.bounces > 0;
    const panel = aligned && p.y > rim + 3.27 && p.y < -0.35;
    const approach =
      airborne &&
      armed &&
      aligned &&
      state.bounces > 0 &&
      v.z > 0.7 &&
      v.y > 0 &&
      !state.figure &&
      !state.stopping;
    const near = padFace - p.z;
    const running = count > 0;
    state.wallRun = running
      ? 1
      : MathUtils.damp(state.wallRun, approach ? 1 - smoothstep(near, 1.54, 3.85) : 0, 18, dt);
    state.wallStepHit = Math.max(0, state.wallStepHit - 8.7 * dt);
    if (!armed && extension < 1) {
      extension = Math.min(1, extension + dt / 0.11);
      v.z = MathUtils.lerp(start, push, smoothstep(extension, 0, 1));
      return;
    }
    if (!running && (clear || (!state.bounces && p.y > stance))) return;
    if (!front || (near > footReach && !running)) return;
    if (!running) {
      if (!armed && (v.z <= 0 || (push > 0 && v.y > 0))) return;
      if (!approach || !panel || v.y < 1.48 || v.y > 14) {
        v.z = Math.min(v.z, -0.34 * v.z, -0.19, -6.2 * (footReach - near));
        return;
      }
      state.wallRun = 1;
      braking = Math.max((v.z * v.y) / stepHeight, (v.z * v.z) / (2 * 0.196));
      plant();
    } else {
      stride += dt;
      if (interval && !state.wallFoot && stride >= interval) plant();
    }
    const reach = (p.y + stepRise - state.wallY) / stepHeight;
    state.wallPhase = clamp(stride / (interval || strideTime), 0, 1);
    if (state.wallFoot) {
      v.z = Math.max(0, v.z - dt * braking);
      v.x *= Math.exp(-dt * 8);
    }
    if (state.stopping || state.pitch > 0.35) departing = true;
    if (!aligned || v.y < 1.2) return leave(false);
    if (state.wallFoot && (reach >= 1 || p.y > -0.28)) {
      if (interval && !departing) {
        state.wallTrail = state.wallFoot;
        state.wallFoot = 0;
      } else {
        const over =
          !departing &&
          p.y > -1.18 &&
          v.y * v.y > 2 * gravity * (stance + 0.12 - p.y) &&
          state.pitch < -0.52;
        leave(over);
      }
    }
  }
  return {
    step,
    reset,
    get engaged() {
      return count > 0 || (!armed && extension < 1);
    },
  };
}
