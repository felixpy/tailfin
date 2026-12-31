import {
  type Works,
  ivory,
  porcelain,
  slate,
  ink,
  trim,
  vermilion,
  span,
  lerp,
} from './sky-gate-works';
import { crosswing } from './sky-gate-crosswing';
import { spanX } from './sky-gate-span';
import type { Point } from './spec';

const radius = 2430;
const rail = 1510;
const shoulder = 800;
const rollStart = -2510;
const runout = 3790;
const tail = 410;
const roof = (x: number) => 657 - 161 * (x / radius) ** 2.5;
const ceiling = (x: number) => 458 - 120 * (x / radius) ** 6;
const roll = (x: number) => (roof(x) - ceiling(x)) / 2;
const front = (x: number) =>
  -4930 - 248 * Math.exp(-((x / 711) ** 4)) + 790 * (x / radius) ** 5 + roll(x);

interface Edge {
  x: number;
  z: number;
  nx: number;
  nz: number;
  distance: number;
}

function outline() {
  const bore: Edge[] = [];
  const course = (x: number, z: number, nx: number, nz: number) => {
    const last = bore.at(-1);
    const distance = last ? last.distance + Math.hypot(last.x - x, last.z - z) : 0;
    bore.push({ x, z, nx, nz, distance });
  };
  for (const x of span(0, rail - shoulder, 16)) course(x, rollStart - shoulder, 0, 1);
  for (const t of span(0, Math.PI / 2, 20).slice(1)) {
    course(
      rail - shoulder + shoulder * Math.sin(t),
      rollStart - shoulder * Math.cos(t),
      -Math.sin(t),
      Math.cos(t),
    );
  }
  const bridge = bore.slice();
  for (const z of span(rollStart, runout, 44).slice(1)) course(rail, z, -1, 0);
  const join = bore.length - 1;
  for (const t of span(0, Math.PI / 2, 16).slice(1)) {
    course(rail + tail * (1 - Math.cos(t)), runout + tail * Math.sin(t), -Math.cos(t), Math.sin(t));
  }
  for (const x of span(rail + tail, radius, 6).slice(1)) course(x, runout + tail, 0, 1);
  const wing = bore.slice(join);
  return { bore, bridge, wing };
}

function rim(w: Works, steps: Edge[], forward: boolean) {
  const point = (i: number, a: number, offset = 0): Point => {
    const { x, z, nx, nz } = steps[i]!;
    const r = roll(x);
    const dr = (r + offset) * Math.cos(a);
    return [x + dr * nx, roof(x) - r + (r + offset) * Math.sin(a), z + dr * nz];
  };
  const rows = steps.map((_, i) => i);
  const arc = w.course(rows, (i) => point(i, 0));
  w.skin(
    'plate',
    ivory,
    rows,
    span(-Math.PI / 2, Math.PI / 2, 22),
    (i, a) => point(i, a),
    (i, a) => [arc(i), a * 92],
    forward,
  );
  const belt = rows.filter(
    (i) => steps[i]!.x > (forward ? 647 : 0) && steps[i]!.x < 2110 && steps[i]!.z < 2740,
  );
  const startDistance = steps[belt[0]!]!.distance;
  const beltLength = steps[belt.at(-1)!]!.distance - startDistance;
  const window = (i: number, t: number, a: number, offset: number): Point => {
    const p = point(i - 1, a, offset);
    const q = point(i, a, offset);
    return [lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t)];
  };
  w.windows(
    (u, v, d) => {
      const target = startDistance + u * beltLength;
      const index = belt.find((i) => steps[i]!.distance >= target) ?? belt.at(-1)!;
      const i = Math.max(index, belt[1]!);
      const a = steps[i - 1]!,
        b = steps[i]!;
      const t = (target - a.distance) / (b.distance - a.distance);
      return window(i, t, 0.28 + v / 96, d * 0.72);
    },
    14,
    Math.ceil(beltLength / 57),
    forward,
  );
}

function shell(w: Works) {
  const { bore, bridge, wing } = outline();
  for (const contour of [bridge, wing]) {
    for (const upper of [true, false]) {
      const position = (i: number, t: number) => {
        const { x, z } = contour[i]!;
        return lerp(front(x), z, t);
      };
      w.skin(
        'plate',
        upper ? ivory : 0xdedbd3,
        contour.map((_, i) => i),
        span(0, 1, 24),
        (i, t) => {
          const x = contour[i]!.x;
          return [x, upper ? roof(x) : ceiling(x), position(i, t)];
        },
        (i, t) => [position(i, t), spanX(contour[i]!.x)],
        upper,
      );
    }
  }
  const nose = [...bridge, ...wing.slice(1)].map(({ x }) => ({
    x,
    z: front(x),
    nx: 0,
    nz: -1,
    distance: x,
  }));
  rim(w, nose, true);
  rim(w, bore, false);
}

