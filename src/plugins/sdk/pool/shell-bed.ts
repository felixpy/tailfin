import { poolPrecision } from './precision';
import * as T from 'three/webgpu';
import {
  float,
  mix,
  modelViewMatrix,
  positionLocal,
  positionViewDirection,
  texture,
  time,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import type { VehicleContext } from '../index';
import { glazedFloor } from './glazed-floor';
import { returnFromPool } from './shell-bed-rays';
import {
  apertureThroughShoe,
  floorEye,
  lowerShoe,
  perimeter,
  transmittedLight,
} from './shell-bed-transmission';
import {
  bearing,
  glassAbsorption,
  laminateTable,
  laminateWidth,
  seating,
  waterIndex,
} from './shell-laminate';

export { floorImmersion } from './shell-bed-transmission';

type WaterState = { clock: T.Node<'float'>; wake: T.Node<'vec3'> };
const surfaceField = new WeakMap<VehicleContext, WaterState>();

export function bindFloorRipples(
  ctx: VehicleContext,
  clock: T.Node<'float'>,
  wake: T.Node<'vec3'>,
) {
  surfaceField.set(ctx, { clock, wake });
  ctx.bag.add(() => surfaceField.delete(ctx));
}

export function floorGlass(ctx: VehicleContext, bottom: number) {
  const mat = ctx.bag.track(
    new T.MeshBasicNodeMaterial({
      name: 'Pool · transparent floor',
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      fog: false,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneMinusSrcAlphaFactor,
    }),
  );
  mat.contextNode = poolPrecision();
  const table = ctx.bag.track(laminateTable());
  const day = uniform(1).onRenderUpdate(() =>
    T.MathUtils.smoothstep(ctx.lighting.sunElevation, -9, 19),
  );
  const p = positionLocal;
  const eye = vec4(positionViewDirection, 0).mul(modelViewMatrix).xyz.normalize();
  const camera = floorEye(ctx, bottom, eye.y);
  const wetScale = eye.xz
    .dot(eye.xz)
    .mul(waterIndex ** 2 - 1)
    .add(1)
    .sqrt();
  const factor = float(waterIndex).div(wetScale);
  const momentum = eye.xz.negate().mul(mix(float(1), factor, camera.wet));
  const uv = momentum.length().mul(1000).add(0.5).div(laminateWidth);
  const radius = uv.fwidth().mul(0.5 / Math.sqrt(3));
  const lower = texture(table, vec2(uv.sub(radius), 0.5)).level(float(0));
  const upper = texture(table, vec2(uv.add(radius), 0.5)).level(float(0));
  const response = lower.add(upper).mul(0.5).toVar();
  const water = mix(momentum.div(waterIndex), eye.xz.negate(), camera.wet);
  const ray = vec3(water.x, water.dot(water).oneMinus().max(0.0000001).sqrt(), water.y);
  const shift = momentum.mul(response.z);
  const rear = perimeter(p.xz.add(shift));
  const edge = perimeter(p.xz);
  const width = rear.fwidth().mul(0.57).add(0.0013);
  const pad = rear.sub(bearing).div(width).smoothstep(-1, 1).oneMinus();
  const back = response.y.sub(response.x).mul(pad.oneMinus());
  const split = back.div(response.x.add(back).max(0.00001));
  const twin = p.xz.add(shift.mul(split.mul(2)));
  const source = vec3(twin.x.clamp(-3.799, 3.799), bottom, twin.y.clamp(-8.999, 5.999));
  const { clock, wake } = surfaceField.get(ctx) ?? { clock: time, wake: vec3(0, 0, 90) };
  const sample = camera.trace;
  const room = returnFromPool(ctx, source, ray, bottom, day, clock, wake, table, sample);
  const bond = edge.sub(seating).smoothstep(0, 0.035).oneMinus();
  const edgeLight = rear
    .sub(bearing - 0.014)
    .abs()
    .div(width.add(0.002))
    .smoothstep(0, 1)
    .oneMinus()
    .mul(float(0.003).div(width).min(1));
  const trim = vec3(0.014, 0.043, 0.039).add(vec3(0.149, 0.174, 0.134).mul(edgeLight));
  const coating = vec3(...glassAbsorption)
    .mul(response.w.negate())
    .exp()
    .toVar();
  const shade = edge.sub(seating).smoothstep(0.008, 0.14).mul(0.21).add(0.79);
  const transfer = coating.pow2().mul(back).add(response.x).mul(shade);
  const reflected = room.light.mul(transfer);
  const reflectedEdge = trim.mul(pad).mul(response.x.oneMinus());
  const through = coating.mul(response.y.oneMinus()).mul(pad.oneMinus()).mul(bond.mul(-0.4).add(1));
  const exit = p.xz.add(shift);
  const course = ctx.id === 'selene' ? undefined : glazedFloor(ctx, p.xz, exit, momentum, day);
  const outer = apertureThroughShoe(exit, momentum);
  const opening = mix(float(1), course ? outer.mul(course.well.open) : outer, sample);
  const clear = through.mul(opening);
  const shoe = lowerShoe(exit, momentum, day);
  const backing = course ? mix(shoe, course.well.light, outer) : shoe;
  const under = backing.mul(through).mul(opening.oneMinus());
  const weight = room.weight.mul(transfer).toVar();
  const share = weight.g.div(weight.g.add(clear.g).max(0.00001));
  const transmission = transmittedLight(
    ctx,
    camera,
    mix(momentum, room.tangent, share),
    mix(exit, room.rear, share),
    bottom,
    clear,
    weight,
  );
  mat.colorNode = reflected
    .add(reflectedEdge)
    .add(vec3(0.008, 0.026, 0.023).mul(bond))
    .add(transmission.light)
    .add(under);
  const opacity = transmission.background.oneMinus().clamp();
  if (!course) mat.opacityNode = opacity;
  else {
    const mask = course.opacity.mul(camera.wet);
    mat.colorNode = mix(mat.colorNode, course.color, mask);
    mat.opacityNode = mix(opacity, float(1), mask);
  }
  return mat;
}
