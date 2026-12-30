import * as THREE from 'three/webgpu';
import {
  attribute,
  mix,
  positionLocal,
  normalLocal,
  normalMap,
  texture,
  uv,
  vec2,
  vec3,
  vertexColor,
} from 'three/tsl';
import { hasBerthField } from './room-irradiance';
import { underwaterMetal } from '../pool/underwater-metal';
import { berthLight } from './room-light';
import type { VehicleContext } from '@/plugins/sdk';

function bakedEnamel(ctx: VehicleContext) {
  let seed = 22831;
  const next = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const n = 512;
  const data = new Uint8ClampedArray(n * n * 4);
  const relief = new Uint8ClampedArray(n * n);
  const mist = new Float32Array(n * n);
  for (let cells = 4; cells <= 128; cells *= 2) {
    const lattice = Float32Array.from({ length: cells * cells }, () => next() - 0.5);
    const sample = (i: number, j: number) => lattice[(j % cells) * cells + (i % cells)]!;
    const density = cells / n;
    for (let y = 0; y < n; y++) {
      const j = Math.floor(y * density);
      const dy = y * density - j;
      for (let x = 0; x < n; x++) {
        const i = Math.floor(x * density);
        const dx = x * density - i;
        const a = sample(i, j) * (1 - dx) + dx * sample(i + 1, j);
        const b = sample(i, j + 1) * (1 - dx) + dx * sample(i + 1, j + 1);
        mist[y * n + x] = mist[y * n + x]! + (a * (1 - dy) + b * dy) * 0.45;
      }
    }
  }
  for (let i = 0; i < n * n; i++) {
    const value = mist[i]!;
    data[4 * i] = 194 + 54 * value + (next() - 0.5) * 35;
    data[4 * i + 1] = 113 + value * 142 + next() * 26;
    relief[i] = 114 + value * 52 + next() * 28;
  }
  for (let scratch = 0; scratch < 890; scratch++) {
    const x = next() * n;
    const y = next() * n;
    const theta = next() * Math.PI;
    const len = 1 + Math.pow(next(), 6) * 65;
    for (let i = 0; i < len; i++) {
      const p = ((y + i * Math.sin(theta)) & (n - 1)) * n + ((x + i * Math.cos(theta)) & (n - 1));
      data[p * 4] = next() < 0.24 ? 117 : 250;
      data[p * 4 + 1] = 40;
      relief[p] = 62;
    }
  }
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = x + y * n;
      const u = ((x + 1) % n) + y * n;
      const v = x + ((y + 1) % n) * n;
      data[4 * i + 2] = 128 + (relief[i]! - relief[u]!) * 0.43;
      data[4 * i + 3] = 128 + (relief[i]! - relief[v]!) * 0.43;
    }
  }
  const map = ctx.bag.track(new THREE.DataTexture(new Uint8Array(data.buffer), n, n));
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = 4;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return texture(map);
}

const enamelMap = new WeakMap<VehicleContext, ReturnType<typeof bakedEnamel>>();
export function enamel(ctx: VehicleContext) {
  const existing = enamelMap.get(ctx);
  if (existing) return existing;
  const layer = bakedEnamel(ctx);
  enamelMap.set(ctx, layer);
  return layer;
}

const finishes = new WeakMap<VehicleContext, THREE.MeshStandardNodeMaterial>();

export function cabinFinish(ctx: VehicleContext) {
  const existing = finishes.get(ctx);
  if (existing) return existing;
  const mat = ctx.bag.track(
    new THREE.MeshStandardNodeMaterial({
      name: 'Selene · powdercoat, aged alloys and black rubber',
    }),
  );
  const grain = enamel(ctx);
  const prop = attribute('finish', 'vec2');
  const brushed = prop.y.smoothstep(0.37, 0.755);
  const floor = positionLocal.y
    .abs()
    .smoothstep(0.003, 0.017)
    .oneMinus()
    .mul(normalLocal.y.smoothstep(0.88, 0.999))
    .mul(positionLocal.x.abs().smoothstep(1.492, 1.532).oneMinus());
  const stock = brushed.max(floor.mul(0.64));
  const steel = hasBerthField(ctx) ? underwaterMetal(ctx, uv().mul(vec2(0.91, 1.43))) : grain;
  const lines = texture(grain.value, uv().mul(vec2(0.091, 3.18)))
    .g.sub(0.5)
    .mul(brushed);
  const rubber = prop.y.smoothstep(0.016, 0.052).oneMinus();
  const plated = prop.y.smoothstep(0.765, 0.959);
  const dry = grain.r.sub(0.754).mul(0.321);
  const tool = steel.r.sub(0.862).mul(0.42);
  const paint = vertexColor()
    .rgb.mul(mix(dry, tool, stock).add(lines.mul(0.279)).add(0.902))
    .toVar();
  const wear = mix(grain.g.sub(0.5), steel.g.sub(0.427), stock);
  const roughness = prop.x
    .add(wear.mul(brushed.mul(-0.22).add(0.49)))
    .add(floor.mul(0.058))
    .add(lines.mul(0.211))
    .sub(plated.mul(0.019))
    .clamp(0.129, 0.94)
    .toVar();
  const metal = prop.y.smoothstep(0.278, 0.81).mul(0.812).add(0.046).add(floor.mul(0.069)).clamp();
  const scratches = grain.ba.sub(0.5).mul(stock.mul(-0.187).add(0.294));
  const polish = plated.mul(-0.2).add(0.405);
  const relief = scratches
    .add(steel.ba.sub(0.5).mul(stock).mul(polish))
    .mul(rubber.mul(-0.36).add(1));
  const normal = normalMap(vec3(relief.add(0.5), 1));
  mat.roughnessNode = roughness;
  mat.metalnessNode = metal;
  mat.normalNode = normal;
  const { ao, scatter, specular } = berthLight(ctx);
  const bounce = paint.mul(scatter).mul(metal.mul(-0.57).add(1));
  mat.colorNode = paint.mul(ao);
  mat.aoNode = ao;
  mat.emissiveNode = bounce.add(specular(paint, metal, roughness, normal)).mul(ao);
  finishes.set(ctx, mat);
  return mat;
}