function shoulderFairing(w: Works) {
  const stations = [-4310, -4280, -4220, -4140, -4040, -3890, -3650, 3650, 3890, 4040, 4120];
  const contour = [...span(0, 1, 12), 1.04, 1.1, 1.23, 1.8];
  const fillet = (t: number, z: number): Point => {
    const rollIn = Math.max(0, Math.min(1, (z + 4310) / 350, (4120 - z) / 320));
    const inset = rollIn * rollIn * (3 - 2 * rollIn);
    const a = (Math.min(1, t) * Math.PI) / 2;
    const x = 1660 + (237 + 185 * (1 - inset)) * Math.sin(a) + Math.max(0, t - 1) * 253;
    const crown = ceiling(x) + 5;
    const height = crown - inset * (99 * (1 - Math.cos(a)) - Math.max(0, t - 1) * 66);
    return [x, height, z];
  };
  const arc = w.course(contour, (t) => fillet(t, 0));
  w.skin('plate', porcelain, contour, stations, fillet, (t, z) => [z, arc(t)]);
}

function atrium(w: Works) {
  const path = (t: number, v: number) => {
    const arch = Math.sin(t * Math.PI);
    const x = 1920 + 67 * arch + v * (47 + 76 * arch);
    return { x, z: lerp(-3670, 3640, t) };
  };
  const run = span(0, 1, 56);
  const base = (u: number, j: number, h: number): Point => {
    const { x, z } = path(u, j);
    return [x, roof(x) + h, z];
  };
  const curb = [
    [1.14, -2, slate],
    [1.11, 3, trim],
    [1.066, 5, ivory],
    [1.017, 14, porcelain],
    [0.984, 16, porcelain],
    [0.97, 17, slate],
    [0.97, 22, trim],
    [0.952, 24, 0xad9274],
    [0.919, 24, 0xad9274],
    [0.91, 22, trim],
    [0.906, 18, ink],
  ] as const;
  const rows = curb.map((_, i) => i);
  for (const side of [-1, 1]) {
    w.skin(
      'alloy',
      (_, i) => curb[i]![2],
      run,
      rows,
      (u, i) => base(u, side * curb[i]![0], curb[i]![1]),
    );
  }
  const glazing = (u: number, j: number, lift = 0): Point => {
    const height = Math.sqrt(Math.max(0, 1 - (j / 0.91) ** 2));
    return base(u, j, 21 + 41 * height * Math.sin(Math.PI * u) + lift);
  };
  const arc = [-0.91, -0.894, -0.838, -0.74, -0.55, -0.32, 0, 0.32, 0.55, 0.74, 0.838, 0.894, 0.91];
  const width = w.course(arc, (j) => glazing(0.5, j));
  w.skin(
    'glass',
    0x1d3442,
    run,
    arc,
    (u, j) => glazing(u, j),
    (u, j) => [u * 7310, width(j)],
  );
  const seal = [
    [-1, -1.2, ink],
    [-1, 1.8, trim],
    [-0.73, 2.5, porcelain],
    [0.73, 2.5, porcelain],
    [1, 1.8, trim],
    [1, -1.2, ink],
  ] as const;
  const ridge = seal.map((_, i) => i);
  for (const v of [-0.55, 0, 0.55]) {
    w.skin(
      'alloy',
      (_, i) => seal[i]![2],
      run,
      ridge,
      (u, i) => glazing(u, v + 0.019 * seal[i]![0], seal[i]![1]),
    );
  }
  for (const [i, t] of run.entries()) {
    const end = i === 0 || i === run.length - 1;
    const major = i % 4 === 0;
    const half = (major ? 5 : 1.8) / 7310;
    w.skin(
      'alloy',
      (k) => (major ? seal[k]![2] : k === 0 || k === 5 ? ink : trim),
      ridge,
      arc,
      (k, v) => {
        const u = t + half * seal[k]![0];
        const outer = end && (u < 0 || u > 1);
        const height = outer && (k === 0 || k === 5) ? -25 : seal[k]![1] * (major ? 1.43 : 0.76);
        return glazing(u, v, height);
      },
    );
  }
}

