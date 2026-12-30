import * as T from 'three/webgpu';
import type { VehicleContext } from '../index';
import { marbleMap, woodMap } from './veneer';

export { preparePoolMarble, preparePoolVeneer, setPoolMarble, setPoolVeneer } from './veneer';

export type Cut = 'stone' | 'wood' | 'tile' | 'metal';
type Random = () => number;

function grain(n: number, cols: number, rows: number, random: Random) {
  const cells = Float32Array.from({ length: cols * rows }, () => random() - 0.5);
  const result = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    const v = (y * rows) / n;
    const row = Math.floor(v);
    const fraction = v - row;
    const t = fraction * fraction * (3 - 2 * fraction);
    const a = cols * row,
      b = cols * ((row + 1) % rows);
    for (let x = 0; x < n; x++) {
      const u = (x * cols) / n;
      const j = Math.floor(u),
        k = (j + 1) % cols;
      const f = u - j;
      const s = f * f * (3 - 2 * f);
      const top = cells[a + j]! * (1 - s) + cells[a + k]! * s;
      const bottom = cells[b + j]! * (1 - s) + cells[b + k]! * s;
      result[y * n + x] = top * (1 - t) + bottom * t;
    }
  }
  return result;
}

function timber(n: number, data: Uint8ClampedArray, height: Float32Array, random: Random) {
  const figure = grain(n, 13, 4, random);
  const vessel = grain(n, 197, 19, random);
  const latewood = grain(n, 75, 7, random);
  const grainLines = Float32Array.from({ length: n }, () => random() - 0.5);
  const k = (Math.PI * 2) / n;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const band = x + figure[i]! * 5.6 + Math.sin(2 * k * y + 2.6 * Math.sin(k * x)) * 1.85;
      const fiber = grainLines[Math.round(band + n) % n]!;
      const curl = latewood[i]!;
      const growth = Math.pow(0.5 + 0.5 * Math.cos(37 * k * band + curl * 2), 4);
      const pore = Math.max(0, vessel[i]! - 0.22);
      const cut = 24 * figure[i]! + 42 * curl + 34 * fiber - 24 * growth;
      data[i * 4] = 220 + cut - 143 * pore + (random() - 0.5) * 12;
      data[i * 4 + 1] = 119 + 48 * growth - 26 * fiber + 66 * pore;
      height[i] = fiber * 0.067 + curl * 0.064 - 0.25 * pore - 0.035 * growth;
    }
  }
}

export const tilePitch = 0.8;
function glaze(n: number, data: Uint8ClampedArray, height: Float32Array, random: Random) {
  const clay = grain(n, 61, 68, random);
  const orangePeel = grain(n, 175, 161, random);
  const tint = Float32Array.from({ length: 32 }, () => random() - 0.5);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const u = x % 128,
        v = y % 64;
      const d = Math.min(u, 127 - u, v, 63 - v);
      const tile = tint[4 * Math.floor(y / 64) + Math.floor(x / 128)]!;
      const flat = clay[i]!;
      const speck = orangePeel[i]!;
      if (d === 0) {
        const grit = random() - 0.5;
        data[i * 4] = 126 + flat * 25 + grit * 31;
        data[i * 4 + 1] = 244 + grit * 17;
        height[i] = -0.36 + grit * 0.094 + flat * 0.069;
        continue;
      }
      const crown = (1 - ((u - 63.5) / 64) ** 2) * (1 - ((v - 31.5) / 32) ** 2);
      const rebate = d === 1 ? 0.124 : d === 2 ? 0.028 : d === 3 ? 0.005 : 0;
      data[i * 4] = 222 + tile * 35 + flat * 11 + speck * 6 + (d === 1 ? 9 : 0);
      data[i * 4 + 1] = 122 + tile * 46 + flat * 31 + speck * 22;
      height[i] = crown * (0.11 + 0.084 * tile) + flat * 0.082 + speck * 0.021 - rebate;
    }
  }
}

function satin(n: number, data: Uint8ClampedArray, height: Float32Array, random: Random) {
  const brushed = grain(n, 213, 7, random);
  for (let i = 0; i < n * n; i++) {
    const cut = brushed[i]! + 0.5 * (random() - 0.5);
    data[i * 4] = 234 + cut * 24;
    data[i * 4 + 1] = 120 + cut * 86;
    height[i] = cut * 0.037;
  }
}

export function cutMap(ctx: VehicleContext, kind: Cut) {
  if (kind === 'stone')
    return marbleMap(ctx, () => finishMap(ctx, kind, 1, new Uint8Array([220, 128, 128, 128])));
  if (kind === 'wood') return woodMap(ctx, () => proceduralMap(ctx, kind));
  return proceduralMap(ctx, kind);
}

function proceduralMap(ctx: VehicleContext, kind: Exclude<Cut, 'stone'>) {
  let seed = 724065;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const n = kind === 'metal' ? 256 : 512;
  const data = new Uint8ClampedArray(n * n * 4);
  const height = new Float32Array(n * n);
  ({ wood: timber, tile: glaze, metal: satin })[kind](n, data, height, random);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const dx = height[y * n + ((x + n - 1) % n)]! - height[y * n + ((x + 1) % n)]!;
      const dy = height[x + ((y + n - 1) % n) * n]! - height[x + ((y + 1) % n) * n]!;
      const scale = 127.5 / Math.hypot(dx, dy, 1);
      data[i * 4 + 2] = 127.5 + dx * scale;
      data[i * 4 + 3] = 127.5 + dy * scale;
    }
  }
  return finishMap(ctx, kind, n, new Uint8Array(data.buffer));
}

function finishMap(ctx: VehicleContext, kind: Cut, n: number, data: Uint8Array<ArrayBuffer>) {
  const tex = ctx.bag.track(new T.DataTexture(data, n, n));
  tex.name = 'Pool · ' + kind + ' finish';
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.magFilter = T.LinearFilter;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}
