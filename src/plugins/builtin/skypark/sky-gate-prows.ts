import type { Matrix4 } from 'three/webgpu';
import { type Works, ivory, porcelain, slate, trim, ink, span, turn, lerp } from './sky-gate-works';
import { section } from './sky-gate-hull';
import { spanX, draftX } from './sky-gate-span';
import { dorsal } from './sky-gate-longeron';
import { foremast } from './sky-gate-foremast';
import { winterGarden, type CourtFittings } from './sky-gate-atrium';
import { skyLounges, waterline } from './sky-gate-foredeck';
import { ovalWindow } from './sky-gate-glazing';
import type { Point } from './spec';

const bronze = 0x936941;

export function navigationLight(w: Works, side: number, z: number) {
  const ring = span(0, turn, 48);
  const scale = 0.64;
  const fixture = (u: number, v: number, depth: number): Point => {
    const y = -119 + v * scale;
    return [side * (section(y)[2] + depth * scale), y, z + u * scale];
  };
  const lens = [
    [99, 31, -3, slate],
    [95, 30, 0.5, slate],
    [91, 28, 1.7, ivory],
    [87, 25, 3, porcelain],
    [74, 22, 3.5, ivory],
    [67, 20, 3.1, ink],
    [66, 20, 5.2, trim],
    [61, 18, 7.4, porcelain],
    [58, 16, 8, slate],
    [56, 15, 8.4, ink],
    [53, 14, 9.1, 0x667583],
    [46, 10, 11.5, 0xbad3da],
    [36, 7, 12.5, 0xffffff],
    [0, 0, 13, 0xffffff],
  ] as const;
  const at = (a: number, i: number): Point => {
    const [rx, ry, depth] = lens[i]!;
    return fixture(rx * Math.cos(a), ry * Math.sin(a), depth);
  };
  const profile = lens.map((_, i) => i);
  const coating = (_: number, i: number) => lens[i]![3];
  w.skin('alloy', coating, ring, [0, 1, 2], at);
  w.skin('trim', coating, ring, [2, 3, 4], at);
  w.skin('alloy', coating, ring, [4, 5, 6, 7, 8, 9], at);
  w.skin('pavilion', coating, ring, profile.slice(9), at, () => [5, 5]);
  const colors =
    side > 0 ? [0x052519, 0x0b613f, 0x1cb27a, 0x98ffdf] : [0x3d0e08, 0x75200f, 0xef3925, 0xff9e72];
  w.skin(
    'light',
    (_, i) => colors[i]!,
    ring,
    [0, 1, 2],
    (a, i) =>
      fixture([56, 51, 0][i]! * Math.cos(a), [15, 13, 0][i]! * Math.sin(a), i === 0 ? 8.4 : 5.8),
  );
  for (let j = -8; j <= 8; j++) {
    const u = j * 5.85;
    const h = Math.sqrt(1 - (u / 51) ** 2) * 12;
    w.skin(
      'light',
      (i, t) => colors[Math.abs(t) === 1 ? 1 : i === 2 ? 3 : 2]!,
      [0, 1, 2, 3, 4],
      [-1, -0.76, 0.76, 1],
      (i, t) => fixture(u + (i - 2) * 0.914, h * t, 5.64 + (2 - Math.abs(i - 2)) * (1 - t ** 4)),
    );
  }
}

