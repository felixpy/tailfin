import * as T from 'three/webgpu';
import {
  attribute,
  float,
  mix,
  modelWorldMatrix,
  select,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import type { VehicleContext } from '@/plugins/sdk';
import type { WindowLight } from './elevator-model-reflection';
import { observationPort } from './elevator-model-trim';

type F = T.Node<'float'>;
type V = T.Node<'vec3'>;

const { y, z, halfHeight, halfWidth, radius, pane, stroke } = observationPort;

function transmission(p: V, source: V, windows: WindowLight) {
  const side = select(source.x.lessThan(0), -1, 1);
  const rate = source.x.abs().max(0.025);
  const run = float(pane).sub(p.x.mul(side)).div(rate);
  const spread = run.abs().mul(0.0084).add(0.0038);
  const aperture = (t: F) => {
    const point = p.add(source.mul(t));
    const offset = vec2(point.z.sub(z), point.y.sub(y)).abs();
    const corner = offset.sub(vec2(halfWidth - radius, halfHeight - radius));
    const outer = corner.max(0).length().sub(radius);
    const leaf = offset.x.sub(windows.opening.mul(stroke));
    return outer.max(leaf);
  };
  const reveal = run.sub(float(0.112).div(rate)).max(0);
  const edge = aperture(run).max(aperture(reveal));
  const blur = edge.fwidth().mul(0.55).max(spread);
  const sunlit = source.y.sub(windows.limb.x).smoothstep(-0.005, 0.005);
  return edge
    .div(blur)
    .smoothstep(-1, 1)
    .oneMinus()
    .mul(rate.smoothstep(0.028, 0.096))
    .mul(run.smoothstep(-0.011, 0.003))
    .mul(windows.opening.smoothstep(0, 0.027))
    .mul(sunlit);
}

function solarDirection(ctx: VehicleContext) {
  const axis = new T.Vector3();
  const world = uniform(axis).onRenderUpdate(() => {
    const az = T.MathUtils.degToRad(ctx.lighting.sunAzimuth);
    const el = T.MathUtils.degToRad(T.MathUtils.clamp(ctx.lighting.sunElevation, -12, 75));
    return axis.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
  });
  return vec4(world, 0).mul(modelWorldMatrix).xyz.normalize().toVar();
}

export function solarLight(
  ctx: VehicleContext,
  p: V,
  n: V,
  ray: V,
  paint: V,
  metal: F,
  windows: WindowLight,
  cast: (sun: V) => F,
) {
  const source = solarDirection(ctx);
  const gain = transmission(p, source, windows).mul(cast(source));
  const horizon = source.y.sub(windows.limb.x).smoothstep(0, 0.24);
  const beam = mix(vec3(1.09, 0.734, 0.436), vec3(1, 0.967, 0.92), horizon);
  const incidence = n.dot(source).max(0);
  const diffuse = paint.mul(incidence).mul(metal.mul(-0.86).add(1));
  const rough = attribute('finish', 'vec2').x.clamp(0.23, 0.93);
  const cone = rough.pow2().mul(1.58).add(0.027);
  const distance = ray.sub(source).length().div(cone);
  const lobe = distance.pow2().add(1).pow2().reciprocal().div(cone.pow2().add(0.045));
  const specular = mix(vec3(0.034), paint, metal).mul(lobe).mul(incidence.smoothstep(0, 0.27));
  return diffuse
    .add(specular)
    .mul(beam)
    .mul(gain)
    .mul((4.35 * 0.843) / Math.PI);
}

export function windowBounce(p: V, n: V, windows: WindowLight) {
  const fraction = windows.opening;
  const supply = (s: number) => {
    const to = vec3(s * pane, y, z).sub(p);
    const travel = to.dot(to).add(0.52);
    const incidence = to.dot(n).max(0);
    const projection = to.x.mul(s).max(0);
    const weight = projection
      .mul(incidence)
      .mul((4 * halfWidth * halfHeight) / Math.PI)
      .div(travel.add(fraction.mul(0.84)).pow2());
    const earth = to.y.div(travel.sqrt()).negate().add(windows.limb.x).smoothstep(-0.37, 0.39);
    const atmosphere = windows.limb.x.smoothstep(-0.224, -0.039);
    const blue = mix(vec3(0.021, 0.047, 0.102), vec3(0.73, 1.04, 1.49), atmosphere);
    return mix(blue, vec3(0.752, 1.051, 1.318), earth).mul(weight);
  };
  return supply(-1).add(supply(1)).mul(windows.limb.y).mul(fraction);
}
