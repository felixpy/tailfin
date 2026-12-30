import { flank, outerSkin, section } from './sky-gate-hull';
import { hullShift } from './sky-gate-span';
import {
  type Works,
  slate,
  trim,
  ivory,
  ink,
  porcelain,
  vermilion,
  lerp,
  span,
  waistAt,
} from './sky-gate-works';
import type { Point } from './spec';

const wells = [
  [flank[8]!, flank[33]!, 11],
  [flank[54]!, flank[flank.length - 7]!, 14],
] as const;
const walls = [-772, -744, -702, -677, -649, -610, -568, -522, -481, -435, -393, -366, -344];

function scoop(w: Works, start: number, end: number) {
  const run = flank.filter((z) => z >= start && z <= end);
  const mid = (start + end) / 2,
    half = (end - start) / 2;
  const edge = [
    ...run.map((z) => [z, -772] as const),
    ...walls.slice(1).map((y) => [end, y] as const),
    ...run
      .slice(0, -1)
      .toReversed()
      .map((z) => [z, -344] as const),
    ...walls
      .slice(0, -1)
      .toReversed()
      .map((y) => [start, y] as const),
  ];
  const profile = [
    [1, 1, 0, ivory],
    [0.941, 0.915, 0, ivory],
    [0.901, 0.862, 6, porcelain],
    [0.896, 0.854, 6.8, 0x999a98],
    [0.894, 0.85, 9, slate],
    [0.889, 0.841, 9, 0xbac0c2],
    [0.883, 0.827, 12, trim],
    [0.872, 0.805, 26, 0x626f79],
    [0.856, 0.779, 74, slate],
    [0.827, 0.748, 226, 0x23303a],
    [0.795, 0.706, 316, 0x263440],
    [0.741, 0.65, 348, slate],
    [0, 0, 374, 0x14212b],
  ] as const;
  const ring = edge.map((_, i) => i);
  const at = (i: number, j: number): Point => {
    const [d, h] = edge[i]!;
    const [a, b, depth] = profile[j]!;
    if (j === 0) return [section(h)[2], h, d];
    const x = (d - mid) / half,
      y = (h + 558) / 214;
    const l = (Math.abs(x) ** 7 + Math.abs(y) ** 7) ** (1 / 7);
    const z = mid + (half * a * x) / l - (61 * b * y) / l;
    const ordinate = -558 + (214 * y * b) / l;
    return [section(ordinate)[2] - depth, ordinate, z];
  };
  w.skin('plate', ivory, ring, [0, 1, 2], at, (i, j) => {
    const [, y, z] = at(i, j);
    return outerSkin(z, y);
  });
  w.skin(
    'alloy',
    (_, j) => profile[j]![3],
    ring,
    profile.map((_, i) => i).slice(2),
    at,
    (i, j) => [at(i, j)[2], at(i, j)[1]],
  );
}

