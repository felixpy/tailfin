import * as THREE from 'three/webgpu';

// Periodic void-and-cluster ranks. A threshold through the permutation stays
// well spaced even when the view ray is almost parallel to the cloud base.
const SIDE_BITS = 6;
const SIDE = 1 << SIDE_BITS;
const MASK = SIDE - 1;
const COUNT = SIDE * SIDE;
let tile: Uint8Array | undefined;

function rankTile() {
  const energy = new Float32Array(COUNT);
  const occupied = new Uint8Array(COUNT);
  const ranks = new Uint16Array(COUNT);
  const radius = 5;
  const kernel = Array.from({ length: 2 * radius + 1 }, (_, i) =>
    Math.exp(-0.5 * ((i - radius) / 1.55) ** 2),
  );

  function toggle(index: number, value: 0 | 1) {
    occupied[index] = value;
    const x = index & MASK;
    const y = index >> SIDE_BITS;
    for (let dy = -radius; dy <= radius; dy++) {
      const row = ((y + dy) & MASK) * SIDE;
      const scale = (value * 2 - 1) * kernel[dy + radius]!;
      for (let dx = -radius; dx <= radius; dx++) {
        const p = row + ((x + dx) & MASK);
        energy[p] = energy[p]! + scale * kernel[dx + radius]!;
      }
    }
  }

  function peak(value: 0 | 1) {
    let best = -Infinity;
    let index = 0;
    const sign = value * 2 - 1;
    for (let p = 0; p < COUNT; p++) {
      if (occupied[p] === value && energy[p]! * sign > best) {
        best = energy[p]! * sign;
        index = p;
      }
    }
    return index;
  }

  let seed = 73;
  let count = 0;
  const initial = COUNT >> 3;
  while (count < initial) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const index = seed >>> (32 - 2 * SIDE_BITS);
    if (!occupied[index]) {
      toggle(index, 1);
      count++;
    }
  }
  for (let i = 0; i < initial; i++) {
    const a = peak(1);
    toggle(a, 0);
    const b = peak(0);
    toggle(b, 1);
    if (a === b) break;
  }
  const initialMask = occupied.slice();
  for (let i = initial - 1; i >= 0; i--) {
    const index = peak(1);
    ranks[index] = i;
    toggle(index, 0);
  }
  energy.fill(0);
  for (let i = 0; i < COUNT; i++) if (initialMask[i]) toggle(i, 1);
  for (let i = initial; i < COUNT; i++) {
    const index = peak(0);
    ranks[index] = i;
    toggle(index, 1);
  }
  const data = new Uint8Array(COUNT * 4);
  const at = (x: number, y: number) =>
    ranks[(y & MASK) * SIDE + (x & MASK)]! >>> (2 * SIDE_BITS - 8);
  for (let y = 0; y < SIDE; y++) {
    for (let x = 0; x < SIDE; x++) {
      const i = (y * SIDE + x) * 4;
      data[i] = at(x, y);
      data[i + 1] = at(31 - y, x + 18);
      data[i + 2] = at(x + 13, 47 - y);
      data[i + 3] = at(y + 23, 8 - x);
    }
  }
  return data;
}

export function createCloudSamplingTexture(): THREE.DataTexture {
  tile ??= rankTile();
  const texture = new THREE.DataTexture(tile, SIDE, SIDE, THREE.RGBAFormat);
  texture.name = 'VolumetricClouds.blueNoise';
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = texture.magFilter = THREE.NearestFilter;
  texture.needsUpdate = true;
  return texture;
}

// Balanced 8x subpixel sequence. Motion reprojection is at the centre of a
// display pixel, independent of the offset used for the current ray bundle.
const SUBPIXEL = [
  [1, -3],
  [-1, 3],
  [5, 1],
  [-3, -5],
  [-5, 5],
  [-7, -1],
  [3, 7],
  [7, -7],
] as const;

export function setCloudSubpixel(out: THREE.Vector2, frame: number) {
  const [x, y] = SUBPIXEL[frame % SUBPIXEL.length]!;
  out.set(x / 16, y / 16);
}
