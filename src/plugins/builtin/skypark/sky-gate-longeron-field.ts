export const hatchPlate = {
  wall: 0,
  pavement: 1,
  leaf: 2,
  frame: 3,
  grip: 4,
  sill: 5,
  pane: 6,
} as const;

export const downlight = {
  x: 0.286,
  y: 3.357,
  half: 0.7825,
  floor: 0.82,
  range: 4,
  width: 256,
  height: 128,
} as const;

export const sightLine = {
  pane: 55.846,
  centre: 2.39,
  guard: 65.35,
  crown: 1.948,
} as const;

let pixels: Uint8Array | undefined;

const coverage = (d: number, width: number) => Math.min(1, Math.max(0, d / width + 0.5));

function visible(h: number, z: number, sample: number) {
  const ray = (x: number) => (0.176 + x) / (downlight.x + 0.176);
  const dy = downlight.y - h;
  const dz = sample - z;
  const edge = ray(0.065);
  const off = Math.abs(z + edge * dz);
  const top = h + edge * dy;
  const reveal = coverage(Math.min(0.755 - off, 3.26 - top, 3.913 - off - top), 0.063);
  const rim = ray(-0.118);
  const window = Math.abs(z + rim * dz);
  const shade =
    h < 2.106
      ? coverage(0.35 - window, 0.043) *
        coverage(h + rim * dy - 2.12 - Math.max(0, window - 0.271), 0.074)
      : 0;
  return reveal * (1 - shade);
}

function handleShade(h: number, z: number, dz: number) {
  const dy = downlight.y - h;
  const front = 0.153 / (downlight.x + 0.176);
  const mount = 0.033 / (downlight.x + 0.176);
  if (h < 1.6385 && h + dy * mount > 1.6385) {
    return coverage(0.052 - Math.abs(z + mount * dz - 0.467), 0.042);
  }
  const line = h + front * dy;
  if (line < 1.701 || h > 1.965) return 0;
  const hit = Math.min(front, (1.965 - h) / dy);
  return coverage(0.018 - Math.abs(z + hit * dz - 0.467), 0.043);
}

export function hatchField() {
  if (pixels) return pixels;
  const { x, y, half, floor, range, width, height } = downlight;
  const samples = 12;
  const data = new Uint8Array(width * height * 4);
  const depth = y - floor;
  const pack = (flux: number, gain: number) =>
    Math.round(255 * Math.sqrt((flux * gain) / (samples + flux * gain)));
  for (let j = 0; j < height; j++) {
    const distance = ((j + 0.5) * range) / height;
    const dy = Math.max(0, depth - distance);
    const deckX = distance - x;
    for (let i = 0; i < width / 2; i++) {
      const z = ((i + 0.5) / width) * range * 2;
      let wall = 0,
        door = 0,
        latch = 0,
        deck = 0,
        free = 0;
      for (let k = 0; k < samples; k++) {
        const s = ((k + 0.5) / samples - 0.5) * 2 * half;
        const delta = s - z;
        const r2 = delta * delta + dy * dy + 0.025;
        const d2 = delta * delta + deckX * deckX + depth * depth;
        const falloff = (depth * depth) / d2;
        deck += (falloff * falloff) / d2;
        if (!dy) continue;
        const slant = (x + 0.176) ** 2 + r2;
        const incident = (dy * (x + 0.176)) / (slant * slant);
        free += incident;
        if (z < 0.68) {
          const through = incident * visible(floor + distance, z, s);
          door += through;
          if (z > 0.2 && floor + distance < 1.965)
            latch += through * handleShade(floor + distance, z, delta);
        }
        const lip = Math.abs(z + delta * (0.085 / x)) - 0.88;
        wall += (coverage(lip, 0.078) * (dy * x)) / (r2 + x * x) ** 2;
      }
      const left = (j * width + width / 2 - 1 - i) * 4;
      const right = (j * width + width / 2 + i) * 4;
      const leaf = door * 0.76 + free * 0.24;
      data[left] = data[right] = pack(wall * 0.91 + free * 0.09, 2.7);
      data[left + 1] = pack(leaf, 2.4);
      data[right + 1] = pack(leaf - latch * 0.76, 2.4);
      data[left + 2] = data[right + 2] = pack(deck, 3.6);
      data[left + 3] = data[right + 3] = pack(free, 2.7);
    }
  }
  pixels = data;
  return data;
}
