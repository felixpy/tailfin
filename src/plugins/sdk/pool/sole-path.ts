import { MathUtils } from 'three/webgpu';
import { runSupport } from '../deck/running';

export function stanceEnd(stride: number, run: number, fast: number) {
  return MathUtils.lerp(
    0.6 - 0.055 * MathUtils.smoothstep(stride, 1.42, 1.69),
    runSupport(fast),
    run,
  );
}

export function ankleSide(sign: number, weight: number) {
  return sign * (0.057 + 0.021 * weight);
}

export function ankleAdvance(
  stride: number,
  support: number,
  phase: number,
  run: number,
  weight: number,
) {
  return -0.012 + (stride * (0.5 * support - phase) - 0.086 - 0.044 * run) * weight;
}
