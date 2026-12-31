import { taskLight } from './orbit-terrace-service';
import { counterService, stool } from './orbit-salon-service';
import { barShelf } from './irradiance-sources';
import { barLamps, boothLamp } from './orbit-terrace-light';
import { glass, type Point, type Shell, type Stock } from './shell-parts';
import {
  ash,
  brass,
  coal,
  deck,
  fumed,
  glow,
  honey,
  jade,
  lightCup,
  linen,
  pane,
  pearl,
  rim,
  walnut,
  type Opening,
} from './orbit-terrace-profile';

const start = -7.837,
  end = 9.94;
const rear = -13.135;
const face = -7.294;
const bottom = 6.93,
  top = 10.742;
const stations = [-2.63, 3.105] as const;
type Strip = readonly (readonly [x: number, y: number])[];

const lip: Strip = [
  [rear, 4.906],
  [-11.58, 4.98],
  [-10.483, 5.145],
  [-7.517, 5.896],
  [-6.846, 6.09],
  [-6.553, 6.171],
  [-6.412, 6.239],
  [-6.343, 6.338],
  [-6.327, 6.424],
  [-6.327, 6.619],
  [-6.35, 6.693],
  [-6.398, 6.749],
  [-6.523, 6.802],
  [-7.053, 6.819],
  [-7.226, 6.853],
  [face, bottom],
];
const cap: Strip = [
  [face, top],
  [-7.199, 10.859],
  [-7.126, 10.976],
  [-7.107, 11.087],
  [-7.107, 11.256],
  [-7.147, 11.356],
  [-7.249, 11.478],
  [-7.547, 11.687],
  [-8.516, 12.155],
  [-9.77, 12.729],
  [-10.532, 13.15],
  [-10.96, 13.561],
  [-11.292, 14.5],
];

function moulding(b: Shell, profile: Strip) {
  const cuts = [start, stations[0], 0.522, stations[1], 7.82, end];
  for (let i = 1; i < profile.length; i++) {
    const [x, y] = profile[i - 1]!,
      [u, v] = profile[i]!;
    const paint =
      v < 5.9
        ? walnut
        : v < 6.162 || (v >= 11.68 && v <= 12.73)
          ? jade
          : (v >= 6.4 && v <= 6.62) || v === 11.256
            ? ash
            : pearl;
    for (let j = 1; j < cuts.length; j++) {
      const a = cuts[j - 1]!,
        c = cuts[j]!,
        k = j === cuts.length - 1 ? c : c - 0.012;
      const section = (mat: Stock, lo: number, hi: number) =>
        b.face(
          mat,
          [
            [x, y, lo],
            [u, v, lo],
            [u, v, hi],
            [x, y, hi],
          ],
          1,
          x,
          lo,
        );
      section(paint, a, k);
      if (k < c) section(coal, k, c);
    }
  }
}

function ends(b: Shell) {
  const profile = [...lip, ...cap];
  for (let i = 1; i < profile.length; i++) {
    const [x, y] = profile[i - 1]!,
      [u, v] = profile[i]!;
    const paint = v <= 6.17 ? fumed : v <= 6.69 || v === 11.256 ? jade : ash;
    const cut = rear - 0.024;
    b.face(paint, [
      [cut, y, start],
      [cut, v, start],
      [u, v, start],
      [x, y, start],
    ]);
    b.face(paint, [
      [cut, y, end],
      [x, y, end],
      [u, v, end],
      [cut, v, end],
    ]);
  }
  b.block(pearl, [-10.247, 8.823, start - 0.033], [5.32, 3.302, 0.086], 0.042);
  b.block(jade, [-10.274, 8.786, start - 0.078], [4.749, 1.293, 0.043], 0.021);
  for (const y of [8.311, 9.261]) b.block(brass, [-10.266, y, start - 0.103], [4.16, 0.018, 0.019]);
}

