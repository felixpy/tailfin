import * as THREE from 'three/webgpu';
import type { ShipContext } from './spec';

function texture(
  { bag }: ShipContext,
  name: string,
  pixels: Uint8ClampedArray,
  width: number,
  repeat = 1,
) {
  const map = bag.track(
    new THREE.DataTexture(new Uint8Array(pixels.buffer), width, pixels.length / (width * 4)),
  );
  map.name = name;
  map.repeat.setScalar(repeat);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

function sequence() {
  let seed = 0x5e674d2;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
}

function relief(ctx: ShipContext, name: string, depth: Float32Array, size: number, repeat: number) {
  const pixels = new Uint8ClampedArray(depth.length * 4);
  const mask = size - 1;
  for (let y = 0; y < size; y++) {
    const row = y * size;
    const above = ((y + 1) & mask) * size;
    const below = ((y - 1) & mask) * size;
    for (let x = 0; x < size; x++) {
      const dx = depth[row + ((x - 1) & mask)]! - depth[row + ((x + 1) & mask)]!;
      const dy = depth[below + x]! - depth[above + x]!;
      const z = 127.5 / Math.sqrt(dx * dx + dy * dy + 1);
      const i = (row + x) * 4;
      pixels[i] = 127.5 + z * dx;
      pixels[i + 1] = 127.5 + z * dy;
      pixels[i + 2] = 127.5 + z;
      pixels[i + 3] = 255;
    }
  }
  return texture(ctx, name, pixels, size, repeat);
}

export function cladding(ctx: ShipContext) {
  const n = 1024;
  const noise = sequence();
  const courses = [
    [0, 146, 256, 370, 512, 654, 768, 881, n],
    [0, 99, 214, 403, 512, 616, 714, 848, n],
    [0, 161, 284, 385, 512, 637, 787, 923, n],
    [0, 113, 225, 342, 512, 688, 747, 837, n],
  ];
  const patches = Float32Array.from({ length: 32 }, () => noise() - 0.5);
  const trails = Float32Array.from({ length: n }, () => noise() ** 5);
  const salts = Float32Array.from({ length: 128 * 128 }, () => noise() - 0.5);
  function bloom(x: number, y: number) {
    const u = Math.floor(x),
      v = Math.floor(y),
      s = x - u,
      t = y - v;
    const left = u & 127,
      right = (u + 1) & 127;
    const top = (v & 127) * 128,
      bottom = ((v + 1) & 127) * 128;
    const a = salts[top + left]! * (1 - s) + salts[top + right]! * s;
    const b = salts[bottom + left]! * (1 - s) + salts[bottom + right]! * s;
    return a + (b - a) * t;
  }
  const drips = trails.map(
    (v, i) =>
      0.32 * v +
      0.18 * (trails[(i + 1) & 1023]! + trails[(i - 1) & 1023]!) +
      0.16 * (trails[(i + 2) & 1023]! + trails[(i - 2) & 1023]!),
  );
  const staining = Float32Array.from({ length: 256 }, (_, k) => Math.exp(-k * 0.034));
  const color = new Uint8ClampedArray(n * n * 4);
  const orm = new Uint8ClampedArray(color.length);
  const height = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    const row = y >>> 8;
    const seams = courses[row]!;
    const v = y % 256;
    const dv = Math.min(v, 255 - v);
    const weather = 0.073 * (v / 256) ** 2;
    let column = 0;
    for (let x = 0; x < n; x++) {
      const k = y * n + x;
      if (x >= seams[column + 1]!) column++;
      const u = x - seams[column]!;
      const width = seams[column + 1]! - seams[column]!;
      const du = Math.min(u, width - 1 - u);
      const edge = Math.min(du, dv);
      const index = row * 8 + column;
      const bias = patches[index]!;
      const grain = noise() - 0.5;
      const dust = bloom(x / 16, y / 16) * 0.064 + bloom(x / 4, y / 4) * 0.046;
      const discharge = drips[x]! * staining[255 - v]! * (0.376 + 5.7 * dust);
      const runoff = trails[x]! * weather + discharge;
      const seal = edge === 0;
      const joint = du < dv && x % 512 === 0;
      const screw = (du === 4 && dv % 19 < 2) || (dv === 4 && du % 23 < 2);
      const port = index === 3 || index === 14 || index === 24;
      const px = Math.abs(u - Math.floor(width * 0.64)),
        py = Math.abs(v - (index % 2 ? 76 : 173));
      const inset = port ? Math.max(px - 12, py - 18, px + py - 26) : 8;
      const rim = inset === 0;
      const grille = inset < -5 && index % 2 === 0 && v % 4 === 1;
      const latch = port && px > 8 && px < 11 && py < 3;
      const decal =
        index % 13 === 1 && u > 12 && u < 29 && ((v > 226 && v < 229) || (v === 223 && u < 24));
      const scuff = grain * 0.048 + dust - runoff * 1.18;
      const panel = 0.909 + bias * 0.095 + scuff - (inset < 0 ? 0.079 : 0);
      const occlusion = seal
        ? joint
          ? 0.21
          : 0.54
        : rim
          ? 0.13
          : grille || latch || screw || decal
            ? 0.39
            : edge < 2
              ? 0.86
              : edge === 2
                ? 1.035
                : 1 - 0.08 * Math.max(0, 1 - edge / 13);
      const value = panel * occlusion * 255;
      const i = k * 4;
      color[i] = value * (1 + 0.045 * bias);
      color[i + 1] = value;
      color[i + 2] = value * (1 - 0.062 * bias);
      color[i + 3] = 255;
      orm[i] = 255 * Math.min(1, occlusion * 1.42);
      orm[i + 1] =
        255 * (seal || rim ? 1 : screw || latch ? 0.55 : 0.8 + bias * 0.2 - scuff * 0.89);
      orm[i + 2] = seal || grille ? 90 : 255;
      orm[i + 3] = 255;
      const bow = (4 * u * (width - u)) / (width * width);
      height[k] =
        (bow * v * (256 - v) * (0.18 + bias * 0.08)) / 16384 +
        (seal || rim
          ? -0.32
          : screw || grille
            ? -0.27
            : latch
              ? 0.28
              : (edge === 1 ? -0.09 : 0) + (inset < 0 ? -0.11 : 0)) +
        scuff * 0.34;
    }
  }
  const surface = texture(ctx, 'Nadir · enamel ORM', orm, n, 0.5);
  return {
    map: texture(ctx, 'Nadir · baked panel reveals', color, n, 0.5),
    normalMap: relief(ctx, 'Nadir · rolled seams', height, n, 0.5),
    roughnessMap: surface,
    metalnessMap: surface,
    aoMap: surface,
  };
}

