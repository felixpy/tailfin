import { MathUtils } from 'three/webgpu';

export function regularStep(speed: number) {
  return (
    0.52 +
    0.026 * (1 - MathUtils.smoothstep(speed, 1.24, 1.6)) +
    0.132 * Math.min(speed, 1.6) +
    0.239 * Math.max(0, speed - 1.6) +
    0.056 * MathUtils.clamp(speed - 3, 0, 1)
  );
}

export function stepLength(speed: number) {
  return Math.min(regularStep(speed), 0.117 + 0.63 * speed);
}
