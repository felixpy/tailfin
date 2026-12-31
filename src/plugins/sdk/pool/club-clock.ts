import * as T from 'three/webgpu';
import {
  attribute,
  float,
  mix,
  normalLocal,
  normalView,
  positionViewDirection,
  uniform,
  uv,
  vec2,
  vec3,
  vertexColor,
} from 'three/tsl';
import type { VehicleContext } from '../index';
import { glass, hand, housing, mount, shadow } from './club-clock-housing';
import { poolIrradiance } from './irradiance';
import { shellDimensions } from './shell-dimensions';
import { roomGloss } from './shell-finish';
import { roomShade } from './shell-light';

type F = T.Node<'float'>;
type Direction = T.Node<'vec2'>;
const revolution = 2 * Math.PI;

function handShade(axis: Direction, heel: number, tip: number, width: number, offset: number) {
  const p = uv().sub(vec2(offset, -offset * 0.73));
  const along = p.dot(axis).clamp(heel, tip);
  return p
    .sub(axis.mul(along))
    .length()
    .smoothstep(width * 0.42, width + 0.012)
    .oneMinus();
}

function enamel(ctx: VehicleContext, day: F, minute: Direction, second: Direction) {
  const material = ctx.bag.track(
    new T.MeshStandardNodeMaterial({ name: 'Pool · timing enamel and spun brass' }),
  );
  const finish = attribute('finish', 'vec3');
  const n = normalLocal.normalize();
  const gi = poolIrradiance(ctx, n, day);
  const shell = roomShade(ctx);
  const indirect = gi.diffuse(
    vec3(0.24, 0.3, 0.39)
      .mul(day)
      .add(vec3(0.13, 0.089, 0.054)),
  );
  const brass = finish.y;
  const radius = uv().length();
  const penumbra = handShade(minute, -0.041, 0.239, 0.023, 0.006)
    .mul(0.31)
    .max(handShade(second, -0.125, 0.493, 0.012, 0.012).mul(0.27));
  const lip = radius.smoothstep(0.478, 0.551).mul(0.39);
  const hub = radius.smoothstep(0.039, 0.066).oneMinus().mul(0.42);
  const shade = lip.max(hub).max(penumbra).mul(finish.z).oneMinus();
  const tint = vertexColor().rgb.mul(shade).toVar();
  const reflection = roomGloss(
    shellDimensions(ctx).height,
    normalView,
    finish.x,
    day,
    mix(vec3(0.036), tint, brass),
  );
  material.colorNode = tint.mul(shell);
  material.metalnessNode = brass;
  material.roughnessNode = finish.x;
  material.aoNode = gi.occlusion;
  material.emissiveNode = indirect.mul(tint).mul(brass.mul(-0.54).add(1)).add(reflection);
  return material;
}

function overlay(ctx: VehicleContext, name: string, color: number) {
  return ctx.bag.track(
    new T.MeshBasicNodeMaterial({
      name,
      color,
      transparent: true,
      depthWrite: false,
      blending: T.CustomBlending,
      blendSrc: T.SrcAlphaFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneFactor,
    }),
  );
}

function lens(ctx: VehicleContext, day: F) {
  const cover = overlay(ctx, 'Pool · pace clock crystal', 0xffffff);
  const rim = normalView.dot(positionViewDirection).clamp().oneMinus().pow(5);
  const reflection = roomGloss(shellDimensions(ctx).height, normalView, float(0.067), day, vec3(1));
  cover.colorNode = reflection.add(vec3(0.074, 0.079, 0.078).mul(day.mul(0.81).add(0.19)));
  cover.opacityNode = rim.mul(0.72).add(0.057);
  return cover;
}

function eclipse(ctx: VehicleContext) {
  const wash = overlay(ctx, 'Pool · clock contact', 0x251e16);
  const p = uv().sub(0.5).mul(vec2(1.61, 1.67));
  const contact = p.length().smoothstep(0.518, 0.621).oneMinus().mul(0.46);
  const cast = p.sub(vec2(0.052, -0.063)).length().smoothstep(0.479, 0.704).oneMinus().mul(0.28);
  wash.opacityNode = contact.add(cast);
  return wash;
}

export function createPaceClock(ctx: VehicleContext) {
  const root = new T.Group();
  root.name = 'Pool · pace clock';
  const minute = uniform(new T.Vector2(0, 1)),
    second = uniform(new T.Vector2(0, 1));
  const day = uniform(1).onRenderUpdate(() =>
    T.MathUtils.smoothstep(ctx.lighting.sunElevation, -8, 15),
  );
  const finish = enamel(ctx, day, minute, second);
  function part(name: string, g: T.BufferGeometry, material: T.Material) {
    const mesh = new T.Mesh(ctx.bag.track(g), material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = !material.transparent;
    root.add(mesh);
    return mesh;
  }
  part('Pace clock · mount shadow', shadow(), eclipse(ctx));
  part('Pace clock · 60 s dial', housing(), finish);
  part('Pace clock · mineral glass', glass(), lens(ctx, day));
  const minutes = part('Pace clock · minutes', hand(false), finish);
  const seconds = part('Pace clock · seconds', hand(true), finish);

  minutes.matrixAutoUpdate = seconds.matrixAutoUpdate = false;
  const inverse = mount.clone().invert();
  function rotate(mesh: T.Mesh, axis: T.Vector2, angle: number) {
    axis.set(Math.sin(angle), Math.cos(angle));
    mesh.matrix.makeRotationZ(-angle).premultiply(mount).multiply(inverse);
    mesh.matrixWorldNeedsUpdate = true;
  }
  let elapsed = 0;
  return {
    root,
    advance(dt: number) {
      if (!(dt > 0) || !Number.isFinite(dt)) return;
      elapsed = (elapsed + dt) % 3600;
      rotate(minutes, minute.value, (revolution * elapsed) / 3600);
      rotate(seconds, second.value, (revolution * (elapsed % 60)) / 60);
    },
  };
}
