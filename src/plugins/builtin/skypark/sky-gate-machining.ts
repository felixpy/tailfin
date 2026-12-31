import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three/webgpu';
import { dot, normalLocal, positionLocal, texture, vec2, vec3 } from 'three/tsl';
import type { ShipContext } from './spec';

export function tile(bytes: Uint8Array, width: number, height: number) {
  const sheet = new DataTexture(bytes, width, height);
  sheet.wrapS = sheet.wrapT = RepeatWrapping;
  sheet.magFilter = LinearFilter;
  sheet.minFilter = LinearMipmapLinearFilter;
  sheet.generateMipmaps = true;
  sheet.anisotropy = 4;
  sheet.needsUpdate = true;
  return sheet;
}

function samples(seed: number) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function serviceSkin() {
  const rand = samples(708419);
  const n = 1024;
  const pixels = new Uint8ClampedArray(n * n * 4);
  const rows = [0, 111, 169, 258, 307, 440, 526, 627, 685, 764, 857, 945, n];
  for (let j = 1; j < rows.length; j++) {
    const top = rows[j - 1]!;
    const height = rows[j]! - top;
    const count = [0, 6, 9, 7, 8, 5, 6, 6, 8, 7, 5, 7, 8][j]!;
    const start = Math.round(rand() * (n / count));
    let left = start;
    for (let k = 1; k <= count; k++) {
      const end = start + Math.round((n * (k === count ? k : k + 0.12 * (rand() - 0.5))) / count);
      const width = end - left;
      const paint = 227 + rand() * 23;
      const satin = 67 + 68 * rand();
      const camber = 19 + rand() * 24;
      const drains = width > 154 && rand() > 0.84;
      const hatch = !drains && height > 68 && rand() > 0.77;
      const strap = j === 3 || j === 8;
      for (let v = 0; v < height; v++) {
        const depth = Math.min(v, height - v);
        const run = rand();
        const streak = run ** 6;
        const weather = Math.max(0, 1 - depth / 7);
        const q = Math.abs(v - 23);
        for (let u = 0; u < width; u++) {
          const s = Math.abs(u - 29);
          const point = rand();
          const side = Math.min(u, width - u);
          const edge = Math.min(depth, side);
          const rolled = Math.min(1, side * 0.14, depth * 0.22);
          const well = hatch && s <= 16 && q <= 11 && s + q <= 24;
          const gasket = well && (s === 16 || q === 11 || s + q === 24);
          const latch = well && s >= 10 && q < 3;
          const socket = drains && u > 27 && u < 73 && q <= 7;
          const slot = socket && u % 6 < 3;
          const wash =
            drains && u > 73 && q <= 10 ? (1 - q / 10) * (1 - (u - 73) / (width - 73)) : 0;
          const flange = strap && v <= 5;
          const seal = !edge || gasket || slot || (flange && v === 5);
          const pin = (side === 3 && depth > 6 && v % 8 === 3) || (flange && v === 2 && u % 7 < 2);
          const dull =
            weather * 13 +
            (1 - rolled) * 16 +
            (wash * 46 + 29 * Math.max(0, 1 - u / 49)) * (0.29 + streak);
          const index = ((top + v) * n + ((left + u) % n)) * 4;
          pixels[index] = seal
            ? 51
            : pin
              ? 122
              : flange
                ? 214
                : latch
                  ? 191
                  : 138 + camber * rolled - (well ? 13 : 0);
          pixels[index + 1] = seal ? 196 : pin ? 74 : satin + dull * 0.52 + run * 6 + point * 5;
          pixels[index + 2] = pin || latch ? 179 : flange ? 105 : socket ? 135 : well ? 28 : 6;
          pixels[index + 3] = seal
            ? slot
              ? 75
              : gasket
                ? 77
                : 104
            : pin
              ? 109
              : latch
                ? 151
                : edge === 1 && (v > 2 || u > 2)
                  ? 254
                  : paint - dull - (socket ? 18 : well ? 14 : 0) + point * 4;
        }
      }
      left = end;
    }
  }
  const material = tile(new Uint8Array(pixels.buffer), n, n);
  material.name = 'Sky Gate · inspection ports and service courses';
  return material;
}

function rolledSheet() {
  const rand = samples(287451);
  const width = 512;
  const height = 256;
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let j = 0; j < height; j++) {
    const run = rand() - 0.5;
    const pitch = 1 + Math.floor(rand() * 4);
    const offset = rand();
    const score = rand() ** 14;
    for (let i = 0; i < width; i++) {
      const p = ((i / width) * pitch + offset) % 1;
      const fade = 4 * p * (1 - p);
      const fleck = rand() - 0.5;
      const line = fade * run;
      const groove = fade * score;
      const index = (j * width + i) * 4;
      pixels[index] = 140 + line * 37 + fleck * 14 - groove * 88;
      pixels[index + 1] = 86 + line * 65 + fleck * 32 + groove * 61;
      pixels[index + 2] = 198 + line * 28 - groove * 82;
      pixels[index + 3] = 236 + line * 21 + fleck * 17 - groove * 28;
    }
  }
  const sheet = tile(new Uint8Array(pixels.buffer), width, height);
  sheet.name = 'Sky Gate · directional titanium grain';
  return sheet;
}

export function rolledMetal({ bag }: ShipContext) {
  const surface = bag.track(rolledSheet());
  const axis = normalLocal.abs().min(1);
  const weights = axis.mul(axis);
  const n = weights.div(dot(weights, vec3(1)).max(0.00001));
  const p = positionLocal;
  const pitch = vec2(1 / 29, 1 / 6.2);
  return texture(surface, p.zy.mul(pitch))
    .mul(n.x)
    .add(texture(surface, p.zx.mul(pitch)).mul(n.y))
    .add(texture(surface, p.xy.mul(pitch)).mul(n.z));
}
