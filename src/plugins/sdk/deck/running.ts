import { MathUtils } from 'three/webgpu';

const { clamp, smoothstep } = MathUtils;

export function runSpeed(speed: number) {
  return clamp(speed - 3, 0, 1);
}
export function runSupport(fast: number) {
  return 0.38 - 0.034 * fast;
}

export function runLift(phaseRad: number, fast: number) {
  const phase = 2 * (phaseRad - 1.04 + 0.08 * fast);
  return (
    -0.0385 -
    0.0065 * fast -
    (0.0355 - 0.0035 * fast) * Math.cos(phase) -
    0.003 * (1 + fast) * Math.sin(2 * phase)
  );
}

export function runPitch(stance: number, swing: number, fast: number) {
  const heel = 1 - smoothstep(stance, 0, 0.2) + smoothstep(swing, 0.72 - 0.24 * fast, 0.91);
  const release = 1.13 - 0.025 * fast;
  const roll = 0.29 * smoothstep(stance, 0.322, release) + 0.71 * smoothstep(stance, 0.65, release);
  return 0.44 * heel - (0.918 + 0.126 * fast) * roll * (1 - smoothstep(swing, 0.1, 0.672));
}

export function runClearance(swing: number, fast: number) {
  const rise = Math.sin(Math.PI * swing);
  return (
    rise *
    (0.106 + 0.03 * fast + (0.088 + 0.062 * fast) * rise) *
    (1 + (0.33 - 0.11 * fast) * (2 * swing - 1))
  );
}