function keel(w: Works) {
  const rows = [
    [-791, -4035, 711, 979, porcelain],
    [-886, -4035, 647, 961, porcelain],
    [-959, -4030, 537, 961, porcelain],
    [-1012, -4030, 446, 928, porcelain],
    [-1077, -4040, 362, 858, porcelain],
    [-1098, -4051, 343, 847, porcelain],
    [-1101, -4053, 338, 843, porcelain],
    [-1104, -4054, 332, 839, trim, 'plate'],
    [-1107, -4056, 329, 836, trim, 'alloy'],
    [-1110, -4057, 325, 833, ivory],
    [-1154, -4080, 279, 802, ivory],
    [-1244, -4150, 219, 711, ivory],
    [-1395, -4290, 172, 546, ivory],
    [-1465, -4346, 158, 481, ivory],
    [-1468, -4349, 157, 478, porcelain],
    [-1470, -4350, 155, 474, trim, 'plate'],
    [-1473, -4352, 155, 472, trim, 'alloy'],
    [-1475, -4354, 156, 471, porcelain],
    [-1509, -4380, 151, 447, ivory],
    [-1610, -4450, 139, 371, porcelain],
    [-1729, -4560, 126, 259, porcelain],
    [-1800, -4610, 114, 202, porcelain],
    [-1837, -4650, 108, 145, trim, 'plate'],
    [-1855, -4667, 91, 114, slate],
    [-1863, -4667, 0, 0, ink, 'plate'],
  ] as const;
  const arc = span(-Math.PI, Math.PI, 64);
  const station = rows.map((_, i) => i);
  const at = (a: number, i: number): Point => {
    const [y, z, r, l] = rows[i]!;
    return [2770 + Math.sin(a) * r, y, z - l * Math.cos(a)];
  };
  const depth = w.course(station, (i) => at(Math.PI / 2, i));
  let start = 0;
  for (const end of station.slice(1)) {
    const finish = rows[end]![5];
    if (!finish) continue;
    const run = w.course(arc, (a) => at(a, Math.floor((start + end) / 2)));
    w.skin(
      finish,
      (_, i) => rows[i]![4],
      arc,
      station.slice(start, end + 1),
      at,
      (a, i) => [run(a), depth(i)],
    );
    start = end;
  }
}

