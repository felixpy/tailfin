import type { Point } from './spec';
import { draftX, hullShift } from './sky-gate-span';
import {
  type Works,
  ivory,
  porcelain,
  ink,
  slate,
  trim,
  vermilion,
  span,
  turn,
  lerp,
  waistAt,
} from './sky-gate-works';

export const auxiliaries = [
  [3508, 518, -1310, 214],
  [3508, -756, 640, 214],
] as const;
export const auxiliaryFan = { radius: 0.746, station: -1.059 };
const soot = 0x171c20;

function nacelle(w: Works, x: number, y: number, z: number, r: number) {
  const banks = y > 0 ? [0, 12, 36, 66] : [0, 12, 36, 60];
  const angle = (j: number) => (j * turn) / 72;
  const seam = (j: number) => (j + 3) % 6 === 0;
  const ring = [
    ...span(-3, 69, 72),
    ...span(-3, 69, 12)
      .flatMap((j) => [j - 0.041, j + 0.041])
      .filter((j) => j > -3 && j < 69),
    ...banks.flatMap((j) => [j - 2.19, j - 2.05, j + 2.05, j + 2.19]),
  ].toSorted((a, b) => a - b);
  const at = (a: number, d: number, v: number): Point => {
    const u = z + r * d;
    return [x + r * v * Math.cos(a), y + r * v * Math.sin(a), u];
  };
  const sleeve = [
    [-1.57, 0.826, 0x718292],
    [-1.596, 0.841, 0x9ca3a8],
    [-1.609, 0.858, 0xb0b3af],
    [-1.612, 0.878, 0xb6b9b4],
    [-1.605, 0.898, 0xbfc3c3],
    [-1.58, 0.919, 0xb8b9b8],
    [-1.526, 0.937, 0x9aa1a6],
    [-1.422, 0.957, 0x939aa1],
    [-1.413, 0.954, slate],
    [-1.41, 0.956, ink],
    [-1.403, 0.961, porcelain],
    [-1.363, 0.967, ivory],
    [-1.29, 0.975, ivory],
    [-1.12, 0.989, ivory],
    [-0.83, 0.998, ivory],
    [-0.81, 0.991, trim],
    [-0.796, 0.986, slate],
    [-0.78, 0.986, ink],
    [-0.766, 0.998, porcelain],
    [-0.72, 1, ivory],
    [0.62, 1, ivory],
    [0.646, 0.996, porcelain],
    [0.665, 0.98, slate],
    [0.7, 0.98, ink],
    [0.726, 0.996, trim],
    [0.75, 0.995, porcelain],
    [0.963, 0.983, ivory],
    [0.969, 0.982, vermilion],
    [1.055, 0.971, vermilion],
    [1.061, 0.97, ivory],
    [1.27, 0.95, porcelain],
    [1.3, 0.947, trim],
    [1.4, 0.927, trim],
    [1.46, 0.892, porcelain],
    [1.48, 0.849, porcelain],
    [1.46, 0.818, trim],
    [1.38, 0.791, slate],
    [1.1, 0.78, ink],
    [0.6, 0.776, soot],
    [0.47, 0.772, slate],
    [0.46, 0.65, ink],
    [0.39, 0, soot],
  ] as const;
  const profile = sleeve.map((_, i) => i);
  const groove = (j: number, i: number) => seam(j) && i > 0 && i < 10;
  const path = (j: number, i: number) => {
    const [d, v] = sleeve[i]!;
    const joint = groove(j, i) ? 0.0014 : 0;
    return at(angle(j), d + joint, v - joint);
  };
  const depth = w.course(profile, (i) => path(0, i));
  for (const [first, last, finish] of [
    [0, 10, 'alloy'],
    [10, 19, 'plate'],
    [20, 31, 'plate'],
    [31, sleeve.length - 1, 'alloy'],
  ] as const) {
    w.skin(
      finish,
      (j, i) => (groove(j, i) ? slate : sleeve[i]![2]),
      ring,
      profile.slice(first, last + 1),
      path,
      (j, i) => [depth(i), angle(j) * r],
    );
  }

  const inlet = [
    [-1.57, 0.826, trim],
    [-1.524, 0.799, 0x6c7a84],
    [-1.454, 0.778, slate],
    [-1.376, 0.767, 0x1c2730],
    [-1.257, 0.76, 0x253440],
    [-1.234, 0.764, 0x76695b],
    [-1.207, 0.762, 0x8f826d],
    [-1.187, 0.758, slate],
    [-0.926, 0.758, soot],
    [-0.726, 0.62, ink],
    [-0.53, 0.32, soot],
    [-0.81, 0.227, slate],
    [-0.929, 0.18, ink],
    [-0.962, 0, slate],
  ] as const;
  const liner = inlet.map((_, i) => i);
  const lining = (j: number, i: number) => at(angle(j), inlet[i]![0], inlet[i]![1]);
  const arc = w.course(liner, (i) => lining(0, i));
  w.skin(
    'alloy',
    (_, i) => inlet[i]![2],
    ring,
    liner,
    lining,
    (j, i) => [arc(i), angle(j) * r],
  );
  const courses = [
    -0.72, -0.674, -0.65, -0.634, -0.628, -0.301, -0.295, -0.279, -0.255, -0.068, -0.065, -0.062,
    0.29, 0.295, 0.3, 0.561, 0.62,
  ];
  const relief = (j: number, d: number) => {
    const bank = banks.find((c) => Math.abs(c - j) < 2.2);
    if (bank === undefined || d < -0.65 || d > -0.279) return 0;
    const edge = Math.abs(j - bank);
    if (edge > 2.1 || d === -0.65 || d === -0.279) return 0.003;
    return edge > 2.01 || d === -0.634 || d === -0.295 ? 0.013 : 0.066;
  };
  const parting = (j: number, d: number) =>
    d === -0.065 || d === 0.295 || (seam(j) && d > -0.72 && d < 0.62);
  w.skin(
    'plate',
    (j, d) => {
      const step = relief(j, d);
      if (step > 0.05) return ink;
      if (step > 0.01) return slate;
      if (step > 0) return trim;
      if (parting(j, d)) return 0x667079;
      return d >= 0.3 ? 0xe6e6df : ivory;
    },
    ring,
    courses,
    (j, d) => at(angle(j), d, 1 - relief(j, d) - (parting(j, d) ? 0.0015 : 0)),
    (j, d) => [depth(19) + (d + 0.72) * r, angle(j) * r],
  );
  const blade = [
    [0, 0.926, ink],
    [0.017, 0.977, slate],
    [0.03, 0.991, trim],
    [0.035, 0.993, porcelain],
    [0.04, 0.99, trim],
    [0.034, 0.977, slate],
    [0.009, 0.926, ink],
  ] as const;
  const edge = blade.map((_, i) => i);
  for (const centre of banks) {
    for (let k = 0; k < 5; k++) {
      const base = -0.618 + k * 0.0605;
      w.skin(
        'alloy',
        (_, i) => blade[i]![2],
        span(-2.032, 2.032, 6),
        edge,
        (j, i) => at(angle(centre + j), base + blade[i]![0], blade[i]![1] - j * j * 0.0012),
        (j, i) => [angle(j) * r, i * 3],
      );
    }
  }
  access(w, r, at);
  mounts(w, x, y, z, r);
}

