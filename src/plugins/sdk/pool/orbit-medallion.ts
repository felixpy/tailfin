import { type Point, type Shell, type Stock } from './shell-parts';
import { amber, gold, gun, pearl } from './orbit-gallery-profile';

const enamel: Stock = ['metal', 0x155456, 0.258, 0.212];
const brass: Stock = ['metal', 0xd09a56, 0.29, 0.624];
const opal: Stock = ['light', 0xffd797, 0, 0, 2.67];

function insignia(b: Shell) {
  const y = 10.11,
    scale = 0.0087;
  const r = 69,
    inner = 59,
    d = Math.hypot(27, 16),
    tilt = Math.atan2(16, 27);
  const cut = Math.acos((r * r + d * d - inner * inner) / (2 * d * r));
  const inset = Math.acos((r * r - d * d - inner * inner) / (2 * d * inner));
  const arc = (a: number, radius: number, shift: number, t: number): Point => {
    const angle = tilt + a + t * 2 * (Math.PI - a);
    return [
      5.201,
      y + scale * (radius * Math.sin(angle) + shift * Math.sin(tilt)),
      scale * (radius * Math.cos(angle) + shift * Math.cos(tilt)),
    ];
  };
  for (let i = 0; i < 36; i++) {
    const t = Math.max(0.0001, i / 36),
      u = Math.min(0.9999, (i + 1) / 36);
    b.face(pearl, [
      arc(cut, r, 0, t),
      arc(cut, r, 0, u),
      arc(inset, inner, d, u),
      arc(inset, inner, d, t),
    ]);
  }
  b.rod(
    amber,
    [5.194, y + 19 * scale, 35 * scale],
    [5.221, y + 19 * scale, 35 * scale],
    14 * scale,
    32,
  );
}

export function orbitMedallion(b: Shell) {
  const y = 10.11;
  function bezel(x: number, r: number, from: number, to: number, material: Stock) {
    const pt = (angle: number, radius: number, depth: number): Point => [
      depth,
      y + radius * Math.sin(angle),
      radius * Math.cos(angle),
    ];
    for (let i = 0; i < 80; i++) {
      const a = (i * Math.PI) / 40,
        end = ((i + 1) * Math.PI) / 40;
      b.face(material, [pt(a, r, x), pt(end, r, x), pt(end, to, from), pt(a, to, from)]);
    }
  }
  b.rod(gun, [5.384, y, 0], [5.328, y, 0], 1.177, 80);
  bezel(5.328, 1.179, 5.273, 1.143, brass);
  bezel(5.273, 1.143, 5.277, 1.087, gold);
  bezel(5.277, 1.087, 5.302, 1.061, gun);
  bezel(5.295, 1.061, 5.295, 0.995, opal);
  bezel(5.295, 0.995, 5.246, 0.967, gold);
  bezel(5.246, 0.967, 5.246, 0.829, enamel);
  bezel(5.246, 0.829, 5.22, 0.809, brass);
  b.rod(enamel, [5.28, y, 0], [5.213, y, 0], 0.81, 80);
  for (let i = 0; i < 48; i++) {
    const theta = (i * Math.PI) / 24;
    const mark = (r: number): Point => [5.245, y + r * Math.sin(theta), r * Math.cos(theta)];
    b.rod(gold, mark(i % 4 === 0 ? 0.85 : 0.9), mark(0.942), i % 4 === 0 ? 0.012 : 0.006, 6);
  }
  for (const side of [-1, 1]) {
    for (let line = -2; line <= 2; line++) {
      const start = Math.sqrt(1.176 ** 2 - (line * 0.116) ** 2);
      const extent = 3.434 - 0.311 * Math.abs(line) - start;
      const centre = side * (start + extent / 2);
      b.block(gun, [5.354, y + 0.116 * line, centre], [0.041, 0.073, extent], 0.012);
      b.block(brass, [5.328, y + 0.116 * line, centre], [0.034, 0.038, extent - 0.023], 0.009);
    }
  }
  insignia(b);
}
