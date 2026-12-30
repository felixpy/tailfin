import * as THREE from 'three/webgpu';
import type { ShipContext } from './spec';
import type { Finishes } from './cockpit-hardware';

export const desk = {
  x: 2600,
  z: -3730,
  yaw: 0.14,
  legX: 839,
  legZ: -75,
  width: 404,
  length: 825,
};
const reach = 796;
export const chair = {
  x: desk.x + reach * Math.sin(desk.yaw),
  z: desk.z + reach * Math.cos(desk.yaw),
  pivotZ: -28,
  radius: 189,
  width: 556,
  length: 974,
  trackX: 219,
};
export const pedestal = {
  scale: 0.56,
  eyeZ: 430,
  z: -1260,
  width: 1546,
  depth: 778,
};
const x0 = 1200;
const z0 = -4960;
const span = 3160;

export function floorUV(x: number, z: number) {
  return [(Math.abs(x) - x0) / span, (z - z0) / span] as const;
}

function rectDistance(x: number, z: number, width: number, length: number) {
  return Math.hypot(Math.max(0, Math.abs(x) - width / 2), Math.max(0, Math.abs(z) - length / 2));
}

export function pedestalUV(x: number, z: number) {
  const center = pedestal.eyeZ * (1 - pedestal.scale) + pedestal.z * pedestal.scale;
  return [0.5 + x / 2412, 0.5 + (z - center) / 2412] as const;
}

function detail(ctx: Pick<ShipContext, 'bag'>, name: string, data: Uint8Array, size: number) {
  const map = ctx.bag.track(new THREE.DataTexture(data, size, size));
  map.name = name;
  map.channel = 1;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

function footfall(x: number, z: number) {
  const side = Math.sign(x);
  const dz = z + 27 * side;
  const dx = Math.abs(x) - 168 + dz * 0.14;
  const heel = Math.hypot(dx / 108, dz / 152);
  const pivot = Math.hypot((dx - 33) / 136, (dz + 146 - 0.24 * dx) / 147);
  const fade = THREE.MathUtils.smoothstep;
  return Math.max(
    (1 - fade(heel, 0.09, 1.11)) * (0.78 + 0.1 * side),
    (1 - fade(pivot, 0.14, 1)) * 0.52,
  );
}

export function pedestalShadow(ctx: Pick<ShipContext, 'bag'>) {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  const { width, depth, scale } = pedestal;
  const heels = (pedestal.eyeZ - pedestal.z) * scale - 39;
  for (let j = 0; j < size; j++) {
    const z = ((j + 0.5) / size - 0.5) * 2412;
    for (let i = 0; i < size; i++) {
      const x = ((i + 0.5) / size - 0.5) * 2412;
      const d = rectDistance(x, z, width * scale, depth * scale);
      const base = THREE.MathUtils.smoothstep(d, 0, 88);
      const soft = THREE.MathUtils.smoothstep(d, 0, 492);
      const k = 4 * (j * size + i);
      data[k] = Math.round(255 * (0.09 + 0.54 * base + 0.37 * soft));
      data[k + 3] = Math.round(255 * footfall(x, z - heels));
    }
  }
  const map = detail(ctx, 'Bridge · pedestal contact', data, size);
  map.userData['bridgePress'] = 'tread';
  return map;
}

function floorGrain(ctx: ShipContext) {
  const size = 192;
  const data = new Uint8Array(size * size * 4);
  let seed = 719;
  for (let i = 0; i < data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const aggregate = seed / 4294967296;
    const x = (i / 4) % size;
    const y = Math.floor(i / (size * 4));
    const a = ((x + (Math.floor(y / 24) % 2) * 12) % 24) - 11.5;
    const b = (y % 24) - 11.5;
    const r = Math.sqrt(a * a + b * b);
    const cap = 1 - THREE.MathUtils.smoothstep(r, 7.1, 9.7);
    const lip = 1 - THREE.MathUtils.smoothstep(Math.abs(r - 9.85), 0, 2.1);
    data[i] = 19 + 192 * cap + 26 * aggregate;
    data[i + 1] = 186 + 24 * aggregate - 14 * cap + 9 * lip;
    data[i + 2] = 215 + 6 * cap - 18 * lip + 11 * aggregate;
    data[i + 3] = 255;
  }
  const map = detail(ctx, 'Bridge · embossed non-skid rubber', data, size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return map;
}

function occlusion(u: number, v: number) {
  const seatZ = v - reach - chair.pivotZ;
  const base = rectDistance(u, seatZ, chair.width, chair.length);
  const post = rectDistance(Math.abs(u) - desk.legX, v - desk.legZ, desk.width, desk.length);
  const nearest = Math.min(base, post);
  const seam = THREE.MathUtils.smoothstep(nearest, 0, 75);
  const apron = THREE.MathUtils.smoothstep(nearest, 0, 258);
  const top = rectDistance(u, v + 81, 2020, 830);
  const seat = rectDistance(u, seatZ, 492, 462);
  const tableShade = THREE.MathUtils.smoothstep(top, 0, 644);
  const chairShade = THREE.MathUtils.smoothstep(seat, 0, 531);
  return (
    (0.14 + 0.57 * seam + 0.29 * apron) * (0.53 + 0.47 * tableShade) * (0.63 + 0.37 * chairShade)
  );
}

export function stationFloor(ctx: ShipContext, m: Finishes) {
  const size = 320;
  const pixels = new Uint8Array(size * size * 4);
  const co = Math.cos(desk.yaw),
    si = Math.sin(desk.yaw);
  for (let j = 0; j < size; j++) {
    const z = z0 + ((j + 0.5) * span) / size;
    for (let i = 0; i < size; i++) {
      const x = x0 + ((i + 0.5) * span) / size;
      const u = co * (x - desk.x) - si * (z - desk.z);
      const v = co * (z - desk.z) + si * (x - desk.x);
      const level = 255 * occlusion(u, v);
      const p = (j * size + i) * 4;
      pixels[p] = pixels[p + 1] = pixels[p + 2] = Math.round(level);
      pixels[p + 3] = Math.round(255 * footfall(u, v - 134));
    }
  }
  const map = ctx.bag.track(new THREE.DataTexture(pixels, size, size));
  map.userData['bridgePress'] = 'footwell';
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = 4;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  const surface = ctx.bag.track(m.fascia.clone());
  surface.name = 'Bridge · non-skid deck and seat track occlusion';
  surface.color.set({ 'sky-gate': '#3a444e', corona: '#574e43', nadir: '#42474d' }[ctx.id]);
  surface.roughness = 0.9;
  surface.roughnessMap = floorGrain(ctx);
  surface.bumpMap = surface.roughnessMap;
  surface.bumpScale = 0.00108;
  surface.metalness = 0.012;
  surface.map = map;
  surface.aoMap = map;
  surface.aoMapIntensity = 0.72;
  return surface;
}
