import * as THREE from 'three/webgpu';
import {
  abs,
  attribute,
  clamp,
  color,
  cos,
  dot,
  float,
  Fn,
  fract,
  max,
  mix,
  normalize,
  positionGeometry,
  positionWorld,
  sin,
  smoothstep,
  texture,
  uniform,
  varyingProperty,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import type { CityLighting } from '../city/city-material';
import { buildSections } from './canopy-sections';
import { CELL, PLANES, STYLES } from './canopy-atlas';

import { createPlacement } from './placement';

function slices(distant: boolean) {
  const geometry = new THREE.InstancedBufferGeometry();
  buildSections(geometry, distant);
  geometry.instanceCount = 0;
  return geometry;
}

export function createTrees(lighting: CityLighting, bytes: Uint8Array<ArrayBuffer>) {
  const u = lighting.uniforms;
  const imprint = new THREE.DataTexture(bytes, CELL * STYLES, CELL * PLANES);
  imprint.name = 'Branch volume sections';
  imprint.minFilter = THREE.LinearMipmapLinearFilter;
  imprint.magFilter = THREE.LinearFilter;
  imprint.generateMipmaps = true;
  imprint.needsUpdate = true;
  const eye = uniform(new THREE.Vector3());
  const range = uniform(1);
  const lightOrigin = uniform(new THREE.Vector3());
  const incline = uniform(new THREE.Vector2());

  function material(casting: boolean) {
    const mat = new THREE.MeshBasicNodeMaterial({
      side: THREE.DoubleSide,
      alphaTest: 0.26,
      fog: false,
    });
    const vSection = varyingProperty('vec4', 'vTreeSection');
    const vFacing = varyingProperty('vec4', 'vTreeFacing');
    mat.positionNode = Fn(() => {
      const stem = attribute('aStem', 'vec4');
      const root = stem.xy;

      const seed = abs(stem.z);
      const frame = attribute('aFrame', 'vec4');
      const style = frame.z;
      const cone = style.lessThan(STYLES / 2);
      const bush = stem.z.lessThan(0);
      const crown = bush.select(float(1.54), cone.select(float(0.441), float(0.685)));
      const size = frame.y;
      const uv = attribute('aSection', 'vec2');
      vSection.assign(vec4(uv.x.add(style).div(STYLES), uv.y, frame.w.mul(0.35).add(0.65), seed));
      const p = positionGeometry;
      const angle = seed.mul(183.17);
      const rotation = vec2(cos(angle), sin(angle)).toVar();
      vFacing.assign(vec4(rotation, cone.select(float(1), float(0)), p.y));
      const swing = sin(u.uElapsed.mul(1.85).add(angle).add(root.x.mul(0.1)))
        .mul(0.058)
        .mul(p.y.mul(p.y))
        .mul(clamp(u.uWindStrength, float(0.5), float(2)));
      const across = vec2(dot(rotation, vec2(p.x, p.z.negate())), dot(rotation, p.zx))
        .mul(crown.mul(size))
        .add(swing);

      const h = frame.x.add(
        p.y
          .mul(1.054)
          .sub(bush.select(float(0.24), float(0.054)))
          .mul(size),
      );
      const xz = root.add(across);
      const world = casting ? xz.sub(incline.mul(h.sub(lightOrigin.y))) : xz;
      return vec3(world.x, h, world.y);
    })();
    const texel = texture(imprint, vSection.xy).bias(float(-0.19));
    mat.opacityNode = texel.a.mul(vSection.z);
    if (casting) {
      mat.toneMapped = false;
      mat.blending = THREE.NoBlending;
      mat.colorNode = vec3(max(float(0), positionWorld.y), 0, 0);
      return mat;
    }
    mat.colorNode = Fn(() => {
      const sample = texel.rgb.div(max(float(0.001), texel.a)).toVar();
      const cone = vFacing.z;
      const angle = vFacing.xy;
      const tilt = sample.xy.mul(2).sub(1);
      const rel = vFacing.w;
      const normal = normalize(
        vec3(
          dot(angle, vec2(tilt.x, tilt.y.negate())),
          rel.mul(0.64).add(0.21),
          dot(angle, tilt.yx),
        ),
      );
      const seed = fract(vSection.w.mul(39.73));
      const pine = mix(color('#2b3e32'), color('#475941'), seed);
      const hardwood = mix(color('#3d4f39'), color('#646e4a'), seed);
      const leaf = smoothstep(float(0.08), float(0.22), sample.b);
      const bark = mix(color('#443529'), color('#796855'), seed);
      const hue = mix(bark, mix(hardwood, pine, cone), leaf);
      const tint = hue.mul(u.uRainWetness.mul(-0.27).add(1));
      const sun = max(float(0), dot(normal, u.uSunDir).mul(0.82).add(0.18));
      const cloud = clamp(
        lighting.sampleCloudShadow(positionWorld.xz, positionWorld.y),
        float(0.18),
        float(1),
      );
      const diffuse = u.uSunColor.mul(cloud.mul(sun));
      const bounce = mix(u.uHorizonColor, u.uSkyColor, float(0.79)).mul(rel.mul(0.66).add(0.26));
      const cavity = mix(float(0.53), sample.b.mul(1.16), leaf);
      const lit = tint
        .mul(diffuse.add(bounce))
        .mul(cavity)
        .add(tint.mul(u.uLightningFlash).mul(0.19));
      return lighting.applyAerialPerspective(lit, positionWorld);
    })();
    return mat;
  }

  const visible = new THREE.Group();
  const caster = new THREE.Group();
  const crown = material(false);
  const occluder = material(true);
  function batch(distant: boolean, capacity: number) {
    const geo = slices(distant);
    const layer = new THREE.Mesh(geo, crown);
    const shadow = new THREE.Mesh(geo, occluder);
    layer.name = distant ? 'Distant woodland' : 'Canopy sections';
    shadow.name = layer.name + ' sunlight';
    layer.frustumCulled = shadow.frustumCulled = false;
    visible.add(layer);
    caster.add(shadow);
    return createPlacement(lighting, geo, capacity, eye, range);
  }
  const near = batch(false, 24000);
  const far = batch(true, 116000);
  return {
    visible,
    caster,
    eye,
    range,
    near,
    far,
    lightOrigin,
    incline,
    get active() {
      return near.geometry.instanceCount + far.geometry.instanceCount > 0;
    },
    prepare(renderer: THREE.WebGPURenderer) {
      if (near.geometry.instanceCount) void renderer.compute(near.compute);
      if (far.geometry.instanceCount) void renderer.compute(far.compute);
    },
    dispose() {
      for (const item of [near, far]) {
        item.compute.dispose();
        item.geometry.dispose();
      }
      crown.dispose();
      occluder.dispose();
      imprint.dispose();
    },
  };
}
export type Trees = ReturnType<typeof createTrees>;