function access(w: Works, r: number, at: (a: number, d: number, v: number) => Point) {
  const covers = [
    [0, 0.444, 12.8, 15.1],
    [0.043, 0.085, 6.1, 9.4],
    [-0.166, 0.142, 5.8, 5.7],
    [0.952, 0.36, 8.5, 10.1],
    [1.189, 0.067, 6.1, 9.4],
    [Math.PI, 0.444, 12.8, 15.1],
  ] as const;
  for (const [a, d, x, y] of covers) {
    const perimeter = [
      [-x + 1.3, -y],
      [0, -y],
      [x - 1.3, -y],
      [x, -y + 1.3],
      [x, 0],
      [x, y - 1.3],
      [x - 1.3, y],
      [0, y],
      [-x + 1.3, y],
      [-x, y - 1.3],
      [-x, 0],
      [-x, -y + 1.3],
      [-x + 1.3, -y],
    ] as const;
    const face = (u: number, v: number, h: number) => at(a + v / r, d + u / r, 1 + h / r);
    const profile = [
      [0, -0.72, ink],
      [0, 0.25, slate],
      [0.28, 0.51, trim],
      [0.72, 0.54, slate],
      [1.03, 0.47, ink],
      [1.3, 0.53, porcelain],
      [1.7, 0.65, ivory],
    ] as const;
    w.skin(
      'alloy',
      (_, i) => profile[i]![2],
      perimeter.map((_, i) => i),
      profile.map((_, i) => i),
      (k, i) => {
        const [u, v] = perimeter[k]!,
          [e, h] = profile[i]!;
        return face(u * (1 - e / x), v * (1 - e / y), h);
      },
    );
    w.skin(
      'plate',
      0xe3e0d6,
      span(1.68 - x, x - 1.68, 2),
      span(1.68 - y, y - 1.68, 4),
      (u, v) => face(u, v, 0.65),
      (u, v) => [u + d * r, v + a * r],
      true,
    );
    for (const s of [-1, 1]) {
      for (const j of y > 10 ? [-1, 1] : [0]) {
        const datum = s * (x - 2.64),
          e = j * (y - 3.72);
        w.skin(
          'alloy',
          (u) => (u === 0 ? ink : trim),
          [-1.02, -0.97, 0, 0.97, 1.02],
          [-1.6, 0, 1.6],
          (u, t) => face(datum + u, e + t, Math.abs(u) > 1 || t !== 0 ? 0.13 : 0.89),
        );
      }
    }
  }
}

