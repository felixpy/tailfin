import { MathUtils } from 'three/webgpu';
import { boardZ } from './dive';

export const quartersBay = { x: -3.76, station: -2.91, sill: 9.79 } as const;

export function boardApproach(z: number, pace: number, heading = 0) {
  const gap = z - boardZ;
  const step = MathUtils.smoothstep(pace, 0.04, 1.3);
  const forward = MathUtils.smoothstep(Math.cos(heading), 0.78, 1);
  return forward * (1 - MathUtils.smoothstep(gap, 0.035 + 0.49 * (1 - step), 0.83));
}
