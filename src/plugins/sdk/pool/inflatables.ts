import * as T from 'three/webgpu';
import {
  attribute,
  mat3,
  mix,
  modelViewMatrix,
  normalLocal,
  positionLocal,
  positionViewDirection,
  reflect,
  uniform,
  vec3,
  vec4,
} from 'three/tsl';
import type { VehicleContext } from '../index';
import { board } from './inflatable-board';
import { boardInk, wetFilm } from './inflatable-finish';
import { ring, ball } from './inflatable-skins';
import { poolIrradiance } from './irradiance';
import { waterDatum } from './pool-entry';
import { poolPrecision } from './precision';
import { refractingSolid } from './refracting-solid';
import { focusAt } from './shell-caustic';
import { shellDimensions } from './shell-dimensions';
import { roomGloss } from './shell-finish';
import { roomShade } from './shell-light';

const forms = { ring, ball, board, grips: () => ring(true) };
type Kind = 'ring' | 'ball' | 'board';
const height = { ring: 0.096, ball: 0.18, board: 0.015 };
const swatches = [
  [0x24968e, 0xf7a448, 0xfff3d7],
  [0xf0603e, 0x229994, 0xffefcf],
  [0xf9ac39, 0xe14b2f, 0xfff3da],
].map((row) => new T.Matrix3().fromArray(row.flatMap((c) => new T.Color(c).toArray())));
const paint = new WeakMap<T.Object3D, T.Matrix3>();
const sets = new WeakMap<VehicleContext, ReturnType<typeof fleet>>();

function fleet(ctx: VehicleContext) {
  const material = ctx.bag.track(
    new T.MeshStandardNodeMaterial({ name: 'Pool · floating equipment' }),
  );
  material.contextNode = poolPrecision();
  const day = uniform(1).onRenderUpdate(() =>
    T.MathUtils.smoothstep(ctx.lighting.sunElevation, -9, 19),
  );
  const palette = uniform(new T.Matrix3()).onObjectUpdate(
    ({ object }) => (object && paint.get(object)) ?? swatches[0]!,
  );
  const local = new T.Matrix4();
  const pose = uniform(local).onObjectUpdate(({ object }) =>
    object?.parent ? local.multiplyMatrices(object.parent.matrix, object.matrix) : local.identity(),
  );
  const p = pose.mul(vec4(positionLocal, 1)).xyz.toVar();
  const basis = mat3(pose);
  const n = basis.mul(normalLocal).normalize();
  const gi = poolIrradiance(ctx, n, day, p);
  const wet = p.y.smoothstep(waterDatum - 0.03, waterDatum + 0.015).oneMinus();
  const coat = attribute('coat', 'vec4');
  const film = wetFilm(ctx, coat.a);
  const ink = boardInk(ctx, coat.xyz, film.foam);
  const tint = palette
    .mul(ink)
    .mul(film.color)
    .mul(mix(vec3(1), vec3(0.72, 0.91, 0.96), wet));
  const rough = film.rough.add(wet.mul(0.16));
  const gloss = roomGloss(
    shellDimensions(ctx).height,
    film.detail,
    rough,
    day,
    vec3(0.038),
    p,
    basis,
  );
  const light = gi.diffuse(
    vec3(0.256, 0.342, 0.387)
      .mul(day)
      .add(vec3(0.12, 0.091, 0.064)),
  );
  const reflected = reflect(positionViewDirection.negate(), film.detail);
  const ray = basis.mul(vec4(reflected, 0).mul(modelViewMatrix).xyz).normalize();
  const clearance = p.y.sub(waterDatum).max(0);
  const reach = clearance.div(ray.y.negate().max(0.08));
  const hit = p.xz.add(ray.xz.mul(reach));
  const glint = focusAt(hit, clearance)
    .mul(ray.y.negate().smoothstep(0.11, 0.78))
    .mul(rough.oneMinus());
  const water = vec3(0.043, 0.107, 0.148)
    .mul(n.y.negate().clamp().add(glint.mul(1.16)))
    .mul(day.mul(0.77).add(0.23));
  const opening = vec3(-7.119, 2.77, p.z.clamp(-7.4, 5.9)).sub(p).normalize();
  const facing = n.dot(opening);
  const skylight = facing.mul(0.103).add(0.096).add(n.y.mul(0.055)).max(0.01);
  const scatter = vec3(1.074, 0.931, 0.784).mul(skylight).mul(day).mul(film.foam.mul(0.33).add(1));
  const line = p.y.sub(waterDatum).smoothstep(-0.015, 0.027).mul(0.36).add(0.64);
  material.colorNode = tint.mul(roomShade(ctx, p));
  material.roughnessNode = rough;
  material.normalNode = film.detail;
  material.aoNode = gi.occlusion;
  material.emissiveNode = tint
    .mul(light.add(water).add(scatter))
    .mul(line)
    .add(gloss.mul(wet.mul(-0.87).add(1)));
  refractingSolid(material, p, basis);
  const geometry: Partial<Record<keyof typeof forms, T.BufferGeometry>> = {};
  ctx.bag.add(() => sets.delete(ctx));
  return { material, geometry };
}

export function createInflatable(ctx: VehicleContext, kind: Kind, variant: number): T.Object3D {
  let kit = sets.get(ctx);
  if (!kit) {
    kit = fleet(ctx);
    sets.set(ctx, kit);
  }
  const color = T.MathUtils.euclideanModulo(variant, swatches.length);
  const shape = kind === 'ring' && color === 0 ? 'grips' : kind;
  const g = (kit.geometry[shape] ??= ctx.bag.track(forms[shape]()));
  const root = new T.Group();
  root.name = 'Pool · ' + kind;
  const mesh = new T.Mesh(g, kit.material);
  paint.set(mesh, swatches[color]!);
  mesh.name = kind === 'board' ? 'Laminated EVA' : 'Welded vinyl';
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.position.y = height[kind];
  return root.add(mesh);
}
