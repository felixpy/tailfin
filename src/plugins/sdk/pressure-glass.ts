import * as T from 'three/webgpu';
import {
  float,
  mix,
  modelViewMatrix,
  normalLocal,
  positionLocal,
  positionViewDirection,
  reflect,
  select,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import type { VehicleContext } from './index';
import { sampleProbe } from './pressure-glass-probe';
import { reflection } from './surface';

type Point = readonly [number, number, number];
type V = T.Node<'vec3'>;
type F = T.Node<'float'>;

export interface GlassLight {
  center: Point;
  u: Point;
  v: Point;
  color: Point | V;
  emission?: (uv: T.Node<'vec2'>) => V;
}

export interface GlassRoom {
  min: Point;
  max: Point;
  probe?: T.DataTexture;
}

export interface PressureGlassOptions {
  name?: string;
  edge?: F;
  thickness?: number;
  room?: GlassRoom;
  lights?: readonly GlassLight[];
  reflection?: (ray: V, at: V, blur: F) => V;
  position?: V;
  normal?: V;
  eye?: V;
  exterior?: boolean;
  medium?: number;
}

function roomReturn(room: GlassRoom, ray: V, at: V, blur: F) {
  const a = vec3(...room.min);
  const b = vec3(...room.max);
  const bounds = a.add(b).mul(0.5);
  const half = b.sub(a).mul(0.5);
  const run = half.add(bounds.sub(at).mul(ray.sign())).max(0).div(ray.abs().max(0.0001));
  const dist = run.x.min(run.y).min(run.z);
  const hit = at.add(ray.mul(dist)).sub(bounds);
  const gaps = half.sub(hit.abs());
  const weight = gaps.y.smoothstep(0, 0.14).oneMinus();
  const side = mix(
    vec3(0.052, 0.042, 0.034),
    vec3(0.155, 0.17, 0.18),
    hit.y.div(half.y).mul(0.5).add(0.5).clamp(),
  );
  const horizontal = mix(
    vec3(0.114, 0.093, 0.076),
    vec3(0.21, 0.194, 0.164),
    ray.y.smoothstep(-0.01, 0.01),
  );
  const corner = gaps.x.max(gaps.y).min(gaps.z.max(gaps.x.min(gaps.y)));
  let light = mix(side, horizontal, weight);
  if (room.probe) {
    const cone = dist.mul(blur).div(half.x.min(half.y).min(half.z));
    const sample = sampleProbe(room.probe, hit.div(half), cone);
    light = light.mul(sample.a.mul(-0.82).add(1)).add(sample.rgb);
  }
  return light.mul(corner.smoothstep(0, 0.33).mul(0.63).add(0.37));
}

function reflectedLight(light: GlassLight, ray: V, at: V, offset: V, blur: F) {
  const u = new T.Vector3(...light.u);
  const v = new T.Vector3(...light.v);
  const size = vec2(u.length(), v.length());
  const x = vec3(u.normalize());
  const y = vec3(v.normalize());
  const axis = vec3(new T.Vector3().crossVectors(u, v).normalize());
  const slope = axis.dot(ray);
  const along = ray.mul(slope.sign().div(slope.abs().max(0.0001)));
  const delta = at.sub(vec3(...light.center));
  const flat = delta.sub(along.mul(axis.dot(delta)));
  const step = offset.sub(along.mul(axis.dot(offset)));
  const projected = vec2(x.dot(flat), y.dot(flat));
  const drift = vec2(x.dot(step), y.dot(step));
  const distance = axis.dot(delta).abs().div(slope.abs().max(0.0001));
  const cone = distance.mul(blur).add(0.001);
  const width = projected.fwidth().mul(0.49).add(cone);
  const span = size.div(width).min(1);
  const reach = size.max(width);
  function coverage(vectors: T.Node<'vec2'>) {
    const uv = vectors.abs().sub(reach).div(size.min(width)).mul(-0.5).add(0.5).clamp();
    const footprint = uv.smoothstep(0, 1).mul(span);
    return footprint.x.mul(footprint.y);
  }
  const front = axis.dot(delta).mul(slope).negate().smoothstep(0, 0.004);
  let tint = 'isNode' in light.color ? light.color : vec3(...light.color);
  if (light.emission) {
    tint = tint.mul(light.emission(projected.div(size).mul(0.5).add(0.5)));
  }
  return tint.mul(mix(coverage(projected), coverage(projected.add(drift)), 0.19)).mul(front);
}

export function pressureGlass(
  ctx: Pick<VehicleContext, 'bag' | 'reflectSky'>,
  options: PressureGlassOptions = {},
) {
  const mat = ctx.bag.track(
    new T.MeshBasicNodeMaterial({
      name: options.name ?? 'Laminated pressure glazing',
      side: T.DoubleSide,
      forceSinglePass: true,
      transparent: true,
      depthWrite: false,
      blending: T.CustomBlending,
      blendSrc: T.SrcAlphaFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneFactor,
    }),
  );
  const p = options.position ?? positionLocal;
  const eye = options.eye ?? vec4(positionViewDirection, 0).mul(modelViewMatrix).xyz.normalize();
  const n = (options.normal ?? normalLocal).normalize();
  const facing = n.dot(eye);
  const face = n.mul(select(facing.lessThan(0), -1, 1));
  const cosine = facing.abs().clamp();
  const ray = reflect(eye.negate(), face).toVar();
  const thickness = options.thickness ?? 0.036;
  const eta = (options.medium ?? 1) / 1.505;
  const transmitted = cosine
    .pow2()
    .oneMinus()
    .mul(eta * eta)
    .oneMinus()
    .max(0.001)
    .sqrt();
  const path = float(thickness).div(transmitted);
  const offset = face
    .mul(cosine)
    .sub(eye)
    .mul(path.mul(2 * eta));
  const footprint = p.fwidth().length();
  const wave = p
    .dot(vec3(15.21, 11.74, 17.18))
    .sin()
    .mul(p.dot(vec3(4.31, -7.31, 5.42)).sin());
  const fine = p
    .dot(vec3(244.3, 213.9, -137.6))
    .sin()
    .mul(footprint.smoothstep(0.002, 0.012).oneMinus());
  const blur = wave.mul(0.00048).add(fine.mul(0.00018)).add(0.0038);
  const room = options.room;
  let radiance =
    options.reflection?.(ray, p, blur) ?? (room ? roomReturn(room, ray, p, blur) : vec3(0.09));
  for (const light of options.lights ?? []) {
    radiance = radiance.add(reflectedLight(light, ray, p, offset, blur));
  }
  const grazing = cosine.oneMinus().pow(5);
  const f0 = ((1 - eta) / (1 + eta)) ** 2;
  const reflectance = grazing.mul(0.83).add(f0 + (1 - f0) ** 2 * 0.012);
  const coat = mix(vec3(0.986, 1, 0.97), vec3(1.04, 0.986, 1.071), cosine.oneMinus().pow2());
  let reflected = radiance.mul(reflectance).mul(coat);
  let alpha = reflectance.oneMinus().mul(path.mul(-0.32).exp()).oneMinus();
  if (options.exterior !== false && room) {
    const center = vec3(...room.min)
      .add(vec3(...room.max))
      .mul(0.5);
    const exterior = center.sub(p).dot(face).lessThan(0);
    const sky = reflection(ctx.reflectSky, [0.142, 0.149, 0.157]);
    reflected = select(exterior, sky.add(vec3(0.006, 0.008, 0.009)), reflected);
    alpha = select(exterior, grazing.mul(0.62).add(0.345), alpha);
  }
  if (options.edge) {
    const d = options.edge.max(0);
    const rim = d.fwidth().max(0.001);
    const depth = offset
      .length()
      .mul(0.24)
      .add(thickness * 0.32);
    const bond = d.div(depth.add(rim)).smoothstep(0, 1).oneMinus();
    const spread = rim.add(0.0024);
    const line = d
      .sub(depth)
      .abs()
      .div(spread)
      .smoothstep(0, 1)
      .oneMinus()
      .mul(float(0.0024).div(spread));
    reflected = reflected
      .add(vec3(0.016, 0.043, 0.038).mul(bond))
      .add(vec3(0.26, 0.31, 0.29).mul(line));
    alpha = alpha.add(bond.mul(0.47)).add(line.mul(0.21));
  }
  const coverage = alpha.clamp(0.001, 0.988);
  mat.opacityNode = coverage;
  mat.colorNode = reflected.div(coverage);
  return mat;
}
