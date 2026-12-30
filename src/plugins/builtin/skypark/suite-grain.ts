import { MathUtils, type DataArrayTexture } from 'three/webgpu';

export function suiteGrain(stock: DataArrayTexture) {
  const { width: n, depth, data } = stock.image;
  if (!data) return stock;
  let start = (depth - 1) * n * n * 4;
  const h = new Float32Array(n * n);
  let seed = 24091;
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const yarn = Float32Array.from({ length: n }, rand);
  const omega = (2 * Math.PI) / n;
  for (let j = 0; j < n; j++) {
    const row = Math.floor(j / 4);
    for (let i = 0; i < n; i++) {
      const u = i + 2.25 * (row % 2) + 0.676 * yarn[row]!;
      const nap = Math.cos(u * omega * 38) * Math.cos(j * omega * 24);
      const ridge = Math.sin(j * omega * 48);
      const fuzz = rand() - 0.5;
      const t = j * n + i;
      h[t] = 0.275 * nap + 0.23 * ridge + 0.29 * fuzz;
      data[start + t * 4] = MathUtils.clamp(
        201 + 124 * h[t] + 34 * (yarn[row]! - 0.5) + 23 * fuzz,
        58,
        255,
      );
      data[start + t * 4 + 1] = 132 + 45 * h[t];
    }
  }
  const slopes = () => {
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const t = j * n + i;
        data[start + t * 4 + 2] = 128 + 96 * (h[t]! - h[j * n + ((i + 1) % n)]!);
        data[start + t * 4 + 3] = 128 + 96 * (h[t]! - h[((j + 1) % n) * n + i]!);
      }
  };
  slopes();

  start = 2 * n * n * 4;
  const nx = 52,
    ny = 69;
  const pores = Float32Array.from({ length: nx * ny * 3 }, rand);
  const bend = Float32Array.from(
    yarn,
    (_, i) => Math.sin(i * omega * 3) * 0.73 + Math.sin(i * omega * 7) * 0.317,
  );
  for (let j = 0; j < n; j++) {
    const x0 = bend[j]!;
    for (let i = 0; i < n; i++) {
      const u = (i * nx) / n + x0,
        v = (j * ny) / n + bend[(i + 83) % n]! * 0.39;
      const a = Math.floor(u),
        b = Math.floor(v);
      let nearest = 100,
        next = 100,
        tone = 0;
      for (let y = b - 1; y <= b + 1; y++)
        for (let x = a - 1; x <= a + 1; x++) {
          const k = (((x + nx) % nx) + ((y + ny) % ny) * nx) * 3;
          const d = (x + pores[k]! - u) ** 2 + (y + pores[k + 1]! - v) ** 2;
          if (d < nearest) {
            next = nearest;
            nearest = d;
            tone = pores[k + 2]! - 0.5;
          } else next = Math.min(next, d);
        }
      const t = j * n + i,
        at = start + t * 4;
      const crest = MathUtils.smoothstep(next - nearest, 0, 0.49) - 0.53;
      const pore = rand() - 0.5;
      h[t] = 0.132 * crest + 0.086 * pore + 0.046 * tone;
      data[at] = 205 + (data[at]! - 205) * 0.43 + 13 * crest + 12 * tone + 10 * pore;
      data[at + 1] = 128 - 12 * crest + 18 * pore + 11 * tone;
    }
  }
  slopes();
  return stock;
}
