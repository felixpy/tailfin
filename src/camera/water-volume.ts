import * as T from 'three/webgpu';
import {
  Fn,
  If,
  Loop,
  abs,
  exp,
  float,
  getViewPosition,
  length,
  min,
  mix,
  normalize,
  screenUV,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { portDistance, crossingRange } from '@/plugins/sdk/pool/lens-port';
import { clubAir } from '@/plugins/sdk/pool/club-air';
import { lampVolume } from '@/plugins/sdk/pool/shell-lamp-volume';

export interface WaterVolume {
  readonly viewToWater: T.Matrix3;
  readonly eye: T.Vector3;
  readonly bounds: T.Vector3;
  readonly radius: number;
  readonly turbidity: number;
  readonly ports?: T.Vector4;
  readonly daylight?: { readonly sun: T.Vector3; readonly energy: T.Color };
  wet: number;
  clock: number;
}

type V = T.Node<'vec3'>;
type F = T.Node<'float'>;

function pathToBoundary(eye: V, ray: V, half: V, radius: F) {
  const toTop = eye.y.negate().div(ray.y.max(0.000001));
  const toBase = eye.y.add(half.y).div(ray.y.negate().max(0.000001));
  const across = half.xz.sub(eye.xz.mul(ray.xz.sign())).div(abs(ray.xz).max(0.000001));
  const a = ray.xz.dot(ray.xz).max(0.00000001);
  const b = eye.xz.dot(ray.xz);
  const c = eye.xz.dot(eye.xz).sub(radius.mul(radius));
  const cylinder = b.mul(b).sub(a.mul(c)).max(0).sqrt().sub(b).div(a);
  const edge = radius.greaterThan(0).select(cylinder, min(across.x, across.y));
  return min(min(toTop, toBase), edge).max(0);
}

function shaftLight(eye: V, ray: V, path: F, clock: F, radius: F, ports: T.Node<'vec4'>) {
  const integrated = float(0).toVar();
  const stride = path.min(16).div(7);
  Loop(7, ({ i }) => {
    const travel = float(i).add(0.48).mul(stride).toVar();
    const hit = eye.add(ray.mul(travel)).toVar();
    const offset = hit.x.add(radius).max(0);
    const height = hit.y.negate().sub(offset.mul(0.42)).sub(ports.x);
    const distance = height.div(ports.y).fract().sub(0.5).abs().mul(ports.y);
    const blur = offset.mul(0.115).add(0.21);
    const beam = distance.sub(ports.w).max(hit.z.add(offset.mul(0.135)).abs().sub(ports.z));
    const slit = beam.div(blur).smoothstep(-1, 1).oneMinus().mul(height.smoothstep(-1, 0));
    const incidence = offset.mul(-0.271).exp().mul(0.92).mul(slit);
    const lap = hit.xz.add(vec2(0.278, -0.19).mul(hit.y));
    const strips = lap.x
      .mul(3.74)
      .add(lap.y.mul(0.795))
      .add(clock.mul(0.52))
      .sin()
      .add(lap.y.mul(2.148).sub(lap.x).sub(clock.mul(0.674)).sin());
    const pattern = strips.pow2().mul(-2.56).exp().mul(0.74).add(0.72);
    const cone = lap.length().sub(3.32).div(hit.y.abs().mul(0.094).add(0.28));
    const zenith = cone.smoothstep(-1, 1).oneMinus().mul(pattern).mul(hit.y.mul(0.113).exp());
    integrated.addAssign(incidence.add(zenith).mul(travel.mul(-0.218).exp()));
  });
  return integrated.mul(stride).mul(0.292);
}

function transport(eye: V, ray: V, path: F, clock: F, density: F, radius: F, background: F) {
  const mid = eye.add(ray.mul(path.mul(0.45))).toVar();
  const depth = mid.y.negate().max(0);
  const shaft = density.mul(depth.smoothstep(0.34, 8.5));
  const pressure = path
    .smoothstep(4.6, 12.6)
    .mul(0.113)
    .add(0.036)
    .add(background.mul(path.smoothstep(0.49, 6.3)).mul(0.683));
  const sigma = vec3(0.254, 0.082, 0.051).add(vec3(0.65, 0.626, 0.557).mul(shaft.mul(pressure)));
  const transmission = exp(sigma.mul(path.negate())).toVar();
  const patch = mid.xz.add(vec2(0.26, -0.08).mul(mid.y));
  const wave = patch.x
    .mul(1.93)
    .add(patch.y.mul(0.79))
    .add(clock.mul(0.48))
    .sin()
    .add(patch.y.mul(1.5).sub(patch.x.mul(0.76)).sub(clock.mul(0.41)).sin())
    .add(patch.x.mul(4.75).add(patch.y.mul(1.64)).add(clock.mul(0.75)).sin().mul(0.31));
  const shafts = wave.pow2().mul(-4.5).exp().mul(0.188).add(0.93);
  const sky = depth.mul(-0.128).exp().mul(ray.y.mul(0.5).add(0.761)).mul(shafts);
  const side = mid.x.add(radius).abs().mul(-0.278).exp().mul(mid.z.pow2().mul(-0.088).exp());
  const scattering = vec3(0.011, 0.126, 0.162)
    .mul(sky.add(shaft.mul(side).mul(0.457)))
    .add(mix(vec3(0.0041, 0.023, 0.038), vec3(0.0012, 0.0119, 0.023), depth.smoothstep(4, 33)));
  return { transmission, scattering };
}

export function createWaterVolume(camera: T.PerspectiveCamera) {
  const local = uniform(new T.Matrix3());
  const invProjection = uniform(new T.Matrix4());
  const eye = uniform(new T.Vector3());
  const bounds = uniform(new T.Vector3());
  const params = uniform(new T.Vector4());
  const ports = uniform(new T.Vector4());
  const sun = uniform(new T.Vector3());
  const energy = uniform(new T.Color());
  const air = uniform(0);
  const split = uniform(0);
  const boundary = Fn(() => {
    const side = params.w.mul(-2).add(1).toVar();
    If(split.greaterThan(0), () => {
      const ray = normalize(local.mul(getViewPosition(screenUV, float(0.5), invProjection)));
      side.assign(portDistance(eye, ray, params.z));
    });
    return side;
  })().toConst();
  return {
    boundary,
    set(value?: WaterVolume) {
      const light = value?.daylight;
      split.value = value && !value.radius && Math.abs(value.eye.y) < crossingRange ? 1 : 0;
      air.value = light && light.sun.y > 0.012 && (split.value || value.wet < 1) ? 1 : 0;
      if (!value || (value.wet <= 0 && !air.value && !split.value)) {
        params.value.w = 0;
        return;
      }
      if (light) {
        sun.value.copy(light.sun);
        energy.value.copy(light.energy);
      }
      local.value.copy(value.viewToWater);
      invProjection.value.copy(camera.projectionMatrixInverse);
      eye.value.copy(value.eye);
      bounds.value.copy(value.bounds);
      if (value.ports) ports.value.copy(value.ports);
      params.value.set(value.radius, value.turbidity, value.clock, value.wet);
    },
    apply(color: T.Node<'vec4'>, depth: T.TextureNode, background: F) {
      return Fn(() => {
        const result = color.toVar();
        If(params.w.add(air).add(split).greaterThan(0), () => {
          const view = getViewPosition(
            screenUV,
            depth.sample(screenUV).level(float(0)).r,
            invProjection,
          ).toVar();
          const dir = normalize(local.mul(view)).toVar();
          const wet = mix(
            params.w,
            boundary.smoothstep(-0.0015, 0.0015).oneMinus(),
            split,
          ).toConst();
          If(wet.greaterThan(0), () => {
            const origin = vec3(eye.x, eye.y.min(-0.0001), eye.z);
            const edge = pathToBoundary(origin, dir, bounds, params.x).toVar();
            const range = min(length(view), edge).toVar();
            const exterior = length(view).sub(edge).smoothstep(0.19, 0.93).mul(background);
            const { transmission, scattering } = transport(
              origin,
              dir,
              range,
              params.z,
              params.y,
              params.x,
              exterior,
            );
            result.rgb.assign(mix(result.rgb, scattering, transmission.oneMinus().mul(wet)));
            If(params.y.greaterThan(0), () => {
              const beams = shaftLight(origin, dir, range, params.z, params.x, ports);
              result.rgb.addAssign(vec3(0.026, 0.235, 0.297).mul(beams).mul(wet));
            }).Else(() => {
              result.rgb.addAssign(lampVolume(origin, dir, range).mul(wet));
            });
          });
          If(air.greaterThan(0).and(wet.lessThan(1)), () => {
            const origin = eye.add(vec3(0, -0.072, -1.5));
            const humid = clubAir(result.rgb, origin, dir, length(view), sun, energy.rgb);
            result.rgb.assign(mix(result.rgb, humid, wet.oneMinus()));
          });
        });
        return vec4(result.rgb, result.a);
      })();
    },
  };
}
