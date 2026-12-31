import {
  abs,
  attribute,
  exp,
  float,
  max,
  texture,
  vec2,
  vec4,
  length,
  positionLocal,
  uniform,
} from 'three/tsl';
import * as THREE from 'three/webgpu';
import type { AtmosphereCloudsHandle, AtmosphereUpdateInput } from '@/contracts';
import type { AtmosphereUniforms } from '../atmosphere-uniforms';
import { buildDischarge, type Discharge } from './leader';
import { sampleStormFlash } from '../weather-lighting';

const CAPACITY = 4200;
type Sample = AtmosphereCloudsHandle['sampleCloudDensityCPU'];

function channels() {
  const geometry = new THREE.BufferGeometry();
  const corners = new THREE.BufferAttribute(new Float32Array(CAPACITY * 4 * 3), 3).setUsage(
    THREE.DynamicDrawUsage,
  );
  const data = new THREE.BufferAttribute(new Float32Array(CAPACITY * 4 * 4), 4).setUsage(
    THREE.DynamicDrawUsage,
  );
  const indices = new Uint16Array(CAPACITY * 6);
  for (let i = 0; i < CAPACITY; i++) {
    const j = i * 4;
    indices.set([j, j + 1, j + 2, j + 2, j + 1, j + 3], 6 * i);
  }
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.setAttribute('position', corners);
  geometry.setAttribute('arcProfile', data);
  geometry.setDrawRange(0, 0);
  const material = new THREE.NodeMaterial();
  material.name = 'TransientLightning';
  material.vertexNode = vec4(positionLocal.xy, float(0.5), float(1));
  const arc = attribute('arcProfile', 'vec4');
  const r = length(vec2(arc.x, max(abs(arc.y).sub(arc.z), 0)));
  const core = exp(r.mul(r).mul(-1.52)).mul(arc.w).mul(11);
  const aura = exp(r.mul(-0.36)).mul(arc.w).mul(0.69);
  material.fragmentNode = vec4(core, aura, positionLocal.z, 1);
  material.depthTest = false;
  material.depthWrite = false;
  material.toneMapped = false;
  material.transparent = true;
  material.side = THREE.DoubleSide;
  material.forceSinglePass = true;
  material.blending = THREE.CustomBlending;
  material.blendEquation = THREE.MaxEquation;
  material.blendSrc = THREE.OneFactor;
  material.blendDst = THREE.OneFactor;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.name = 'Intra-cloud discharge';
  return { geometry, material, mesh, data, corners };
}

