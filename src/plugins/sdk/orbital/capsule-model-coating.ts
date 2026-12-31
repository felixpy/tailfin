import * as T from 'three/webgpu';
import {
  attribute,
  positionViewDirection,
  uniform,
  float,
  mix,
  modelViewMatrix,
  modelWorldMatrix,
  normalLocal,
  normalMap,
  positionLocal,
  texture,
  uv,
  vec2,
  vec3,
  vec4,
  vertexColor,
} from 'three/tsl';
import type { VehicleContext } from '@/plugins/sdk';
import { enamel } from './room-finish';
import { contactFinish, type Interior } from './capsule-model-touch';

export function planetLight(ctx: VehicleContext) {
  const limb = uniform(new T.Vector2(-0.33, 1));
  return {
    limb,
    update(altitude: number) {
      const radius = 6371000;
      const dip = Math.sqrt(1 - (radius / (radius + Math.max(0, altitude))) ** 2);
      const daylight = T.MathUtils.smoothstep(ctx.lighting.sunElevation, -12, 13);
      limb.value.set(-dip, 0.085 + 0.915 * daylight);
    },
  };
}

export function panelFinish(ctx: VehicleContext, name: string, interior?: Interior) {
  const mat = ctx.bag.track(new T.MeshStandardNodeMaterial({ name }));
  const stock = attribute('finish', 'vec2');
  const grain = enamel(ctx);
  const soft = stock.x.smoothstep(0.49, 0.635).mul(stock.y.smoothstep(0.09, 0.145).oneMinus());
  const metal = stock.y
    .smoothstep(0.315, 0.432)
    .mul(0.215)
    .add(stock.y.smoothstep(0.431, 0.76).mul(0.737))
    .toVar();
  const hair = texture(grain.value, uv().mul(mix(vec2(0.118, 2.27), vec2(2.17, 1.86), soft)));
  const brush = hair.g.sub(0.5).mul(metal);
  const fleck = grain.r.sub(0.753).mul(soft.mul(0.5).add(0.58)).add(0.945);
  const dye = vertexColor()
    .rgb.mul(fleck.add(brush.mul(0.32)))
    .toVar();
  const satin = stock.x
    .add(grain.g.sub(0.5).mul(metal.mul(-0.25).add(0.39)))
    .add(brush.mul(0.32))
    .clamp(0.172, 0.94)
    .toVar();
  const relief = grain.ba
    .sub(0.5)
    .mul(metal.mul(-0.52).add(0.73))
    .add(hair.ba.sub(0.5).mul(soft).mul(0.87));
  const grooves = vec2(0, hair.a.sub(0.5).mul(metal).mul(0.29));
  const view = vec4(positionViewDirection, 0).mul(modelViewMatrix).xyz.normalize();
  const n = normalLocal.normalize();
  const facing = n.dot(view).clamp();
  const aged = interior && contactFinish(interior, dye, satin, metal, facing, grain.r);
  const paint = aged ? aged.paint : dye;
  const rough = aged ? aged.rough : satin;
  mat.colorNode = paint;
  mat.roughnessNode = rough;
  mat.metalnessNode = metal;
  mat.normalNode = normalMap(vec3(relief.add(grooves).add(0.5), 1));

  const ray = n.mul(facing.mul(2)).sub(view).toVar();
  const fresnel = mix(mix(vec3(0.04), paint, metal), vec3(0.92), facing.oneMinus().pow(5));
  function strip(
    center: T.Node<'vec3'>,
    axis: T.Node<'vec3'>,
    half: number,
    width: number,
    color: T.Node<'vec3'>,
  ) {
    const d = center.sub(positionLocal);
    const cosine = ray.dot(axis);
    const t = d
      .dot(ray)
      .mul(cosine)
      .sub(d.dot(axis))
      .div(cosine.pow2().oneMinus().max(0.0001))
      .clamp(-half, half);
    const hit = d.add(axis.mul(t));
    const depth = hit.dot(ray);
    const delta = hit.sub(ray.mul(depth));
    const cone = depth.max(0.05).mul(rough.pow2()).mul(0.67).add(width);
    const cover = float(width).div(cone).mul(float(half).div(cone).min(1));
    const glint = delta
      .dot(delta)
      .div(cone.pow2())
      .add(1)
      .pow2()
      .reciprocal()
      .mul(cover)
      .mul(depth.smoothstep(0, 0.036))
      .mul(n.dot(hit).smoothstep(0, 0.048));
    return color.mul(glint).mul(fresnel);
  }
  function earth(limb: T.Node<'vec2'>) {
    const y = modelWorldMatrix.mul(vec4(ray, 0)).y;
    const distance = y.sub(limb.x).div(rough.pow2().mul(1.37).add(0.024));
    const ground = distance.smoothstep(-1, 1).oneMinus();
    const air = distance.pow2().negate().mul(1.83).exp();
    const radiance = vec3(0.28, 0.43, 0.64)
      .mul(ground)
      .add(vec3(0.081, 0.168, 0.282).mul(air));
    return radiance.mul(limb.y).mul(fresnel).mul(rough.mul(-0.68).add(1));
  }
  return { mat, paint, metal, strip, ray, earth };
}
