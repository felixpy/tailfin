import * as T from 'three/webgpu';
import type { VehicleContext } from '../index';

export function grain(ctx: Pick<VehicleContext, 'bag'>) {
  const n = 192;
  const layers = 7;
  const channels = new Uint8ClampedArray(n * n * 4 * layers);
  const h = new Float32Array(n * n);
  let state = 101;
  function random() {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296 - 0.5;
  }
  const line = Float32Array.from({ length: n }, random);
  const k = (Math.PI * 2) / n;
  const cloud = Float32Array.from({ length: 24 * 24 }, random);
  const knot = (u: number, v: number) => cloud[(u % 24) + (v % 24) * 24]!;
  function pigmentCloud(x: number, y: number) {
    const u = x >> 3,
      v = y >> 3;
    const a = (x % 8) / 8,
      b = (y % 8) / 8;
    return (
      (knot(u, v) * (1 - a) + knot(u + 1, v) * a) * (1 - b) +
      (knot(u, v + 1) * (1 - a) + knot(u + 1, v + 1) * a) * b
    );
  }
  for (let layer = 0; layer < layers; layer++) {
    for (let y = 0; y < n; y++) {
      const thread = line[y]!;
      for (let x = 0; x < n; x++) {
        const i = y * n + x;
        const p = 4 * (i + layer * n * n);
        const fleck = random();
        let relief = fleck * 0.074,
          pigment = fleck * 0.067 + pigmentCloud(x, y) * 0.046;
        if (layer === 1) {
          relief = thread * 0.087 + fleck * 0.038;
          pigment = thread * 0.077 + fleck * 0.031;
        } else if (layer === 2) {
          const pebble =
            Math.sin(k * (x * 44 + y * 13) + thread * 1.34) *
            Math.cos(k * (y * 39 - x * 9) + line[x]!);
          const hide = pigmentCloud(x, y);
          relief = fleck * 0.139 + pebble * 0.081 + hide * 0.052;
          pigment = relief * 0.29 + hide * 0.101 + fleck * 0.055;
        } else if (layer === 3) {
          const phase = y + 2.42 * Math.sin(k * (x + y * 2)) + 1.37 * Math.sin(k * (x * 2 - y * 4));
          const pore = line[Math.round(phase + n) % n]!;
          relief = pore * 0.04 + fleck * 0.024;
          const ribbon = phase + 5.3 * Math.sin(k * (x - y));
          pigment =
            pore * 0.107 +
            fleck * 0.041 +
            0.022 * Math.sin(ribbon * k * 7) +
            0.029 * Math.sin(phase * k * 17) +
            0.047 * line[Math.round((phase + n) * 0.25) % 48]!;
        } else if (layer === 4) {
          const zig = y % 48 < 24 ? y % 48 : 48 - (y % 48);
          const warp = line[(x + zig) % n]!;
          const weft = Math.sin(k * (x + zig) * 24);
          relief = fleck * 0.22 + warp * 0.122 + weft * 0.056;
          pigment =
            fleck * 0.34 +
            warp * 0.197 +
            thread * 0.189 +
            pigmentCloud(x, y) * 0.268 +
            weft * 0.033;
        } else if (layer === 5) {
          const aggregate = Math.sign(fleck) * (2 * fleck) ** 6;
          const quartz = pigmentCloud(x, y);
          const striation = Math.sin(k * (x * 5 - y * 4) + Math.sin(k * 7 * y) + quartz * 0.8);
          relief = aggregate * 0.072 + fleck * 0.037 + quartz * 0.033;
          pigment = aggregate * 0.257 + fleck * 0.078 + quartz * 0.155 + striation * 0.013;
        } else if (layer === 6) {
          const distance = Math.hypot((x % 8) - 3.5, (y % 8) - 3.5);
          const recess = T.MathUtils.smoothstep(distance, 0.9, 2.2) - 1;
          relief = recess * 0.241 + fleck * 0.061;
          pigment = recess * 0.412 + fleck * 0.084;
        }
        h[i] = relief;
        channels[p] = 205 + 207 * pigment;
        channels[p + 1] = 128 + 118 * relief + 17 * fleck;
      }
    }
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const i = y * n + x;
        const p = 4 * (i + layer * n * n);
        channels[p + 2] = 128 + 92 * (h[i]! - h[y * n + ((x + 1) % n)]!);
        channels[p + 3] = 128 + 92 * (h[i]! - h[((y + 1) % n) * n + x]!);
      }
  }
  const tiles = ctx.bag.track(
    new T.DataArrayTexture(new Uint8Array(channels.buffer), n, n, layers),
  );
  tiles.name = 'Nadir · cabin relief';
  tiles.wrapS = tiles.wrapT = T.RepeatWrapping;
  tiles.generateMipmaps = true;
  tiles.anisotropy = 4;
  tiles.minFilter = T.LinearMipmapLinearFilter;
  tiles.magFilter = T.LinearFilter;
  tiles.needsUpdate = true;
  return tiles;
}
