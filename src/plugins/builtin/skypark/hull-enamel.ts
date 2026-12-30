import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGFormat,
} from 'three/webgpu';
import { positionLocal, texture, vec2 } from 'three/tsl';
import type { ShipContext } from './spec';

const size = 128;

function film() {
  let seed = 8161;
  function field(cols: number, rows: number) {
    const points = Float32Array.from({ length: cols * rows }, () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296 - 0.5;
    });
    return (x: number, y: number) => {
      const u = (x * cols) / size,
        v = (y * rows) / size;
      const i = Math.floor(u),
        j = Math.floor(v);
      const dx = u - i,
        dy = v - j;
      const t = dx * dx * (3 - 2 * dx);
      const top = j * cols;
      const bottom = ((j + 1) % rows) * cols;
      const right = (i + 1) % cols;
      const a = points[top + i]! * (1 - t) + points[top + right]! * t;
      const b = points[bottom + i]! * (1 - t) + points[bottom + right]! * t;
      return a + (b - a) * dy * dy * (3 - 2 * dy);
    };
  }
  const coat = field(7, 11),
    run = field(49, 8),
    wear = field(53, 43);
  const data = new Uint8Array(size * size * 2);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = 2 * (y * size + x);
      const base = coat(x, y),
        scuff = wear(x, y);
      data[i] = 128 + base * 182 + scuff * 67;
      data[i + 1] = 128 + run(x, y) * 141 - base * 62 + scuff * 46;
    }
  }
  return data;
}

let pixels: ReturnType<typeof film> | undefined;

export function enamelFilm({ bag }: ShipContext) {
  pixels ??= film();
  const map = bag.track(new DataTexture(pixels, size, size, RGFormat));
  map.name = 'Airframe · enamel film';
  map.wrapS = map.wrapT = RepeatWrapping;
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  const p = positionLocal;
  const st = p.xz.add(vec2(0.724, -0.837).mul(p.y)).div(vec2(287, 463));
  const surface = texture(map, st).rg.sub(0.5);
  return { tint: surface.x.mul(0.134).add(1), roughness: surface.y.mul(0.228) };
}
