import { Color } from 'three/webgpu';
import { pt, type V, type Yard, type Paint } from './ship-fabrication';

type Shell = Yard['alloy'];
type Course = readonly [depth: number, height: number, length: number, corner: number];
const carbon = 0x272f37,
  gun = 0x4c565c,
  steel = 0x818b90,
  alloy = 0xb6b7ad;

export function cargoGate(y: Yard, side: number) {
  const p = (depth: number, h: number, s: number) =>
    pt(side * (1526 + (depth - 2500) * 0.82), 108 + h * 0.465, -7000 + s * 0.667);
  const face = (surface: Shell, c: Paint, a: V, b: V, d: V, e: V) => {
    if (side < 0) surface.face(c, e, d, b, a);
    else surface.face(c, a, b, d, e);
  };
  const path = ([x, h, l, r]: Course, offset = 0) => {
    const edge = (a: number, b: number) => p(x, a, b + offset);
    return [
      edge(-h + r, -l),
      edge(h - r, -l),
      edge(h, r - l),
      edge(h, l - r),
      edge(h - r, l),
      edge(-h + r, l),
      edge(-h, l - r),
      edge(-h, r - l),
    ];
  };
  const band = (a: V[], b: V[], surface: Shell, tint: number) => {
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      const shade = new Color(tint).multiplyScalar(i % 2 ? 0.86 : 1);
      face(surface, shade, a[i]!, a[j]!, b[j]!, b[i]!);
    }
  };
  const cap = (ring: V[], surface: Shell, tint: number) => {
    for (let i = 1; i < 7; i += 2)
      face(surface, tint, ring[0]!, ring[i]!, ring[i + 1]!, ring[i + 2]!);
  };
  let base = path([2270, 521, 1382, 264]);
  const course = (spec: Course, material: Shell, tint: number) => {
    const rim = path(spec);
    band(base, rim, material, tint);
    base = rim;
  };
  course([2510, 496, 1348, 254], y.oxide, carbon);
  course([2561, 477, 1302, 253], y.alloy, gun);
  course([2622, 400, 1180, 187], y.blanket, 0xc7c5b9);
  course([2635, 375, 1150, 165], y.alloy, alloy);
  course([2635, 341, 1116, 136], y.alloy, steel);
  course([2612, 319, 1094, 127], y.alloy, gun);
  course([2567, 313, 1087, 127], y.oxide, carbon);
  cap(base, y.oxide, 0x161e24);
  for (const end of [-1, 1]) {
    const center = end * 541;
    const part = (x: number, h: number, w: number, b: number) => path([x, h, w, b], center);
    const liner = part(2564, 306, 536, 95);
    const gasket = part(2583, 302, 533, 92);
    const panel = part(2606, 271, 507, 77);
    band(liner, gasket, y.alloy, gun);
    band(gasket, panel, y.alloy, steel);
    cap(panel, y.blanket, end > 0 ? 0x727d84 : 0x829097);
    for (const h of [-1, 1]) {
      const offset = end * 704,
        root = p(2618, 319 * h, offset);
      y.alloy.block(gun, root, 52, 66, 85);
      y.alloy.block(steel, p(2652, 286 * h, offset), 25, 60, 59);
      y.enamel.block(h > 0 ? 0xb35c2c : alloy, p(2671, 284 * h, offset), 11.5, 35, 45);
    }
    y.alloy.block(gun, p(2604, 0, 22 * end), 30, 238, 21);
    const rim = path([2626, 57, 74, 25], end * 95);
    band(path([2599, 76, 93, 30], end * 95), rim, y.alloy, steel);
    cap(rim, y.oxide, carbon);
  }
  for (const h of [-30, 30]) y.alloy.bar(0xb9ac92, p(2623, h, -116), p(2623, h, 116), 8, 12);
}