function raker(w: Works, a: Point, b: Point, p: Point, q: Point, primary: boolean) {
  const tangentX = spanX(q[0]) - spanX(p[0]),
    tangentZ = q[2] - p[2];
  const length = Math.hypot(tangentX, tangentZ);
  const c = tangentX / length,
    s = tangentZ / length;
  const rise = b[1] - a[1];
  const rake = ((spanX(b[0]) - spanX(a[0])) * s - (b[2] - a[2]) * c) / rise;
  const [width, depth] = rakerSize(primary, rake);
  const cap = primary ? porcelain : 0x959993;
  const mould = [
    [-1, -0.99, cap],
    [-1, -0.79, slate],
    [-0.72, -0.76, ink],
    [-0.72, 0.72, 0x5c564f],
    [-0.9, 0.761, ink],
    [-0.99, 0.78, 0x665543],
    [-0.99, 0.89, trim],
    [-0.92, 0.978, cap],
    [-0.81, 1, cap],
    [0.81, 1, cap],
    [0.92, 0.978, cap],
    [0.99, 0.89, trim],
    [0.99, 0.78, 0x665543],
    [0.9, 0.761, ink],
    [0.72, 0.72, 0x5c564f],
    [0.72, -0.76, ink],
    [1, -0.79, slate],
    [1, -0.99, cap],
    [0.88, -1, cap],
    [-0.88, -1, cap],
    [-1, -0.99, cap],
  ] as const;
  const heights = [
    -0.09,
    0.36,
    0.58,
    0.64,
    0.704,
    rise - 0.704,
    rise - 0.64,
    rise - 0.58,
    rise - 0.36,
    rise + 0.09,
  ];
  const profile = mould.map((_, i) => i);
  const point = (k: number, h: number): Point => {
    const [v, d] = mould[k]!;
    const edge = Math.min(h, rise - h);
    const shoe = edge < 0.38 ? 1.16 : edge < 0.61 ? 1.115 : edge < 0.67 ? 1.024 : 1;
    const across = v * width * shoe,
      out = d * depth * shoe;
    return [
      draftX(lerp(spanX(a[0]), spanX(b[0]), h / rise) + c * across + s * out),
      a[1] + h,
      lerp(a[2], b[2], h / rise) + s * across - c * out,
    ];
  };
  const pitch = w.course(profile, (k) => point(k, 1));
  w.skin(
    'alloy',
    (k, h) => {
      const edge = Math.min(h, rise - h);
      return edge < 0.38 ? 0x66635b : edge < 0.61 ? bronze : edge < 0.67 ? ink : mould[k]![2];
    },
    profile,
    heights,
    point,
    (k, h) => [pitch(k), (h * depth) / width],
    true,
    { rows: [0, 4, 5, 9], columns: [0, 6, 8, 9, 11, 17, 20] },
  );
  const seat = (x: number, z: number, h: number): Point => [
    draftX(spanX(a[0]) + c * x + s * z),
    a[1] + h,
    a[2] + s * x - c * z,
  ];
  const halfWidth = width * 1.16 + 0.246;
  const overhang = depth * 1.16 + 0.298;
  const corner = 0.148;
  const outline = [
    [1, -1, 0, 1],
    [1, 1, 0, -1],
    [1, 1, -1, 0],
    [-1, 1, 1, 0],
    [-1, 1, 0, -1],
    [-1, -1, 0, 1],
    [-1, -1, 1, 0],
    [1, -1, -1, 0],
    [1, -1, 0, 1],
  ] as const;
  const base = [
    [-0.06, 0, ink],
    [0.213, 0, slate],
    [0.236, 0.026, trim],
    [0.268, 0.027, 0x3b342a],
    [0.287, 0.016, bronze],
    [0.345, 0.016, 0x998567],
    [0.379, 0.054, 0x98765a],
    [0.379, 0.369, 0x594635],
    [0.379, 0, 0x594635],
  ] as const;
  w.skin(
    'alloy',
    (_, v) => base[v]![2],
    outline.map((_, i) => i),
    base.map((_, i) => i),
    (k, v) => {
      if (v === base.length - 1) return seat(0, -0.15, 0.379);
      const [side, face, dx, dz] = outline[k]!;
      const [h, step] = base[v]!;
      return seat(
        side * (halfWidth - step) + dx * corner,
        face * (overhang - step) + dz * corner - 0.15,
        h,
      );
    },
    undefined,
    false,
    { columns: [0, 2, 4, 6, 8], rows: [0, 5, 8] },
  );
  if (!primary) return;
  const bolt = span(0, turn, 6);
  const nut = [
    [0.375, 0.089, slate],
    [0.404, 0.089, trim],
    [0.421, 0.066, 0xb6a58b],
    [0.492, 0.066, 0x887156],
    [0.502, 0.055, 0xcaac79],
    [0.502, 0, 0x836a44],
  ] as const;
  for (const side of [-1, 1])
    for (const face of [-1, 1]) {
      w.skin(
        'alloy',
        (_, v) => nut[v]![2],
        bolt,
        nut.map((_, i) => i),
        (theta, v) => {
          const [h, r] = nut[v]!;
          return seat(
            side * (halfWidth - 0.175) + r * Math.cos(theta),
            face * depth * 0.97 + r * Math.sin(theta) - 0.15,
            h,
          );
        },
        undefined,
        false,
        'folded',
      );
    }
}

export const rakerSize = (primary: boolean, rake: number) =>
  [primary ? 0.811 : 0.348, Math.hypot(1, rake) * (primary ? 0.915 : 0.412)] as const;

export function winterScreens() {
  const run = span(-1, 1, 88);
  return (
    [
      [-142, 312, 1.48],
      [3, 197, 1.36],
    ] as const
  ).map(([height, reach, extent]) => {
    const at = (u: number, h: number, s: number): Point => {
      const a = u * extent;
      const projection = Math.max(0, 1 - u ** 4);
      const [x, y, z] = waterline(a, height + h - 29);
      return [x + s * 153 * projection * Math.sin(a), y, z - s * reach * projection * Math.cos(a)];
    };
    const jamb = (u: number, t: number): Point => at(u, t ? 100 : 21, t ? 0.677 : 0.954);
    return { run, at, jamb, reach };
  });
}

