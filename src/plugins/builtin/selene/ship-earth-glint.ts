import type { Node } from 'three/webgpu';
import {
  cameraPosition,
  Fn,
  If,
  mix,
  modelWorldMatrix,
  positionView,
  positionWorld,
  vec4,
} from 'three/tsl';
import type { VehicleContext } from '@/plugins/sdk';

export function earthGlint(
  ctx: VehicleContext,
  ray: Node<'vec3'>,
  blurred: Node<'vec3'>,
  tint: Node<'vec3'>,
) {
  const sky = ctx.reflectSky;
  if (!sky) return blurred;
  return Fn(() => {
    const rough = blurred.toVar();
    const body = cameraPosition.sub(modelWorldMatrix.mul(vec4(0, 0, 0, 1)).xyz).length();
    If(body.lessThan(16600), () => {
      const far = positionView.length().smoothstep(1850, 5700).max(body.smoothstep(13600, 16600));
      const detail = sky(positionWorld, ray, 'orbit').clamp(0, 1.82).mul(tint);
      rough.assign(mix(detail, rough, far));
    });
    return rough;
  })();
}