function strut(b: Shell, z: number) {
  const dx = 1.327,
    h = 5.018,
    midX = -7.932 + dx * 0.5,
    midY = deck + h * 0.5;
  const angle = -Math.atan2(dx, h),
    length = Math.hypot(dx, h);
  const beam = (paint: Stock, offset: number, width: number, depth: number, radius: number) => {
    b.block(
      paint,
      [midX + Math.cos(angle) * offset, midY + Math.sin(angle) * offset, z],
      [width, length, depth],
      radius,
      1,
      angle,
    );
  };
  beam(pearl, 0, 0.377, 0.461, 0.092);
  beam(jade, 0.153, 0.108, 0.233, 0.04);
  beam(brass, 0.209, 0.013, 0.023, 0.004);
  b.block(coal, [-7.923, deck + 0.039, z], [0.552, 0.078, 0.605], 0.027);
  b.block(ash, [-7.912, deck + 0.139, z], [0.521, 0.139, 0.56], 0.046);
  b.block(jade, [-7.901, deck + 0.22, z], [0.469, 0.043, 0.516], 0.014);
  b.block(walnut, [-6.657, 6.077, z], [0.853, 0.173, 0.649], 0.054, 1, 0.243);
}

function shade(b: Shell, x: number, y: number, z: number, r: number) {
  b.rod(brass, [x, 10.755, z], [x, y + 0.107, z], 0.017, 10);
  b.rod(coal, [x, y + 0.253, z], [x, y + 0.119, z], 0.067, 16);
  const at = (i: number, k: number, h: number): Point => {
    const t = (i * Math.PI) / 12;
    return [x + k * Math.sin(t), h, z + k * Math.cos(t)];
  };
  for (let i = 0; i < 24; i++)
    b.face(jade, [
      at(i, r, y),
      at(i + 1, r, y),
      at(i + 1, r * 0.269, y + 0.208),
      at(i, r * 0.269, y + 0.208),
    ]);
  b.rod(brass, [x, y + 0.009, z], [x, y - 0.021, z], r, 24);
  b.rod(glow, [x, y - 0.02, z], [x, y - 0.024, z], r * 0.895, 24);
}

function relief(b: Shell, z: number) {
  b.block(walnut, [-10.711, 8.68, z], [0.287, 3.524, 4.011], 0.081);
  b.block(brass, [-10.539, 8.991, z], [0.087, 1.584, 3.294], 0.041);
  b.block(coal, [-10.491, 8.991, z], [0.018, 1.542, 3.253], 0.008);
  pane(b, ['light', 0xffbd86, 0, 0, 0.225], [-10.474, 8.991, z, 3.074, 1.365, 0.148]);
  b.rod(
    ['light', 0xffdeac, 0, 0, 0.628],
    [-10.471, 9.196, z + 0.673],
    [-10.453, 9.196, z + 0.673],
    0.284,
    40,
  );
  const silhouettes = [
    [8.71, 8.82, 9.18, 9.07, 9.23, 9.045, 8.946, 8.991, 8.899, 8.97, 9.17],
    [8.82, 8.741, 8.852, 8.821, 8.958, 8.841, 8.88, 8.741, 8.807, 8.96, 8.92],
    [8.58, 8.534, 8.617, 8.59, 8.642, 8.625, 8.621, 8.703, 8.612, 8.601, 8.714],
  ];
  for (const [i, row] of silhouettes.entries()) {
    const paint = [honey, jade, fumed][i]!,
      x = -10.443 + 0.036 * i;
    const at = (j: number, y: number): Point => [x, y, z + (j - 5) * 0.307];
    for (let j = 0; j < row.length - 1; j++)
      b.face(paint, [at(j, 8.292), at(j, row[j]!), at(j + 1, row[j + 1]!), at(j + 1, 8.292)]);
  }
  b.block(fumed, [-10.434, 8.278, z], [0.18, 0.086, 3.135], 0.01);
}

