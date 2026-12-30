import {
  atan,
  float,
  mix,
  modelViewMatrix,
  positionLocal,
  positionViewDirection,
  refract,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { axis, bed, pitch, shoulder, thickness, wetFace } from '@/plugins/sdk/pool/shaft-parts';
import { liningDistance, seals } from '@/plugins/sdk/pool/shaft-port';

export function immersedWall() {
  const eye = vec4(positionViewDirection, 0).mul(modelViewMatrix).xyz.normalize();
  const origin = positionLocal.sub(vec3(0, 0, axis));
  const outward = vec3(origin.x, 0, origin.z).div(origin.xz.length().max(0.001));
  const front = origin.add(outward.mul(float(wetFace + thickness).sub(origin.xz.length())));
  const resin = refract(eye.negate(), outward, 1 / 1.49);
  const inner = front.add(resin.mul(float(thickness).div(outward.dot(resin).negate().max(0.65))));
  const normal = vec3(inner.x, 0, inner.z).div(inner.xz.length().max(0.001));
  const water = refract(resin, normal, 1.49 / 1.333);
  const distance = liningDistance(inner, water);
  const wall = inner.add(water.mul(distance));
  const rise = wall.y.sub(shoulder);
  const edge = seals(inner.add(vec3(0, 0, axis))).edge;
  const frontEdge = seals(front.add(vec3(0, 0, axis))).edge;
  const course = rise.div(pitch).fract().sub(0.5).abs().mul(pitch);
  const x = wall.x.add(9).max(0);
  const projected = rise.add(x.mul(0.42)).div(pitch).fract().sub(0.5).abs().mul(pitch);
  const depth = rise
    .add(x.mul(0.42))
    .smoothstep(-pitch * 5, 0.21)
    .mul(rise.add(x.mul(0.42)).smoothstep(-0.29, 1.76).oneMinus());
  const cone = projected
    .max(wall.z.add(x.mul(0.135)).abs())
    .sub(1.735)
    .div(x.mul(0.099).add(0.135))
    .smoothstep(-1, 1)
    .oneMinus()
    .mul(depth);
  const angle = atan(wall.x.add(0.00001), wall.z.negate()).div(2 * Math.PI);
  const stave = angle.mul(192);
  const row = rise.add(rise.max(0).mul(Math.hypot(1, 5.5 / 6) - 1)).mul(34 / pitch);
  const grid = vec2(stave.add(row.floor().mul(0.5).fract()), row);
  const detail = vec2(stave, row).fwidth().length().smoothstep(0.11, 0.48).oneMinus();
  const grout = grid.fract().sub(0.5).abs();
  const tile = grout.x.max(grout.y).smoothstep(0.437, 0.499).mul(detail);
  const line = course
    .sub(pitch / 2 - 0.118)
    .div(rise.fwidth().max(0.001))
    .smoothstep(-0.5, 0.5)
    .mul(rise.smoothstep(0.1, 0.6).oneMinus());
  const neck = rise.smoothstep(-0.22, 5.9);
  const surface = rise
    .smoothstep(5.935, 5.99)
    .mul(wall.xz.length().smoothstep(3.24, 3.56).oneMinus());
  const pressure = wall.y.smoothstep(bed - 2, shoulder + 7);
  const variation = grid.floor().dot(vec2(12.454, 86.903)).sin().mul(174.03).fract().sub(0.5);
  const light = wall.z.mul(-0.049).add(wall.x.mul(0.02)).add(0.735);
  const rays = water.y.smoothstep(-0.38, 0.56).mul(1.18).add(0.264);
  const beam = cone.mul(2.8).add(0.74).mul(light.max(0.126));
  const interior = vec3(0.037, 0.145, 0.167)
    .mul(beam)
    .mul(variation.mul(detail).mul(0.28).add(1))
    .mul(pressure.mul(0.91).add(0.23))
    .mul(tile.mul(-0.512).add(1))
    .mul(line.mul(-0.81).add(1))
    .mul(neck.mul(-0.731).add(1))
    .add(vec3(0.216, 0.64, 0.764).mul(surface));
  const attenuation = distance.mul(-0.049).exp();
  const fog = vec3(0.006, 0.054, 0.074).mul(pressure.mul(0.916).add(0.185)).mul(rays);
  const seal = edge.smoothstep(-0.035, 0.114).mul(0.858).add(0.086);
  const inv = water.xz.dot(water.xz).max(0.0001);
  const span = inner.x.mul(water.z).sub(inner.z.mul(water.x)).abs().div(inv.sqrt());
  const from = inner.xz.dot(water.xz).negate().div(inv);
  const width = span.fwidth().max(0.0005);
  const strand = span
    .sub(0.016)
    .div(width)
    .add(0.5)
    .clamp()
    .oneMinus()
    .min(float(0.032).div(width))
    .mul(distance.sub(from).smoothstep(0.02, 0.08));
  const fogged = mix(fog, interior, attenuation);
  const guide = mix(fogged, vec3(0.236, 0.247, 0.118), strand.mul(0.73));
  const rebate = edge.sub(0.031).div(0.011).pow2().add(1).reciprocal();
  const scatter = vec3(0.012, 0.084, 0.123).mul(rebate).mul(rays);
  const rebateGlow = frontEdge.sub(0.028).div(0.019).pow2().add(1).reciprocal();
  const gasket = frontEdge.smoothstep(0.004, 0.039);
  const release = edge.smoothstep(0.38, 1.36).mul(0.23).add(0.77);
  const rimLight = vec3(0.17, 0.273, 0.287).mul(rebateGlow).mul(rays);
  return guide.mul(seal).mul(release).add(scatter).add(rimLight).mul(gasket);
}
