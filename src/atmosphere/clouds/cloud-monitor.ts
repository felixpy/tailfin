import {
  Break,
  Continue,
  dot,
  exp,
  float,
  Fn,
  getViewPosition,
  If,
  interleavedGradientNoise,
  isBackgroundDepth,
  length,
  Loop,
  max,
  min,
  mix,
  normalize,
  screenCoordinate,
  screenSize,
  screenUV,
  texture,
  uniform,
  vec3,
  vec4,
} from 'three/tsl';
import type { Node, PerspectiveCamera, Texture } from 'three/webgpu';
import {
  CLOUD_DETAIL_CUTOFF,
  EARTH_CURVATURE_FACTOR,
  MAX_CLOUD_DIST,
  type AtmosphereUniforms,
} from '../atmosphere-uniforms';
import { intersectLayer } from './cloud-raymarch-shader';
import { cloudPhase, cloudRadiance, createCloudOptics } from './cloud-scattering';
import type { CloudVolume } from './cloud-volume';

const STEPS = 36;

type Ray = Node<'vec3'>;
type Scalar = Node<'float'>;

export function weatherLens(u: AtmosphereUniforms, volume: CloudVolume) {
  const { localLight, moisture } = createCloudOptics(u, volume);
  return (
    eye: Ray,
    ray: Ray,
    limit: Scalar,
    pixel: Scalar,
    resolve: (scatter: Ray, trans: Scalar) => void,
  ) => {
    const tilt = dot(eye.xz.sub(u.uCameraPos.xz), ray.xz).mul(2 * EARTH_CURVATURE_FACTOR);
    const layer = intersectLayer(
      volume.toWeather(eye).y.toConst(),
      ray.y.add(tilt).toConst(),
      max(float(100), u.uCloudBase.sub(360)),
      u.uCloudTop.add(160),
      ray.y,
    ).toConst();
    const end = min(limit, layer.y).toConst();
    If(end.greaterThan(layer.x), () => {
      const phase = cloudPhase(dot(ray, u.uLightDir).toConst());
      const sun = vec3(u.uLightColor.mul(u.uLightDir.y.smoothstep(-0.075, 0.055))).toConst();
      const jitter = interleavedGradientNoise(screenCoordinate.xy).sub(0.5).toConst();
      const phaseOffset = jitter.mul(0.24).add(0.5).toConst();
      const firstProbe = jitter.mul(0.33).add(0.5).toConst();
      const start = layer.x.toVar();
      const skipped = float(0).toVar();
      const resume = float(0).toVar();
      const trans = float(1).toVar();
      const scatter = vec3(0).toVar();
      Loop(STEPS, () => {
        If(start.greaterThanEqual(end).or(trans.lessThan(0.019)), () => {
          Break();
        });
        const stride = start.mul(0.0085).clamp(58, 310).toConst();
        const step = min(stride, end.sub(start)).toConst();
        const t = start.add(step.mul(phaseOffset)).toConst();
        const p = volume.advect(volume.toWeather(eye.add(ray.mul(t))).toConst()).toConst();
        const blend = volume.cascadeWeight(p).toConst();
        const field = volume.sampleField(p, blend).toConst();
        If(field.r.lessThan(CLOUD_DETAIL_CUTOFF), () => {
          const reach = t.mul(0.061).clamp(410, 2000);
          const jump = mix(reach, stride.mul(1.45), field.r.smoothstep(0.09, 0.33));
          const probe = t.greaterThanEqual(resume);
          const initial = skipped.greaterThan(0).select(float(1), firstProbe);
          skipped.assign(probe.select(mix(stride, jump, initial), float(0)));
          start.addAssign(probe.select(skipped, max(stride, resume.sub(t).mul(0.25))));
        }).Else(() => {
          If(skipped.greaterThan(stride.mul(2)).and(field.r.greaterThan(0.352)), () => {
            resume.assign(start.add(stride));
            start.subAssign(skipped.mul(0.78));
            skipped.assign(0);
            Continue();
          });
          skipped.assign(0);
          const fade = t.smoothstep(76000, 114000).oneMinus();
          const density = moisture(p, t.mul(pixel).max(14), field).mul(fade).toConst();
          const occupied = density.greaterThan(0.000047).toConst();
          If(occupied, () => {
            const light = localLight(p, blend, density, field).toConst();
            const radiance = cloudRadiance(u, phase, light, field, sun, density);
            const haze = exp(t.mul(u.uAerialExtinction).negate());
            const through = exp(step.mul(density).mul(u.uCloudSigma).negate()).toConst();
            scatter.addAssign(
              mix(u.uHorizonColor, radiance, haze).mul(trans).mul(through.oneMinus()),
            );
            trans.mulAssign(through);
          });
          start.addAssign(step.mul(occupied.select(1, 1.6)));
        });
      });

      resolve(scatter, trans);
    });
  };
}

export function buildMonitorCloudNode(
  u: AtmosphereUniforms,
  volume: CloudVolume,
  color: Texture,
  depth: Texture,
  camera: PerspectiveCamera,
) {
  const inverse = uniform(camera.projectionMatrixInverse);
  const world = uniform(camera.matrixWorld);
  const march = weatherLens(u, volume);
  return Fn(() => {
    const scene = texture(color, screenUV).level(float(0)).toConst();
    const rgb = scene.rgb.toVar();
    If(u.uCloudsEnabled.greaterThan(0.5).and(scene.a.greaterThan(0)), () => {
      const z = texture(depth, screenUV).level(float(0)).r.toConst();
      const sky = isBackgroundDepth(z).toConst();
      const view = getViewPosition(screenUV, sky.select(float(0.5), z), inverse).toConst();
      const limit = sky.select(float(MAX_CLOUD_DIST), length(view)).toConst();
      const ray = normalize(world.mul(vec4(view, 0)).xyz).toConst();
      const eye = world.mul(vec4(0, 0, 0, 1)).xyz.toConst();
      const pixel = inverse
        .mul(vec4(0, 1, 0, 0))
        .y.abs()
        .mul(2)
        .div(screenSize.y)
        .toConst();
      march(eye, ray, limit, pixel, (scatter, trans) => {
        rgb.assign(mix(scene.rgb, scene.rgb.mul(trans).add(scatter), scene.a.clamp()));
      });
    });
    const dusk = u.uLightDir.y.smoothstep(-0.075, 0.095).oneMinus();
    const luminance = dot(rgb, vec3(0.2126, 0.7152, 0.0722)).max(0);
    rgb.mulAssign(dusk.mul(1.65).div(luminance.mul(14).add(1)).add(1));
    return vec4(rgb, 1);
  })();
}
