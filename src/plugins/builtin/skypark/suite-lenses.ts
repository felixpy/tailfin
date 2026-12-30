import * as T from 'three/webgpu';
import {
  float,
  mix,
  modelViewMatrix,
  normalLocal,
  positionLocal,
  positionViewDirection,
  reflect,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { reflection } from '@/plugins/sdk/surface';
import { type ShipContext } from './spec';
import { promenadeDay } from './promenade-envelope-finish';
import { roomProbe, reflectedRoom } from './suite-field';
import { opticalElements, scopeAxis } from './suite-scope';
import { Joinery } from './suite-kit';

export function scopeGlass(ctx: ShipContext, room: T.Group) {
  const k = new Joinery();
  opticalElements(k);
  const lens = ctx.bag.track(new T.MeshBasicNodeMaterial({ name: 'Suite · coated optics' }));
  const day = promenadeDay(ctx);
  const { room: probe } = roomProbe(ctx);
  const n = normalLocal.normalize();
  const eye = vec4(positionViewDirection, 0).mul(modelViewMatrix).xyz.normalize();
  const ray = reflect(eye.negate(), n);
  const diffuse = reflectedRoom(probe, ray, float(0.084), day, 0.604);
  const dist = positionLocal.z.add(3.105).div(ray.z.negate().max(0.001));
  const hit = positionLocal.xy.add(ray.xy.mul(dist));
  const window = hit.x
    .abs()
    .smoothstep(2.304, 2.354)
    .oneMinus()
    .mul(hit.y.smoothstep(0.036, 0.093))
    .mul(hit.y.smoothstep(2.915, 2.978).oneMinus())
    .mul(ray.z.negate().smoothstep(0.02, 0.11));
  const incident = reflection(ctx.reflectSky, [0.174, 0.311, 0.388]);
  const exterior = incident.mul(0.584).add(vec3(0.021, 0.054, 0.078).mul(day));

  const axis = vec3(scopeAxis);
  const axial = eye.dot(axis);
  const tangent = eye.sub(axis.mul(axial));
  const height = axis.cross(vec3(0, 1, 0)).normalize();
  const inPlane = vec2(tangent.dot(height), tangent.dot(height.cross(axis)));
  const disc = uv().mul(2).sub(1);
  const r = disc.length();
  const pupil = disc.sub(inPlane.mul(1.55)).length();
  const aperture = pupil
    .smoothstep(0.125, 0.372)
    .oneMinus()
    .mul(axial.negate().smoothstep(0.721, 0.973));
  const sweep = disc.add(inPlane.mul(0.742)).add(vec2(-0.414, -0.493)).length();
  const coating = mix(
    vec3(0.038, 0.017, 0.098),
    vec3(0.012, 0.125, 0.183),
    sweep.smoothstep(0.57, 1.59),
  );
  const edge = sweep.sub(0.704).abs();
  const film = coating.mul(edge.mul(4.59).pow2().add(1).reciprocal()).mul(0.742);
  const shade = r.smoothstep(0.73, 1).mul(-0.943).add(1);
  const glint = n.dot(eye).abs().clamp().oneMinus().pow(4);
  const inner = vec3(0.007, 0.022, 0.038)
    .add(film)
    .add(vec3(0.027, 0.053, 0.075).mul(aperture));
  const light = mix(diffuse.mul(vec3(0.129, 0.192, 0.28)), exterior, window);
  lens.colorNode = inner
    .mul(day.mul(0.82).add(0.18))
    .mul(shade)
    .add(light.mul(glint.mul(0.91).add(1)))
    .add(vec3(0.134, 0.256, 0.293).mul(glint));
  k.bake(ctx, room, lens, 'Suite · survey objective and eyepieces');
}
