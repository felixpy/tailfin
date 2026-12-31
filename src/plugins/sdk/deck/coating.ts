import * as T from 'three/webgpu';
import {
  attribute,
  int,
  mix,
  modelViewMatrix,
  normalLocal,
  normalMap,
  positionViewDirection,
  reflect,
  texture,
  uv,
  varying,
  vec2,
  vec3,
  vec4,
  vertexColor,
} from 'three/tsl';
import type { VehicleContext } from '../index';
import { grain as createGrain } from './grain';
import { galleryFinishes } from './gallery-finishes';
import { galleryLight } from './gallery-light';
import type { Screen } from './plan';

export function galleryMaterial(ctx: VehicleContext, doors: Screen = { card: 0, lift: 0 }) {
  const surfaces = createGrain(ctx);
  const mat = ctx.bag.track(new T.MeshBasicNodeMaterial({ name: 'Transfer gallery' }));
  const coat = attribute('coat', 'vec4');
  galleryFinishes(ctx, surfaces);
  const oak = coat.z.sub(3).abs().step(0.25).oneMinus();
  const metalLayer = coat.z.sub(1).abs().step(0.25).oneMinus();
  const stone = coat.z.sub(5).abs().step(0.25).oneMinus();
  const base = mix(vec2(1), vec2(0.392, 0.223), metalLayer);
  const board = mix(base, vec2(1.46 / 1.06, 0.17 / 0.46), oak);
  const coords = uv().mul(mix(board, vec2(0.43, 0.23).mul(0.696), stone));
  const sample = texture(surfaces, coords).depth(int(coat.z.add(0.5)));
  const grain = coords.y.mul(373).add(sample.r.mul(5.7));
  const envelope = grain.fwidth().smoothstep(0.127, 0.682).oneMinus().mul(oak.max(metalLayer));
  const thread = grain.floor().mul(0.75487767).add(coords.x.mul(4.739));
  const bark = thread.fract().mul(42.634).sin().mul(grain.fract().mul(Math.PI).sin());
  const grit = bark.mul(envelope);
  const dye = vertexColor().rgb.mul(
    sample.r
      .sub(0.802)
      .mul(oak.mul(0.631).add(1.915))
      .add(1)
      .add(grit.mul(0.091))
      .clamp(0.41, 1.51),
  );
  const r = coat.x.add(sample.g.sub(0.5).mul(0.575)).add(grit.mul(0.085)).clamp(0.143, 0.96);
  const metal = coat.y;
  const relief = normalMap(vec3(sample.b, sample.a.add(grit.mul(0.014)), 1));
  const bump = vec4(relief, 0).mul(modelViewMatrix).xyz.normalize();
  const n = mix(varying(normalLocal).normalize(), bump, 0.52).normalize();
  const view = vec4(positionViewDirection, 0).mul(modelViewMatrix).xyz.normalize();
  const ray = reflect(view.negate(), n);
  const nn = relief.normalize();
  const facing = nn.dot(positionViewDirection).clamp();
  const { lights, occlusion, shine } = galleryLight(
    n,
    ray,
    r,
    metal,
    facing,
    dye,
    ctx.lighting,
    doors,
    surfaces,
  );
  mat.colorNode = dye
    .mul(lights)
    .add(shine)
    .mul(occlusion)
    .mul(vertexColor().a)
    .add(dye.mul(coat.w));
  return mat;
}
