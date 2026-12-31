import {
  type Works,
  ivory,
  porcelain,
  slate,
  trim,
  amber,
  ink,
  vermilion,
  lerp,
  span,
} from './sky-gate-works';
import type { Point } from './spec';

const saddle = [
  [-4140, 2710, 190, 357, 444],
  [-3930, 2710, 309, 338, 523],
  [-3660, 2710, 388, 305, 605],
  [-3270, 2720, 457, 272, 676],
  [-2650, 2750, 473, 275, 721],
  [-2060, 2760, 469, 271, 708],
  [-1610, 2750, 452, 283, 684],
  [-1070, 2720, 438, 284, 634],
  [-560, 2700, 434, 305, 616],
  [0, 2670, 423, 302, 611],
  [470, 2670, 431, 321, 634],
  [1060, 2660, 432, 307, 697],
  [1560, 2650, 421, 287, 732],
  [2180, 2650, 407, 280, 735],
  [2720, 2690, 381, 288, 710],
  [3210, 2710, 356, 288, 668],
  [3760, 2740, 318, 277, 609],
  [4110, 2750, 268, 268, 541],
  [4360, 2750, 216, 268, 391],
  [4610, 2750, 132, 114, 210],
] as const;
const station = saddle.map((_, i) => i);
function crown(i: number, a: number, depth = 0): Point {
  const [z, x, r, base, top] = saddle[i]!;
  const theta = (a * Math.PI) / 2;
  return [x + (r + depth) * Math.sin(theta), base + (top - base + depth) * Math.cos(theta), z];
}

function backbone(w: Works) {
  const seams = [0.3343, 0.335, 0.346, 0.3467, 0.3583, 0.359, 0.37, 0.3707];
  const curve = [...span(-1, 1, 40), ...seams, ...seams.map((a) => -a)].toSorted((a, b) => a - b);
  w.skin(
    'plate',
    (a, i) => {
      if (i < 1 || i > 16) return ivory;
      const u = Math.abs(a);
      if (u >= 0.335 && u <= 0.346) return porcelain;
      return u >= 0.359 && u <= 0.37 ? trim : ivory;
    },
    curve,
    station,
    (a, i) => crown(i, a),
    (a, i) => [saddle[i]![0], a * 650],
  );
  for (const first of [4, 7, 11]) {
    for (const s of [-1, 1]) {
      const a0 = first === 11 ? 0.37 : 0.075;
      const breadth = first === 11 ? 0.234 : 0.197;
      const edge = (u: number, v: number, d: number): Point => {
        const a = s * (a0 + breadth * v);
        const f = first + (u < 0.5 ? 0 : 1);
        const go = u * 2 - (f - first);
        const p = crown(f, a, d);
        const q = crown(f + 1, a, d);
        return [lerp(p[0], q[0], go), lerp(p[1], q[1], go), lerp(p[2], q[2], go)];
      };
      vent(w, edge);
    }
  }
}

function vent(w: Works, edge: (u: number, v: number, d: number) => Point) {
  const run = [0, 0.5, 1];
  const arc = span(0, 1, 6);
  const sill = [
    [-0.115, -2, slate],
    [-0.09, 3.4, trim],
    [-0.069, 7, porcelain],
    [-0.053, 8.3, ivory],
    [-0.022, 8.3, porcelain],
    [-0.01, 7, trim],
    [0.004, 3, 0x2f383a],
    [0.009, 1.2, ink],
  ] as const;
  w.skin('alloy', ink, run, arc, (u, v) => edge(u, v, 1.7));
  for (const side of [0, 1]) {
    const rows = sill.map((_, i) => i);
    const shoe = (u: number, i: number) => {
      const [v, d] = sill[i]!;
      const h = side ? 1 - v : v;
      return edge(u, h, d);
    };
    const depth = w.course(rows, (i) => shoe(0.5, i));
    const length = w.course(run, (u) => shoe(u, 2));
    w.skin(
      'plate',
      (_, j) => sill[j]![2],
      run,
      rows,
      shoe,
      (u, j) => [length(u), depth(j)],
    );
  }
  const vane = [
    [-0.016, 1.3, ink],
    [-0.014, 2.7, slate],
    [-0.009, 3.4, 0x626f73],
    [0.008, 6.3, 0x7a888e],
    [0.011, 6.4, trim],
    [0.0125, 6, 0x4c6069],
    [0.013, 4.5, slate],
    [0.005, 1.5, ink],
  ] as const;
  const blade = vane.map((_, i) => i);
  const spanwise = [-0.035, ...arc, 1.035];
  for (let k = 0; k < 24; k++) {
    const start = (k + 0.5) / 24;
    w.skin(
      'alloy',
      (i) => vane[i]![2],
      blade,
      spanwise,
      (i, v) => edge(start + vane[i]![0], v, vane[i]![1]),
    );
  }
  const baffle = [
    [-0.0059, -0.8, slate],
    [-0.0052, 5.5, trim],
    [-0.0041, 7, porcelain],
    [0.0041, 7, porcelain],
    [0.0052, 5.5, trim],
    [0.0059, -0.8, slate],
  ] as const;
  const section = baffle.map((_, i) => i);
  for (const u of [0, 0.25, 0.5, 0.75, 1]) {
    const ends = u === 0 || u === 1;
    const across = ends ? [-0.115, -0.069, ...arc, 1.069, 1.115] : arc;
    w.skin(
      'alloy',
      (i) => baffle[i]![2],
      section,
      across,
      (i, v) => {
        const [t, d] = baffle[i]!;
        const lip = ends ? d * 1.22 : d;
        const overhang = Math.max(0, -v, v - 1) / 0.115;
        return edge(u + t, v, lip - 11 * overhang ** 4);
      },
    );
  }
}

