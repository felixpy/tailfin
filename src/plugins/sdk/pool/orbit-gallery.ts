import { glass, type Point, type Shell, type Stock } from './shell-parts';
import { orbitMedallion } from './orbit-medallion';
import { club, lounge, passage } from './orbit-gallery-cabin';
import {
  amber,
  gold,
  gun,
  panel,
  pearl,
  shadow,
  shell,
  surround,
  viewport,
  weave,
} from './orbit-gallery-profile';

const deck = 3.68;
const wall: Stock = ['metal', 0xc3c4bb, 0.5, 0.064];
const floor: Stock = ['stone', 0x5d6664, 0.58, 0.02];
const recess: Stock = ['metal', 0x6f726e, 0.48, 0.18];
type Profile = readonly (readonly [number, number])[];

function skin(b: Shell, paint: Stock, profile: Profile, z0: number, z1: number, gain = 1) {
  let run = 0;
  for (let i = 1; i < profile.length; i++) {
    const [x, y] = profile[i - 1]!,
      [u, v] = profile[i]!;
    b.face(
      paint,
      [
        [x, y, z0],
        [x, y, z1],
        [u, v, z1],
        [u, v, z0],
      ],
      gain,
      z0,
      run,
    );
    run += Math.hypot(u - x, v - y);
  }
}

function returnGrille(b: Shell, z: number) {
  b.block(gun, [5.164, 0.447, z], [0.024, 0.321, 0.528], 0.01);
  b.block(shadow, [5.15, 0.447, z], [0.011, 0.276, 0.486], 0.005);
  for (let i = -3; i <= 3; i++) {
    b.block(shell, [5.141, 0.447 + 0.036 * i, z], [0.018, 0.012, 0.472], 0.005, 0.783, -0.54);
  }
  for (const s of [-1, 1]) {
    b.rod(gold, [5.153, 0.447, z + s * 0.252], [5.149, 0.447, z + s * 0.252], 0.006, 8);
  }
}

function grabBar(b: Shell, z: number, side: number) {
  const at = (x: number, depth: number): Point => [x, 0.927, z + side * depth];
  for (const x of [5.561, 6.774]) {
    b.rod(shadow, at(x, -0.002), at(x, 0.012), 0.047, 24);
    b.rod(gold, at(x, 0.011), at(x, 0.018), 0.04, 24);
    b.rod(gun, at(x, 0.015), at(x, 0.085), 0.019, 20);
    b.rod(gold, at(x - 0.018, 0.083), at(x + 0.018, 0.083), 0.024, 20);
  }
  b.rod(['wood', 0x80553c, 0.394, 0], at(5.577, 0.083), at(6.758, 0.083), 0.021, 24);
  b.block(gun, [6.18, 0.074, z + side * 0.012], [1.635, 0.148, 0.031], 0.007);
  b.block(gold, [6.183, 0.147, z + side * 0.018], [1.596, 0.012, 0.023], 0.005);
}

function shellBays(b: Shell) {
  for (const [left, right] of [
    [-10, -9.01],
    [-3.97, -3.07],
    [3.07, 3.97],
    [9.01, 10],
  ] as const) {
    const z = (left + right) / 2,
      w = right - left;
    b.block(shadow, [6.244, 1.61, z], [1.748, 3.22, w - 0.042], 0.018);
    b.block(shell, [6.231, 1.653, z], [1.732, 3.086, w], 0.053);
    b.block(gun, [5.282, 1.634, z], [0.217, 3.085, w - 0.052], 0.038);
    b.block(pearl, [5.245, 1.686, z], [0.162, 3.007, w - 0.079], 0.063);
    b.block(gold, [5.244, 0.165, z], [0.16, 0.02, w - 0.096], 0.006);
    b.block(gun, [5.389, 0.061, z], [0.279, 0.122, w - 0.128], 0.011);
    returnGrille(b, z);
    if (left > -10) grabBar(b, left, -1);
    if (right < 10) grabBar(b, right, 1);
  }
  for (const [a, c] of [
    [-9.01, -3.97],
    [-3.07, 3.07],
    [3.97, 9.01],
  ] as const) {
    const z = (a + c) / 2,
      w = c - a;
    for (let i = 0; i < 3; i++) {
      b.block(
        z < 0 ? wall : shell,
        [7.073, 1.604, a + (w * (i + 0.5)) / 3],
        [0.093, 3.17, w / 3 - 0.009],
        0.011,
        0.969 + 0.017 * i,
      );
    }
    b.block(gun, [7.017, 0.074, z], [0.075, 0.148, w], 0.008);
    b.block(shadow, [6.925, 3.174, z], [0.257, 0.043, w - 0.085], 0.005);
    b.block(amber, [6.933, 3.158, z], [0.047, 0.017, w - 0.181], 0.003);
    b.block(pearl, [6.749, 3.141, z], [0.135, 0.097, w - 0.072], 0.025);
  }
  viewport(b, 6.983, 1.849, -6.189, 3.325, 1.084, 0.272);
  club(b);
  passage(b, 6.53, 0);
}