function mounts(w: Works, x: number, y: number, z: number, r: number) {
  const below = y < 0;
  const normal = below ? Math.PI * 0.654 : -1.294;
  const fillet = [
    [0, 1.55, porcelain],
    [0.111, 1.53, porcelain],
    [0.153, 1.43, trim],
    [0.165, 1.425, slate],
    [0.175, 1.411, porcelain],
    [0.221, 1.29, porcelain],
    [0.308, 1.134, ivory],
    [0.505, 0.98, ivory],
    [0.696, 0.963, ivory],
    [0.733, 0.991, porcelain],
    [0.755, 1.011, trim],
    [0.769, 1.01, slate],
    [0.781, 0.99, soot],
    [0.8, 0.99, 0x535b63],
    [0.854, 1.04, 0x61717c],
    [0.881, 1.085, trim],
    [0.897, 1.133, 0x9ca7aa],
    [0.912, 1.155, slate],
    [0.927, 1.146, ink],
    [1, 1.103, ink],
  ] as const;
  const rows = fillet.map((_, i) => i);
  const loop = span(0, turn, 56);
  const saddle = (a: number, i: number): Point => {
    const [u, scale] = fillet[i]!;
    const q = Math.cos(a),
      v = Math.sin(a) * (1 - 0.19 * q);
    const angle = normal + v * 0.373;
    const end = r * 0.949;
    const cx = x + end * Math.cos(normal),
      cy = y + end * Math.sin(normal);
    const sweep = 1 - u;
    const width = v * scale * sweep;
    return [
      lerp(below ? 3090 : 3494, cx, u) +
        u * scale * end * (Math.cos(angle) - Math.cos(normal)) +
        (below ? 0 : width * 71),
      lerp(below ? -426 : 164, cy, u) +
        u * scale * end * (Math.sin(angle) - Math.sin(normal)) -
        (below ? width * 70 : 0),
      z + (q * 0.874 * (0.38 + 0.62 * scale) + (below ? 0.968 : -0.24) * sweep) * r,
    ];
  };
  const arc = w.course(loop, (a) => saddle(a, 7));
  const length = w.course(rows, (i) => saddle(0, i));
  for (const [start, finish, kind, first, last] of [
    [0, 10, 'plate', 0, 23],
    [0, 10, 'alloy', 23, 33],
    [0, 10, 'plate', 33, 56],
    [10, rows.length - 1, 'alloy', 0, 56],
  ] as const) {
    w.skin(
      kind,
      (a, i) => {
        if (kind === 'alloy' && i < 10)
          return a === loop[23] || a === loop[33] ? slate : i < 3 ? trim : 0xa8adae;
        if (i >= 11 && i < 17 && Math.abs(Math.cos(a * 7)) > 0.98) return slate;
        return fillet[i]![2];
      },
      loop.slice(first, last + 1),
      rows.slice(start, finish + 1),
      saddle,
      (a, i) => [arc(a), length(i)],
    );
  }
  for (let j = 1; j < 56; j += 2) {
    const a = loop[j]!;
    const bearing = (u: number, v: number, h: number): Point => {
      const k = 14 + v,
        p = saddle(a + u, k);
      const n = a + u;
      return [
        p[0] + h * (below ? -0.76 : 0.95) * Math.sin(n),
        p[1] + h * (below ? -0.65 : 0.32) * Math.sin(n),
        p[2] + h * Math.cos(n),
      ];
    };
    w.skin(
      'alloy',
      (t) => (Math.abs(t) === 1 ? ink : trim),
      [-1, -0.66, 0.66, 1],
      [-2, -1, 1, 2],
      (t, v) => bearing(t * 0.019, v, Math.abs(t) === 1 || Math.abs(v) === 2 ? -1.4 : 1.4),
    );
  }
}