function cabin(b: Shell, z0: number, z1: number, bar: boolean) {
  const z = (z0 + z1) * 0.5,
    w = z1 - z0;
  const mid = (top + bottom) / 2;
  const cut = (dx: number, inset: number): Opening => [
    face + dx,
    mid,
    z,
    w - 2 * inset,
    top - bottom - 2 * inset,
    0.807 - inset,
  ];
  rim(b, pearl, [face, mid, z, w, top - bottom, 0.005], cut(0, 0.175));
  rim(b, ash, cut(0, 0.175), cut(-0.124, 0.286));
  rim(b, jade, cut(-0.124, 0.286), cut(-0.189, 0.328));
  rim(b, brass, cut(-0.189, 0.328), cut(-0.195, 0.358));
  rim(b, coal, cut(-0.195, 0.358), cut(-0.287, 0.396));
  pane(b, glass, cut(-0.268, 0.393));
  const back: Stock = ['metal', 0x49595a, 0.46, 0.194];
  b.block(fumed, [-10.231, 6.848, z], [5.828, 0.171, w]);
  b.block(back, [-10.227, 10.825, z], [5.811, 0.167, w]);
  b.block(walnut, [-12.922, mid, z], [0.436, 3.867, w]);
  for (const side of [-1, 1]) {
    const p = z + side * w * 0.5;
    b.block(coal, [-10.299, mid, p - side * 0.085], [5.654, 3.856, 0.166]);
    const post = bar ? z + side * w * 0.191 : z + 0.414;
    if (!bar && side < 0) continue;
    b.block(coal, [-7.557, mid, post], [0.115, 3.086, 0.086], 0.008);
    b.block(ash, [-7.504, mid, post], [0.041, 3.086, 0.054], 0.013);
  }
  if (bar) {
    b.block(jade, [-9.186, 7.457, z], [0.891, 1.063, w - 0.669], 0.045);
    b.block(honey, [-9.135, 8.005, z], [1.165, 0.092, w - 0.527], 0.032);
    b.block(brass, [-8.544, 8.004, z], [0.025, 0.04, w - 0.641], 0.009);
    for (const d of [-2.91, -1.53, 0.91, 2.78]) stool(b, z + d);
    counterService(b);
    for (const t of barLamps.slice(2)) shade(b, barLamps[0], barLamps[1] + 0.024, t, 0.335);
    b.block(ash, [-10.854, 8.306, z - 0.723], [0.681, 2.746, 2.503], 0.078);
    b.block(coal, [-10.489, 8.795, z - 0.723], [0.069, 1.374, 2.041], 0.029);
    b.block(walnut, [-10.329, 9.516, z - 0.718], [0.426, 0.044, 2.075], 0.008);
    for (const y of [barShelf.upper, barShelf.lower])
      taskLight(b, barShelf.x, y + 0.021, barShelf.z, barShelf.length);
    for (const y of [8.548, 9.032]) {
      b.block(honey, [-10.329, y, z - 0.718], [0.426, 0.056, 2.075], 0.013);
      for (let i = 0; i < 5; i++) {
        const t = barShelf.first + i * barShelf.pitch;
        const at = (h: number): Point => [barShelf.jarX, y + h, t];
        b.rod(i % 2 ? linen : jade, at(0.028), at(0.281), 0.095, 24);
        b.rod(i % 2 ? linen : jade, at(0.281), at(0.295), 0.089, 24);
        b.rod(brass, at(0.295), at(0.301), 0.092, 24);
        b.rod(walnut, at(0.301), at(0.316), 0.092, 24);
        b.rod(brass, at(0.316), at(0.329), 0.024, 14);
      }
    }
  } else {
    for (const side of [-1, 1]) {
      const c = z + side * 1.512;
      b.block(jade, [-8.898, 7.308, c], [1.339, 0.752, 1.357], 0.195);
      b.block(linen, [-9.11, 7.953, c], [0.527, 0.973, 1.251], 0.157, 1, 0.21);
      b.block(honey, [-8.193, 7.84, c], [0.513, 0.087, 1.385], 0.024);
      for (const sign of [-1, 1]) {
        const at = c + 0.488 * sign;
        b.rod(brass, [-8.395, 7.638, at], [-8.177, 7.806, at], 0.031, 12);
      }
    }
    shade(b, boothLamp[0], boothLamp[1] + 0.024, boothLamp[2], 0.463);
    relief(b, z);
  }
}

export function observationSalon(b: Shell) {
  moulding(b, lip);
  moulding(b, cap);
  ends(b);
  for (const z of stations) strut(b, z);
  for (const z of [-5.15, 5.8]) lightCup(b, -11.58, 4.98, z, 0.131);
  cabin(b, start, -0.572, false);
  cabin(b, -0.572, end, true);
}
