import {
  abs,
  clamp,
  dot,
  exp,
  float,
  Fn,
  If,
  instanceIndex,
  Loop,
  max,
  mix,
  pow,
  sqrt,
  smoothstep,
  texture3DLevel,
  textureStore,
  uint,
  uniform,
  uvec3,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import * as THREE from 'three/webgpu';
import {
  EARTH_CURVATURE_FACTOR,
  WEATHER_WORLD_SPAN,
  type AtmosphereUniforms,
} from '../atmosphere-uniforms';
import { createCloudField } from './cloud-density-shader';

type Position = THREE.Node<'vec3'>;

function createCascade(u: AtmosphereUniforms, side: number, layers: number, spacing: number) {
  const span = side * spacing;
  const center = uniform(new THREE.Vector2());
  const field = new THREE.Storage3DTexture(side, side, layers);
  const light = new THREE.Storage3DTexture(side, side, layers);
  field.name = 'Clouds.field.' + spacing;
  light.name = 'Clouds.light.' + spacing;
  const base = u.uCloudBase.sub(400);
  const height = u.uCloudTop.sub(base).add(280);
  const texel = Fn(() => {
    const row = instanceIndex.div(uint(side));
    return uvec3(instanceIndex.mod(uint(side)), row.mod(uint(side)), row.div(uint(side)));
  });
  const uvw = (p: Position) => vec3(p.xz.sub(center).div(span).add(0.5), p.y.sub(base).div(height));
  const count = side * side * layers;
  const column = createCloudField(u);
  const voxelUV = (index: THREE.Node<'uvec3'>) =>
    vec3(index)
      .add(0.5)
      .div(vec3(side, side, layers));
  const bakeField = Fn(() => {
    const index = texel().toConst();
    const uv = voxelUV(index);
    const xz = uv.xy.sub(0.5).mul(span).add(center).toConst();
    const pos = vec3(xz.x, uv.z.mul(height).add(base), xz.y);
    textureStore(field, index, column(pos)).toWriteOnly();
  })()
    .compute(count)
    .setName(field.name);

  // Integrate the large optical paths once per weather change, including
  // neighbouring towers, rather than terminating the sun ray after one lobe.
  const bakeLight = Fn(() => {
    const index = texel().toConst();
    const start = voxelUV(index).toConst();
    const dir = vec3(u.uLightDir.xz.div(span), u.uLightDir.y.div(height)).toConst();
    const sigma = u.uCloudSigma.mul(u.uCloudDensityMult).toConst();
    const sunPath = float(0).toVar();
    const skyPath = float(0).toVar();
    const distance = float(180).toVar();
    const step = float(84).toVar();
    Loop(18, ({ i }) => {
      const t = distance.add(step.mul(0.5)).toConst();
      const uv = start.add(dir.mul(t)).toConst();
      const edge = max(abs(uv.x.sub(0.5)), abs(uv.y.sub(0.5)));
      const inside = smoothstep(float(0.47), float(0.5), edge).oneMinus();
      const up = t.mul(t).mul(EARTH_CURVATURE_FACTOR).div(height);
      const hit = texture3DLevel(field, uv.add(vec3(0, 0, up)), float(0));
      sunPath.addAssign(hit.a.mul(step).mul(inside));
      If(i.lessThan(11), () => {
        const sky = texture3DLevel(field, start.add(vec3(0, 0, t.div(height))), float(0));
        skyPath.addAssign(sky.a.mul(step));
      });
      distance.addAssign(step);
      step.mulAssign(1.262);
    });
    const tau = sunPath.mul(sigma).toConst();
    const upTau = skyPath.mul(sigma).toConst();
    const transmittance = exp(
      vec4(tau.mul(-0.66), tau.mul(-0.103), upTau.mul(-0.076), tau.mul(-0.022)),
    );
    textureStore(light, index, transmittance).toWriteOnly();
  })()
    .compute(count)
    .setName(light.name);

  let initialized = false;
  function update(
    renderer: THREE.WebGPURenderer,
    x: number,
    z: number,
    fieldChanged: boolean,
    lightChanged: boolean,
  ) {
    // Keep voxel centres identical in overlapping regions. Changes of origin
    // must not swim through the shape or cause a new random sample lattice.
    const snap = spacing * 16;
    const cx = Math.round(x / snap) * snap;
    const cz = Math.round(z / snap) * snap;
    const rebuild = fieldChanged || !initialized || cx !== center.value.x || cz !== center.value.y;
    if (rebuild) {
      center.value.set(cx, cz);
      // The viewport awaits renderer.init() before the first frame. Both
      // dispatches go on the same GPU queue without yielding between them.
      void renderer.compute(bakeField);
    }
    if (rebuild || lightChanged) void renderer.compute(bakeLight);
    initialized = true;
  }
  function dispose() {
    bakeField.dispose();
    bakeLight.dispose();
    field.dispose();
    light.dispose();
  }
  return { field, light, uvw, update, dispose };
}

export function createCloudVolume(u: AtmosphereUniforms) {
  const near = createCascade(u, 256, 56, 160);
  const far = createCascade(u, 208, 32, 1200);
  let lastCoverage = -1;
  let lastLayerTop = -1;
  let lastBase = -1;
  let lastClearance = -1;
  let lastSheet = -1;
  let lastStorm = -1;
  let lastSigma = -1;
  const lastSun = new THREE.Vector3();
  const lastHero = new THREE.Vector2();

  function update(renderer: THREE.WebGPURenderer) {
    if (u.uCloudsEnabled.value < 0.5) return;
    const x = u.uCameraPos.value.x + u.uWindOffset.value.x * WEATHER_WORLD_SPAN;
    const z = u.uCameraPos.value.z + u.uWindOffset.value.y * WEATHER_WORLD_SPAN;
    const sigma = u.uCloudDensityMult.value * u.uCloudSigma.value;
    const shapeChanged =
      Math.abs(lastCoverage - u.uCloudCoverage.value) > 0.0001 ||
      Math.abs(lastLayerTop - u.uCloudTop.value) > 105 ||
      lastBase !== u.uCloudBase.value ||
      lastSheet !== u.uOvercastMix.value ||
      lastStorm !== u.uStormDarkening.value ||
      lastClearance !== u.uHeroClearance.value ||
      !lastHero.equals(u.uHeroClearPos.value);
    const lightChanged = lastSun.distanceToSquared(u.uLightDir.value) > 1e-6 || sigma !== lastSigma;
    near.update(renderer, x, z, shapeChanged, lightChanged);
    far.update(renderer, x, z, shapeChanged, lightChanged);
    if (shapeChanged) {
      lastCoverage = u.uCloudCoverage.value;
      lastLayerTop = u.uCloudTop.value;
      lastBase = u.uCloudBase.value;
      lastSheet = u.uOvercastMix.value;
      lastStorm = u.uStormDarkening.value;
      lastClearance = u.uHeroClearance.value;
      lastHero.copy(u.uHeroClearPos.value);
    }
    if (lightChanged) {
      lastSigma = sigma;
      lastSun.copy(u.uLightDir.value);
    }
  }

  const offset = u.uWindOffset.mul(WEATHER_WORLD_SPAN);
  const toWeather = (p: Position) => {
    const delta = p.xz.sub(u.uCameraPos.xz);
    const curved = dot(delta, delta).mul(EARTH_CURVATURE_FACTOR);
    return p.add(vec3(offset.x, curved, offset.y));
  };

  const layerSample = (channel: 'field' | 'light') =>
    Fn(([p, blend]: [Position, THREE.Node<'float'>]) => {
      const result = vec4(0).toVar();
      If(blend.lessThan(1), () => {
        result.assign(texture3DLevel(near[channel], near.uvw(p), float(0)));
      });
      If(blend.greaterThan(0), () => {
        const coarse = texture3DLevel(far[channel], far.uvw(p), float(0));
        result.assign(mix(result, coarse, blend));
      });
      return result;
    });
  const sampleField = layerSample('field');
  const sampleLight = layerSample('light');
  const cascadeWeight = (p: Position) => {
    const d = p.xz.sub(u.uCameraPos.xz).sub(offset);
    return smoothstep(float(11500 ** 2), float(18600 ** 2), dot(d, d));
  };
  const sunlight = Fn(([p]: [Position]) => {
    // The cache starts just below the condensation level. In clear air below
    // the volume, follow the solar ray to that level before looking it up.
    const lift = max(float(0), u.uCloudBase.sub(375).sub(p.y));
    const t = lift.div(max(u.uLightDir.y, float(0.038)));
    const entry = p.add(vec3(u.uLightDir.x.mul(t), lift, u.uLightDir.z.mul(t))).toConst();
    const visibility = sampleLight(entry, cascadeWeight(entry)).toConst();
    const edge = abs(far.uvw(entry).xy.sub(vec2(0.5)));
    const fade = smoothstep(float(0.39), float(0.49), max(edge.x, edge.y));
    const through = dot(visibility.rga, vec3(0.55, 0.34, 0.11));
    return mix(through, float(1), fade);
  });
  const surfaceLight = Fn(([xz, height]: [THREE.Node<'vec2'>, THREE.Node<'float'>]) => {
    const surface = float(1).toVar();
    If(u.uCloudsEnabled.greaterThan(0.5).and(u.uLightDir.y.greaterThan(0)), () => {
      const pos = vec3(xz.x.add(offset.x), height.add(70), xz.y.add(offset.y));
      surface.assign(float(0.24).add(sunlight(pos).mul(0.76)));
    });
    return clamp(surface, float(0), float(1));
  });

  // A rough surface only resolves broad billows. Trace three altitude
  // bands of the same curved, advected field used by the primary camera.
  const reflection = Fn(([origin, rd, clear]: [Position, Position, Position]) => {
    const sky = clear.toVar();
    If(u.uCloudsEnabled.greaterThan(0.5).and(rd.y.greaterThan(0.01)), () => {
      const start = toWeather(origin).toConst();
      const delta = origin.xz.sub(u.uCameraPos.xz);
      const b = rd.y.add(dot(delta, rd.xz).mul(2 * EARTH_CURVATURE_FACTOR)).toConst();
      const a4 = dot(rd.xz, rd.xz)
        .mul(4 * EARTH_CURVATURE_FACTOR)
        .toConst();
      const tint = u.uCloudBaseAmbient.mul(0.55).add(u.uGroundBounceColor.mul(0.11));
      const sun = u.uLightColor
        .mul(
          pow(max(float(0), dot(rd, u.uLightDir)), float(6))
            .mul(1.7)
            .add(0.37),
        )
        .toConst();
      const trans = float(1).toVar();
      const cloud = vec3(0).toVar();
      Loop(3, ({ i }) => {
        const h = float(i).mul(0.227).add(0.105);
        const target = mix(u.uCloudBase, u.uCloudTop, h);
        const dh = max(float(0), target.sub(start.y)).toConst();
        const dist = dh
          .mul(2)
          .div(max(float(0.02), b.add(sqrt(b.mul(b).add(a4.mul(dh))))))
          .toConst();
        const p = vec3(start.x.add(rd.x.mul(dist)), target, start.z.add(rd.z.mul(dist))).toConst();
        const blend = cascadeWeight(p).toConst();
        const field = sampleField(p, blend).toConst();
        const edge = abs(far.uvw(p).xy.sub(0.5));
        const distanceFade = smoothstep(float(0.33), float(0.49), max(edge.x, edge.y))
          .oneMinus()
          .mul(smoothstep(float(9000), float(88000), dist).oneMinus());
        const extinction = field.a
          .mul(u.uCloudDensityMult)
          .mul(u.uCloudSigma)
          .mul(distanceFade)
          .mul(smoothstep(float(0), float(80), dh));
        const alpha = exp(extinction.mul(-97)).oneMinus().toConst();
        const light = sampleLight(p, blend).toConst();
        const scatter = tint
          .mul(light.b.mul(0.64).add(0.36))
          .add(sun.mul(dot(light.rga, vec3(0.5, 0.34, 0.16))));
        cloud.addAssign(scatter.mul(trans).mul(alpha));
        trans.mulAssign(alpha.oneMinus());
      });
      sky.assign(clear.mul(trans).add(cloud));
    });
    return sky;
  });

  return {
    update,
    dispose() {
      near.dispose();
      far.dispose();
    },
    reflection,
    toWeather,
    sampleField,
    sampleLight,
    cascadeWeight,
    sunlight,
    surfaceLight,
  };
}
export type CloudVolume = ReturnType<typeof createCloudVolume>;
