import { abs, dot, float, Fn, max, mix, smoothstep, uniform, vec4 } from 'three/tsl';
import * as THREE from 'three/webgpu';
import type { CityLighting } from '../city/city-material';
import type { TerrainDemSamplers } from '../terrain/terrain-dem-sampler';
import { grade, projectStrip, zurich } from './strip';
import { createAirfield } from './airfield';

export function createAirports(
  lighting: CityLighting,
  sampleGround: (x: number, z: number) => number,
  sun?: THREE.DirectionalLight,
) {
  const site = zurich;
  const scene = new THREE.Group();
  scene.name = site.ident;
  scene.visible = false;
  const frame = uniform(new THREE.Vector4(1e6, 1e6, 1, 0));
  const raw = lighting.samplers.sampleTerrainDemTSL;
  const samplers: TerrainDemSamplers = {
    ...lighting.samplers,
    sampleTerrainDemTSL: Fn(([xz]: [THREE.Node<'vec2'>]) => {
      const surface = raw(xz).toConst();
      const offset = xz.sub(frame.xy).toConst();
      const along = dot(offset, frame.zw);
      const across = offset.y.mul(frame.z).sub(offset.x.mul(frame.w));
      const d = max(abs(along).sub(site.length / 2), abs(across));
      const fade = smoothstep(float(grade.flat), float(grade.fade), d);
      return mix(vec4(site.elevation, 0, 0, 1), surface, fade);
    }),
  };

  let strip: ReturnType<typeof projectStrip> | undefined;
  let model: ReturnType<typeof createAirfield> | undefined;
  function release() {
    if (!model) return;
    model.dispose();
    model = undefined;
    scene.clear();
  }
  function setOrigin(origin: { lat: number; lon: number }) {
    scene.visible = false;
    if (Math.abs(origin.lat - site.start.lat) > 1 || Math.abs(origin.lon - site.start.lon) > 1.5) {
      strip = undefined;
      frame.value.set(1e6, 1e6, 1, 0);
      release();
      return;
    }
    strip = projectStrip(site, origin);
    frame.value.set(strip.cx, strip.cz, strip.ux, strip.uz);
    scene.position.set(strip.origin.x, site.elevation, strip.origin.z);
    scene.rotation.y = strip.yaw;
    scene.scale.set(strip.scale, 1, strip.scale);
  }
  function update(x: number, z: number, elevation: number) {
    if (!strip) return;
    const d2 = (strip.cx - x) ** 2 + (strip.cz - z) ** 2 + (elevation - site.elevation) ** 2;
    scene.visible = d2 < 9_000 ** 2 && lighting.uniforms.uLandVisible.value > 0;
    if (!scene.visible) {
      if (d2 > 15_000 ** 2) release();
      return;
    }
    if (!model) {
      model = createAirfield(site, { ...lighting, samplers }, sun);
      scene.add(model.root);
    }
  }
  function sampleElevation(x: number, z: number) {
    const h = sampleGround(x, z);
    return strip ? strip.elevation(x, z, h) : h;
  }
  function excludes(x: number, z: number) {
    if (!strip) return false;
    if (strip.distance(x, z) < grade.clear) return true;
    const dx = x - strip.origin.x,
      dz = z - strip.origin.z;
    const station = dx * strip.ux + dz * strip.uz;
    return (
      station >= site.thresholdOffset - 915 &&
      station <= 0 &&
      Math.abs(dx * strip.uz - dz * strip.ux) < 32
    );
  }
  return { scene, samplers, sampleElevation, excludes, setOrigin, update, dispose: release };
}