export function createLightningPass(u: AtmosphereUniforms) {
  const { mesh, geometry, material, data, corners } = channels();
  const scene = new THREE.Scene();
  scene.add(mesh);
  const target = new THREE.RenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  target.texture.name = 'Lightning.RadianceAndDistance';
  const energy = uniform(0);
  let cell: Discharge | undefined;
  let previous = -1,
    played = -1;
  let stormStart = 0;
  let strikeCount = 0;
  let enabled = false,
    imc = false;
  let time = sampleStormFlash(0);
  let prepare = false;
  const vp = new THREE.Matrix4();
  const a = new THREE.Vector3(),
    b = new THREE.Vector3();
  const size = new THREE.Vector2();
  const offset = new THREE.Vector3();

  function update(
    input: AtmosphereUpdateInput,
    active: boolean,
    inside: boolean,
    reduced: boolean,
  ) {
    if (enabled !== active || inside !== imc || input.elapsed < stormStart) {
      enabled = active;
      imc = inside;
      previous = played = -1;
      cell = undefined;
      stormStart = input.elapsed;
      prepare = active;
    }
    time = sampleStormFlash(input.elapsed - stormStart);
    energy.value = active && !reduced ? time.channel : 0;
    u.uLightningIntensity.value = active ? (reduced ? time.soft : time.intensity) : 0;
    if (!enabled) return;
    if (time.age >= -0.42 && time.id !== previous) {
      const { x, z } = u.uAircraftFwd.value;
      cell = buildDischarge(
        time.id,
        input.aircraftPos,
        x,
        z,
        imc,
        u.uCloudBase.value,
        u.uCloudTop.value,
      );
      cell.center.addScaledVector(input.aircraftVel, Math.max(0, -time.age));
      u.uLightningPos.value.copy(cell.center);
      const spine = cell.paths[0]!;
      const span = (spine.length - 1) / 3;
      u.uLightningAxis.value
        .subVectors(spine[2 * span]!.position, spine[span]!.position)
        .normalize();
      previous = time.id;
    }
    if (time.age >= 0 && time.id !== played) {
      played = time.id;
      strikeCount++;
    }
  }

  function project(camera: THREE.PerspectiveCamera, width: number, height: number, sample: Sample) {
    if (!cell) return;
    vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const scale = height / 1080;
    const origin = camera.position;
    offset.copy(cell.center).sub(origin);
    let count = 0;
    for (const path of cell.paths) {
      let attenuation = 1;
      let lastDistance = 0;
      for (let i = 0; i < path.length; i++) {
        const point = path[i]!;
        const p = point.position;
        const dx = offset.x + p.x,
          dy = offset.y + p.y,
          dz = offset.z + p.z;
        const distance = Math.hypot(dx, dy, dz);
        a.copy(b);
        b.copy(p).add(cell.center).applyMatrix4(vp);
        b.x *= width * 0.5;
        b.y *= height * 0.5;
        const z0 = lastDistance;
        lastDistance = distance;
        if (
          i === 0 ||
          count === CAPACITY ||
          Math.max(a.z, b.z) > 1 ||
          Math.min(a.z, b.z) < 0 ||
          Math.min(distance, z0) < 65
        )
          continue;
        if (Math.min(Math.abs(a.x), Math.abs(b.x)) > width * 0.5 + 48 && a.x * b.x > 0) continue;
        if (Math.min(Math.abs(a.y), Math.abs(b.y)) > height * 0.5 + 48 && a.y * b.y > 0) continue;
        if (time.age < 0 && point.progress > 1 + time.age / 0.064) break;
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        if (len < 0.013) continue;
        if (imc) {
          attenuation = 0.89 * Math.exp(-Math.max(0, distance - 140) / 320);
        } else if (i % 9 === 1) {
          let optical = 0;
          for (let k = 0; k < 5; k++) {
            const t = (k + 0.5) / 5;
            optical += sample(
              origin.x + dx * t,
              origin.y + dy * t,
              origin.z + dz * t,
              u.uElapsed.value,
            );
          }
          attenuation = Math.exp(-optical * distance * 0.00069 - distance * 0.000094);
        }
        const power =
          point.energy * attenuation * (point.depth === 0 ? 1 : point.depth === 1 ? 0.405 : 0.22);
        const half = Math.max(
          0.56,
          scale * (0.44 + 0.88 * point.energy) * (cell.range / distance) ** 0.48,
        );
        const far = half * 14;
        const ux = (b.x - a.x) / len,
          uy = (b.y - a.y) / len;
        const index = count++ * 4;
        for (let j = 0; j < 4; j++) {
          const side = j % 2 === 0 ? 1 : -1;
          const end = j < 2 ? -1 : 1;
          const x = (j < 2 ? a.x : b.x) + far * (end * ux + side * uy);
          const y = (j < 2 ? a.y : b.y) + far * (end * uy - side * ux);
          corners.setXYZ(index + j, (x * 2) / width, (y * 2) / height, (distance + z0) * 0.0005);
          const span = (len * 0.5) / half;
          data.setXYZW(index + j, side * 14, end * (span + 14), span, power);
        }
      }
    }
    corners.clearUpdateRanges();
    data.clearUpdateRanges();
    corners.addUpdateRange(0, Math.max(12, count * 12));
    data.addUpdateRange(0, Math.max(16, count * 16));
    corners.needsUpdate = true;
    data.needsUpdate = true;
    geometry.setDrawRange(0, count * 6);
  }

  function render(renderer: THREE.WebGPURenderer, camera: THREE.PerspectiveCamera, sample: Sample) {
    if (!enabled || (!prepare && energy.value < 0.002)) return;
    renderer.getDrawingBufferSize(size);
    const ratio = Math.min(1, 2560 / Math.max(size.x, size.y));
    const width = Math.max(1, Math.round(size.x * ratio)),
      height = Math.max(1, Math.round(size.y * ratio));
    target.setSize(width, height);
    if (energy.value >= 0.002) project(camera, width, height, sample);
    else geometry.setDrawRange(0, 6);
    prepare = false;
    const state = THREE.RendererUtils.resetRendererState(
      renderer,
      THREE.RendererUtils.saveRendererState(renderer),
    );
    try {
      renderer.setClearColor(0, 0);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
    } finally {
      THREE.RendererUtils.restoreRendererState(renderer, state);
    }
  }
  const radiance = texture(target.texture);
  return {
    radiance,
    energy,
    render,
    update,
    strikes: () => strikeCount,
    shift(x: number, z: number) {
      if (cell) {
        cell.center.x -= x;
        cell.center.z -= z;
      }
    },
    reset() {
      enabled = false;
      cell = undefined;
      energy.value = 0;
      u.uLightningIntensity.value = 0;
    },
    dispose() {
      scene.remove(mesh);
      geometry.dispose();
      material.dispose();
      target.dispose();
    },
  };
}

export type LightningPass = ReturnType<typeof createLightningPass>;