function louvres(w: Works, start: number, end: number, vanes: number) {
  const centre = (start + end) / 2;
  const half = (end - start) / 2;
  const lower = -639;
  const upper = -477;
  const point = (z: number, y: number, recess: number): Point => [
    section(y)[2] - recess,
    y,
    z - (61 * (y + 558)) / 214,
  ];
  const rail = [
    [374, 6, ink],
    [114, 9, slate],
    [98, 10, slate],
    [90, 13, trim],
    [73, 13, trim],
    [67, 10, porcelain],
    [62, 6, porcelain],
    [61, 2, trim],
    [64, -2, 0x857463],
    [63, -5, slate],
    [66, -8, trim],
    [91, -11, slate],
    [374, -5, ink],
  ] as const;
  const run = span(centre - half * 0.925, centre + half * 0.925, 30);
  for (const side of [-1, 1]) {
    const elevation = side > 0 ? upper : lower;
    w.skin(
      'alloy',
      (_, i) => rail[i]![2],
      run,
      rail.map((_, i) => i),
      (z, i) => {
        const [depth, h] = rail[i]!;
        return point(z, elevation + h * side, depth);
      },
    );
    const shoe = [
      [0.876, 186, slate],
      [0.876, 72, 0x879298],
      [0.861, 58, trim],
      [0.852, 54, porcelain],
      [0.839, 55, trim],
      [0.832, 63, 0x475660],
      [0.825, 99, slate],
      [0.819, 244, ink],
    ] as const;
    w.skin(
      'alloy',
      (_, i) => shoe[i]![2],
      [
        lower - 7,
        lower,
        lower + 5,
        ...span(lower + 13, upper - 13, 6),
        upper - 5,
        upper,
        upper + 7,
      ],
      shoe.map((_, i) => i),
      (h, i) => {
        const [width, depth] = shoe[i]!;
        const joint = Math.max(0, 1 - Math.min(h - lower, upper - h) / 13);
        return point(centre + side * half * width, h, depth + 9.4 * joint * joint);
      },
      undefined,
      side > 0,
    );
  }

  const sectionVane = [
    [294, -0.39, ink],
    [197, -0.35, 0x23303a],
    [127, -0.15, slate],
    [96, 0.098, trim],
    [90, 0.166, 0x98a1a3],
    [87, 0.218, 0xa7b0b6],
    [87, 0.268, trim],
    [91, 0.285, 0x56606b],
    [103, 0.267, 0x475665],
    [148, 0.115, slate],
    [227, -0.217, ink],
    [294, -0.368, ink],
    [294, -0.39, ink],
  ] as const;
  const profile = sectionVane.map((_, i) => i);
  const pitch = (1.49 * half) / (vanes + 1);
  for (let k = 0; k <= vanes; k++) {
    const web = k % 4 === 3 && k < vanes - 1;
    const mid = centre + (k - vanes / 2) * pitch;
    const fin = (i: number, t: number): Point => {
      const [depth, sweep] = sectionVane[i]!;
      const flare = Math.abs(2 * t - 1) ** 4;
      const seat = Math.min(t, 1 - t);
      const camber = (web ? 0.094 : 0.04) * flare + (seat <= 0.088 ? 0.017 : 0);
      const rake =
        sweep + (0.5 - t) * 0.086 + (i < 5 || i === sectionVane.length - 1 ? -camber : camber);
      return point(
        mid + pitch * rake,
        lerp(lower, upper, t),
        depth - 4 * flare - (seat <= 0.088 ? 5 : 0),
      );
    };
    w.skin(
      'alloy',
      (i, t) => {
        const seat = Math.min(t, 1 - t);
        if (seat < 0.066 || (seat > 0.09 && seat < 0.1)) return slate;
        if (seat < 0.09) return i < 3 || i > 8 ? slate : trim;
        return web && i === 3 ? porcelain : sectionVane[i]![2];
      },
      profile,
      [0, 0.072, 0.082, 0.096, 0.19, 0.5, 0.81, 0.904, 0.918, 0.928, 1],
      fin,
    );
    if (web) {
      const rib = [
        [75, -0.4, trim],
        [79, -0.92, 0x626e78],
        [235, -0.83, ink],
        [245, 0.66, ink],
        [80, 0.96, slate],
        [75, 0.4, trim],
        [75, -0.4, trim],
      ] as const;
      for (const side of [-1, 1]) {
        const y = side < 0 ? lower : upper;
        w.skin(
          'alloy',
          (i, t) => (t < 0.112 ? slate : t < 0.159 ? porcelain : rib[i]![2]),
          rib.map((_, i) => i),
          [0, 0.107, 0.138, 0.166, 0.423, 0.702, 0.864, 1],
          (i, t) => {
            const [depth, q] = rib[i]!;
            const d = q * (8 + 21 * (2 * t - 1) ** 4);
            return point(
              mid + pitch * (0.217 - 0.043 * side) - side * t * 5 + d,
              y + side * t * 104,
              depth - 7 * t * t,
            );
          },
          undefined,
          side < 0,
        );
      }
    }
  }
}