const lip: Profile = [
  [7.119, 3.18],
  [5.502, 3.18],
  [5.376, 3.187],
  [5.277, 3.213],
  [5.203, 3.261],
  [5.171, 3.311],
  [5.159, 3.38],
  [5.159, 3.51],
  [5.17, 3.557],
  [5.195, 3.585],
  [5.233, 3.598],
  [5.373, 3.598],
];

function balcony(b: Shell) {
  b.block(shadow, [6.239, 3.442, 0], [1.8, 0.466, 19.99]);
  b.block(floor, [6.212, 3.656, 0], [1.842, 0.048, 19.98], 0.006);
  const cuts = [-10, -6.55, -3.52, 0, 3.52, 6.55, 10];
  for (let i = 1; i < cuts.length; i++) {
    const start = cuts[i - 1]!,
      end = cuts[i]!;
    skin(b, pearl, lip, start === -10 ? start : start + 0.004, end - 0.004, 1 - (i % 2) * 0.013);
    skin(b, gun, lip, end - 0.004, Math.min(end + 0.004, 10));
  }
  b.block(gun, [5.279, 3.622, 0], [0.164, 0.068, 19.98], 0.012);
  b.block(gold, [5.206, 3.643, 0], [0.028, 0.017, 19.97], 0.005);
  b.block(shell, [5.28, 3.689, 0], [0.174, 0.11, 19.97], 0.021);
  b.block(shadow, [5.252, 3.747, 0], [0.065, 0.022, 18.402], 0.004);
  const bottom = 3.753,
    top = 4.758,
    x = 5.252,
    turn = 0.263;
  const end = 8.917;
  const pane = (a: number, c: number, d: number, f: number) => {
    b.face(glass, [
      [a, bottom, c],
      [d, bottom, f],
      [d, top, f],
      [a, top, c],
    ]);
  };
  for (let i = 0; i < 9; i++) {
    const start = -end + (i * end * 2) / 9;
    const stop = start + (end * 2) / 9;
    pane(x, start + 0.004, x, stop - 0.004);
    if (i > 0) b.block(gun, [x, 4.255, start], [0.025, 1.01, 0.013]);
  }
  b.rod(gold, [x, top, -end], [x, top, end], 0.032, 16);
  b.block(gun, [x, top - 0.032, 0], [0.035, 0.024, 2 * end]);
  for (const sign of [-1, 1]) {
    const at = (t: number): Point => [
      x + turn * (1 - Math.cos(t)),
      top,
      sign * (end + turn * Math.sin(t)),
    ];
    for (let i = 0; i < 8; i++) {
      const start = at((i * Math.PI) / 16),
        stop = at(((i + 1) * Math.PI) / 16);
      b.rod(gold, start, stop, 0.032, 12);
      pane(start[0], start[2], stop[0], stop[2]);
    }
    b.block(pearl, [6.307, 5.275, sign * 9.566], [1.63, 3.24, 0.868], 0.082);
    b.block(gun, [5.448, 5.239, sign * 9.57], [0.146, 3.29, 0.775], 0.063);
  }
  passage(b, -7.513, deck, true);
  passage(b, 7.313, deck);
  for (const [z, count, w] of [
    [-3.38, 4, 3.9],
    [2.264, 6, 5.162],
  ] as const) {
    b.block(shell, [7.069, 5.273, z], [0.114, 3.231, w + 0.347], 0.041);
    viewport(b, 6.969, 5.877, z, w, 0.911, 0.246);
    lounge(b, z, deck, count);
  }
}

const crown: Profile = [
  [7.101, 6.795],
  [6.38, 6.795],
  [6.07, 6.777],
  [5.739, 6.723],
  [5.455, 6.666],
  [5.309, 6.661],
  [5.242, 6.691],
  [5.2, 6.762],
  [5.188, 6.878],
  [5.188, 7.311],
  [5.197, 7.399],
  [5.224, 7.474],
  [5.282, 7.553],
  [5.386, 7.624],
  [5.541, 7.694],
];
const upper: Profile = [
  [5.51, 7.758],
  [5.403, 8.211],
  [5.37, 8.951],
  [5.37, 11.438],
  [5.388, 11.976],
  [5.488, 12.566],
];
const shoulder: Profile = [
  [5.503, 12.63],
  [5.367, 12.738],
  [5.278, 12.854],
  [5.222, 12.971],
  [5.194, 13.107],
  [5.194, 14.5],
];