function stabilizer(w: Works) {
  const hinges = [0.27, 0.421, 0.572, 0.723];
  const across = [
    0, 0.018, 0.038, 0.061, 0.1, 0.16, 0.2097, 0.21, 0.216, 0.2163, 0.25, 0.36, 0.48, 0.4897, 0.49,
    0.496, 0.4963, 0.6, 0.7, 0.74, 0.746, 0.77, 0.7787, 0.779, 0.785, 0.7853, 0.794, 0.809, 0.811,
    0.817, 0.884, 0.97, 1,
  ];
  const layers = [
    0,
    0.09,
    0.16,
    0.24,
    0.35,
    0.47,
    0.6,
    0.717,
    0.725,
    0.748,
    0.755,
    0.78,
    0.788,
    0.835,
    0.884,
    0.89,
    0.927,
    0.951,
    0.957,
    0.985,
    1,
    ...hinges.flatMap((t) => [t, t + 0.004, t + 0.032, t + 0.036]),
  ].toSorted((a, b) => a - b);
  const hinge = (u: number, h: number) =>
    u >= 0.746 && u <= 0.811 && hinges.some((t) => h >= t + 0.004 && h <= t + 0.032);
  const foil = (u: number, h: number, s: number, offset = 0): Point => {
    const front = 1470 + 2110 * h ** 0.72 + 190 * h ** 4;
    const back = 4390 + 512 * h - 112 * h ** 5;
    const width = 178 * (1 - h) ** 2 + 53;
    const shape = 1.83 * Math.sqrt(u) * (1 - u) + 0.072;
    const flare = h < 0.2 ? Math.pow(1 - h / 0.2, 2) * 84 * (1 - u) ** 2 : 0;
    return [
      2730 + 498 * h ** 1.2 + s * (width * shape + offset + flare),
      391 + 1210 * h + 31 * Math.sin(u * Math.PI),
      lerp(front, back, u),
    ];
  };
  for (const s of [-1, 1]) {
    w.skin(
      'plate',
      (u, h) => {
        if (hinge(u, h)) return slate;
        if (u >= 0.779 && u <= 0.785) return ink;
        if ((u >= 0.21 && u <= 0.216) || (u >= 0.49 && u <= 0.496)) return trim;
        if (h > 0.955) return slate;
        if (h > 0.78 && h < 0.89) return vermilion;
        if (h > 0.722 && h < 0.75) return vermilion;
        if ((u >= 0.779 && u < 0.8) || u < 0.022) return trim;
        if (u >= 0.809) return porcelain;
        return ivory;
      },
      across,
      layers,
      (u, t) => foil(u, t, s, hinge(u, t) ? 3.6 : 0),
      (u, t) => [foil(u, t, s)[2], t * 1210],
      s > 0,
    );
    const housing = [
      [1, -2.5, ink],
      [0.952, 0.6, slate],
      [0.903, 1.2, trim],
      [0.847, 1.46, slate],
      [0.81, 1.95, porcelain],
      [0.76, 2.24, trim],
      [0.709, 2.19, ink],
      [0.68, 1.8, slate],
      [0, 1.8, slate],
    ] as const;
    const light = (u: number, h: number, d: number) =>
      foil(0.9215 + u * 0.0415, 0.9345 + h * 0.0185, s, d);
    const corner = (v: number) => Math.sign(v) * Math.sqrt(Math.abs(v));
    w.skin(
      'trim',
      (_, i) => housing[i]![2],
      span(0, 2 * Math.PI, 48),
      housing.map((_, i) => i),
      (a, i) => {
        const [r, d] = housing[i]!;
        return light(r * corner(Math.cos(a)), r * corner(Math.sin(a)), d);
      },
      (a, i) => [a * 31, i * 2],
    );
    w.skin(
      'light',
      (i, v) => {
        if (Math.abs(v) > 0.88 || Math.abs(i) > 33) return 0x6c411e;
        const centre = Math.abs(i) % 6;
        return centre === 0 ? 0xffdaa1 : centre === 1 || centre === 5 ? amber : 0xb35e1e;
      },
      span(-36, 36, 72),
      [-1, -0.903, -0.81, -0.6, 0, 0.6, 0.81, 0.903, 1],
      (i, v) => {
        const u = i / 36;
        const height = Math.sqrt(Math.sqrt(1 - u ** 4));
        return light(u * 0.7, v * height * 0.7, 1.68 + 2.9 * height * (1 - v * v));
      },
    );
  }
  for (const u of [0, 1]) {
    w.skin('alloy', u === 0 ? trim : slate, [-1, 1], layers, (s, h) => foil(u, h, s));
  }
  for (const h of [0, 1]) {
    w.skin('alloy', slate, across, [-1, 1], (u, s) => foil(u, h, s));
  }
}

