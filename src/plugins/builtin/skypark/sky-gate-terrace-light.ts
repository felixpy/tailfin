import type { DataTexture, Node } from 'three/webgpu';
import {
  convert,
  dot,
  float,
  mix,
  normalGeometry,
  positionGeometry,
  referenceAttribute,
  texture,
  varying,
  vec2,
  vec3,
} from 'three/tsl';
import { bayRepeat } from './sky-gate-cabins';

export function suiteIdentity(bay: Node<'vec2'>) {
  const seed = bay.mul(vec2(0.618034, 0.414214)).fract();
  const id = dot(seed, seed.yx.mul(7.27).add(41.59));
  return { seed, id, reading: id.fract().smoothstep(0.51, 0.823) };
}

export function suiteLamp(flux: Node<'vec2'>, reading: Node<'float'>) {
  return vec3(1, 0.599, 0.281)
    .mul(flux.x)
    .add(vec3(0.481, 0.741, 0.962).mul(flux.y))
    .add(vec3(0.397, 0.227, 0.108).mul(reading));
}

function terraceSky() {
  const clearance = float(4.5).sub(positionGeometry.y).max(0);
  const recess = float(1.62).sub(positionGeometry.z).max(0);
  const skyView = clearance.div(vec2(clearance, recess).length().max(0.01));
  const catchment = normalGeometry.y.max(0).mul(0.735).add(normalGeometry.z.abs().mul(0.39));
  const bounce = positionGeometry.z.smoothstep(0, 0.66).mul(0.59).add(0.41);
  return varying(
    catchment.mul(skyView).mul(bounce).mul(recess.smoothstep(0.18, 0.84)),
  ).setInterpolation('perspective', 'centroid');
}

export function terraceLight(map: DataTexture, daylight: Node<'float'>, glancing: Node<'float'>) {
  const bay = convert(referenceAttribute('instanceCell', 'vec2'), 'vec2') as Node<'vec2'>;
  const uv = bay.add(vec2(0.5, 0.69)).div(vec2(bayRepeat, 24));
  const source = suiteLamp(texture(map, uv).level(float(2)).gb, suiteIdentity(bay).reading);
  const facing = normalGeometry.y.max(0).add(normalGeometry.z.abs().mul(0.26));
  const sill = positionGeometry.y.smoothstep(0, 0.78).mul(0.86).add(0.14);
  const nearGlass = positionGeometry.z.smoothstep(0.02, 0.795).oneMinus().mul(sill);
  const spill = varying(source.mul(nearGlass.mul(facing))).setInterpolation(
    'perspective',
    'centroid',
  );
  const ambient = mix(vec3(0.162, 0.21, 0.32), vec3(0.602, 0.705, 0.86), daylight);
  return ambient
    .mul(terraceSky())
    .mul(glancing.mul(0.43).add(1))
    .add(spill.mul(daylight.oneMinus().mul(0.94)));
}
