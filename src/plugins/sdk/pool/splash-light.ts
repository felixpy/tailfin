import { MathUtils } from 'three/webgpu';
import { mix, modelViewMatrix, positionView, uniform, vec4 } from 'three/tsl';
import type { VehicleContext } from '../index';

export function splashLight(ctx: VehicleContext) {
  return uniform(1).onRenderUpdate(() =>
    ctx.id === 'selene'
      ? 0.86
      : 0.23 + 0.77 * MathUtils.smoothstep(ctx.lighting.sunElevation, -8, 19),
  );
}

function lensHeight() {
  const up = modelViewMatrix.mul(vec4(0, 1, 0, 0)).xyz.normalize();
  const surface = modelViewMatrix.mul(vec4(0, 0, 0, 1)).xyz;
  return surface.dot(up).negate();
}

export function airVisibility() {
  return lensHeight().smoothstep(-0.085, 0.018);
}

export function bubbleVisibility() {
  const rise = lensHeight();
  const elevation = rise.div(positionView.length().max(0.06));
  return mix(
    1,
    elevation.smoothstep(0.105, 0.64).mul(0.95).add(0.05),
    rise.smoothstep(-0.04, 0.023),
  );
}
