import type { Point } from './spec';
import type { Works } from './sky-gate-works';
import { toeStation, transomStation } from './sky-gate-viaduct-finish';
import { banks } from './sky-gate-viaduct-light';

type Place = (d: number, h: number, u: number) => Point;
const seal = 0x102124;
const gold = 0xe5cc9a;
const rim = 0xffe9bc;

function kickplate(w: Works, pos: Place, s: number, sign: number) {
  const edge = [
    [-0.055, 0.066, seal],
    [-0.099, 0.067, seal],
    [-0.107, 0.078, 0x98703d],
    [-0.108, 0.09, 0xd3a568],
    [-0.108, 0.252, 0xd0ab77],
    [-0.107, 0.266, 0xf9deaa],
    [-0.101, 0.274, 0xffe9c2],
    [-0.097, 0.276, 0xa78051],
    [-0.083, 0.279, 0x7b5d40],
  ] as const;
  w.skin(
    'alloyDoors',
    (_, i) => edge[i]![2],
    [s * 0.018, s * 1.463],
    edge.map((_, i) => i),
    (u, i) => pos(edge[i]![0], edge[i]![1], u),
    (u, i) => [u + toeStation, edge[i]![1]],
    sign * s < 0,
  );
}

export function portal(w: Works, pos: Place, sign: number) {
  const strip = (
    tint: number,
    d: number,
    h: number,
    u: number,
    thickness: number,
    height: number,
    width: number,
  ) => w.block('alloyDoors', tint, ...pos(d, h, u), thickness, height, width);
  for (const s of [-1, 1]) {
    for (const [a, b, low, high] of [
      [0.013, 1.47, 0.16, 3.16],
      [1.47, 4.25, 0.093, 3.16],
      [0, 4.25, 3.32, 7.76],
      [6.14, 8.82, 0.093, 7.76],
      [8.82, 11.55, 0.093, 7.76],
      [11.55, 14.28, 0.093, 7.76],
      [14.28, 17.01, 0.093, 7.76],
    ] as const)
      w.skin(
        'crystalDoors',
        0xffffff,
        [a * s, b * s],
        [low, high],
        (u, h) => pos(0, h, u),
        undefined,
        sign * s < 0,
      );
    strip(seal, 0, 1.659, 0.011 * s, 0.05, 2.981, 0.018);
    strip(0x6caaa1, -0.004, 1.697, 0.026 * s, 0.023, 2.897, 0.014);
    strip(gold, -0.034, 1.69, 0.014 * s, 0.019, 2.916, 0.017);
    strip(rim, -0.042, 1.69, 0.022 * s, 0.007, 2.916, 0.005);
    strip(0xd4b788, 0, 0.093, s * 2.878, 0.14, 0.112, 2.807);
    strip(0xb29257, 0, 0.093, s * 11.57, 0.14, 0.112, 11.05);
    strip(seal, 0, 0.086, s * 0.735, 0.121, 0.082, 1.464);
    strip(0x60472f, -0.06, 0.167, s * 0.74, 0.08, 0.22, 1.45);
    kickplate(w, pos, s, sign);
  }
  strip(seal, 0, 3.256, 0, 0.294, 0.268, 8.5);
  strip(0x98815b, -0.068, 3.126, 0, 0.241, 0.033, 8.49);
  const rolled = [
    [0.05, 3.14, 0x63492e],
    [-0.129, 3.14, 0x926d37],
    [-0.167, 3.161, 0xe1b464],
    [-0.179, 3.174, 0xfee4ba],
    [-0.179, 3.188, 0xa48559],
    [-0.179, 3.36, 0xc3ac89],
    [-0.175, 3.371, 0xffeabb],
    [-0.157, 3.39, 0xd4b37f],
    [0.1, 3.393, 0x443a31],
  ] as const;
  for (const [a, b] of [
    [-4.251, -1.47],
    [-1.47, 1.47],
    [1.47, 4.251],
  ] as const) {
    const u = (a + b) / 2;
    const width = b - a - 0.009;
    w.skin(
      'alloyDoors',
      (_, i) => rolled[i]![2],
      [a + 0.0045, b - 0.0045],
      rolled.map((_, i) => i),
      (x, i) => pos(rolled[i]![0], rolled[i]![1], x),
      (x, i) => [x + transomStation, rolled[i]![1]],
      sign < 0,
    );
    strip(0x36220e, -0.11, 3.097, u, 0.12, 0.028, width);
    w.block('hot', 0xffc777, ...pos(-0.139, 3.081, u), 0.036, 0.024, width - 0.031);
  }
}

export function liftBacking(w: Works, pos: Place) {
  w.block('alloy', seal, ...pos(5.432, 1.88, 0), 0.48, 3.78, 7.7);
  const panel = (c: number, u: number, wid: number, y = 1.925, height = 3.626) => {
    w.block('alloyDoors', c, ...pos(5.172, y, u), 0.071, height, wid);
  };
  panel(0x896849, 0, 0.583);
  for (const s of [-1, 1]) {
    panel(0x81664c, 3.507 * s, 0.661);
    panel(0x70553c, 1.733 * s, 2.853, 3.585, 0.303);
    panel(0xba9162, 3.832 * s, 0.018, 1.917, 3.615);
  }
  w.block('alloyDoors', 0x3b2b21, ...pos(5.115, 0.094, 0), 0.179, 0.139, 7.685);
  w.block('alloyDoors', gold, ...pos(5.142, 3.916, 0), 0.372, 0.121, 7.743);
  w.block('alloyDoors', 0x755643, ...pos(5.13, 3.82, 0), 0.28, 0.093, 7.684);
  w.block(
    'hot',
    0xffca76,
    ...pos(banks.strip[0], banks.strip[1], 0),
    0.115,
    0.056,
    banks.strip[2] * 2,
  );
}
