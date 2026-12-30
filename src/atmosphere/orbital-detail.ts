import * as THREE from 'three/webgpu';

export const DETAIL_MEAN = 0.495;

const side = 256;
const mask = side - 1;
const index = (x: number, y: number) => (x & mask) + (y & mask) * side;
const ease = (t: number) => t * t * (3 - 2 * t);
const byte = (value: number) => Math.min(255, Math.max(0, Math.round(value * 255)));

function lattice() {
  const samples = new Float32Array(side * side);
  let state = 0x43495459;
  for (let i = 0; i < samples.length; i++) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    samples[i] = (state >>> 0) / 4294967296;
  }
  return (x: number, y: number, scale: number) => {
    const a = Math.floor(x / scale);
    const b = Math.floor(y / scale);
    const dx = ease(x / scale - a);
    const dy = ease(y / scale - b);
    const i = a * scale;
    const j = b * scale;
    const u = samples[index(i, j)]! * (1 - dx) + samples[index(i + scale, j)]! * dx;
    const v = samples[index(i, j + scale)]! * (1 - dx) + samples[index(i + scale, j + scale)]! * dx;
    return u * (1 - dy) + v * dy;
  };
}

function avenues(data: Uint8Array, noise: ReturnType<typeof lattice>) {
  const districts = 6;
  const spacing = side / districts;
  const site = (x: number, y: number) => {
    const u = x % districts;
    const v = y % districts;
    return {
      x: (x + 0.8 * noise(u + 11, v + 7, 1)) * spacing,
      y: (y + 0.8 * noise(u + 93, v + 56, 1)) * spacing,
    };
  };
  const draw = (x: number, y: number, dx: number, dy: number) => {
    const a = site(x, y);
    const b = site(x + dx, y + dy);
    const bend = noise(x + 23 * dx, y + 71 * dy, 1) - 0.5;
    const count = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * 1.5);
    for (let step = 0; step < count; ++step) {
      const t = step / count;
      const shift = t * (1 - t) * bend * spacing;
      const u = a.x + (b.x - a.x) * t + shift * dy;
      const v = a.y + (b.y - a.y) * t - shift * dx;
      const j = index(Math.round(u), Math.round(v)) * 4 + 3;
      data[j] = Math.max(data[j]!, byte(0.3 + noise(u, v, 2) * 0.64));
    }
  };
  for (let y = 0; y < districts; ++y) {
    for (let x = 0; x < districts; ++x) {
      if (noise(x + 5, y + 6, 1) > 0.17) draw(x, y, 1, 0);
      if (noise(x + 2, y + 22, 1) > 0.22) draw(x, y, 0, 1);
      if (noise(x + 2, y + 32, 1) > 0.77) draw(x, y, 1, 1);
    }
  }
}

function createField() {
  const noise = lattice();
  const field = new Float32Array(side * side);
  const data = new Uint8Array(side * side * 4);
  for (let y = 0; y < side; ++y) {
    for (let x = 0; x < side; ++x) {
      const a = noise(x, y, 32) - 0.5;
      const b = noise(x + 49, y - 83, 64) - 0.5;
      const u = x + 16 * b + 5 * noise(x + 11, y, 16);
      const v = y - 24 * a + 8 * noise(y + 13, x, 8);
      const broad = noise(u, v, 16);
      const billow = Math.abs(noise(v + u, u - v, 16) - 0.45);
      const fold = noise(u - 25, v, 4);
      const grain = noise(v + 21, u, 2);
      const fine = noise(y, x, 1);
      const i = index(x, y);
      field[i] = a * 0.3 + broad * 0.52 + billow * 0.31 + fold * 0.2 + grain * 0.11 + fine * 0.055;
      const district = noise(Math.floor(x / 32), Math.floor(y / 32), 1);
      const row = (x + Math.round(y * (district - 0.5))) % 5 === 0;
      const street = (y - Math.round(x * (district - 0.5))) % 8 === 0;
      const spread = noise(x + 13, y + 11, 8);
      const lamps = (row || street ? 0.8 : 0.13) * (0.3 + fine) * spread;
      data[4 * i + 3] = byte(lamps);
    }
  }
  for (let y = 0; y < side; ++y) {
    for (let x = 0; x < side; ++x) {
      const i = index(x, y);
      const slopeX = field[index(x + 1, y)]! - field[index(x - 1, y)]!;
      const slopeY = field[index(x, y + 1)]! - field[index(x, y - 1)]!;
      data[i * 4] = byte(0.5 + slopeX * 2);
      data[i * 4 + 1] = byte(0.5 + slopeY * 2);
      data[i * 4 + 2] = byte(field[i]!);
    }
  }
  avenues(data, noise);
  return data;
}

let packed: ReturnType<typeof createField> | undefined;

export function orbitalDetail() {
  packed ??= createField();
  const map = new THREE.DataTexture(packed, side, side);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.anisotropy = 4;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}
