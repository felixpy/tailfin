import { patch } from './furniture-parts';
import type { Point, Shell, Stock } from './shell-parts';

const cut = [
  [0, -1, 0.47],
  [0.858, -1, 0.56],
  [0.945, -0.891, 0.63],
  [0.991, -0.661, 0.84],
  [1, -0.124, 0.936],
  [0.992, 0.438, 1.016],
  [0.977, 0.557, 0.57],
  [0.986, 0.635, 0.896],
  [0.978, 0.714, 1.084],
  [0.952, 0.769, 0.896],
  [0.887, 0.926, 0.981],
  [0.727, 1.021, 1],
  [0.496, 1.055, 1.023],
  [0.25, 1.064, 1.004],
  [0, 1.073, 1],
] as const;
const section = (v: number) => cut[Math.round(v * (cut.length - 1))]!;
const contour = (t: number) => Math.sign(t) * Math.abs(t) ** 0.226;

export function cushion(
  b: Shell,
  material: Stock,
  center: Point,
  [length, height, width]: Point,
  rotation = 0,
) {
  const [cx, cy, cz] = center;
  const cr = Math.cos(rotation),
    sr = Math.sin(rotation);
  const panel = patch(
    32,
    cut.length - 1,
    (u, v) => {
      const [r, thickness] = section(v);
      const a = 2 * Math.PI * (u === 1 ? 0 : u);
      const x = contour(Math.sin(a)) * r * length * 0.5;
      const z = contour(Math.cos(a)) * r * width * 0.5;
      const y = thickness * height * 0.5;
      return [cx + cr * x - sr * y, cy + sr * x + cr * y, cz + z];
    },
    true,
  );
  b.append(
    material,
    panel,
    1.953 * (length + width),
    0.512 * length + height,
    (_, v) => section(v)[2],
  );
}