export function spine(w: Works) {
  backbone(w);
  stabilizer(w);
  dorsalFillet(w);
}

function dorsalFillet(w: Works) {
  const path = [
    [3780, 2650, 230, 395, 532],
    [4000, 2728, 268, 351, 602],
    [4220, 2752, 272, 310, 565],
    [4400, 2751, 247, 277, 474],
    [4575, 2746, 221, 197, 349],
    [4780, 2744, 194, 111, 217],
    [4930, 2746, 142, -24, 96],
    [4992, 2750, 115, -131, 13],
    [5030, 2750, 81, -216, -83],
    [5047, 2750, 39, -267, -188],
    [5000, 2750, 26, -305, -281],
    [4980, 2750, 0, -327, -327],
  ] as const;
  const at = (i: number, a: number, d = 0): Point => {
    const [z, x, r, base, top] = path[i]!;
    return [x + (r + d) * Math.sin(a), base + (top - base + d) * Math.cos(a), z];
  };
  const rows = path.map((_, i) => i);
  const ring = span(0, Math.PI * 2, 32);
  w.skin(
    'plate',
    (i) => (i > 7 ? slate : i > 5 ? trim : i > 3 ? porcelain : ivory),
    rows,
    ring,
    (i, a) => at(i, a),
    (i, a) => [path[i]![0], a * 182],
  );
  for (const sign of [-1, 1]) {
    const t = [0.45, ...span(0.48, 1.19, 9), 1.22];
    const shield = (u: number, v: number, d: number): Point => {
      const n = Math.min(5, Math.floor(u));
      const p = at(n, v * sign, d),
        q = at(n + 1, v * sign, d);
      return [lerp(p[0], q[0], u - n), lerp(p[1], q[1], u - n), lerp(p[2], q[2], u - n)];
    };
    w.skin(
      'alloy',
      slate,
      [2, 2.03, 3, 4, 5, 5.97, 6],
      t,
      (u, v) => shield(u, v, u === 2 || u === 6 || v < 0.48 || v > 1.19 ? -3 : 3),
      (u, v) => [u * 180, v * 250],
    );
    for (const start of [2, 3, 4, 5]) {
      w.skin(
        'alloy',
        (_, i) => [slate, porcelain, trim, slate][i]!,
        t,
        [0, 1, 2, 3],
        (v, i) =>
          shield(
            start + [0, 0.2, 0.68, 0.73][i]!,
            v,
            v < 0.48 || v > 1.19 ? -3 : [-3, 11, 22, 1][i]!,
          ),
        (v, i) => [v * 250, i * 40],
      );
    }
  }
}
