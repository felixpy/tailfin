import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three/webgpu';
import { normalGeometry, positionGeometry, texture, varying, vec2 } from 'three/tsl';
import type { VehicleContext } from './index';

const size = 128;
const cache = new WeakMap<VehicleContext['bag'], DataTexture>();

function relief() {
  const data = new Uint8ClampedArray(size * size * 4);
  let seed = 13056;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const address = (x: number, y: number) => 4 * ((x & (size - 1)) + (y & (size - 1)) * size);
  for (let y = 0; y < size; y++) {
    const v = (y * Math.PI) / 4;
    for (let x = 0; x < size; x++) {
      const i = address(x, y);
      const u = (x * Math.PI) / 4;
      const loop = Math.sin(u + 0.76 * Math.sin(v));
      const course = Math.cos(v + 0.53 * Math.cos(u));
      data[i] = 128 + 67 * loop + 39 * course + 29 * (random() - 0.5);
      data[i + 1] = random() * 255;
      data[i + 2] = random() * 255;
    }
  }
  for (let j = 0; j < 39; j++) {
    const a = size * random(),
      b = size * random();
    const r = 1.22 + 4.2 * random() ** 3;
    const elongation = 0.69 + random() * 0.38;
    for (let y = Math.floor(b - r / elongation); y <= b + r / elongation; y++)
      for (let x = Math.floor(a - r); x <= a + r; x++) {
        const t = 1 - ((x - a) ** 2 + ((y - b) * elongation) ** 2) / r ** 2;
        if (t <= 0) continue;
        const index = address(x, y) + 3;
        data[index] = Math.max(data[index]!, 245 * t * (r / 5.42) ** 0.5);
      }
  }
  return new Uint8Array(data.buffer);
}

let pixels: Uint8Array<ArrayBuffer> | undefined;

export function athleteGrain(bag?: VehicleContext['bag']) {
  const cached = bag && cache.get(bag);
  if (cached) return cached;
  const map = new DataTexture((pixels ??= relief()), size, size);
  map.name = 'Athlete · knit, pores and droplets';
  map.wrapS = map.wrapT = RepeatWrapping;
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.generateMipmaps = map.needsUpdate = true;
  map.anisotropy = 4;
  if (bag) {
    cache.set(bag, bag.track(map));
    bag.add(() => cache.delete(bag));
  }
  return map;
}

export function garmentDetail(map: DataTexture, pitch: number) {
  const n = varying(normalGeometry).setInterpolation('perspective', 'centroid');
  const weights = n.pow2().pow2();
  const w = weights.div(weights.x.add(weights.y).add(weights.z).max(0.001));
  const p = varying(positionGeometry).setInterpolation('perspective', 'centroid');
  const tile = p.div(16 * pitch);
  const fine = texture(map, tile.zy)
    .mul(w.x)
    .add(texture(map, tile.xz).mul(w.y))
    .add(texture(map, tile.xy).mul(w.z));
  const bias = p.xy.add(p.z.mul(vec2(0.417, -0.723)));
  const mottle = texture(map, bias.mul(1.73)).b.sub(0.5);
  const wash = texture(map, bias.mul(0.362)).g.sub(0.5);
  return { fine, mottle, wash, weights: w };
}
