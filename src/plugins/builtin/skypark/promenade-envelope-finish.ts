import * as T from 'three/webgpu';
import {
  attribute,
  int,
  mix,
  modelViewMatrix,
  normalLocal,
  normalMap,
  positionLocal,
  positionViewDirection,
  reflect,
  texture,
  uniform,
  uv,
  varying,
  vec2,
  vec3,
  vec4,
  vertexColor,
} from 'three/tsl';
import { promenade } from './promenade-layout';
import { galleryFloor, windowImage } from './promenade-surfaces';
import { galleryFinishes } from '@/plugins/sdk/deck/gallery-finishes';
import { cabinIrradiance, tileSeam } from './promenade-envelope-light';
import { lampGlints } from './promenade-fixtures';
import type { ShipContext } from './spec';

export function promenadeDay(ctx: ShipContext) {
  return uniform(1).onRenderUpdate(() => T.MathUtils.smoothstep(ctx.lighting.sunElevation, -8, 19));
}

export function promenadeFill(ctx: ShipContext) {
  return vec3(0.18, 0.126, 0.084).add(vec3(0.163, 0.209, 0.264).mul(promenadeDay(ctx)));
}

import { grain } from '@/plugins/sdk/deck/grain';
export { grain };
const cabinPaint = new WeakMap<ShipContext, T.MeshStandardNodeMaterial>();
const panels = new WeakMap<ShipContext, T.DataArrayTexture>();
export function preparePanels(ctx: ShipContext, ship: ShipContext) {
  const map = panels.get(ship);
  if (map) galleryFinishes(ctx, map);
}

