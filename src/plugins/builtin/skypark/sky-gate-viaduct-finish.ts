import type { DataTexture, MeshStandardNodeMaterial, Node } from 'three/webgpu';
import {
  cameraPosition,
  dot,
  fwidth,
  mix,
  modelWorldMatrixInverse,
  normalWorld,
  positionLocal,
  positionWorld,
  reflect,
  texture,
  uv,
  vec2,
  vec3,
  vec4,
  vertexColor,
} from 'three/tsl';
import type { HullReflection } from './sky-gate-reflection';
import { bayWidth, storey } from './sky-gate-cabins';
import { parcels } from './sky-gate-districts';
import { channelScale, spanX } from './sky-gate-span';

export const pullStation = 16;
export const toeStation = 24;
export const transomStation = 32;
export const elevatorStation = 48;

function band(distance: Node<'float'>, radius: number) {
  const pixel = fwidth(distance).max(0.0006);
  return distance
    .abs()
    .negate()
    .add(radius)
    .div(pixel)
    .add(0.5)
    .clamp()
    .mul(pixel.smoothstep(radius * 2, radius * 6).oneMinus());
}

function forecourt(slope: Node<'vec2'>, sun: Node<'float'>, mirror: HullReflection) {
  const site = parcels.find((lot) => lot.use === 'station' && lot.x < 0 && lot.z < 0 && lot.y > 0);
  if (!site) return mirror.reflected;
  const distance = positionLocal.x.negate().add(spanX(site.x - site.half));
  const p = positionLocal.zy.add(slope.mul(distance)).sub(vec2(site.z, site.y));
  const height = 1.08 + storey * (2 + Math.floor((site.half * channelScale) / 6));
  const pitch = site.run / Math.max(2, Math.round(site.run / (2 * bayWidth)));
  const outside = p.x.abs().sub(site.run).max(p.y.sub(height)).max(p.y.negate());
  const hit = outside.smoothstep(-0.43, 0.43).oneMinus().mul(distance.smoothstep(0, 1));
  const post = p.x.div(pitch).fract().sub(0.5).abs().negate().add(0.5).mul(pitch);
  const cast = post.smoothstep(0.13, 0.62).oneMinus().mul(p.x.abs().smoothstep(6.8, 7.4));
  const level = p.y.sub(1.08).div(storey);
  const rail = level
    .fract()
    .sub(0.48)
    .abs()
    .smoothstep(0.34, 0.51)
    .mul(level.smoothstep(1.85, 2.09));
  const glazing = vec3(0.143, 0.099, 0.075).mul(rail.mul(-0.62).add(1));
  const roof = p.y.sub(height).abs().smoothstep(0.24, 0.82).oneMinus();
  const ledge = band(p.y.sub(0.84 + 2 * storey), 0.28);
  const surface = mix(glazing, vec3(0.49, 0.432, 0.373).mul(sun), ledge.max(roof).max(cast));
  return mix(mirror.reflected, surface, hit);
}

