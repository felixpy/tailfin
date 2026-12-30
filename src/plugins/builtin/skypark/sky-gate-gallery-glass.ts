import { DoubleSide, MeshStandardNodeMaterial } from 'three/webgpu';
import { float, fwidth, mix, normalLocal, uv, vec2, vec3 } from 'three/tsl';
import { paneTransmission } from './sky-gate-resort-finish';
import type { HullReflection } from './sky-gate-reflection';
import { bandCoverage, stripCoverage } from './strip-coverage';
import type { ShipContext } from './spec';

export function galleryGlass(ctx: ShipContext, mirror: HullReflection) {
  const sheet = ctx.bag.track(
    new MeshStandardNodeMaterial({
      ...paneTransmission,
      name: 'Sky Gate · laminated balustrade',
      forceSinglePass: true,
      side: DoubleSide,
      envMapIntensity: 0.28,
      metalness: 0.04,
      roughness: 0.178,
    }),
  );
  const panel = uv();
  const pixel = fwidth(panel).max(vec2(0.0001));
  const joint = stripCoverage(panel.x, float(0.006), pixel.x);
  const tangent = vec2(normalLocal.z.negate(), normalLocal.x);
  const cosine = mirror.local.dot(normalLocal);
  const slant = mirror.local.xz.dot(tangent).div(
    cosine
      .pow2()
      .add(1.52 ** 2 - 1)
      .sqrt(),
  );
  const shift = slant.mul(0.026 / 2.05);
  const lip = stripCoverage(panel.x.add(shift.mul(0.5)), shift.abs().add(0.006), pixel.x).sub(
    joint,
  );
  const foot = bandCoverage(panel.y.sub(0.0305), float(0.0305), pixel.y);
  const edge = joint.add(foot.mul(joint.oneMinus()));
  const view = mirror.grazing;
  const alpha = mix(mix(float(0.168), 0.847, view), 0.94, edge);
  const tint = mix(vec3(0.011, 0.091, 0.103), vec3(0.13, 0.127, 0.111), edge);
  sheet.opacityNode = alpha.mul(pixel.y.smoothstep(0.42, 1.1).oneMinus());
  sheet.colorNode = tint;
  const bounce = vec3(0.046, 0.242, 0.213).mul(lip).add(view.mul(0.707).add(0.053));
  sheet.emissiveNode = mirror.guard.mul(bounce).mul(edge.oneMinus()).div(alpha);
  return sheet;
}