function crownDeck(w: Works) {
  const { bridge, wing } = outline();
  const stations = [...bridge, ...wing.slice(1)];
  const deck = (x: number) => {
    const index = stations.findIndex((edge) => edge.x >= x);
    const left = stations[index - 1]!.x;
    const right = stations[index]!.x;
    return lerp(roof(left), roof(right), (x - left) / (right - left));
  };
  for (const [x0, x1] of [
    [1776, 1800],
    [1810, 1817],
  ] as const) {
    const breaks = wing.map(({ x }) => x).filter((x) => x > x0 && x < x1);
    w.skin(
      'trim',
      vermilion,
      [x0 - 1, x0, ...breaks, x1, x1 + 1],
      [-3941, -3940, 3620, 3621],
      (x, z) => {
        const rolled = x < x0 || x > x1 || z < -3940 || z > 3620;
        return [x, deck(x) + (rolled ? -0.7 : 0.31), z];
      },
      undefined,
      true,
    );
  }
  const casing = [
    [0, -1.8, ink],
    [0, 1.2, slate],
    [1.1, 1.8, slate],
    [2.4, 6.1, trim],
    [4.3, 7.2, porcelain],
    [7.3, 7.2, porcelain],
    [9.4, 6.5, trim],
    [10.2, 4.8, slate],
    [10.2, 2.1, ink],
  ] as const;
  const blade = [
    [-7.1, 3.3, slate],
    [-7.4, 4.2, trim],
    [-5.9, 5.3, porcelain],
    [4.6, 8.6, trim],
    [9.2, 9.3, slate],
    [9.3, 8.8, ink],
    [-7.1, 3.3, slate],
  ] as const;
  for (const z of [-4080, -3673]) {
    for (const x of [878, 1260]) {
      const width = x === 878 ? 220 : 116;
      const surface = (u: number, v: number, lift: number): Point => [u, deck(u) + lift, z + v];
      const ring = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
        [-1, -1],
      ] as const;
      w.skin(
        'alloy',
        (_, j) => casing[j]![2],
        ring.map((_, i) => i),
        casing.map((_, j) => j),
        (i, j) => {
          const [a, b] = ring[i]!;
          const [inset, h] = casing[j]!;
          return surface(x + width / 2 + a * (width / 2 - inset), b * (144 - inset), h);
        },
      );
      w.skin('alloy', ink, [x + 9.9, x + width - 9.9], [-134, 134], (u, v) => surface(u, v, 2.2));
      for (let k = -5; k <= 5; k++) {
        w.skin(
          'alloy',
          (u, i) => (u === 0 || u === width ? ink : blade[i]![2]),
          [0, 14, width - 14, width],
          blade.map((_, i) => i),
          (u, i) => {
            const [v, h] = blade[i]!;
            const end = u === 0 || u === width;
            return surface(x + (end ? (u ? width - 9 : 9) : u), k * 23 + v, end ? 3.6 : h);
          },
        );
      }
    }
  }
  atrium(w);
}

function tower(w: Works, cz: number) {
  const contour = span(0, Math.PI, 80);
  const center = 650;
  const section = (h: number, r: number, a: number): Point => [
    Math.sin(a) * r * 0.89,
    center + (h - center) * 0.68,
    cz - Math.cos(a) * r,
  ];
  const band = (h: number, r: number, h1: number, r1: number, glass = false) => {
    const at = (a: number, v: number, offset = 0) =>
      section(lerp(h, h1, v), lerp(r, r1, v) + offset, a);
    w.skin(
      glass ? 'glass' : 'plate',
      glass ? 0x112231 : ivory,
      contour,
      [0, 1],
      (a, v) => at(a, v),
      (a, v) => [a * r * 0.8, lerp(h, h1, v)],
      true,
    );
    if (!glass) return;
    const height = (h1 - h) * 0.68;
    w.windows(
      (u, v, d) => {
        const depth = 0.24 + 0.58 * Math.min(1, u * 28);
        return at(u * Math.PI, 0.5 + v / height, d * depth);
      },
      height / 2,
      64,
      true,
    );
  };
  band(485, 580, 530, 749);
  band(530, 749, 622, 866);
  band(622, 866, 687, 943);
  band(687, 943, 722, 938);
  band(722, 938, 742, 921);
  band(742, 921, 806, 892, true);
  band(806, 892, 823, 888);
  band(823, 888, 842, 865);
  band(842, 865, 910, 826, true);
  band(910, 826, 927, 819);
  band(927, 819, 948, 786);
  band(948, 786, 962, 689);
  band(962, 689, 974, 425);
  band(974, 425, 981, 0);
}

export function aerial(w: Works, x: number, y: number, z: number, height: number) {
  const base = (v: number) => y + height * v;
  w.barrel('alloy', slate, x, z, y - 16, 47, base(0.083), 33);
  w.barrel('plate', porcelain, x, z, base(0.083), 33, base(0.18), 13);
  w.barrel('alloy', trim, x, z, base(0.18), 12, base(0.89), 6);
  w.barrel('trim', vermilion, x, z, base(0.89), 6, base(0.97), 6);
  w.barrel('pulse', 0xff3021, x, z, base(0.97), 8, base(1), 7);
  w.barrel('pulse', 0xff3021, x, z, base(1), 7, base(1.012), 0);
  w.block('alloy', slate, x, base(0.5), z, 166, 8, 9);
  w.block('trim', porcelain, x, base(0.65), z, 74, 5, 8);
  for (const side of [-1, 1]) {
    w.beam('alloy', trim, [x, base(0.47), z], [x + side * 68, base(0.5), z], 3);
    w.block('light', 0xffedd4, x + side * 83, base(0.5), z, 5, 7, 9);
  }
}

export function buildCrown(w: Works) {
  shell(w);
  shoulderFairing(w);
  crosswing(w);
  crownDeck(w);
  tower(w, -4240);
  aerial(w, 1530, roof(1530), -4340, 230);

  for (const z of [-3950, 3950]) {
    w.barrel('trim', slate, 2223, z, 543, 78, 569, 72);
    w.barrel('plate', porcelain, 2223, z, 569, 72, 588, 62);
    w.barrel('plate', ivory, 2223, z, 588, 62, 611, 45);
    w.barrel('plate', ivory, 2223, z, 611, 45, 623, 0);
  }
}
