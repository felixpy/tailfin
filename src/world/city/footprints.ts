import { classifyRings, VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { footprintExclusions } from '../landmarks/landmark-sites';
import { facadeStyle } from './roof-detail';

export interface Footprint {
  flat: number[];
  holes: number[];
  height: number;
  base: number;
  x: number;
  z: number;
  seed: number;
  style: number;
  weight: number;
}

function locationSeed(x: number, z: number) {
  let hash = Math.imul(x, 0x45d9f3b) ^ Math.imul(z, 0x369dea0f);
  hash = Math.imul(hash ^ (hash >>> 16), 0x7feb352d);
  hash = Math.imul(hash ^ (hash >>> 15), 0x846ca68b);
  return ((hash ^ (hash >>> 16)) >>> 0) / 0x100000000;
}

export function readFootprints(bytes: ArrayBuffer, metres: number, key: string) {
  const layer = new VectorTile(new PbfReader(new Uint8Array(bytes))).layers['building'];
  const list: Footprint[] = [];
  if (!layer) return list;
  const omit = footprintExclusions(key, metres);
  const [, tileX, tileZ] = key.split('/').map(Number) as [number, number, number];
  for (let i = 0; i < layer.length; ++i) {
    const feature = layer.feature(i);
    const props = feature.properties;
    if (feature.type !== 3 || props['hide_3d']) continue;
    const height = Number(props['render_height']);
    const base = Math.max(0, Number(props['render_min_height'] ?? 0));
    if (!(height >= 4 && height <= 1000 && base < height)) continue;
    const size = feature.extent;
    const scale = metres / size;
    for (const polygon of classifyRings(feature.loadGeometry())) {
      const flat: number[] = [];
      const holes: number[] = [];
      let area2 = 0;
      let x0 = Infinity,
        z0 = Infinity,
        x1 = -Infinity,
        z1 = -Infinity;
      for (const ring of polygon) {
        if (ring.length < 4) continue;
        const start = flat.length;
        const count = ring.length - 1;
        for (let j = 0; j < count; j++) {
          const a = ring[(j + count - 1) % count]!;
          const p = ring[j]!;
          const b = ring[(j + 1) % count]!;
          area2 += a.x * p.y - a.y * p.x;
          if ((p.x - a.x) * (b.y - p.y) === (p.y - a.y) * (b.x - p.x)) continue;
          flat.push(p.x * scale, p.y * scale);
          if (!start) {
            x0 = Math.min(x0, p.x);
            z0 = Math.min(z0, p.y);
            x1 = Math.max(x1, p.x);
            z1 = Math.max(z1, p.y);
          }
        }
        if (flat.length - start < 6) flat.length = start;
        else if (start) holes.push(start / 2);
      }
      if (flat.length < 6 || flat.length > 1024) continue;
      const u = (x0 + x1) * 0.5;
      const v = (z0 + z1) * 0.5;
      if (u < 0 || v < 0 || u >= size || v >= size) continue;
      const x = u * scale,
        z = v * scale;
      if (omit.some((p) => Math.hypot(p.x - x, p.z - z) < p.radius)) continue;
      const extent = Math.sqrt((x1 - x0) * (z1 - z0)) * scale;
      if (extent < 4.5 && height < 110) continue;
      const seed = locationSeed(tileX * size + Math.round(u), tileZ * size + Math.round(v));
      const style = facadeStyle(props['colour'], seed);
      const areaPerEdge = (Math.abs(area2) * scale * scale) / flat.length;
      const weight =
        (height * Math.min(1.3, 0.59 + extent / 60) +
          Math.min(8, extent * 0.2) +
          Math.min(56, areaPerEdge) * 0.6 +
          Math.max(0, height - 32)) *
        (0.91 + seed * 0.18);
      list.push({ flat, holes, height, base, x, z, seed, style, weight });
    }
  }
  return list.toSorted((a, b) => b.weight - a.weight);
}
