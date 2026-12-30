import * as T from 'three/webgpu';
import {
  attribute,
  float,
  mix,
  modelViewMatrix,
  normalLocal,
  positionLocal,
  positionViewDirection,
  reflect,
  texture,
  uv,
  vec2,
  vec3,
  vec4,
  vertexColor,
} from 'three/tsl';
import type { VehicleContext } from '../index';
import { Kit } from './club-kit-parts';
import { poolIrradiance } from './irradiance';
import { poolPrecision } from './precision';
import { roomShade } from './shell-light';
import { camera } from './orbit-table-camera';
import { fieldNotes, recordCard } from './orbit-table-paper';
import { teacup, tether } from './orbit-table-personal';
import { shadowPlane, table, tableShadow, tabletopVisibility } from './orbit-table-shadow';

function surrounding(ray: T.Node<'vec3'>, rough: T.Node<'float'>) {
  const p = positionLocal;
  const run = p.z.add(9.82).div(ray.z.negate().max(0.032));
  const hit = p.add(ray.mul(run)).toVar();
  const t = hit.y.sub(0.24).div(11.7);
  const post = hit.x
    .add(5.08)
    .add(t.mul(2.46))
    .abs()
    .min(hit.x.sub(4.04).sub(t.mul(1.48)).abs());
  const gap = hit.x
    .add(2.975)
    .abs()
    .sub(9.665)
    .max(hit.y.sub(6.09).abs().sub(5.85))
    .max(float(0.115).sub(post));
  const width = rough.pow2().mul(run).add(0.03);
  const clear = gap
    .div(width)
    .smoothstep(-1, 1)
    .oneMinus()
    .mul(ray.z.negate().smoothstep(0.08, 0.39));
  const desk = p.xz
    .sub(vec3(...table).xz)
    .add(ray.xz.mul(p.y.sub(table[1]).div(ray.y.negate().max(0.01))));
  const down = desk
    .length()
    .smoothstep(0.37, 0.46)
    .oneMinus()
    .mul(ray.y.negate().smoothstep(0.013, 0.09));
  const inside = mix(vec3(0.087, 0.085, 0.08), vec3(0.271, 0.127, 0.052), down);
  const pane = mix(
    vec3(0.49, 0.692, 0.781),
    vec3(0.043, 0.093, 0.158),
    ray.y.smoothstep(-0.22, 0.38),
  );
  const radius = float(4.98).sub(p.y).div(ray.y.max(0.03));
  const ceiling = p.add(ray.mul(radius));
  const strip = ceiling.x
    .add(11.58)
    .pow2()
    .add(ceiling.z.sub(0.325).abs().sub(5.475).pow2())
    .sqrt();
  const halo = rough.pow2().mul(radius).mul(0.58).add(0.131);
  const glint = strip.div(halo).smoothstep(0.4, 1.45).oneMinus().mul(0.131).div(halo);
  return mix(inside, pane, clear).add(vec3(2.68, 1.61, 0.79).mul(glint));
}

function gripGrain(ctx: VehicleContext) {
  const dots = new Uint8Array(64 * 64);
  let seed = 1393;
  for (let i = 0; i < dots.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    dots[i] = seed >>> 24;
  }
  const map = ctx.bag.track(new T.DataTexture(dots, 64, 64, T.RedFormat));
  map.name = 'Selene · pebbled leather';
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  const p = positionLocal.sub(vec3(...table));
  return texture(map, p.xy.add(vec2(0.74, 0.37).mul(p.z)).mul(21)).r.sub(0.5);
}

export function addOrbitTable(ctx: VehicleContext, room: T.Group): void {
  if (ctx.id !== 'selene' || ctx.bag.isDisposed) return;
  const k = new Kit();
  const yaw = -0.66;
  camera(k, k.item([0.06, 0, -0.135], yaw));
  tether(k, [
    0.06 - 0.072 * Math.cos(yaw) + 0.002 * Math.sin(yaw),
    0.054,
    -0.135 + 0.072 * Math.sin(yaw) + 0.002 * Math.cos(yaw),
  ]);
  recordCard(k, k.item([-0.091, 0, 0.137], -1.278));
  teacup(k.item([0.122, 0, 0.101], 0.485));

  const material = ctx.bag.track(
    new T.MeshStandardNodeMaterial({ name: 'Selene · photographer’s table' }),
  );
  material.contextNode = poolPrecision();
  const solid = new T.Mesh(ctx.bag.track(k.geometry()), material);
  solid.name = material.name;
  const shadow = tableShadow(ctx, solid);
  solid.geometry.translate(...table);
  solid.receiveShadow = true;
  const finish = attribute('finish', 'vec2');
  const normal = normalLocal.normalize();
  const paper = fieldNotes(ctx);
  const ink = paper ? mix(vec3(1), texture(paper, uv()).rgb, uv().x.smoothstep(-1, 0)) : vec3(1);
  const leather = finish.x.smoothstep(0.57, 0.67).mul(finish.x.smoothstep(0.69, 0.741).oneMinus());
  const grain = gripGrain(ctx).mul(leather).toVar();
  const pigment = vertexColor().rgb.mul(ink).mul(grain.mul(0.37).add(1)).toVar();
  const eye = vec4(positionViewDirection, 0).mul(modelViewMatrix).xyz.normalize();
  const ray = reflect(eye.negate(), normal).toVar();
  const fresnel = normal.dot(eye).abs().oneMinus().pow(5);
  const base = mix(vec3(0.041), pigment, finish.y);
  const luster = mix(base, vec3(1), fresnel).mul(finish.x.smoothstep(0.16, 0.68).oneMinus());
  const gi = poolIrradiance(ctx, normal, float(1));
  const bounced = gi.diffuse(vec3(0.18, 0.247, 0.27));
  material.colorNode = pigment.mul(roomShade(ctx)).mul(tabletopVisibility(shadow));
  material.roughnessNode = finish.x.sub(grain.mul(0.18));
  material.metalnessNode = finish.y;
  material.aoNode = gi.occlusion;
  material.emissiveNode = pigment
    .mul(bounced)
    .mul(finish.y.mul(-0.74).add(1))
    .add(surrounding(ray, finish.x).mul(luster));
  const shade = shadowPlane(ctx, shadow);
  room.add(solid, shade);
  ctx.bag.add(() => room.remove(solid, shade));
}
