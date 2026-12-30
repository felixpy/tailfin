import { MathUtils, Vector4 } from 'three/webgpu';
import type { VehicleContext } from '../index';

export const glassEdge = 0.4;
export const x = 1.9;
export const pitch = 0.04;
export const start = -8.7;
export const count = 360;
export const group = 5;
export const knots = count / group;
export const spanLength = group * pitch;
export const end = start + count * pitch;
export const rimRadius = 0.05;
export const passingDepth = 0.53;
const axes = new WeakMap<VehicleContext, Vector4[]>();

export function reelClearance(at: number, height: number) {
  if (at <= x) return 0;
  const shoulder = 0.51 * (1 - MathUtils.smoothstep(at - x, 0.15, 0.67));
  return shoulder * MathUtils.smoothstep(height, -passingDepth, -0.22);
}

export function laneAxis(ctx: VehicleContext) {
  const existing = axes.get(ctx);
  if (existing) return existing;
  const axis = Array.from({ length: knots }, () => new Vector4(0, 0, 0, 0));
  axes.set(ctx, axis);
  ctx.bag.add(() => axes.delete(ctx));
  return axis;
}
