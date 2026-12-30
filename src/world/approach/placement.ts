import * as THREE from 'three/webgpu';
import {
  abs,
  dot,
  float,
  floor,
  Fn,
  fract,
  instanceIndex,
  length,
  max,
  mix,
  pow,
  smoothstep,
  step,
  storage,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import type { CityLighting } from '../city/city-material';
import { CLIPMAP_BASE_CELL, CLIPMAP_HALF_CELLS } from '../world-constants';
import { STYLES } from './canopy-atlas';

const treeBase = 0.205;
const grassBase = 0.307;

export function foliageReach(seed: number, range: number) {
  const reachBase = seed >= 3 ? grassBase : treeBase;
  const w = Math.fround(Math.fround(Math.abs(seed)) * Math.fround(39.31));
  const t = w - Math.floor(w);
  return range * (reachBase + (1 - reachBase) * t * t * t * t);
}

export function createPlacement(
  lighting: CityLighting,
  geometry: THREE.InstancedBufferGeometry,
  capacity: number,
  eye: THREE.UniformNode<'vec3'>,
  range: THREE.UniformNode<'float'>,
  meadow = false,
) {
  const stems = new THREE.StorageInstancedBufferAttribute(capacity, 4);
  const frames = new THREE.StorageInstancedBufferAttribute(capacity, 4);
  const input = storage(stems, 'vec4', capacity).toReadOnly();
  const output = storage(frames, 'vec4', capacity);
  geometry.setAttribute('aStem', stems);
  geometry.setAttribute('aFrame', frames);
  const u = lighting.uniforms;
  const sample = lighting.samplers.sampleTerrainDemTSL;
  const compute = Fn(() => {
    const stem = input.element(instanceIndex).toVar();
    const root = stem.xy;
    const seed = abs(stem.z);
    const delta = abs(root.sub(u.uCamXZ));
    const outer = max(delta.x, delta.y);
    const ring = outer.div(CLIPMAP_HALF_CELLS * CLIPMAP_BASE_CELL);
    const size = step(float(1), ring)
      .add(step(float(2), ring).mul(2))
      .add(1)
      .mul(CLIPMAP_BASE_CELL)
      .toVar();
    const pitch = size.mul(2);
    const center = floor(u.uCamXZ.div(pitch)).mul(pitch);
    const fraction = abs(root.sub(center)).div(size);
    const morph = smoothstep(
      float(CLIPMAP_HALF_CELLS * 0.72),
      float(CLIPMAP_HALF_CELLS),
      max(fraction.x, fraction.y),
    );
    const pair = floor(root.div(pitch)).mul(pitch);
    const local = root.sub(pair).div(size).toVar();
    const split = morph.oneMinus().toVar();
    const second = step(vec2(split), local);
    const start = second.mul(split).toVar();
    const span = mix(vec2(split), vec2(morph.add(1)), second).toVar();
    const width = span.mul(size).toVar();
    const a = pair.add(start.mul(size)).toVar();
    const t = local
      .sub(start)
      .div(max(span, vec2(0.0001)))
      .toVar();
    const x = step(t.y, t.x);
    const mid = a.add(vec2(x, x.oneMinus()).mul(width));
    const corner = sample(a).toVar(),
      side = sample(mid).toVar(),
      diagonal = sample(a.add(width)).toVar();
    const z = max(t.x, t.y);
    const ground = corner
      .mul(z.oneMinus())
      .add(side.mul(abs(t.x.sub(t.y))))
      .add(diagonal.mul(t.x.add(t.y).sub(z)))
      .toVar();

    const dist = length(vec3(root.x, ground.x, root.y).sub(eye)).toVar();
    const age = smoothstep(float(0), float(0.86), u.uElapsed.sub(stem.w));
    const offset = root.sub(eye.xz);
    const h = ground.x.sub(dot(offset, offset).div(2 * 6371000));
    const base = meadow ? grassBase : treeBase;
    const reach = range.mul(mix(float(base), float(1), pow(fract(seed.mul(39.31)), float(4))));
    if (meadow) {
      const dx = mix(diagonal.x.sub(side.x), side.x.sub(corner.x), x).div(
        max(width.x, float(0.001)),
      );
      const dz = mix(side.x.sub(corner.x), diagonal.x.sub(side.x), x).div(
        max(width.y, float(0.001)),
      );
      const mask = smoothstep(float(0.65), float(1), dist.div(reach))
        .oneMinus()
        .mul(age)
        .mul(smoothstep(float(-0.25), float(0.47), ground.x))
        .mul(smoothstep(float(0.08), float(0.28), dot(ground.yz, ground.yz)).oneMinus());
      output.element(instanceIndex).assign(vec4(h, dx, dz, mask));
      return;
    }
    const mask = smoothstep(float(0.71), float(0.999), dist.div(reach))
      .oneMinus()
      .mul(age)
      .mul(smoothstep(float(-0.4), float(1.9), ground.x))
      .mul(smoothstep(float(0.49), float(0.89), dot(ground.yz, ground.yz)).oneMinus())
      .toVar();
    const alpine = smoothstep(float(450), float(1490), ground.x).mul(0.63);
    const bush = stem.z.lessThan(0);
    const cone = fract(seed.mul(7.19))
      .lessThan(alpine.add(0.34).mul(u.uTropical.mul(0.97).oneMinus()))
      .and(bush.not());
    const style = floor(seed.mul(STYLES / 2)).add(cone.select(float(0), float(STYLES / 2)));
    const canopy = bush.select(float(4.4), cone.select(float(24.2), float(20.1)));
    const height = canopy.mul(fract(seed.mul(618.19)).mul(0.51).add(0.56)).mul(mask);
    output.element(instanceIndex).assign(vec4(h, height, style, mask));
  })()
    .compute(capacity)
    .setName('Canopy roots');
  geometry.instanceCount = 0;
  let count = 0;
  function push(x: number, z: number, seed: number, birth: number) {
    if (count < capacity) stems.setXYZW(count++, x, z, seed, birth);
  }
  function upload() {
    geometry.instanceCount = count;
    if (count > 0) {
      stems.clearUpdateRanges();
      stems.addUpdateRange(0, count * 4);
      stems.needsUpdate = true;
      compute.count = count;
    }
    count = 0;
  }
  return { push, upload, geometry, compute };
}
