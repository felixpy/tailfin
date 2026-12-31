import type { Matrix4 } from 'three/webgpu';
import { type Works, ivory, porcelain, vermilion, trim, slate, span, lerp } from './sky-gate-works';
import {
  aft,
  fore,
  flank,
  section,
  shellHeights,
  innerSkin,
  outerSkin,
  serviceBanks,
  outerGallery,
} from './sky-gate-flank';
import { liner } from './sky-gate-liner';
import { inlet, inletRows, mouth } from './sky-gate-inlet';
import type { Point } from './spec';

export { section, flank, outerSkin };
const heights = [...shellHeights, ...inletRows].toSorted((a, b) => a - b);
const half = Math.PI / 2;
const stripe = (y: number) => (y <= -169 && y >= -215) || (y <= -237 && y >= -244);

export function bow(theta: number, y: number, lift = 0, rear = false): Point {
  const [, a, b, r] = section(y);
  const x = (a + b) / 2 + ((b - a) / 2 + lift) * Math.sin(theta);
  if (rear) {
    const arch = Math.pow(Math.max(0, 1 - Math.abs(Math.sin(theta)) ** 2.76), 0.48);
    const taper = Math.max(0, Math.min(1, (550 - y) / 612, (1020 + y) / 840));
    const reach = r * (0.402 + 0.26 * taper);
    return [x, y, aft + (reach + lift) * arch];
  }
  const reach = (r + lift) * Math.cos(theta);
  const t = Math.min(1, Math.max(0, reach / 1120));
  const weight = t * t * (3 - 2 * t);
  return [
    x + (2830 - x) * 0.46 * weight,
    y + weight * (-29 + Math.max(0, -y - 194) * 0.124),
    fore - reach - 160 * weight * Math.min(1, Math.max(0, (y + 400) / 364)),
  ];
}

function nose(w: Works) {
  const arc = span(0, 1, 32);
  for (const side of [-1, 1]) {
    const angle = (s: number, y: number) => side * lerp(mouth(y), half, s);
    w.skin(
      'plate',
      (_, y) => (stripe(y) ? vermilion : y <= -914 ? porcelain : y < -250 ? 0xe0e2df : ivory),
      arc,
      heights,
      (s, y) => bow(angle(s, y), y),
      (s, y) => capCourse(angle(s, y), y, fore),
      side > 0,
    );
  }
  inlet(w, heights, bow);
}

function capCourse(a: number, y: number, end: number): readonly [number, number] {
  const lateral = Math.abs(a);
  const wall = a < 0 ? innerSkin : outerSkin;
  const [z, h] = wall(end, y);
  const slope = lateral / half;
  const length = end === fore ? -1140 : 830;
  return [z + length * (half - lateral), lerp(y, h, slope * slope * (3 - 2 * slope))];
}

function shoulders(w: Works) {
  for (const levels of [
    shellHeights.filter((y) => y >= -250 && y <= -80),
    shellHeights.filter((y) => y >= 151 && y <= 286),
    shellHeights.filter((y) => y >= 343),
  ]) {
    w.skin(
      'plate',
      (z, y) => {
        if (stripe(y) && Math.abs(z) >= 2120) return vermilion;
        return y > 439 ? 0xe0e3e1 : ivory;
      },
      flank,
      levels,
      (z, y) => [section(y)[2], y, z],
      outerSkin,
      true,
    );
  }

  w.skin(
    'plate',
    (_, y) => (y <= -914 ? porcelain : ivory),
    flank,
    shellHeights.filter((y) => y <= -772),
    (z, y) => [section(y)[2], y, z],
    outerSkin,
    true,
  );
  w.skin(
    'plate',
    (_, y) => (y <= -914 || y > 439 ? porcelain : 0xe0e3e1),
    span(-half, half, 48),
    shellHeights,
    (a, y) => bow(a, y, 0, true),
    (a, y) => capCourse(a, y, aft),
  );

  w.skin(
    'plate',
    porcelain,
    flank,
    shellHeights.filter((y) => y <= -610),
    (z, y) => [section(y)[1], y, z],
    innerSkin,
  );
  w.skin(
    'plate',
    ivory,
    flank,
    shellHeights.filter((y) => y >= 386),
    (z, y) => [section(y)[1], y, z],
    innerSkin,
  );

  for (const forward of [true, false]) {
    const sign = forward ? -1 : 1;
    const edge = forward ? fore : aft;
    const levels = [
      -610, -598, -572, -536, -484, -422, -344, -250, -244, -237, -221, -215, -169, -164, 0, 120,
      228, 285, 325, 358, 378, 386,
    ];
    const cut = (y: number) => {
      const t = Math.max(0, Math.abs((y + 112) / 498) - 0.55) / 0.45;
      return 3784 - 206 * (1 - Math.sqrt(Math.max(0, 1 - t * t)));
    };
    w.skin(
      'plate',
      (_, y) => (stripe(y) && forward ? vermilion : ivory),
      [0, 1],
      levels,
      (u, y) => [1900, y, lerp(edge, sign * cut(y), u)],
      (u, y) => [lerp(edge, sign * cut(y), u), y],
      !forward,
    );
    w.skin('alloy', trim, [0, 1, 2, 3], levels, (i, y) => [
      [1900, 1906, 1930, 2300][i]!,
      y,
      sign * (cut(y) - [0, 16, 28, 32][i]!),
    ]);
  }

  const yLevels = [-610, -601, -584, -568, -556, -550];
  w.skin(
    'alloy',
    (_, y) => (y < -584 ? trim : slate),
    [-3784, 3784],
    yLevels,
    (z, y) => [[1900, 1904, 1919, 1954, 2020, 2300][yLevels.indexOf(y)]!, y, z],
  );
  w.skin('alloy', slate, [-3784, 3784], [0, 1, 2, 3], (z, i) => [
    [2300, 1960, 1910, 1900][i]!,
    [320, 338, 362, 386][i]!,
    z,
  ]);
}

