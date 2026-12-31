import { float, mix, vec2, vec3 } from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { VehicleContext } from '../index';
import { aperture } from './shell-caustic';
import { shellDimensions, windowTop } from './shell-dimensions';

type V = Node<'vec3'>;
type F = Node<'float'>;

function strip(distance: F, halfWidth: number) {
  const footprint = distance.fwidth().mul(0.5).clamp(0.001, 0.37);
  return distance
    .abs()
    .sub(halfWidth)
    .div(footprint)
    .smoothstep(-1, 1)
    .oneMinus()
    .mul(float(halfWidth).div(footprint).min(1));
}

function roof(at: V, ray: V, station: boolean) {
  const plane = (x: F, dx: F, base: number, slope: number, edge: number) =>
    x
      .sub(edge)
      .mul(slope)
      .add(base)
      .sub(at.y)
      .div(ray.y.sub(dx.mul(slope)).max(0.0001));
  if (station)
    return plane(at.z, ray.z, 14.379, 0.246, -0.52).min(
      float(14.379).sub(at.y).div(ray.y.max(0.0001)),
    );
  return plane(at.x, ray.x, 4.429, 0.685 / 4.205, -3.074)
    .min(float(4.429).sub(at.y).div(ray.y.max(0.0001)))
    .min(plane(at.x, ray.x, 4.429, -1.147 / 4.254, 1.217));
}

function soffit(at: V, station: boolean, day: F) {
  const x = at.x;
  const recess = station
    ? x.add(10.53).abs().min(x.add(5.14).abs()).min(x.sub(3.658).abs())
    : x.add(2.986).abs().min(x.sub(1.024).abs());
  const source = station ? recess.sub(0.3) : recess;
  const lamp = strip(source, station ? 0.016 : 0.019);
  const rib = strip(recess, station ? 0.382 : 0.055);
  const wood = station
    ? x.negate().smoothstep(10.86, 10.97)
    : x.add(3.074).min(float(1.217).sub(x)).smoothstep(-0.023, 0.023);
  const pitch = station ? 4.44 : 4.291 / 25;
  const joint = strip(x.add(3.074).div(pitch).fract().sub(0.5).abs().sub(0.5).mul(pitch), 0.003);
  const face = mix(vec3(0.33, 0.307, 0.254), vec3(0.2, 0.105, 0.047), wood)
    .mul(day.mul(0.78).add(0.22))
    .mul(rib.mul(-0.8).add(1))
    .mul(joint.mul(-0.64).add(1));
  return face.add(vec3(1.45, 0.89, 0.47).mul(lamp));
}

export function cabinReturn(ctx: VehicleContext, at: V, ray: V, day: F) {
  const top = windowTop(shellDimensions(ctx).height);
  const station = top > 10;
  const span = station ? vec2(10.205, 9.91) : vec2(7.18, 10);
  const offset = station ? vec2(3.005, -0.09) : vec2(-0.02, 0);
  const wall = span.sub(at.xz.add(offset).mul(ray.xz.sign())).div(ray.xz.abs().max(0.00001));
  const upper = roof(at, ray, station);
  const distance = wall.x.min(wall.y).min(upper);
  const hit = at.add(ray.mul(distance)).toVar();
  const ceiling = wall.x.min(wall.y).greaterThan(upper);
  const lightSide = station
    ? ray.z.lessThan(0).and(wall.y.lessThan(wall.x))
    : ray.x.lessThan(0).and(wall.x.lessThan(wall.y));
  const opening = aperture(station ? hit.x : hit.z, hit.y, top);
  const width = opening.fwidth().mul(0.52).clamp(0.01, 0.32);
  const pane = opening.div(width).smoothstep(-1, 1);
  const skylight = mix(vec3(0.9, 1.01, 1.12), vec3(0.36, 0.65, 1.07), ray.y.clamp()).mul(
    day.mul(0.96).add(0.04),
  );
  const seal = strip(opening, 0.04);
  const window = mix(vec3(0.075, 0.061, 0.046), skylight, pane).mul(seal.mul(-0.74).add(1));
  const above = hit.y.smoothstep(0, 0.81);
  const bay = hit.z
    .abs()
    .sub(3.52)
    .abs()
    .sub(0.45)
    .smoothstep(-0.03, 0.03)
    .mul(hit.x.smoothstep(5, 6));
  const side = mix(vec3(0.053, 0.039, 0.024), vec3(0.24, 0.19, 0.121), above)
    .mul(day.mul(0.7).add(0.3))
    .mul(bay.mul(-0.64).add(1));
  const rail = strip(hit.y.sub(station ? 3.15 : 2.74), 0.035).mul(bay);
  const room = side.add(vec3(1.48, 0.91, 0.45).mul(rail));
  const toLip = vec2(3.8, 7.5)
    .sub(at.xz.add(vec2(0, 1.5)).mul(ray.xz.sign()))
    .div(ray.xz.abs().max(0.0001));
  const clearance = at.y.add(toLip.x.min(toLip.y).mul(ray.y));
  const lip = mix(
    vec3(0.056, 0.046, 0.031),
    vec3(0.34, 0.31, 0.241),
    clearance.smoothstep(-0.018, 0),
  );
  const lit = ceiling.select(soffit(hit, station, day), lightSide.select(window, room));
  return mix(
    lip,
    lit,
    clearance.div(clearance.fwidth().clamp(0.002, 0.04)).smoothstep(-0.51, 0.51),
  );
}
