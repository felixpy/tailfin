import { shellHeights } from './sky-gate-flank';
import { bow } from './sky-gate-hull';
import { ink, ivory, porcelain, slate, trim, span, turn, lerp, type Works } from './sky-gate-works';
import type { Point } from './spec';

const champagne = 0xc0a477;
const titanium = 0x75838f;
const step = turn / 32;
const ring = [0, ...span(step / 2, turn - step / 2, 31), turn];
const cosine = (a: number) => Math.cos(a === 0 || a === turn ? step / 2 : a);
const caseRadius = 6.72;
type Finish = Parameters<Works['skin']>[0];
type Band = readonly [height: number, radius: number, tint: number, finish?: Finish];

function bedding([x]: Point, side: number) {
  const panels: [Point, Point, Point][] = [];
  const levels = shellHeights.filter((y) => y >= 386);
  const chord = (i: number, y: number) => bow((side * i * turn) / 128, y);
  for (let j = 1; j < levels.length; j++) {
    for (let i = 0; i < 32; i++) {
      const a = chord(i, levels[j - 1]!),
        b = chord(i + 1, levels[j - 1]!),
        c = chord(i + 1, levels[j]!),
        d = chord(i, levels[j]!);
      const bay = [a, b, c, d];
      if (bay.every((p) => p[0] < x - 22) || bay.every((p) => p[0] > x + 22)) continue;
      panels.push([a, b, d], [b, c, d]);
    }
  }
  return (px: number, pz: number) => {
    for (const [a, b, c] of panels) {
      const dx = b[0] - a[0],
        dz = b[2] - a[2],
        ex = c[0] - a[0],
        ez = c[2] - a[2];
      const det = dx * ez - dz * ex;
      if (Math.abs(det) < 0.00001) continue;
      const u = ((px - a[0]) * ez - (pz - a[2]) * ex) / det;
      const v = (dx * (pz - a[2]) - dz * (px - a[0])) / det;
      if (u >= 0 && v >= 0 && u + v <= 1) return a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1]);
    }
    throw new Error('Foremast seat is outside the nose plating');
  };
}

function fairing(w: Works, center: Point, side: number) {
  const [x, y, z] = center;
  const floor = bedding(center, side);
  const courses = [
    [17.76, 8.8, 32, -0.31, 0, ink],
    [17.76, 8.8, 32, 0.23, 0, slate],
    [17.37, 8.8, 31.52, 0.56, 0, trim],
    [16.74, 8.61, 30.56, 0.65, 0, porcelain],
    [16.43, 8.51, 30.16, 0.63, 0, ink],
    [16.23, 8.46, 29.8, 0.81, 0, titanium],
    [15.42, 7.8, 28.64, 0.96, 0.01, porcelain],
    [14.1, 7.5, 26.85, 1.25, 0.04, ivory],
    [12.36, 5.33, 22.65, 1.48, 0.13, ivory],
    [10.78, 3.85, 17.46, 1.66, 0.29, ivory],
    [9.24, 2.16, 12.62, 1.57, 0.52, ivory],
    [8.02, 0.84, 9.82, 1.23, 0.74, ivory],
    [7.46, 0.23, 7.96, 1, 0.91, porcelain],
    [7.25, 0, 7.25, 0, 1, porcelain],
  ] as const;
  const rows = courses.map((_, i) => i);
  const shell = (a: number, i: number): Point => {
    const [beam, shift, reach, lift, blend] = courses[i]!;
    const px = x + beam * Math.sin(a) * (1 - 0.22 * cosine(a) * (1 - blend));
    const pz = z + shift + reach * cosine(a);
    return [px, lerp(floor(px, pz) + lift, y + 17.8, blend), pz];
  };
  const length = w.course(rows, (i) => shell(Math.PI / 2, i));
  const arc = w.course(ring, (a) => shell(a, 8));
  const scale = 112 / arc(ring[ring.length - 1]!);
  for (const [from, to, finish] of [
    [0, 1, 'alloy'],
    [1, 3, 'alloy'],
    [3, 5, 'alloy'],
    [5, 13, 'plate'],
  ] as const)
    w.skin(
      finish,
      (_, i) => courses[i]![5],
      ring,
      rows.slice(from, to + 1),
      shell,
      (a, i) => [32 + arc(a) * scale, 26 + length(i)],
    );
}

function access(w: Works, [x, y, z]: Point, a: number) {
  const panel = (u: number, v: number, depth: number): Point => {
    const r = caseRadius * Math.cos(step / 2) + depth;
    return [
      x + Math.sin(a) * r + Math.cos(a) * u,
      y + 21.38 + v,
      z + Math.cos(a) * r - Math.sin(a) * u,
    ];
  };
  const edge = [
    [-0.49, -1.36],
    [0.49, -1.36],
    [0.61, -1.24],
    [0.61, 1.24],
    [0.49, 1.36],
    [-0.49, 1.36],
    [-0.61, 1.24],
    [-0.61, -1.24],
    [-0.49, -1.36],
  ] as const;
  const cut = [
    [1, 0, ink],
    [1, 0.064, slate],
    [0.95, 0.1, trim],
    [0.86, 0.1, porcelain],
    [0.82, 0.045, ink],
    [0.78, 0.077, titanium],
    [0, 0.077, titanium],
  ] as const;
  w.skin(
    'alloy',
    (_, j) => cut[j]![2],
    edge.map((_, i) => i),
    cut.map((_, i) => i),
    (i, j) => {
      const [u, v] = edge[i]!;
      const [s, depth] = cut[j]!;
      return panel(u * s, v * s, depth);
    },
  );
  for (const v of [-0.8, 0.8])
    w.beam('alloy', trim, panel(-0.49, v - 0.12, 0.102), panel(-0.49, v + 0.12, 0.102), 0.104);
  for (const v of [-0.13, 0.13])
    w.beam('alloy', trim, panel(0.32, v, 0.064), panel(0.32, v, 0.18), 0.08);
  w.beam('alloy', champagne, panel(0.32, -0.17, 0.18), panel(0.32, 0.17, 0.18), 0.08);
}

