import * as T from 'three/webgpu';
import type { Point, Shell, Stock } from './shell-parts';
import { patch } from './furniture-parts';
import { chessboard } from './orbit-terrace-chess';
import { cardLamp, cardTable, readerTable } from './orbit-terrace-light';
import { pantry } from './orbit-terrace-pantry';
import { readingWall } from './orbit-terrace-library';
import {
  ash,
  brass,
  coal,
  deck,
  fumed,
  glow,
  honey,
  jade,
  leather,
  pane,
  pearl,
  rim,
  walnut,
  type Opening,
} from './orbit-terrace-profile';

const hide: Stock = ['metal', 0x37685d, 0.403, 0.028];
const enamel: Stock = ['metal', 0x356859, 0.279, 0.198];

function chair(b: Shell, x: number, z: number, bearing: number, reading = false) {
  const at = (y: number): Point => [x, deck + y, z];
  const dye = reading ? leather : hide;
  b.rod(coal, at(0), at(0.032), 0.323, 30);
  b.rod(brass, at(0.031), at(0.053), 0.309, 30);
  b.rod(jade, at(0.047), at(0.275), 0.105, 20);
  b.rod(walnut, at(0.259), at(0.333), 0.444, 36);
  b.rod(coal, at(0.331), at(0.345), 0.428, 36);
  const roll = (cloth: Stock, profile: [number, number][]) => {
    const geometry = new T.LatheGeometry(
      profile.map(([r, h]) => new T.Vector2(r, h)),
      48,
    );
    b.append(
      cloth,
      geometry.translate(x, deck, z),
      2.58,
      0.55,
      (_, v) => 0.68 + 0.32 * Math.sin(v * 2.4),
    );
  };
  roll(dye, [
    [0.398, 0.339],
    [0.414, 0.348],
    [0.42, 0.367],
    [0.418, 0.394],
    [0.409, 0.417],
    [0.393, 0.428],
    [0.369, 0.435],
    [0.305, 0.444],
    [0.19, 0.448],
    [0.065, 0.446],
    [0, 0.445],
  ]);
  roll(dye, [
    [0.406, 0.411],
    [0.414, 0.415],
    [0.414, 0.418],
    [0.409, 0.421],
    [0.403, 0.419],
  ]);
  const sweep = Math.PI * 0.612;
  const edge = (t: number, level: number): [number, number, number] => {
    const crown = Math.pow(Math.max(0, Math.cos(t)), 1.89);
    const top = 0.648 + crown * (reading ? 0.641 : 0.319);
    const r = [0.435, 0.442, 0.485, 0.494, 0.487, 0.482, 0.476, 0.45, 0.418, 0.4, 0.388, 0.399][
      level
    ]!;
    const y = [
      0.272,
      0.345,
      0.466,
      top - 0.046,
      top - 0.026,
      top - 0.019,
      top - 0.008,
      top,
      top - 0.012,
      top - 0.043,
      0.46,
      0.394,
    ][level]!;
    const px = Math.sin(t) * r,
      pz = Math.cos(t) * r + 0.117 * (y - 0.27);
    return [
      x + Math.cos(bearing) * px + Math.sin(bearing) * pz,
      deck + y,
      z + Math.cos(bearing) * pz - Math.sin(bearing) * px,
    ];
  };
  const surface = (material: Stock, lo: number, hi: number, tint: (v: number) => number) => {
    const g = patch(44, hi - lo, (u, v) =>
      edge((2 * u - 1) * sweep, Math.round(lo + (hi - lo) * v)),
    );
    b.append(material, g, 1.79, 0.81, (_, v) => tint(v));
  };
  surface(fumed, 0, 2, (v) => 0.65 + 0.35 * v);
  surface(enamel, 2, 4, () => 1);
  surface(brass, 4, 5, () => 1);
  surface(dye, 5, 11, (v) => 1 - 0.49 * v ** 4);
  for (const sign of [-1, 1]) {
    const g = patch(1, 5, (u, v) => {
      const k = Math.round(v * 5);
      return edge(sign * sweep, u === (sign > 0 ? 0 : 1) ? k : 11 - k);
    });
    b.append(dye, g, 0.093, 0.31);
  }
}

function table(b: Shell, x: number, z: number, y: number, r: number) {
  const h = (v: number): Point => [x, v, z];
  b.rod(coal, h(deck), h(deck + 0.027), r * 0.62, 32);
  b.rod(brass, h(deck + 0.026), h(deck + 0.042), r * 0.595, 32);
  b.rod(jade, h(deck + 0.037), h(y - 0.064), r * 0.16, 24);
  b.rod(coal, h(y - 0.085), h(y - 0.057), r * 0.64, 32);
  b.rod(walnut, h(y - 0.06), h(y - 0.022), r, 40);
  b.rod(brass, h(y - 0.024), h(y - 0.012), r + 0.001, 40);
  b.rod(honey, h(y - 0.014), h(y), r, 40);
}