export function vestibuleFinishes(
  crystalDoors: MeshStandardNodeMaterial,
  alloyDoors: MeshStandardNodeMaterial,
  mirror: HullReflection,
  detail: DataTexture,
  day: Node<'float'>,
) {
  const p = uv().mul(vec2(1248, 912));
  const u = p.x.abs(),
    h = p.y;
  const view = positionWorld.sub(cameraPosition).normalize();
  const ray = modelWorldMatrixInverse.mul(vec4(reflect(view, normalWorld), 0)).xyz;
  const slope = ray.zy.div(ray.x.abs().max(0.035));
  const sun = day.mul(0.92).add(0.08);
  const horizon = h.add(slope.y.mul(146)).smoothstep(-1.3, 1.3);
  const shade = h.add(slope.y.mul(6.25)).smoothstep(7.87, 8.1);
  const ceiling = p.add(slope.mul(5.48));
  const slot = band(ceiling.y.sub(7.91), 0.039)
    .mul(ceiling.x.abs().smoothstep(4.96, 5.03))
    .mul(ceiling.x.abs().smoothstep(16.2, 16.34).oneMinus());
  const stone = vec3(0.39, 0.31, 0.246)
    .mul(sun)
    .mul(h.add(slope.y.mul(5.8)).smoothstep(-1.2, 0).mul(0.7).add(0.3));
  const distant = forecourt(slope, sun, mirror);
  const scene = mix(mix(stone, distant, horizon), vec3(0.089, 0.05, 0.035), shade).add(
    vec3(1, 0.63, 0.29).mul(slot).mul(2.2),
  );

  const grip = p.add(slope.mul(0.155));
  const radius = grip.x.abs().sub(0.215).div(slope.x.mul(slope.x).add(1).sqrt());
  const handle = band(radius, 0.03)
    .mul(grip.y.sub(1.35).abs().smoothstep(0.68, 0.692).oneMinus())
    .mul(positionLocal.x.mul(ray.x).lessThan(0).select(1, 0));
  const washer = vec2(u.sub(0.215), h.sub(1.35).abs().sub(0.56)).length();
  const contact = washer.smoothstep(0.055, 0.085).oneMinus();
  const rail = band(h.sub(1.314), 0.022).mul(u.smoothstep(4.04, 4.17).oneMinus());
  const rim = radius.add(0.012).abs().smoothstep(0.002, 0.009).oneMinus();
  const shimmer = mix(scene, vec3(1, 0.67, 0.38).mul(rim.add(0.23)), handle);
  const reflection = mirror.grazing.mul(0.68).add(0.118);
  const tint = reflection
    .add(0.056)
    .add(rail.mul(0.378))
    .add(handle.mul(0.11))
    .add(contact.mul(0.78))
    .min(0.94);
  crystalDoors.forceSinglePass = true;
  crystalDoors.opacityNode = tint;
  crystalDoors.envMapIntensity = 0.15;
  crystalDoors.colorNode = vec3(0.012, 0.029, 0.035);
  crystalDoors.roughnessNode = mix(0.092, 0.489, rail);
  crystalDoors.emissiveNode = shimmer
    .mul(reflection)
    .mul(contact.oneMinus())
    .add(vec3(0.356, 0.363, 0.332).mul(rail).mul(sun.mul(0.6).add(0.4)))
    .div(tint);

  const leaf = p.x.greaterThan(elevatorStation - 2);
  const header = p.x.sub(transomStation).abs().lessThan(5);
  const toe = p.x.sub(toeStation).abs().lessThan(1.5);
  const pull = p.x.sub(pullStation).abs().lessThan(1);
  const layer = texture(detail, p.mul(vec2(0.052, 1.07))).a;
  const hair = texture(detail, p.mul(vec2(0.19, 5.73))).a;
  const grain = layer.mul(0.26).add(hair.mul(0.46)).add(0.55);
  const warm = vec3(1, 0.682, 0.406);
  const angle = dot(normalWorld, view).abs().min(1);
  const edge = angle.oneMinus().pow(3);
  const strip = ray.z.sub(0.572).div(pull.select(0.215, 0.49));
  const glint = strip.mul(strip).negate().exp();
  const edgeLight = ray.x.mul(positionLocal.x).negate().smoothstep(-50, 85);
  const brass = warm
    .mul(glint.mul(1.55).mul(edgeLight).add(0.058).add(edge.mul(0.81)))
    .add(vec3(0.105, 0.143, 0.208).mul(sun).mul(ray.z.negate().clamp()));
  const brushed = warm
    .mul(glint.mul(0.147).add(0.103))
    .add(vec3(0.224, 0.276, 0.34).mul(edge).mul(sun));
  const slant = ray.z.add(p.x.sub(transomStation).mul(0.211)).mul(2.75);
  const shine = slant.mul(slant).negate().exp();
  const lip = h.sub(3.125).abs().mul(-24).exp();
  const trim = warm.mul(shine.mul(0.38).add(0.077).add(lip.mul(1.1)));
  const radiusLight = p.x.sub(toeStation).mul(0.424).add(ray.z).mul(2.2);
  const roll = h.sub(0.266).abs().mul(-123).exp();
  const plate = warm
    .mul(radiusLight.mul(radiusLight).negate().exp().add(0.28))
    .mul(roll.mul(1.2).add(h.mul(0.69)).add(0.087));
  const x = p.x.sub(elevatorStation);
  const v = h.sub(3.217).abs();
  const cx = x.sub(0.643);
  const cone = cx.div(v.mul(0.49).add(0.119));
  const pool = cone.mul(cone).mul(-1.75).exp().mul(v.mul(-3.32).exp().mul(1.74));
  const beam = cx.add(ray.z.mul(0.197)).mul(2.94);
  const line = beam.mul(beam).negate().exp();
  const lift = warm
    .mul(pool.add(line.mul(0.103)).add(h.mul(-6.2).exp().mul(0.15)).add(0.082))
    .add(vec3(0.045, 0.056, 0.071).mul(sun));
  const illumination = leaf.select(
    lift,
    header.select(trim, toe.select(plate, pull.select(brass, brushed))),
  );
  const finish = vertexColor().rgb;
  alloyDoors.envMapIntensity = 0.42;
  alloyDoors.colorNode = vec3(grain.mul(pull.select(0.61, 0.86)));
  alloyDoors.roughnessNode = grain.mul(-0.26).add(pull.select(0.454, 0.634)).clamp(0.14, 0.46);
  alloyDoors.emissiveNode = illumination.mul(grain).mul(finish);
  return { crystalDoors, alloyDoors };
}
