import * as T from 'three/webgpu';
import {
  attribute,
  float,
  mix,
  modelViewMatrix,
  normalLocal,
  normalMap,
  positionLocal,
  positionViewDirection,
  reflect,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
  vertexColor,
} from 'three/tsl';
import type { VehicleContext } from '../index';
import { pressureGlass, type GlassRoom } from '../pressure-glass';
import { bakePressureProbe } from '../pressure-glass-probe';
import { poolIrradiance } from './irradiance';
import { band } from './orbit-lamp-image';
import { poolPrecision } from './precision';
import type { Finish, Stock } from './shaft-parts';
import { roomGloss } from './shell-finish';
import { roomShade } from './shell-light';
import { cutMap } from './shell-texture';

export const enamel: Stock = ['alloy', 0xece5d4, 0.32, 0.095];
export const deck: Stock = ['alloy', 0xbbb5a4, 0.61, 0.02];
export const bronze: Stock = ['alloy', 0xb69b72, 0.31, 0.72];
export const satin: Stock = ['alloy', 0xe0ca9e, 0.24, 0.81];
export const seat: Stock = ['alloy', 0x4a4942, 0.34, 0.57];
export const seal: Stock = ['alloy', 0x16282b, 0.68, 0.06];
export const cove: Stock = ['lamp', 0xffdeb2, 0, 0, 2.06];
export const pane: Stock = ['acrylic', 0xffffff, 0, 0];

type V = T.Node<'vec3'>;
type F = T.Node<'float'>;

function coves(p: V, normal: V, rough: F, f0: V, albedo: V) {
  const eye = vec4(positionViewDirection, 0).mul(modelViewMatrix).xyz.normalize();
  const n = vec4(normal, 0).mul(modelViewMatrix).xyz.normalize();
  const r = reflect(eye.negate(), n);
  const fresnel = mix(f0, vec3(1), n.dot(eye).clamp().oneMinus().pow(5));
  const height = float(2.45).sub(p.y);
  const distance = height.max(0).div(r.y.max(0.012));
  const hit = p.add(r.mul(distance));
  const blur = rough.pow2().mul(distance).mul(0.45).add(0.002);
  const along = band(hit.z.sub(8.578), 0.554, blur);
  const across = band(hit.x.abs().sub(0.927), 0.014, blur);
  const image = across.mul(along).mul(r.y.smoothstep(0.01, 0.26)).mul(rough.oneMinus());
  const d = vec3(float(0.927).sub(p.x.abs()), height, float(8.578).sub(p.z));
  const local = vec3(d.x.mul(p.x.sign()), d.y, d.z.sub(d.z.clamp(-0.554, 0.554)));
  const d2 = local.dot(local).add(0.014);
  const direct = local.dot(n).max(0).mul(d.y.max(0)).div(d2).mul(0.214).div(d2.sqrt().add(0.22));
  const inCar = height
    .smoothstep(0, 0.043)
    .mul(p.y.smoothstep(-0.15, 0))
    .mul(p.z.smoothstep(7.65, 7.84));
  return vec3(2.06, 1.49, 0.91)
    .mul(inCar)
    .mul(image.mul(fresnel).add(direct.mul(albedo)));
}

function fittings(ctx: VehicleContext, car: T.Group) {
  const mat = ctx.bag.track(
    new T.MeshStandardNodeMaterial({ name: 'Pool · pressure lift fittings' }),
  );
  mat.contextNode = poolPrecision();
  const day = uniform(1).onRenderUpdate(() =>
    T.MathUtils.smoothstep(ctx.lighting.sunElevation, -9, 19),
  );
  const n = normalLocal.normalize();
  const p = positionLocal;
  const offset = new T.Vector3();
  const translation = uniform(offset).onObjectUpdate(({ object }) => {
    offset.set(0, 0, 0);
    for (let part = object; part && part !== car.parent; part = part.parent)
      offset.add(part.position);
    return offset;
  });
  const roomPosition = p.add(translation).toVar();
  const gi = poolIrradiance(ctx, n, day, roomPosition);
  const painted = attribute('finish', 'vec2');
  const basis = vec2(
    mix(p.x, p.z, n.x.abs().smoothstep(0.54, 0.76)),
    mix(p.y, p.z, n.y.abs().smoothstep(0.54, 0.76)),
  );
  const grain = texture(cutMap(ctx, 'metal'), basis.div(vec2(0.19, 0.84)));
  const detail = normalMap(vec3(mix(vec2(0.5), grain.ba, 0.491), 1));
  const rough = painted.x.add(grain.g.sub(0.5).mul(0.279)).clamp(0.17, 0.83);
  const base = vertexColor().rgb.mul(grain.r.mul(0.69).add(0.31));
  const fill = vec3(0.246, 0.327, 0.385)
    .mul(day)
    .mul(n.x.mul(-0.25).add(0.65))
    .add(vec3(0.16, 0.107, 0.067));
  const diffuse = gi.diffuse(fill).mul(painted.y.mul(-0.52).add(1)).mul(base);
  const mirror = mix(vec3(0.039), base, painted.y);
  const reflected = roomGloss(14.5, detail, rough, day, mirror, roomPosition);
  const y = uniform(0).onRenderUpdate(() => car.position.y);
  const local = roomPosition.sub(vec3(0, y, 0));
  const direct = coves(local, detail, rough, mirror, base.mul(painted.y.mul(-0.73).add(1)));
  mat.colorNode = base.mul(roomShade(ctx, roomPosition));
  mat.roughnessNode = rough;
  mat.metalnessNode = painted.y;
  mat.normalNode = detail;
  mat.aoNode = gi.occlusion;
  mat.emissiveNode = diffuse.add(reflected).add(direct);
  return mat;
}

export function liftFinishes(ctx: VehicleContext, car: T.Group) {
  const metal = fittings(ctx, car);
  const lamp = ctx.bag.track(
    new T.MeshBasicMaterial({ name: 'Pool · lift coves', vertexColors: true }),
  );
  let window: T.Material | undefined;
  function glass() {
    const room: GlassRoom = { min: [-1.166, 0, 7.75], max: [1.166, 2.48, 9.433] };
    room.probe = bakePressureProbe(ctx, room, [car]);
    const metric = uv();
    const panel = pressureGlass(ctx, {
      name: 'Pool · lift laminated glass',
      room,
      thickness: 0.017,
      edge: metric.x.min(metric.y),
      exterior: false,
      lights: [-1, 1].map((s) => ({
        center: [s * 0.927, 2.45, 8.578],
        u: [0.014, 0, 0],
        v: [0, 0, 0.554],
        color: [2.06, 1.49, 0.91],
      })),
    });
    panel.contextNode = poolPrecision();
    return panel;
  }
  return (_ctx: VehicleContext, kind: Finish) => {
    if (kind === 'acrylic') return (window ??= glass());
    return kind === 'lamp' ? lamp : metal;
  };
}