function readingSeat(b: Shell) {
  chair(b, -9.42, -5.84, 0, true);
  table(b, -8.45, -6.02, readerTable, 0.415);
  const foot: Point = [-9.934, deck, -5.407],
    joint: Point = [foot[0], 2.614, foot[2]];
  b.rod(coal, foot, [foot[0], deck + 0.046, foot[2]], 0.194, 24);
  b.rod(brass, [foot[0], deck + 0.045, foot[2]], joint, 0.019, 14);
  b.rod(jade, [foot[0], 2.556, foot[2]], [foot[0], 2.658, foot[2]], 0.039, 14);
  b.rod(brass, [-9.983, 2.614, -5.407], [-9.884, 2.614, -5.407], 0.024, 16);
  b.rod(coal, [-9.782, 2.731, -5.92], [-9.766, 2.705, -5.928], 0.049, 16);
  b.rod(brass, joint, [-9.776, 2.725, -5.92], 0.014, 12);
  b.rod(jade, [-9.776, 2.741, -5.92], [-9.727, 2.598, -5.987], 0.104, 24);
  b.rod(brass, [-9.729, 2.603, -5.985], [-9.725, 2.587, -5.993], 0.107, 24);
  b.rod(glow, [-9.725, 2.591, -5.991], [-9.723, 2.584, -5.995], 0.091, 24);
}

function pendant(b: Shell) {
  const [x, y, z] = cardLamp;
  const drop = (h: number): Point => [x, h, z];
  const rake = Math.atan((5.896 - 5.145) / (-7.517 + 10.483));
  const roof = 5.145 + Math.tan(rake) * (x + 10.483);
  b.block(coal, drop(roof - 0.012), [0.202, 0.038, 0.194], 0.017, 1, rake);
  b.rod(brass, drop(roof - 0.069), drop(roof - 0.021), 0.044, 24);
  b.rod(coal, drop(y + 0.221), drop(roof - 0.055), 0.009, 12);
  b.rod(brass, drop(y + 0.211), drop(y + 0.295), 0.032);
  b.rod(coal, drop(y + 0.208), drop(y + 0.252), 0.063);
  const profile = [
    [0.313, 0.008],
    [0.318, 0.018],
    [0.317, 0.026],
    [0.305, 0.044],
    [0.195, 0.132],
    [0.124, 0.196],
    [0.105, 0.212],
    [0.047, 0.222],
    [0, 0.222],
  ] as const;
  const canopy = new T.LatheGeometry(
    profile.map(([r, h]) => new T.Vector2(r, h)),
    48,
  );
  b.append(jade, canopy.translate(x, y, z), 1.88, 0.385);
  b.rod(brass, drop(y + 0.002), drop(y + 0.014), 0.318, 48);
  b.rod(['light', 0xffe0b3, 0, 0, 2.75], drop(y), drop(y + 0.004), 0.299, 48);
}

function chess(b: Shell) {
  const [x, , z] = cardLamp;
  pendant(b);
  table(b, x, z, cardTable, 0.799);
  for (let i = 0; i < 4; i++) {
    const t = (i * Math.PI) / 2;
    chair(b, x + 1.27 * Math.sin(t), z + 1.27 * Math.cos(t), t);
  }
  b.translated([x, cardTable, z], () => chessboard(b));
}

function pressureDoor(b: Shell) {
  const z = 1.68;
  const ring = (x: number, inset: number): Opening => [
    x,
    deck + 1.357,
    z,
    2.39 - 2 * inset,
    2.711 - 2 * inset,
    0.38 - inset,
  ];
  rim(b, coal, ring(-12.992, 0), ring(-12.94, 0.052));
  rim(b, pearl, ring(-12.94, 0.052), ring(-12.813, 0.183));
  rim(b, jade, ring(-12.813, 0.183), ring(-12.819, 0.228));
  rim(b, brass, ring(-12.819, 0.228), ring(-12.828, 0.246));
  rim(b, coal, ring(-12.828, 0.246), ring(-12.892, 0.264));
  pane(b, ash, ring(-12.897, 0.262));
  for (const side of [-1, 1]) {
    const c = z + 0.461 * side;
    pane(b, pearl, [-12.89, deck + 1.36, c, 0.898, 2.098, 0.134]);
    pane(b, jade, [-12.883, deck + 1.861, c, 0.585, 0.597, 0.16]);
    b.block(coal, [-12.859, deck + 1.242, z + 0.138 * side], [0.061, 0.511, 0.132], 0.019);
    for (const h of [1.067, 1.416])
      b.rod(
        coal,
        [-12.864, deck + h, z + 0.138 * side],
        [-12.756, deck + h, z + 0.138 * side],
        0.023,
        12,
      );
    b.rod(
      brass,
      [-12.76, deck + 1.059, z + 0.138 * side],
      [-12.76, deck + 1.426, z + 0.138 * side],
      0.022,
      14,
    );
  }
  b.block(coal, [-12.814, deck + 2.601, z], [0.135, 0.162, 1.347], 0.031);
  b.block(glow, [-12.739, deck + 2.576, z], [0.018, 0.021, 0.698], 0.004);
}

export function restCabin(b: Shell) {
  b.block(coal, [-13.169, 7.25, 0], [0.082, 14.5, 20]);
  for (const [a, c] of [
    [-10, -7.75],
    [-7.75, -4.353],
    [-4.353, -1.056],
    [-1.056, 3.458],
    [3.458, 6.733],
    [6.733, 10],
  ] as const) {
    const mid = (a + c) / 2;
    b.block(a < -2 ? walnut : ash, [-13.06, 2.544, mid], [0.16, 5.073, c - a - 0.017], 0.018);
    b.block(jade, [-12.967, deck + 0.167, mid], [0.076, 0.33, c - a - 0.02], 0.009);
  }
  readingSeat(b);
  readingWall(b);
  pressureDoor(b);
  pantry(b);
  chess(b);
}
