import * as T from 'three/webgpu';
import {
  Fn,
  atan,
  cos,
  float,
  mix,
  screenUV,
  sin,
  sqrt,
  texture,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { MAX_CLOUD_DIST, type AtmosphereUniforms } from '../atmosphere-uniforms';
import { weatherLens } from './cloud-monitor';
import type { CloudVolume } from './cloud-volume';

const width = 768,
  height = 216;
const turn = 2 * Math.PI;
const inspection = 3;
const span = 1.72;

type Ray = T.Node<'vec3'>;

export function panoramaNode(
  u: AtmosphereUniforms,
  volume: CloudVolume,
  pixel: T.Node<'float'> = float(turn / width),
) {
  const trace = weatherLens(u, volume);
  return Fn(() => {
    const heading = screenUV.x.sub(0.5).mul(turn);
    const y = screenUV.y.negate().add(0.5).mul(span);
    const r = sqrt(y.mul(y).oneMinus());
    const ray = vec3(cos(heading).mul(r), y, sin(heading).mul(r)).toConst();
    const field = vec4(0, 0, 0, 1).toVar();
    trace(u.uCameraPos, ray, float(MAX_CLOUD_DIST), pixel, (scatter, trans) => {
      field.assign(vec4(scatter, trans));
    });
    return field;
  })();
}

export function createGlazingPanorama(u: AtmosphereUniforms, volume: CloudVolume) {
  const target = new T.RenderTarget(width, height, {
    type: T.HalfFloatType,
    depthBuffer: false,
    wrapS: T.RepeatWrapping,
    minFilter: T.LinearFilter,
    generateMipmaps: false,
  });
  target.texture.name = 'Atmosphere · reflected cloud light';
  const material = new T.NodeMaterial();
  material.name = 'Atmosphere · glazing probe';
  const pixel = uniform(turn / width);
  material.fragmentNode = panoramaNode(u, volume, pixel);
  const quad = new T.QuadMesh(material);
  const eye = new T.Vector3(),
    sun = new T.Vector3();
  let last = -Infinity;
  let enabled = false;
  let visible = Infinity;
  let state: ReturnType<typeof T.RendererUtils.saveRendererState> | undefined;
  const requested = uniform(0).onRenderUpdate(({ camera }) => {
    enabled = true;
    if (camera instanceof T.PerspectiveCamera && camera.focus > 0) {
      visible = Math.min(visible, (2 * camera.focus) / camera.projectionMatrix.elements[5]);
    }
    return Number.isFinite(last) ? 1 : 0;
  });
  function sample(ray: Ray, clear: Ray) {
    const azimuth = atan(ray.z, ray.x)
      .mul(1 / turn)
      .add(0.5);
    const elevation = ray.y.mul(-1 / span).add(0.5);
    const sky = mix(u.uGroundBounceColor.mul(0.71), clear, ray.y.smoothstep(-0.38, -0.012));
    const cloud = texture(target.texture, vec2(azimuth, elevation)).level(float(0));
    const fade = ray.y
      .abs()
      .smoothstep(0.67, 0.853)
      .oneMinus()
      .mul(requested)
      .mul(u.uCloudsEnabled);
    return mix(sky, sky.mul(cloud.a).add(cloud.rgb), fade);
  }
  function update(renderer: T.WebGPURenderer) {
    if (!enabled) return;
    enabled = false;
    const scale = visible < (target.width > width ? 48 : 32) ? inspection : 1;
    visible = Infinity;
    if (u.uCloudsEnabled.value < 0.5) return;
    if (target.width !== width * scale) {
      target.setSize(width * scale, height * scale);
      pixel.value = turn / target.width;
      last = -Infinity;
    }
    const time = u.uElapsed.value;
    if (
      time >= last &&
      time - last < 0.138 &&
      eye.distanceToSquared(u.uCameraPos.value) < 1600 &&
      sun.distanceToSquared(u.uLightDir.value) < 0.00019
    )
      return;
    state ??= T.RendererUtils.saveRendererState(renderer);
    T.RendererUtils.resetRendererState(renderer, state);
    try {
      renderer.setRenderTarget(target);
      quad.render(renderer);
      last = time;
      eye.copy(u.uCameraPos.value);
      sun.copy(u.uLightDir.value);
    } finally {
      T.RendererUtils.restoreRendererState(renderer, state);
    }
  }
  return {
    sample,
    update,
    reset() {
      last = -Infinity;
      visible = Infinity;
    },
    dispose() {
      target.dispose();
      material.dispose();
    },
  };
}
