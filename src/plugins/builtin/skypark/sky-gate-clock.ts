import type { Point } from './spec';
import { type Works, ivory, porcelain, ink, slate, span, turn } from './sky-gate-works';
import { brass, bronze, copper, limestone } from './sky-gate-manor';
const dial = 0xf0cf91;
const line = 0x554335;
const glass = 0x37525c;

function clock(w: Works, p: (u: number, v: number, d: number) => Point, r: number) {
  const step = span(0, turn, 48);
  const marks = (a: number, f: number, d: number) => p(r * Math.sin(a) * f, r * Math.cos(a) * f, d);
  for (const [a, b, c, h, k] of [
    [1.15, 1.12, bronze, -1, 2.23],
    [1.12, 1.05, brass, 2.23, 2.84],
    [1.05, 0.99, line, 2.84, 2.71],
    [0.99, 0, dial, 2.71, 2.71],
  ] as const)
    w.skin(c === dial ? 'light' : 'alloy', c, step, [0, 1], (s, t) =>
      marks(s, t ? b : a, t ? k : h),
    );
  for (let j = 0; j < 12; j++) {
    const a = (turn * j) / 12;
    w.beam(
      'alloy',
      line,
      marks(a, j % 3 ? 0.72 : 0.61, 2.9),
      marks(a, 0.92, 2.9),
      j % 3 ? 0.89 : 1.42,
      0.51,
    );
  }
  for (const [a, f] of [
    [-0.94, 0.64],
    [1.08, 0.87],
  ] as const)
    w.beam('alloy', ink, marks(a, -0.1, 3), marks(a, f, 3), 1.42, 0.61);
  w.beam('alloy', brass, p(0, 0, 2.87), p(0, 0, 3.76), 2.9);
}

export function tower(w: Works, x: number, y: number, z: number, s = 1) {
  const arc = span(-turn / 16, turn - turn / 16, 8);
  const p = (a: number, h: number, r: number): Point => [
    x + s * r * Math.sin(a),
    y + h * s,
    z + s * r * Math.cos(a),
  ];
  const course = (
    m: Parameters<Works['skin']>[0],
    c: number,
    r: number,
    t: number,
    h: number,
    k: number,
  ) => {
    w.skin(
      m,
      c,
      arc,
      [0, 1],
      (a, v) => p(a, v ? k : h, v ? t : r),
      (a, v) => [a * r * s, v * Math.hypot(k - h, r - t) * s],
    );
  };
  course('ashlar', limestone, 66, 66, -0.54, 14);
  course('alloy', bronze, 66, 59, 14, 17);
  course('rooms', 0xfff6e9, 59, 50, 17, 168);
  for (let j = 0; j < 8; j++) {
    const a = (j * turn) / 8;
    const corner = a - turn / 16;
    w.beam('ashlar', limestone, p(corner, 16, 58), p(corner, 172, 51), s * 13, s * 13);
    w.beam('alloy', brass, p(corner, 14, 65), p(corner, 169, 58), s * 3.1);
    for (const k of [-1, 1])
      w.beam('ashlar', porcelain, p(a + k * 0.22, 15, 56), p(a + k * 0.22, 168, 48), s * 4.61);
    w.beam('alloy', bronze, p(corner, 158, 52), p(corner, 176, 69), 5 * s);
    w.beam('alloy', brass, p(corner, 227, 56), p(corner, 246, 64), 4 * s);
    if (j % 2 === 0)
      clock(
        w,
        (l, h, d) => [
          x + (l * Math.cos(a) + (52.88 + d) * Math.sin(a)) * s,
          y + (215 + h) * s,
          z + ((52.88 + d) * Math.cos(a) - l * Math.sin(a)) * s,
        ],
        16.34,
      );
    else
      for (let k = 0; k < 7; k++) {
        w.beam(
          'alloy',
          bronze,
          p(a - 0.28, 201 + k * 4.6, 56),
          p(a + 0.28, 201 + k * 4.6, 56),
          4 * s,
          2.42 * s,
        );
      }
  }
  for (const h of [49, 91, 133]) {
    const r = 60 - (h - 16) * 0.061;
    course('alloy', slate, r - 4, r + 3, h - 3, h);
    course('ashlar', ivory, r + 3, r + 3, h, h + 3);
    course('alloy', brass, r + 3, r - 4, h + 3, h + 4);
  }
  course('alloy', bronze, 50, 71, 168, 176);
  course('ashlar', ivory, 71, 71, 176, 181);
  course('paving', limestone, 71, 57, 181, 181);
  course('glass', glass, 57, 57, 181, 193);
  course('alloy', brass, 57, 57, 193, 195);
  course('ashlar', 0xb89b79, 57, 57, 195, 236);
  course('alloy', bronze, 57, 67, 236, 242);
  course('ashlar', ivory, 67, 67, 242, 246);
  course('alloy', brass, 67, 72, 246, 248);
  const steps = span(0, turn / 4, 12);
  const cap = (a: number, b: number, d: number) =>
    p(a, 248 + Math.sin(b) * 51, (72 + d) * Math.cos(b));
  w.skin(
    'copper',
    copper,
    arc,
    steps,
    (a, b) => cap(a, b, 0),
    (a, b) => [a * 66, b * 53],
  );
  for (const a of arc.slice(1)) {
    w.skin('alloy', brass, [a - 0.018, a + 0.018], steps, (u, b) => cap(u, b, 1.4));
    w.beam('ashlar', limestone, p(a, 181, 56.9), p(a, 242, 57), s * 7);
    w.beam('alloy', bronze, p(a, 181, 69), p(a, 185, 69), s * 1.48);
    w.beam('alloy', brass, p(a, 185, 69), p(a - turn / 8, 185, 69), s);
  }
  course('alloy', brass, 11, 6, 298, 306);
  course('alloy', bronze, 6, 0.5, 306, 334);
  course('pulse', 0xe03519, 1.7, 0.58, 333, 335.4);
}
