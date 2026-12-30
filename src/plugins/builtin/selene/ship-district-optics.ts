import {
  dot,
  float,
  fwidth,
  mix,
  modelViewMatrix,
  normalLocal,
  normalView,
  positionLocal,
  positionViewDirection,
  reflect,
  smoothstep,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { earthReturn } from './ship-district-glazing';
import type { VehicleContext } from '@/plugins/sdk';
import { paintedColor } from '@/plugins/sdk/surface';
import { objectiveGlass } from './ship-surfaces';
import { orbit } from './ship-district-kit';
import { observationZ } from './ship-district-rooms';

function frameReturn() {
  const p = positionLocal;
  const radial = p.x
    .greaterThan(0)
    .select(vec2(1, 0), vec2(-0.5, p.y.sign().mul(Math.sqrt(3) / 2)));
  const tangent = vec2(radial.y.negate(), radial.x);
  const view = vec4(positionViewDirection, 0).mul(modelViewMatrix).xyz.normalize();
  const ray = reflect(view.negate(), normalLocal.normalize());
  const run = p.z.sub(observationZ - 46).div(ray.z.negate().max(0.09));
  const hit = p.xy.add(ray.xy.mul(run));
  const x = dot(hit, tangent).abs();
  const y = float(orbit).sub(dot(hit, radial));
  const base = y.add(7.4).abs();
  const edge = x.sub(43.5).abs();
  const frame = edge
    .sub(3.1)
    .max(y.sub(22).abs().sub(29))
    .min(base.sub(2.7).max(x.sub(55)));
  const footprint = fwidth(frame).max(0.32);
  const weight = smoothstep(footprint.negate(), footprint, frame).oneMinus();
  const facing = smoothstep(0.15, 0.55, ray.z.negate()).mul(smoothstep(0.1, 2, run));
  const trim = smoothstep(0.36, 1.5, edge.sub(2.26).abs().min(base.sub(1.43).abs())).oneMinus();
  return weight.mul(facing).mul(trim.mul(0.67).add(0.33));
}

export function observationGlass(ctx: VehicleContext) {
  const glass = objectiveGlass(ctx);
  glass.name = 'Selene · observation decks';
  glass.transparent = true;
  glass.depthWrite = false;
  glass.specularIntensity = 0.81;
  glass.metalness = 0.014;
  const st = uv();
  const edge = st.min(st.oneMinus());
  const rim = smoothstep(0.002, 0.06, edge.x.min(edge.y)).oneMinus();
  const fresnel = dot(normalView, positionViewDirection).abs().clamp().oneMinus().pow(3);
  const reflectance = frameReturn();
  const bumper = positionLocal.z.lessThan(observationZ - 40).select(1, 0);
  const frame = vec3(0.24, 0.34, 0.43).mul(reflectance);
  const sky = earthReturn(ctx).mul(fresnel.mul(0.47).add(0.24)).mul(reflectance.oneMinus());
  const coat = vec3(0.028, 0.056, 0.084).mul(st.y.mul(0.49).add(0.75)).mul(bumper.mul(-0.6).add(1));
  glass.emissiveNode = coat
    .add(sky)
    .add(frame)
    .add(vec3(0.026, 0.047, 0.062).mul(rim));
  glass.roughnessNode = mix(0.095, 0.255, rim).add(bumper.mul(0.071));
  glass.colorNode = paintedColor.rgb.mul(0.43);
  glass.opacityNode = fresnel
    .mul(0.42)
    .add(rim.mul(0.135))
    .add(reflectance.mul(0.13))
    .add(mix(0.238, 0.126, bumper))
    .min(0.78);
  return glass;
}