function fairing(w: Works, z: number) {
  const bands = [
    [0.3, 0.307, slate],
    [0.604, 0.611, slate],
    [0.719, 0.751, vermilion],
  ] as const;
  const along = [
    ...span(0, 1, 19),
    ...bands.flatMap(([a, b]) => [a - 0.001, a, b, b + 0.001]),
  ].toSorted((a, b) => a - b);
  const ring = span(-Math.PI / 2, Math.PI / 2, 20);
  const p = (t: number, a: number): Point => {
    const u = t === 0 || t === 1 ? 0 : Math.sin(Math.PI * t) ** 0.63;
    return [3318 + Math.sin(a) * 184 * u, -879 - Math.cos(a) * 173 * u, z + lerp(-609, 599, t)];
  };
  w.skin(
    'plate',
    (t, a) =>
      bands.find(([start, end]) => t >= start && t <= end)?.[2] ??
      (Math.abs(a) < 0.45 ? porcelain : ivory),
    along,
    ring,
    p,
    (t, a) => [1208 * t, a * 179],
  );
  w.skin('alloy', slate, along, [-Math.PI / 2, Math.PI / 2], p, undefined, true);
}

function chine(w: Works) {
  const front = -1940;
  const rear = 762;
  const flashes = [
    [-1880, -1612],
    [-424, 473],
  ] as const;
  const stations = [
    ...span(front, rear, 44),
    -1934,
    -1917,
    -1897,
    697,
    734,
    751,
    ...flashes.flatMap(([a, b]) => [a - 0.9, a, b, b + 0.9]),
  ].toSorted((a, b) => a - b);
  const chord = [
    [0, 55, ivory],
    [0.054, 45, porcelain],
    [0.102, 29, porcelain],
    [0.134, 20, ivory],
    [0.155, 16, ivory],
    [0.19, 12, ivory],
    [0.24, 11, ivory],
    [0.435, 10, ivory],
    [0.61, 9, ivory],
    [0.777, 6.6, ivory],
    [0.854, 4.1, ivory],
    [0.86, 3.9, ivory],
    [0.941, 1, ivory],
    [0.946, 0.75, ivory],
    [0.969, -1.8, ivory],
    [0.984, -4.5, porcelain],
    [0.995, -8, porcelain],
    [1, -13, trim],
    [0.998, -18, trim],
    [0.989, -22, 0x667581],
    [0.969, -24, trim],
    [0.941, -24.8, slate],
    [0.916, -24.6, slate],
    [0.899, -25.4, trim],
    [0.794, -27.5, porcelain],
    [0.59, -30, porcelain],
    [0.375, -31, porcelain],
    [0.23, -33, porcelain],
    [0.168, -38, porcelain],
    [0.098, -49, ivory],
    [0, -60, ivory],
  ] as const;
  const profile = chord.map((_, i) => i);
  const reach = (z: number) => {
    const tip = (z + 1310) / (z < -1310 ? 1310 + front : 1310 + rear);
    const camber =
      z < -1310 ? 1 : 1 - 0.44 * Math.min(1, Math.max(0, (tip - 0.12) / 0.518)) ** 1.31;
    return 574 * Math.sqrt(Math.max(0, 1 - tip * tip)) * (1 - 0.625 * tip * tip) * camber;
  };
  const at = (z: number, i: number): Point => {
    const [u, h] = chord[i]!;
    const width = reach(z);
    return [3358 - 349 * waistAt(z) + width * u, 176 + h * (0.28 + (width * 0.72) / 574), z];
  };
  const arc = w.course(profile, (i) => at(-1310, i));
  for (const [from, to, finish] of [
    [0, 15, 'plate'],
    [15, 23, 'alloy'],
    [23, 30, 'plate'],
  ] as const) {
    w.skin(
      finish,
      (z, i) => {
        if ((i === 11 || i === 12) && flashes.some(([a, b]) => z >= a && z <= b)) return vermilion;
        return chord[i]![2];
      },
      stations,
      profile.slice(from, to + 1),
      at,
      (z, i) => [z, arc(i)],
    );
  }
}

export function sponsons(w: Works) {
  w.cantilever(hullShift, chine);
  let from = flank[0]!;
  for (const [start, end] of [...wells, [flank.at(-1)!, flank.at(-1)!] as const]) {
    w.skin(
      'plate',
      ivory,
      flank.filter((z) => z >= from && z <= start),
      walls,
      (z, y) => [section(y)[2], y, z],
      outerSkin,
      true,
    );
    from = end;
  }
  for (const [start, end, count] of wells) {
    scoop(w, start, end);
    louvres(w, start, end, count);
  }
  for (const z of [-2145, 2470]) fairing(w, z);
}
