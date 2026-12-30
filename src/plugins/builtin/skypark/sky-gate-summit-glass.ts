import { DoubleSide, MathUtils, MeshStandardNodeMaterial } from 'three/webgpu';
import { fwidth, mix, uniform, uv, vec2, vec3 } from 'three/tsl';
import type { HullReflection } from './sky-gate-reflection';
import { paneTransmission } from './sky-gate-resort-finish';
import type { ShipContext } from './spec';

export function summitGlass(ctx: ShipContext, mirror: HullReflection) {
  const glass = ctx.bag.track(
    new MeshStandardNodeMaterial({
      ...paneTransmission,
      name: 'Sky Gate · observation laminate',
      side: DoubleSide,
      roughness: 0.155,
      metalness: 0.08,
      envMapIntensity: 0.38,
      forceSinglePass: true,
    }),
  );
  const day = uniform(1).onRenderUpdate(() =>
    MathUtils.smoothstep(ctx.lighting.sunElevation, -8, 20),
  );
  const cell = uv();
  const px = fwidth(cell).max(vec2(0.00001));
  const edge = cell.fract().sub(0.5).abs();
  const fine = edge.sub(vec2(0.49, 0.494)).div(px).add(0.5).clamp();
  const filter = px.length().smoothstep(0.17, 0.69).oneMinus();
  const rebate = fine.x.max(fine.y).mul(filter);
  const band = cell.x.mul(0.125).fract().sub(0.5).abs().mul(2);
  const value = band.mul(-0.058).add(1);
  const reflected = mix(vec3(0.103, 0.149, 0.191), vec3(0.77, 0.831, 0.884), mirror.grazing);
  const clear = cell.y.smoothstep(0.67, 1.28).oneMinus();
  const alpha = mix(day.mul(0.16).add(0.42).sub(clear.mul(0.17)), 0.91, mirror.grazing);
  const lamp = cell.y.sub(0.971).abs().smoothstep(0, 0.112).oneMinus().pow2();
  const warm = vec3(0.141, 0.065, 0.018).mul(lamp).mul(day.mul(-0.77).add(1)).mul(value);
  glass.opacityNode = mix(alpha, 0.92, rebate);
  glass.colorNode = mix(vec3(0.004, 0.016, 0.026), vec3(0.022, 0.031, 0.042), rebate);
  glass.emissiveNode = mirror.reflected
    .mul(reflected)
    .mul(value)
    .mul(clear.mul(-0.38).add(1))
    .add(warm)
    .mul(rebate.mul(-0.875).add(1))
    .div(alpha);
  return glass;
}