function veranda(w: Works, fittings?: CourtFittings) {
  for (const { run, at, jamb, reach } of winterScreens()) {
    const profile = [
      [-22, -0.04, slate],
      [-17, 0.94, slate],
      [-9, 1, trim],
      [12, 1, ivory],
      [21, 0.98, porcelain],
      [21, 0.954, bronze],
      [100, 0.677, slate],
      [100, 0.71, porcelain],
      [122, 0.67, ivory],
      [150, -0.03, porcelain],
    ] as const;
    for (let i = 1; i < profile.length; i++) {
      const [h, v, shade] = profile[i - 1]!,
        [k, d] = profile[i]!;
      if (i === 6) continue;
      const arc = w.course(run, (u) => at(u, (h + k) * 0.5, (v + d) * 0.5));
      const breadth = Math.hypot(h - k, reach * (v - d));
      w.skin(
        'plate',
        shade,
        run,
        [0, 1],
        (u, t) => at(u, lerp(h, k, t), lerp(v, d, t)),
        (u, t) => [arc(u), t * breadth],
        true,
      );
    }
    const stations = w.course(run, (u) => jamb(u, 0));
    let panels = 0;
    const grid = new Map(
      run.map((u, i) => {
        if (i) panels += Math.max(1, Math.round((stations(u) - stations(run[i - 1]!)) / 4.1));
        return [u, panels];
      }),
    );
    w.skin(
      'canopy',
      0xffffff,
      run,
      [0, 1],
      jamb,
      (u, t) => [1248 * grid.get(u)!, 912 * t * 20],
      true,
    );
    for (const [i, u] of run.entries()) {
      if (!i || i === run.length - 1) continue;
      raker(w, jamb(u, 0), jamb(u, 1), jamb(run[i - 1]!, 0), jamb(run[i + 1]!, 0), i % 4 === 0);
    }
    const ends = 3;
    for (const wing of [run.slice(0, ends + 1), run.slice(-ends - 1)]) {
      w.skin(
        'plate',
        slate,
        wing,
        [0, 1],
        (u, t) => at(u, t ? 100 : 21, t ? 0.671 : 0.948),
        undefined,
        true,
      );
    }
    w.cantilever(0, () => winterGarden(w, run.slice(ends, -ends), jamb, fittings));
    const curb = [
      [20.91, 0.949, ink],
      [21.089, 0.949, bronze],
      [21.124, 0.9493, trim],
      [21.124, 0.9506, slate],
      [21.071, 0.9509, ink],
      [21.075, 0.9561, ink],
      [21.141, 0.9564, trim],
      [21.163, 0.9567, bronze],
      [21.163, 0.9577, 0x968273],
      [21.156, 0.9581, 0x835634],
      [21.016, 0.9584, slate],
      [20.89, 0.9584, ink],
    ] as const;
    w.skin(
      'alloy',
      (_, k) => curb[k]![2],
      run,
      curb.map((_, i) => i),
      (u, k) => at(u, curb[k]![0], curb[k]![1]),
      (u, k) => [stations(u), k * 0.15],
      false,
      { rows: [0, 2, 4, 6, 8, 11] },
    );
  }
}

function optics(w: Works) {
  const run = span(0, turn, 36);
  ovalWindow(
    w,
    run,
    (a, k, d) => {
      const y = -64 + 14 * Math.cos(a) * k;
      return [section(y)[2] + d, y, -4010 + Math.sin(a) * k * 9.94];
    },
    3.2,
    1.7,
    Math.PI / 2,
  );
}

function promenade(w: Works, kit?: Matrix4[]) {
  skyLounges(w, kit);
  foremast(w);
}

export function prows(w: Works, kit?: Matrix4[], fittings?: CourtFittings) {
  promenade(w, kit);
  keel(w);
  veranda(w, fittings);
  dorsal(w);
  optics(w);
}
