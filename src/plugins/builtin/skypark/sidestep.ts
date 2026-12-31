import { MathUtils } from 'three/webgpu';

export const sideStep = (sprint: number) => 0.255 + 0.093 * sprint;

export const liftLimit = (reach: number) =>
  0.32 * reach + 0.07 * MathUtils.smoothstep(reach, 0.055, 0.166);

export function deckPace(forward: number, right: number, sprint: boolean, pace: number) {
  const side = Math.abs(right) / (Math.hypot(forward, right) || 1);
  const sideways = sideStep(+sprint) * (sprint ? 3.76 : 2.88);
  return MathUtils.lerp(pace, sideways, side);
}
