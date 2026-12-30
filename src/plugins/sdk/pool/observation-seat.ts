import { MathUtils, Vector3 } from 'three/webgpu';
import type { MotionControls } from '../index';
import { deck } from './orbit-terrace-profile';

const { clamp, smootherstep } = MathUtils;
const riseTime = 1.06;
const speed = 1.345;
type Input = Pick<MotionControls, 'pitchAxis' | 'rollAxis'>;
type Obstacle = readonly [x: number, z: number, radius: number];

export const fixtures: readonly Obstacle[] = [
  [-9.42, -5.84, 0.683],
  [-8.45, -6.02, 0.627],
  [-9.934, -5.407, 0.33],
  [-7.756, -2.63, 0.603],
  [-7.756, 3.105, 0.603],
  [-9.51, 5.703, 1.04],
  [-9.51, 4.433, 0.713],
  [-10.78, 5.703, 0.71],
  [-9.51, 6.973, 0.705],
  [-8.24, 5.703, 0.706],
];

export function observationSeat() {
  const eye = new Vector3();
  const velocity = new Vector3();
  const intent = new Vector3();
  let rising = 0;
  function reset() {
    rising = 0;
    eye.set(-9.42, deck + 1.176, -5.839);
    velocity.setScalar(0);
  }
  reset();
  function keepClear(x: number, z: number, r: number) {
    const dx = eye.x - x,
      dz = eye.z - z;
    const lengthSq = dx * dx + dz * dz;
    if (lengthSq >= r * r - 1e-10 || lengthSq === 0) return false;
    const inverse = 1 / Math.sqrt(lengthSq);
    const nx = dx * inverse,
      nz = dz * inverse;
    eye.x = x + nx * r;
    eye.z = z + nz * r;
    const inward = Math.min(0, nx * velocity.x + nz * velocity.z);
    velocity.x -= inward * nx;
    velocity.z -= inward * nz;
    return true;
  }
  function constrain() {
    for (let i = 0; i < 6; i++) {
      let contact = false;
      for (const [x, z, r] of fixtures) if (keepClear(x, z, r)) contact = true;
      if (keepClear(Math.max(eye.x, -6.73), clamp(eye.z, 0.85, 2.65), 0.22)) contact = true;
      if (keepClear(Math.max(eye.x, -7.45), 2.605, 0.3)) contact = true;
      if (!contact) break;
    }
    eye.x = clamp(eye.x, -11.755, -6.708);
    eye.z = clamp(eye.z, -6.816, 8.57);
  }
  function advance(dt: number, yaw: number, input: Input) {
    if (!(dt > 0) || !Number.isFinite(dt)) return;
    const x = input.rollAxis,
      z = -input.pitchAxis;
    if (rising < 1) {
      if (!rising && Math.hypot(x, z) < 0.14) return;
      const remaining = (1 - rising) * riseTime;
      rising = dt >= remaining ? 1 : rising + dt / riseTime;
      eye.z = -5.839 - 0.735 * smootherstep(rising, 0.031, 1);
      eye.y =
        deck +
        1.176 +
        0.465 * smootherstep(rising, 0.18, 0.98) -
        0.041 * Math.sin(rising * Math.PI * 2);
      if (dt <= remaining) return;
      dt -= remaining;
    }
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    intent
      .set(x * c + z * s, 0, z * c - x * s)
      .clampLength(0, 1)
      .multiplyScalar(speed);
    const t = Math.min(0.1, dt),
      steps = Math.ceil(t * 120),
      h = t / steps;
    const response = -Math.expm1(-9 * h);
    for (let i = 0; i < steps; i++) {
      eye.addScaledVector(intent, h - response / 9).addScaledVector(velocity, response / 9);
      velocity.lerp(intent, response);
      constrain();
    }
  }
  return {
    eye,
    advance,
    reset,
    get standing() {
      return rising >= 1;
    },
  };
}
