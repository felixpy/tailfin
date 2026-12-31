import { benchTop, chartTable, hallEnd, hallWidth, loungeOffset, plinth } from './gallery-plan';
import { poolPrecision } from './precision';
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
  uniform,
  uv,
  vec3,
  vec4,
  vertexColor,
} from 'three/tsl';
import type { VehicleContext } from '../index';
import { poolIrradiance } from './irradiance';
import { clubStrips } from './club-lanterns';
import { bayCentre } from './club-light';
import { clubOpening } from './shell-caustic';
import { atlas, printChart } from './club-kit-chart';
import { goggles, sunglasses } from './club-kit-glasses';
import { Kit } from './club-kit-parts';
import { gearRack } from './club-kit-rack';
import { slide } from './club-kit-slides';
import { sunCream } from './club-deck-sun';
import { bottle, mug, wristband } from './club-kit-vessels';

function roomReturn(ray: T.Node<'vec3'>, day: T.Node<'float'>, rough: T.Node<'float'>) {
  const p = positionLocal;
  const slope = ray.y.negate().max(0.012);
  const deck = p.add(ray.mul(p.y.div(slope))).toVar();
  const pool = deck.x
    .abs()
    .sub(3.8)
    .max(deck.z.add(1.5).abs().sub(7.5))
    .smoothstep(-0.24, 0.24)
    .oneMinus();
  const inside = deck.x
    .sub(hallWidth)
    .max(deck.x.negate().sub(7.2))
    .max(deck.z.sub(10))
    .max(float(hallEnd).sub(deck.z))
    .smoothstep(-0.48, 0.48)
    .oneMinus();
  const east = p.x.greaterThan(0);
  const seat = east.select(float(benchTop.y), float(chartTable.y));
  const rim = east.select(float(benchTop.x), float(-chartTable.x - chartTable.width / 2));
  const near = p.x
    .add(ray.x.mul(p.y.sub(seat).div(slope)))
    .mul(p.x.sign())
    .sub(rim)
    .smoothstep(-0.028, 0.041)
    .mul(p.y.sub(seat).smoothstep(-0.063, -0.002));
  const base = mix(vec3(0.18, 0.143, 0.092), vec3(0.045, 0.147, 0.181), pool);
  const floor = mix(base.mul(inside), vec3(0.074, 0.037, 0.016), near);
  const down = ray.y.negate().smoothstep(0, 0.06);
  const { x, y, length, width: span } = clubStrips.gallery;
  const run = float(y).sub(p.y).div(ray.y.max(0.03));
  const hit = p.add(ray.mul(run));
  const extent = hit.z
    .sub(bayCentre(hit.z))
    .abs()
    .sub(length / 2);
  const width = rough
    .pow2()
    .mul(run)
    .mul(0.52)
    .add(span / 2);
  const lamp = hit.x
    .sub(x)
    .abs()
    .max(extent)
    .div(width)
    .smoothstep(0, 1.5)
    .oneMinus()
    .mul(ray.y.smoothstep(0.03, 0.17))
    .mul(span / 2)
    .div(width);
  return mix(vec3(0.038, 0.026, 0.019), floor, down)
    .mul(day.mul(0.86).add(0.14))
    .add(vec3(1.86, 1.12, 0.526).mul(lamp));
}

function kitMaterial(ctx: VehicleContext, shaft: boolean) {
  const material = ctx.bag.track(new T.MeshStandardNodeMaterial({ name: 'Pool · club equipment' }));
  material.contextNode = poolPrecision();
  const finish = attribute('finish', 'vec2');
  const print = shaft ? undefined : printChart(ctx);
  const ink = print ? mix(vec3(1), texture(print, uv()).rgb, uv().x.smoothstep(-1, 0)) : vec3(1);
  const color = vertexColor().rgb.mul(ink).toVar();
  const day = uniform(1).onRenderUpdate(() =>
    T.MathUtils.smoothstep(ctx.lighting.sunElevation, -8, 15),
  );
  const normal = normalLocal.normalize();
  const gi = poolIrradiance(ctx, normal, day);
  const indirect = gi.diffuse(
    vec3(0.24, 0.32, 0.379)
      .mul(normal.x.mul(-0.34).add(0.7))
      .mul(day)
      .add(vec3(0.152, 0.089, 0.052).mul(normal.y.mul(0.38).add(0.62))),
  );
  const eye = vec4(positionViewDirection, 0).mul(modelViewMatrix).xyz.normalize();
  const ray = reflect(eye.negate(), normal).toVar();
  const { clearance, run, facing } = clubOpening(positionLocal, ray);
  const blur = finish.x.pow2().mul(run.min(26)).mul(0.57).add(0.061);
  const window = clearance.div(blur).smoothstep(-1, 1).mul(facing.smoothstep(0.03, 0.28));
  const fresnel = normal.dot(eye).abs().oneMinus().pow(5);
  const gain = finish.x
    .smoothstep(0.11, 0.57)
    .oneMinus()
    .mul(fresnel.add(0.126).add(finish.y.mul(0.43)));
  const glint = mix(roomReturn(ray, day, finish.x), vec3(0.676, 0.81, 0.928).mul(day), window).mul(
    gain,
  );
  material.colorNode = color;
  material.metalnessNode = finish.y;
  material.roughnessNode = finish.x;
  material.aoNode = gi.occlusion;
  const spill = uv().y.add(1).min(0).negate();
  material.emissiveNode = color
    .mul(shaft ? indirect : indirect.add(vec3(1, 0.647, 0.343).mul(spill)))
    .add(glint);
  return material;
}

function contactMaterial(ctx: VehicleContext) {
  const m = ctx.bag.track(
    new T.MeshBasicNodeMaterial({
      name: 'Pool · kit contacts',
      color: 0x1c1411,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      blending: T.CustomBlending,
      blendSrc: T.SrcAlphaFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneFactor,
    }),
  );
  m.contextNode = poolPrecision();
  m.opacityNode = attribute('strength', 'float').mul(uv().length().smoothstep(0.24, 1).oneMinus());
  return m;
}

export function addClubKit(ctx: VehicleContext, room: T.Group, shaft: boolean): void {
  if (ctx.id === 'selene' || ctx.bag.isDisposed) return;
  const k = new Kit();
  slide(k.item([5.91 + loungeOffset, plinth, 0.092], 1.438), -1);
  slide(k.item([5.863 + loungeOffset, plinth, -0.082], 1.712), 1);
  goggles(k.item([6.289 + loungeOffset, benchTop.y, -0.558], -1.377));
  bottle(k.item([6.497 + loungeOffset, benchTop.y, -0.728], -1.292));
  wristband(k.item([6.356 + loungeOffset, benchTop.y, -0.377], -2.256));
  if (!shaft) {
    atlas(k.item([-6.353, chartTable.y, 6.426], 1.73));
    sunCream(k.item([-6.586, chartTable.y, 6.286], 1.011));
    mug(k.item([-6.544, chartTable.y, 6.828], -0.787));
    sunglasses(k.item([-6.243, chartTable.y, 6.932], 1.114));
    gearRack(k);
  }
  const solids = new T.Mesh(ctx.bag.track(k.geometry()), kitMaterial(ctx, shaft));
  const contacts = new T.Mesh(ctx.bag.track(k.contact.geometry()), contactMaterial(ctx));
  solids.castShadow = solids.receiveShadow = true;
  solids.name = solids.material.name;
  contacts.name = contacts.material.name;
  room.add(solids, contacts);
  ctx.bag.add(() => room.remove(solids, contacts));
}