function plane(w: Works) {
  const root = 2770;
  const tip = draftX(2496);
  const reach = tip - root;
  const tape = [
    [0.492, 0.499, trim],
    [0.735, 0.742, trim],
    [0.914, 0.956, vermilion],
  ] as const;
  const spanwise = [
    ...span(0, 1, 27),
    ...tape.flatMap(([a, b]) => [a - 0.0005, a, b, b + 0.0005]),
  ].toSorted((a, b) => a - b);
  const chord = [0, 0.018, 0.09, 0.19, 0.39, 0.68, 0.7, 0.71, 0.88, 1];
  const skin = (t: number, v: number, side: number): Point => {
    const z = 1770 + 1510 * t + (1840 - 1430 * t) * v;
    const x = root + reach * t + waistAt(z) * 349;
    const y = 137 + 260 * t + 141 * t ** 5;
    const ht = (132 - 92 * t) * (Math.sqrt(v) * (1 - v) * 2.71 + 0.056);
    return [x, y + side * ht, z];
  };
  for (const side of [-1, 1]) {
    w.skin(
      'plate',
      (t, v) =>
        tape.find(([a, b]) => t >= a && t <= b)?.[2] ??
        (v === 0.7 ? slate : v > 0.68 ? porcelain : ivory),
      spanwise,
      chord,
      (t, v) => skin(t, v, side),
      (t, v) => [reach * t, 1535 * v],
      side > 0,
    );
  }
  for (const v of [0, 1])
    w.skin('alloy', trim, spanwise, [-1, 1], (t, s) => skin(t, v, s), undefined, v === 0);
  w.skin('alloy', ink, chord, [-1, 1], (v, s) => skin(1, v, s), undefined, true);
  const [, y, z] = skin(1, 0.21, 0);
  const ring = span(0, turn, 48);
  const flange = [
    [16, 62, -3, ink],
    [15, 60, 0.7, slate],
    [13, 56, 1.58, porcelain],
    [9.2, 51, 2.6, trim],
    [7.1, 46, 2.2, ink],
    [6.8, 44, 1.98, slate],
    [0, 0, 1.98, slate],
  ] as const;
  const seat = (a: number, [ry, rz, d]: readonly [number, number, number, ...number[]]): Point => [
    tip + d,
    y + ry * Math.cos(a + 0.035),
    z + rz * Math.sin(a + 0.035),
  ];
  w.skin(
    'alloy',
    (_, i) => flange[i]![3],
    ring,
    flange.map((_, i) => i),
    (a, i) => seat(a, flange[i]!),
    (a, i) => [a * 38, i * 3],
  );
  const across = [-1, -0.94, -0.807, -0.64, -0.11, 0.11, 0.64, 0.807, 0.94, 1];
  w.skin(
    'light',
    (i, t) => {
      const phase = Math.abs(i) % 6;
      if (Math.abs(t) >= 0.94 || Math.abs(i) > 44) return 0x453525;
      if (Math.abs(t) > 0.8) return 0xa48a64;
      return phase === 0 ? 0xfff8db : phase === 1 || phase === 5 ? 0xf3cd92 : 0x9e7547;
    },
    span(-48, 48, 96),
    across,
    (i, t) => {
      const u = i / 48;
      const h = Math.sqrt(1 - u * u);
      const d = 1.93 + 2.07 * h * Math.min(1, 1.015 - t * t);
      return [tip + d, y + 6.99 * h * t, z + 44.5 * u];
    },
  );
}

export function outriggers(w: Works) {
  plane(w);
  w.cantilever(hullShift, (rig) => {
    for (const [x, y, z, r] of auxiliaries) nacelle(rig, x, y, z, r);
  });
}