export function brushed(ctx: ShipContext) {
  const n = 256;
  const data = new Uint8ClampedArray(n * n * 4);
  const height = new Float32Array(n * n);
  const noise = sequence();
  const stains = Float32Array.from({ length: n }, () => noise() ** 9);
  for (let y = 0; y < n; y++) {
    const machining = noise() - 0.5;
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const edge = Math.min(x, n - 1 - x, y, n - 1 - y);
      const soil = 0.19 * Math.max(0, 1 - edge / 8) + stains[x]! * 0.086 * (1 - y / n);
      const grain = (noise() - 0.5) * 0.044 + machining * 0.041;
      height[i] = grain * 0.37 - (edge === 0 ? 0.18 : 0);
      data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = 255 * (0.937 - soil + grain);
      data[i * 4 + 3] = 255;
    }
  }
  const map = texture(ctx, 'Nadir · machined edges', data, n);
  return { map, normalMap: relief(ctx, 'Nadir · milling', height, n, 1), roughnessMap: map };
}

export function portLights(ctx: ShipContext) {
  const cell = 64;
  const width = 8 * cell;
  const pixels = new Uint8ClampedArray(width * 32 * cell * 4);
  const noise = sequence();
  for (let j = 0; j < 32; j++) {
    for (let i = 0; i < 8; i++) {
      const power = noise() < 0.29 ? 0.042 : 0.28 + noise() * 0.46;
      const cool = noise() < 0.14;
      const blind = noise() < 0.14 ? 48 : Math.floor(noise() * 17) + 3;
      const join = 9 + Math.floor(noise() * 12);
      const nightstand = Math.round(23 + 24 * noise());
      const shade = noise() < 0.4 ? 0.33 : 0.86;
      const sill = 13 + Math.floor(noise() * 6);
      for (let v = 0; v < cell; v++) {
        const x = j % 2 ? v : 63 - v;
        const fold = 0.68 + 0.29 * Math.sin(x * 1.74);
        const drape = x < blind || x > 56;
        for (let u = 0; u < cell; u++) {
          const index = ((j * cell + v) * width + i * cell + u) * 4;
          const border = Math.min(u - 2, 48 - u, x - 6, 57 - x);
          const handle = x === 29 && u >= 13 && u <= 20;
          const vent = u >= 52 && u <= 56 && u % 2 === 0 && x > 15 && x < 48;
          const mask = handle
            ? 0
            : border < 0
              ? vent
                ? 0.28
                : 0
              : border === 0 || x === 31 || x === 32
                ? 0.42
                : 1;
          const valance = u >= 43 && u < 46 && x > 18 && x < 49;
          const delta = Math.abs(x - nightstand);
          const panel = (x > join && x < join + 3) || (u < sill && x <= 39);
          const light = delta <= 2 && u > sill + 4 && u < sill + 10;
          const glowRadius = (u - sill - 7) ** 2 + delta ** 2;
          const wash =
            0.086 + 0.48 * (u / 48) ** 2 + shade * Math.max(0, 1 - glowRadius / 155) ** 2 * 0.36;
          const back = light ? shade : panel ? 0.076 : valance ? 0.78 : wash;
          const glow = power * (drape ? fold * (0.052 + (0.36 * u) / 48) : back);
          pixels[index] = glow * (cool ? 166 : 255);
          pixels[index + 1] = glow * (cool ? 209 : 189);
          pixels[index + 2] = glow * (cool ? 255 : 139);
          pixels[index + 3] = mask * 255;
        }
      }
    }
  }
  return texture(ctx, 'Nadir · service deck lighting', pixels, width);
}
