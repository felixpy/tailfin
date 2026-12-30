import * as T from 'three/webgpu';
import { float, Fn, If, mix, modelWorldMatrix, uniform, vec2, vec3, vec4 } from 'three/tsl';
import type { VehicleContext } from '../index';
import { portRadius } from './lens-port';
import { waterDatum } from './shell-dimensions';
import { bearing, plateThickness } from './shell-laminate';

type F = T.Node<'float'>;
type V2 = T.Node<'vec2'>;

export function perimeter(at: V2) {
  return float(3.8)
    .sub(at.x.abs())
    .min(float(7.5).sub(at.y.add(1.5).abs()));
}

export function apertureThroughShoe(rear: V2, tangent: V2) {
  const cosine = tangent.dot(tangent).oneMinus().max(0.000001).sqrt();
  const opening = perimeter(rear.add(tangent.mul(float(0.15).div(cosine)))).sub(bearing);
  const blur = opening.fwidth().clamp(0.002, 0.16);
  return opening.div(blur).smoothstep(-0.55, 0.55);
}

export function lowerShoe(rear: V2, tangent: V2, day: F) {
  const centered = rear.add(vec2(0, 1.5));
  const side = vec2(3.8 - bearing, 7.5 - bearing).sub(centered.mul(tangent.sign()));
  const distance = side.div(tangent.abs().max(0.0001));
  const cosine = tangent.dot(tangent).oneMinus().max(0).sqrt();
  const depth = distance.x.min(distance.y).mul(cosine).clamp(0, 0.15);
  const width = depth.fwidth().max(0.0007);
  const strip = (at: number, size: number) =>
    depth
      .sub(at)
      .abs()
      .sub(size)
      .div(width)
      .smoothstep(-0.55, 0.55)
      .oneMinus()
      .mul(
        float(size * 2)
          .div(width)
          .min(1),
      );
  const rubber = depth.sub(0.018).div(width).smoothstep(-0.5, 0.5).oneMinus();
  const bead = strip(0.034, 0.009);
  const edge = strip(0.042, 0.0018).add(strip(0.146, 0.004));
  const incidence = distance.x.lessThan(distance.y).select(tangent.x, tangent.y).abs();
  const sky = depth.smoothstep(0.018, 0.15).mul(0.56).add(0.44).mul(day.mul(0.86).add(0.14));
  const alloy = mix(vec3(0.104, 0.089, 0.065), vec3(0.28, 0.211, 0.124), bead);
  const glint = vec3(0.42, 0.49, 0.51).mul(edge.mul(0.7).add(incidence.oneMinus().clamp().pow(5)));
  return mix(alloy.add(glint).mul(sky), vec3(0.013, 0.021, 0.023), rubber);
}

function mirrored(camera: T.Camera) {
  const p = camera.projectionMatrix.elements;
  const tilted = Math.abs(p[2]) + Math.abs(p[6]) > 1e-7;
  const axial =
    camera instanceof T.PerspectiveCamera &&
    camera.coordinateSystem === T.WebGPUCoordinateSystem &&
    Math.abs(p[14] - camera.near * (p[10] + (camera.reversedDepth ? 1 : 0))) > 1e-6;
  return tilted || axial;
}

export function floorImmersion(camera: T.Camera, localEyeHeight: number) {
  const signedDepth = (-0.072 - localEyeHeight) * (mirrored(camera) ? -1 : 1);
  return T.MathUtils.smoothstep(signedDepth, -0.032, 0.032);
}

export function floorEye(ctx: VehicleContext, bottom: number, cosine: F = float(0)) {
  const ground = !!ctx.reflectSky;
  const inverse = new T.Matrix4();
  const point = new T.Vector3();
  const state = new T.Vector3(0, 0, 1);
  const view = uniform(state).onRenderUpdate(({ camera, object }) => {
    if (!camera || !object) return state.set(0, 0, 1);
    inverse.copy(object.matrixWorld).invert();
    point.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inverse);
    const wet = floorImmersion(camera, point.y);
    const inside =
      point.y > bottom &&
      !mirrored(camera) &&
      Math.abs(point.x) < 3.8 &&
      Math.abs(point.z + 1.5) < 7.5;
    return state.set(wet, ground && inside ? wet : 0, inside ? point.y - waterDatum : 1);
  });
  const wet = view.x.max(view.z.sub(cosine.mul(portRadius)).smoothstep(0.009, 0.033).oneMinus());
  return { view, ground, wet, trace: ground ? wet.mul(view.z.lessThan(1).select(1, 0)) : view.y };
}

export function transmittedLight(
  ctx: VehicleContext,
  camera: ReturnType<typeof floorEye>,
  momentum: V2,
  rear: V2,
  bottom: number,
  through: T.Node<'vec3'>,
  returnWeight: T.Node<'vec3'>,
) {
  if (!camera.ground || !ctx.reflectSky) return { light: vec3(0), background: through.b };
  const cosine = momentum.dot(momentum).oneMinus().max(0).sqrt();
  const ray = vec3(momentum.x, cosine.negate(), momentum.y).normalize();
  const origin = vec3(rear.x, bottom - plateThickness, rear.y);
  const world = modelWorldMatrix.mul(vec4(origin, 1)).xyz;
  const heading = modelWorldMatrix.mul(vec4(ray, 0)).xyz.normalize();
  const exterior = ctx.reflectSky(world, heading, ctx.id === 'selene' ? 'orbit' : 'terrain');
  const cover = camera.trace;
  const light = Fn(() => {
    const result = vec3(0).toVar();
    If(cover.mul(through.g).add(returnWeight.g).greaterThan(0), () => {
      result.assign(exterior);
    });
    return result;
  })();
  return {
    light: light.mul(returnWeight.add(through.mul(cover))),
    background: through.b.mul(cover.oneMinus()),
  };
}