export function livery(w: Works, side: number) {
  const paint = (
    run: number[],
    edge: (station: number, inside: number) => readonly [number, number],
    shade = 0x253848,
  ) => {
    const mark = (u: number, v: number) => {
      const [x, h] = edge(u, v);
      return [side * (836 - x), h - 307] as const;
    };
    w.skin(
      'plate',
      shade,
      run,
      [0, 1],
      (u, v) => {
        const [z, y] = mark(u, v);
        return [side * (section(y)[2] + 1.35), y, z];
      },
      (u, v) => {
        const [z, h] = mark(u, v);
        return outerSkin(z, h);
      },
    );
  };
  for (let j = 0; j < 3; j++)
    paint(
      span(0, 1, 12),
      (t, h) => [23 + t * (417 - j * 104) + j * 5 + h * 33, 174 - 79 * j + h * 45],
      vermilion,
    );

  const loop = (
    x: number,
    h: number,
    width: number,
    height: number,
    radius: number,
    cut?: 'open' | 'lower' | 'upper',
  ) => {
    const arc = span(0, Math.PI / 2, 6);
    const shape: [number, number, number][] = [];
    const corner = (a: number, b: number, start: number) => {
      for (const t of arc) shape.push([a, b, t + start]);
    };
    corner(width - radius, height - radius, 0);
    corner(radius, height - radius, Math.PI / 2);
    corner(radius, radius, Math.PI);
    corner(width - radius, radius, Math.PI * 1.5);
    if (cut !== 'open') shape.push(shape[0]!);
    else shape.push([width - radius, height * 0.52, Math.PI * 2]);
    paint(
      shape.map((_, i) => i),
      (i, v) => {
        const [a, b, t] = shape[i]!;
        const r = radius - v * 31;
        const y = h + b + r * Math.sin(t);
        const join =
          cut === 'lower' ? Math.min(y, 120.5) : cut === 'upper' ? Math.max(y, 120.5) : y;
        return [x + a + r * Math.cos(t), join];
      },
    );
  };
  loop(541, 16, 161, 203, 62, 'open');
  paint([0, 1], (t, v) => [625 + 77 * t, 121 - v * 27]);
  paint([0, 1], (t, v) => [735 + t * 85, 101 + 27 * v]);
  paint([-1, ...span(0, 1, 9)], (t, v) =>
    t === -1 ? [853, 175 - 29 * v] : [911 - 31 * v, lerp(219 - 53 * v, 16, t)],
  );
  loop(963, 16, 151, 203, 67);
  loop(1163, 105, 141, 114, 53, 'upper');
  loop(1155, 16, 157, 120, 56, 'lower');
}

export function buildHull(w: Works, kit?: Matrix4[]) {
  nose(w);
  shoulders(w);
  liner(w, kit);
  serviceBanks(w);
  outerGallery(w);
  thermalDeck(w);
}

function thermalDeck(w: Works) {
  const posts = span(0.476, 0.924, 10);
  const rail = [0.391, 0.408, 0.427, 0.448, ...posts, 0.946, 0.969, 0.987, 1];
  const profile = [
    [0, -12, ivory],
    [0.08, 7, ivory],
    [0.31, 22, porcelain],
    [0.52, 41, porcelain],
    [0.563, 47, trim],
    [0.594, 35, slate],
    [0.62, 16, 0x1c2c37],
    [0.85, 17, 0x273744],
    [0.871, 26, trim],
    [0.91, 27, porcelain],
    [0.97, 9, porcelain],
    [1, -12, ivory],
  ] as const;
  const skin = (u: number, v: number, h: number): Point => {
    const k = Math.min(1, (1 - Math.abs(u)) / 0.076, (Math.abs(u) - 0.391) / 0.085);
    const y = 293 + lerp(66, -66, v) * (0.46 + 0.54 * k) - 20 * u * u;
    return bow(u * 1.24, y, -16 + (h + 16) * k, true);
  };
  for (const sign of [-1, 1]) {
    w.skin(
      'alloy',
      (_, i) => profile[i]![2],
      rail,
      profile.map((_, i) => i),
      (u, i) => skin(u * sign, profile[i]![0], profile[i]![1]),
      (u, i) => [u * 867, i * 31],
      sign > 0,
    );
    for (const [i, u] of posts.entries()) {
      const gauge = i % 4 === 0 ? 0.0051 : 0.0031;
      w.skin(
        'alloy',
        (a) => (Math.abs(a) > 0.79 ? slate : i % 4 === 0 ? porcelain : trim),
        [-1, -0.77, 0.77, 1],
        [0.574, 0.608, 0.663, 0.788, 0.848, 0.883],
        (a, v) =>
          skin(sign * (u + a * gauge), v, Math.abs(a) === 1 || v < 0.606 || v > 0.858 ? 8 : 32),
        undefined,
        sign > 0,
      );
    }
  }
}