function service(w: Works, center: Point) {
  for (const end of [0, Math.PI]) {
    access(w, center, end);
    for (const side of [-1, 1]) {
      for (let j = 2; j <= 4; j++) {
        const a = end + side * step * j;
        const [x, y, z] = center;
        for (let row = 0; row < 4; row++) {
          const louvre = (u: number, i: number): Point => {
            const r = caseRadius * Math.cos(step / 2) + [0, 0.13, 0.13, 0][i]!;
            const h = y + 20.44 + row * 0.49 + [0, 0.04, 0.19, 0.4][i]!;
            return [
              x + Math.sin(a) * r + Math.cos(a) * u,
              h,
              z + Math.cos(a) * r - Math.sin(a) * u,
            ];
          };
          w.skin('alloy', (_, i) => (i === 2 ? trim : ink), [-0.49, 0.49], [0, 1, 2, 3], louvre);
          for (const edge of [-0.49, 0.49])
            w.skin(
              'alloy',
              slate,
              [0, 1],
              [0, 1],
              (t, i) => louvre(edge, i ? 3 - t : t),
              undefined,
              edge > 0,
            );
        }
      }
    }
  }
}

function profile(
  w: Works,
  [x, y, z]: Point,
  start: number,
  radius: number,
  bands: readonly Band[],
) {
  for (const [h, r, tint, finish = 'alloy'] of bands) {
    w.skin(
      finish,
      tint,
      ring,
      [0, 1],
      (a, t) => {
        const width = lerp(radius, r, t);
        return [x + width * Math.sin(a), y + lerp(start, h, t), z + width * cosine(a)];
      },
      (a, t) => [a * (radius + r) * 0.5, lerp(start, h, t)],
    );
    start = h;
    radius = r;
  }
}

function lantern(w: Works, center: Point) {
  const [x, y, z] = center;
  profile(w, center, 144.57, 1.08, [
    [144.74, 1.43, trim],
    [145.24, 1.46, slate],
    [145.66, 2.14, titanium],
    [145.88, 2.14, champagne],
    [146.11, 1.93, ink],
    [146.44, 2.02, ivory, 'crystal'],
    [149.98, 2.02, ivory, 'crystal'],
    [150.19, 1.93, ivory, 'crystal'],
    [150.26, 2.12, ink],
    [150.55, 2.12, trim],
    [150.92, 1.68, porcelain],
    [151, 0, titanium],
  ]);
  profile(w, center, 146.11, 1.93, [[146.53, 1.48, slate]]);
  const prism = [
    [0, 1.48, 0x740906],
    [0.38, 1.63, 0xff4d18],
    [0.9, 1.55, 0xae140a],
    [1.09, 1.48, 0x740906],
  ] as const;
  for (let i = 0; i < 3; i++)
    w.skin(
      'pulse',
      (_, k) => prism[k]![2],
      ring,
      [0, 1, 2, 3],
      (a, k) => {
        const [h, r] = prism[k]!;
        return [x + r * Math.sin(a), y + 146.53 + i * 1.09 + h, z + r * cosine(a)];
      },
    );
  profile(w, center, 149.8, 1.48, [[150.19, 1.93, slate]]);
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) * turn) / 8;
    const stay = (h: number): Point => [x + 2.06 * Math.sin(a), y + h, z + 2.06 * Math.cos(a)];
    w.beam('alloy', titanium, stay(145.84), stay(150.38), 0.064);
  }
}

export function foremast(w: Works) {
  for (const side of [-1, 1]) {
    const center = bow(side * 0.72, 471, -1);
    fairing(w, center, side);
    service(w, center);
    profile(w, center, 17.8, 7.25, [
      [18.32, 7.22, porcelain],
      [18.61, 6.94, trim],
      [18.64, 6.46, ink],
      [19.09, 6.46, slate],
      [19.33, caseRadius, champagne],
      [23.55, caseRadius, titanium],
      [23.64, 6.94, ink],
      [24, 6.94, trim],
      [24.47, 6.36, porcelain],
      [25.86, 5.16, ivory],
      [26.62, 4.38, trim],
      [26.82, 3.98, slate],
      [28.16, 3.98, slate],
      [28.26, 3.74, champagne],
      [58.95, 2.91, porcelain],
      [59.36, 3.08, trim],
      [61.74, 3.08, slate],
      [61.96, 2.7, champagne],
      [96, 2.01, ivory],
      [96.26, 2.12, trim],
      [97.98, 2.12, slate],
      [98.09, 1.91, trim],
      [129.8, 1.27, porcelain],
      [130.01, 1.38, trim],
      [130.73, 1.38, slate],
      [130.95, 1.16, champagne],
      [144.57, 1.08, titanium],
    ]);
    lantern(w, center);
  }
}