function airReturn(b: Shell, z: number, w: number) {
  const x = 5.363,
    y = 10.11,
    h = 2.136;
  const cut = (dx: number, inset: number) =>
    [x + dx, y, z, w - 2 * inset, h - 2 * inset, 0.46 - inset] as const;
  surround(b, shell, cut(0.01, 0), cut(0, 0));
  surround(b, shell, cut(0, 0), cut(-0.068, 0.115));
  surround(b, shadow, cut(-0.068, 0.115), cut(-0.011, 0.171));
  panel(b, weave, cut(-0.014, 0.17));
  const satin: Stock = ['metal', 0x818b86, 0.325, 0.471];
  surround(b, gold, cut(-0.069, 0.112), cut(-0.072, 0.149));
  for (let i = -6; i <= 6; i++) {
    const inset = Math.max(0, Math.abs(i) * 0.128 - 0.59);
    const half = w * 0.5 - 0.191 - 0.29 + Math.sqrt(0.29 ** 2 - inset ** 2);
    b.block(satin, [5.309, y + i * 0.128, z], [0.086, 0.031, 2 * half], 0.006, 1, 0.352);
    b.block(gun, [5.267, y + i * 0.128 - 0.014, z], [0.018, 0.025, 2 * half], 0.003);
  }
  for (const side of [-1, 1]) {
    b.block(gun, [5.26, y, z + side * w * 0.18], [0.044, 1.767, 0.057], 0.009);
    for (const top of [-1, 1]) {
      b.rod(
        gold,
        [5.229, y + top * 0.818, z + side * w * 0.18],
        [5.241, y + top * 0.818, z + side * w * 0.18],
        0.017,
        8,
      );
    }
    b.block(amber, [5.327, y + side * 0.827, z], [0.036, 0.032, w - 0.956]);
  }
}

function valance(b: Shell, z: number, w: number) {
  b.block(gun, [5.191, 12.501, z], [0.567, 0.253, w], 0.045);
  b.block(gold, [4.906, 12.466, z], [0.018, 0.026, w - 0.126], 0.007);
  b.block(shadow, [5.175, 12.375, z], [0.391, 0.027, w - 0.16], 0.009);
  const lens: Stock = ['light', 0xffddae, 0, 0, 4.18];
  for (let i = 0; i < 4; i++) {
    const span = (w - 0.294) * 0.25;
    const start = z + (i - 2) * span + 0.014;
    const end = start + span - 0.028;
    b.face(lens, [
      [5.041, 12.359, start],
      [5.33, 12.359, start],
      [5.33, 12.359, end],
      [5.041, 12.359, end],
    ]);
  }
}

function overhead(b: Shell) {
  b.block(gun, [6.356, 10.706, 0], [1.553, 7.572, 20]);
  b.block(shadow, [5.552, 10.183, 0], [0.067, 5.469, 20]);
  const cuts = [-10, -7.321, -3.52, -1.206, 1.206, 3.52, 7.321, 10];
  for (let i = 1; i < cuts.length; i++) {
    const a = cuts[i - 1]!,
      c = cuts[i]!;
    const lo = a === -10 ? a : a + 0.007,
      hi = c === 10 ? c : c - 0.007;
    for (const [paint, part] of [
      [pearl, crown],
      [wall, upper],
      [pearl, shoulder],
    ] as const) {
      skin(b, paint, part, lo, hi);
      if (c < 10) skin(b, gun, part, hi, c + 0.007);
    }
  }
  airReturn(b, -6.503, 5.265);
  airReturn(b, 6.503, 5.265);
  for (const z of [-6.503, 0, 6.503]) valance(b, z, z ? 5.094 : 5.965);
  orbitMedallion(b);
  for (const side of [-1, 1]) {
    b.block(gun, [5.231, 7.32, side * 4.927], [0.101, 0.191, 9.782], 0.013);
    b.block(gold, [5.17, 7.339, side * 4.927], [0.027, 0.055, 9.721], 0.009);
    b.block(amber, [5.177, 7.277, side * 4.927], [0.019, 0.027, 9.64]);
    b.block(gun, [5.664, 6.704, side * 4.727], [0.367, 0.132, 8.796], 0.013);
    b.block(amber, [5.667, 6.63, side * 4.727], [0.188, 0.017, 8.661]);
  }
}

export function orbitGallery(b: Shell): void {
  b.block(recess, [7.148, 7.25, 0], [0.104, 14.5, 20]);
  shellBays(b);
  balcony(b);
  overhead(b);
}