export function envelopePaint(ctx: ShipContext) {
  const paint = cabinPaint.get(ctx);
  if (paint) return paint;
  const mat = ctx.bag.track(
    new T.MeshStandardNodeMaterial({ name: 'Nadir · promenade pressure shell' }),
  );
  const coat = attribute('coat', 'vec4');
  const map = grain(ctx);
  panels.set(ctx, map);
  const wood = coat.z.sub(3).abs().step(0.25).oneMinus();
  const metal = coat.z.sub(1).abs().step(0.25).oneMinus();
  const scale = mix(vec2(1), vec2(0.216), metal);
  const p = positionLocal;
  const r = p.xz.length(),
    h = p.y.sub(promenade.floor);
  const backing = r
    .sub(promenade.inside)
    .abs()
    .step(0.012)
    .oneMinus()
    .mul(h.sub(0.535).abs().step(0.387).oneMinus())
    .mul(coat.z.step(0.25).oneMinus());
  const textile = coat.z
    .sub(4)
    .abs()
    .step(0.25)
    .oneMinus()
    .mul(r.sub(promenade.inside).abs().smoothstep(0.017, 0.028).oneMinus())
    .mul(h.smoothstep(0.92, 0.94));
  const heightPitch = (90 * Math.PI) / 12 / 55;
  const stock = uv()
    .mul(mix(scale, vec2(1.46 / 1.06, 0.17 / 0.46), wood))
    .mul(textile.mul(6.19).add(1));
  const sheet = uv().yx.mul(vec2(heightPitch / 1.06, heightPitch / 0.46));
  const sample = texture(map, mix(stock, sheet, backing)).depth(
    int(mix(coat.z, 3, backing).add(0.5)),
  );
  const n = varying(normalLocal).normalize();
  const day = promenadeDay(ctx);
  const interior = coat.w.add(1).clamp();
  const eye = vec4(positionViewDirection, 0).mul(modelViewMatrix).xyz.normalize();
  const { ao, returnLight, exposure, theta, sky, shafts } = cabinIrradiance(ctx, n, day, eye);
  const shade = ao.mul(interior).add(interior.oneMinus()).mul(tileSeam(theta, coat.z));
  const moulding = theta.div(3 / 20);
  const w = moulding.fwidth().max(0.015);
  const joint = moulding.sub(moulding.round()).abs();
  const groove = joint
    .div(w.add(0.023))
    .smoothstep(0, 1)
    .oneMinus()
    .mul(w.mul(23).add(1).reciprocal());
  const hem = h.sub(0.948).min(h.negate().add(3.625));
  const roll = hem
    .smoothstep(0, 0.021)
    .oneMinus()
    .mul(0.241)
    .add(hem.smoothstep(0.006, 0.18).oneMinus().mul(0.121))
    .mul(textile);
  const panel = mix(vec3(1), vec3(0.416, 0.226, 0.133).mul(groove.mul(-0.582).add(1)), backing).mul(
    roll.oneMinus(),
  );
  const tread = r
    .sub(89.4)
    .abs()
    .smoothstep(0.26, 1.29)
    .oneMinus()
    .mul(h.abs().smoothstep(0.002, 0.024).oneMinus());
  const handle = h
    .sub(1.052)
    .abs()
    .smoothstep(0.023, 0.043)
    .oneMinus()
    .mul(r.smoothstep(92.34, 92.455))
    .mul(n.y.smoothstep(-0.24, 0.69));
  const along = theta.mul((Math.PI * 92.5) / 180);
  const grainLine = r.sub(92.46).mul(92).add(along.mul(1.7).sin().mul(0.176));
  const reach = along.mul(4.61).sin().add(along.mul(7.27).cos().mul(0.715));
  const polish = reach
    .smoothstep(-0.478, 1.028)
    .mul(0.129)
    .add(grainLine.sin().mul(0.018))
    .add(0.034);
  const rub = sample.r
    .sub(0.312)
    .clamp()
    .mul(handle.mul(0.174).add(tread.mul(0.091)))
    .add(polish.mul(handle));
  const floor = galleryFloor(p, theta, coat.z, sample.r, n);
  const detail = sample.r
    .sub(0.802)
    .mul(wood.max(backing).mul(0.976).add(1.381))
    .add(0.953)
    .clamp(0.381, 1.47);
  const albedo = vertexColor()
    .rgb.mul(mix(sample.r.mul(1.223), detail, interior))
    .mul(rub.mul(0.289).add(1))
    .mul(mix(vec3(1), vec3(1.083, 0.885, 0.73), handle))
    .mul(floor.dye)
    .mul(panel);
  const rough = coat.x
    .add(sample.g.sub(0.5).mul(mix(0.55, 0.628, interior)))
    .add(floor.polish)
    .sub(backing.mul(0.062))
    .sub(rub)
    .clamp(0.174, 0.94);
  mat.colorNode = albedo.mul(mix(1, exposure, interior)).mul(shade);
  mat.metalnessNode = coat.y;
  mat.roughnessNode = rough;
  const relief = normalMap(vec3(sample.ba, 1));
  mat.normalNode = relief;

  const local = vec4(relief, 0).mul(modelViewMatrix).xyz.normalize();
  const ray = reflect(eye.negate(), mix(n, local, 0.37).normalize());
  const across = ray.xz.dot(p.xz.normalize());
  const aperture = windowImage(p, ray, rough, day, sky);
  const cove = p.xz
    .add(ray.xz.mul(h.negate().add(4.94).div(ray.y.max(0.04))))
    .length()
    .sub(promenade.inside + 0.59)
    .abs()
    .smoothstep(0.02, rough.mul(0.54).add(0.082))
    .oneMinus()
    .mul(ray.y.clamp());
  const glint = aperture
    .add(vec3(1.64, 0.89, 0.41).mul(cove))
    .add(lampGlints(ctx, p, ray, across, rough));
  const grazing = n.dot(eye).abs().clamp().oneMinus().pow(5);
  const f0 = mix(vec3(0.044), albedo, coat.y);
  const gloss = glint
    .mul(f0.add(f0.oneMinus().mul(grazing)))
    .mul(rough.oneMinus().pow2())
    .mul(handle.mul(0.51).add(1));
  const ambient = returnLight.mul(albedo).mul(coat.y.mul(-0.44).add(1));
  const wash = vec3(1, 0.679, 0.408).mul(coat.w.max(0)).mul(albedo);
  mat.emissiveNode = ambient.add(gloss).mul(shade).add(shafts).mul(interior).add(wash);
  cabinPaint.set(ctx, mat);
  return mat;
}
