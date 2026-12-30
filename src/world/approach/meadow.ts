import * as THREE from 'three/webgpu';
import {
  attribute,
  clamp,
  color,
  cos,
  float,
  floor,
  Fn,
  fract,
  mix,
  positionGeometry,
  positionWorld,
  sin,
  smoothstep,
  texture,
  uniform,
  varyingProperty,
  vec3,
  vec4,
} from 'three/tsl';
import type { CityLighting } from '../city/city-material';
import { noise } from './canopy-atlas';
import { createPlacement, foliageReach } from './placement';

export const meadowRange = (budget: number) => (budget >= 13 ? 390 : budget > 0 ? 262 : 0);

function foliage() {
  const vertices: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  const random = noise(7283);
  for (let i = 0; i < 23; i++) {
    const angle = random() * Math.PI * 2;
    const cx = (random() - 0.5) * 5.87;
    const cz = (random() - 0.5) * 5.87;
    const dx = Math.cos(angle),
      dz = Math.sin(angle);
    const height = 0.67 + random() * 0.57;
    const coord = random();
    const n = vertices.length / 3;
    for (const t of [0, 1])
      for (const d of [-1, 1]) {
        vertices.push(cx + dx * d, t * height, cz + dz * d);
        uv.push(coord + d * 0.43, t);
      }
    indices.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
  }
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('aPatch', new THREE.Float32BufferAttribute(uv, 2));
  return geometry;
}

function grassBlade() {
  const width = 512,
    height = 128;
  const data = new Uint8Array(width * height * 2);
  const random = noise(9741);
  for (let blade = 0; blade < 335; blade++) {
    const x = random() * width;
    const tint = 112 + 143 * random();
    const tip =
      (0.55 + 0.28 * random() + 0.085 * Math.sin(x * 0.071) + 0.053 * Math.cos(x * 0.15)) * height;
    const lean = (random() - 0.56) * 77;
    const radius = 0.76 + random() * 2.1;
    for (let y = 0; y < tip; y++) {
      const t = y / tip;
      const c = x + t * t * lean;
      const r = radius * (1 - t * 0.85);
      for (let i = Math.floor(c - r); i <= Math.ceil(c + r); i++) {
        const a = Math.max(0, Math.min(1, r + 0.55 - Math.abs(c - i)));
        const k = 2 * (y * width + ((i + width) % width));
        if (data[k + 1]! <= a * 255) {
          data[k] = Math.round(tint * a * (0.44 + t * 0.56));
          data[k + 1] = Math.round(a * 255);
        }
      }
    }
  }
  const map = new THREE.DataTexture(data, width, height, THREE.RGFormat);
  map.wrapS = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

export function createMeadow(lighting: CityLighting) {
  const grass = grassBlade();
  const u = lighting.uniforms;
  const geometry = foliage();
  const eye = uniform(new THREE.Vector3());
  const range = uniform(0);
  const stems = createPlacement(lighting, geometry, 7200, eye, range, true);
  const material = new THREE.MeshBasicNodeMaterial({
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    fog: false,
  });
  const profile = varyingProperty('vec4', 'vMeadowProfile');
  material.positionNode = Fn(() => {
    const patch = attribute('aStem', 'vec4');
    const frame = attribute('aFrame', 'vec4');
    const seed = fract(patch.z);
    const type = floor(patch.z);
    const p = positionGeometry;
    const uv = attribute('aPatch', 'vec2');
    const angle = seed.mul(87.13);
    const z = sin(angle),
      x = cos(angle);
    const rise = type
      .lessThan(3.5)
      .select(float(0.64), type.lessThan(4.5).select(float(0.95), float(0.31)));
    const q = p.y.mul(rise);
    const lean = sin(
      u.uElapsed.mul(1.63).add(patch.x.mul(0.49)).add(patch.y.mul(0.18)).add(seed),
    ).mul(0.11);
    const drift = lean.mul(clamp(u.uWindStrength, float(0.45), float(2))).add(0.19);
    const dx = p.x.mul(x).sub(p.z.mul(z)).add(q.mul(drift)).mul(frame.w);
    const dz = p.z.mul(x).add(p.x.mul(z)).mul(frame.w);
    const h = frame.x.add(frame.y.mul(dx)).add(frame.z.mul(dz)).add(q.mul(frame.w)).sub(0.105);
    profile.assign(vec4(uv.x.add(seed), uv.y, type, seed));
    return vec3(patch.x.add(dx), h, patch.y.add(dz));
  })();
  const grassMap = texture(grass, profile.xy);
  material.opacityNode = grassMap.g;
  material.colorNode = Fn(() => {
    const wetland = profile.z.equal(4);
    const meadow = mix(color('#596334'), color('#979152'), profile.w);
    const reed = mix(color('#6f6538'), color('#ab935e'), profile.w);
    const coord = positionWorld.xz.sub(u.uDetailBounds.xy).mul(u.uDetailBounds.z);
    const tone = texture(lighting.detailColorTex, coord).level(float(0.8)).rgb;
    const weight = lighting.samplers.computeDetailWeightTSL(positionWorld.xz);
    const shade = grassMap.r.div(grassMap.g.add(0.001)).mul(1.44);
    const tint = mix(wetland.select(reed, meadow), tone, weight.mul(0.51));
    const direct = lighting.sampleCloudShadow(positionWorld.xz, positionWorld.y);
    const sun = u.uSunColor.mul(direct.mul(smoothstep(float(-0.07), float(0.71), u.uSunDir.y)));
    const bounce = mix(u.uHorizonColor, u.uSkyColor, float(0.68)).mul(0.85);
    const lit = tint.mul(bounce.add(sun)).mul(shade).mul(u.uRainWetness.mul(-0.29).add(1));
    return lighting.applyAerialPerspective(lit, positionWorld);
  })();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Mapped high grass and meadow margins';
  mesh.frustumCulled = false;
  mesh.visible = false;
  return {
    mesh,
    eye,
    range,
    populate(
      mask: Uint8Array,
      originX: number,
      originZ: number,
      meters: number,
      birth: number,
      excludes: (x: number, z: number) => boolean,
    ) {
      const count = Math.round(Math.sqrt(mask.length));
      const pitch = meters / count;
      const r = range.value + 68;
      const col = Math.floor((eye.value.x - originX) / pitch);
      const row = Math.floor((eye.value.z - originZ) / pitch);
      const pad = Math.ceil(r / pitch);
      for (let j = Math.max(0, row - pad); j <= Math.min(count - 1, row + pad); j++)
        for (let i = Math.max(0, col - pad); i <= Math.min(count - 1, col + pad); i++) {
          const kind = mask[j * count + i]!;
          if (!kind) continue;
          const x = originX + (i + 0.5) * pitch,
            z = originZ + (j + 0.5) * pitch;
          const d2 = (x - eye.value.x) ** 2 + (z - eye.value.z) ** 2;
          if (d2 > r * r) continue;
          const hash = ((Math.imul(i, 0x57e872d1) ^ Math.imul(j, 0xc37432b)) >>> 0) / 4294967296;
          const seed = Math.fround(kind + hash * 0.999);
          const edge = foliageReach(seed, range.value) + 68;
          if (d2 > edge * edge || excludes(x, z)) continue;
          stems.push(x, z, seed, birth);
        }
    },
    upload() {
      stems.upload();
      mesh.visible = geometry.instanceCount > 0;
    },
    prepare(renderer: THREE.WebGPURenderer) {
      if (mesh.visible) void renderer.compute(stems.compute);
    },
    dispose() {
      stems.compute.dispose();
      geometry.dispose();
      material.dispose();
      grass.dispose();
    },
  };
}
