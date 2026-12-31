import type { Point } from './spec';
import { portal, liftBacking } from './sky-gate-viaduct-gate';
import { elevatorStation, pullStation } from './sky-gate-viaduct-finish';
import { banks } from './sky-gate-viaduct-light';
import { type Works, ivory, lerp, span, trim, turn } from './sky-gate-works';

const bronze = 0xbc995f;
const brass = 0xe5c889;
const limestone = 0xd4caba;
const seal = 0x142625;
const travertine = 0xe6d8c4;
type Finish = Parameters<Works['skin']>[0];
type Place = (d: number, h: number, u: number) => Point;
const honey = 0xd8af6c;
const burnished = 0xf4dbab;

function banquette(w: Works, pos: Place, side: number, sign: number) {
  const line = side * 10.94;
  const rail = (
    finish: Finish,
    tint: number,
    d: number,
    h: number,
    u: number,
    depth: number,
    height: number,
    width: number,
  ) => w.block(finish, tint, ...pos(d, h, line + u), depth, height, width);
  const seat = [
    [3.45, 0.41, 0x825432],
    [3.454, 0.493, 0xd69d63],
    [3.527, 0.527, 0xefd2a1],
    [3.89, 0.506, 0xdab17f],
    [3.998, 0.483, 0xb9885d],
    [4.058, 0.56, 0xc2915c],
    [4.119, 0.876, 0xe4b579],
    [4.154, 0.975, 0xedc490],
    [4.214, 0.99, 0xffdfac],
    [4.268, 0.947, 0xbc7e41],
    [4.272, 0.874, 0x805332],
    [4.175, 0.446, 0x744b31],
    [4.095, 0.355, 0x563925],
    [3.52, 0.35, 0x775031],
    [3.45, 0.41, 0x825432],
  ] as const;
  const profile = seat.map((_, i) => i);
  for (const bank of [-1, 1]) {
    const center = 2.05 * bank;
    rail('teak', 0xd7a473, 3.853, 0.328, center, 0.685, 0.092, 3.17);
    rail('alloy', bronze, 3.826, 0.268, center, 0.47, 0.059, 3.12);
    for (const k of [-1, 1]) {
      const u = center + 1.22 * k;
      rail('alloy', seal, 3.843, 0.087, u, 0.58, 0.088, 0.173);
      rail('alloy', honey, 3.843, 0.171, u, 0.411, 0.162, 0.112);
    }
    for (const k of [-1, 0, 1]) {
      const u = center + 1.588 * k;
      w.beam(
        'alloy',
        bronze,
        pos(3.676, 0.34, line + u),
        pos(3.788, 0.692, line + u),
        0.042,
        0.062,
      );
      w.beam(
        'alloy',
        bronze,
        pos(4.084, 0.325, line + u),
        pos(4.02, 0.692, line + u),
        0.042,
        0.062,
      );
      rail('teak', 0xfac175, 3.865, 0.704, u, 0.51, 0.066, 0.087);
    }
    for (const i of [-1.5, -0.5, 0.5, 1.5]) {
      const u = line + center + i * 0.79;
      w.skin(
        'ceramic',
        (v, j) => (Math.abs(v) === 1 ? 0x694832 : seat[j]![2]),
        [-1, -0.974, -0.86, 0.86, 0.974, 1],
        profile,
        (v, j) => {
          const [d, h] = seat[j]!;
          const scale = Math.abs(v) === 1 ? 0 : Math.abs(v) > 0.91 ? 0.948 : 1;
          return pos(lerp(4.053, d, scale), lerp(0.448, h, scale), u + v * 0.365);
        },
        (v, j) => [v * 0.365, j * 0.14],
        sign < 0,
      );
    }
  }
  rail('alloy', seal, 3.86, 0.1, 0, 0.72, 0.115, 0.658);
  rail('teak', 0xefba73, 3.86, 0.36, 0, 0.602, 0.452, 0.623);
  rail('alloy', honey, 3.86, 0.594, 0, 0.805, 0.059, 0.769);
  rail('ceramic', travertine, 3.86, 0.651, 0, 0.795, 0.075, 0.757);
}

function pulls(w: Works, pos: Place, u: number, sign: number) {
  type Section = readonly [length: number, radius: number, tint: number];
  const lathe = (profile: Section[], at: Place, polish = false) => {
    const levels = profile.map((_, i) => i);
    const arc = w.course(levels, (i) => at(profile[i]![0], profile[i]![1], 0));
    w.skin(
      'alloyDoors',
      (_, i) => profile[i]![2],
      span(0, turn, polish ? 20 : 12),
      levels,
      (theta, i) => {
        const [v, r] = profile[i]!;
        return at(v, r * Math.sin(theta), r * Math.cos(theta));
      },
      (theta, i) => [pullStation + theta * (polish ? 0.03 : 0.049), 1.1 + arc(i)],
      sign < 0,
    );
  };
  lathe(
    [
      [0.662, 0, honey],
      [0.662, 0.024, honey],
      [0.668, 0.031, burnished],
      [0.848, 0.031, brass],
      [0.854, 0.029, burnished],
      [0.862, 0.029, seal],
      [0.865, 0.03, brass],
      [1.835, 0.03, brass],
      [1.838, 0.029, seal],
      [1.846, 0.029, burnished],
      [1.852, 0.031, brass],
      [2.032, 0.031, brass],
      [2.038, 0.024, burnished],
      [2.038, 0, honey],
    ],
    (h, d, v) => pos(-0.155 + d, h, u + v),
    true,
  );
  for (const h of [0.79, 1.91])
    lathe(
      [
        [-0.155, 0, honey],
        [-0.155, 0.021, honey],
        [-0.124, 0.021, burnished],
        [-0.115, 0.024, honey],
        [-0.103, 0.024, bronze],
        [-0.099, 0.019, brass],
        [-0.056, 0.019, brass],
        [-0.046, 0.03, burnished],
        [-0.031, 0.054, honey],
        [-0.024, 0.058, burnished],
        [-0.012, 0.058, bronze],
        [-0.01, 0.062, seal],
        [0.01, 0.062, seal],
        [0.012, 0.057, honey],
        [0.019, 0.057, brass],
        [0.026, 0.045, burnished],
        [0.026, 0, honey],
      ],
      (d, v, offset) => pos(d, h + offset, u + v),
    );
}

function casement(w: Works, pos: Place, sign: number) {
  return (d: number, u: number, bottom: number, top: number, depth: number, width: number) => {
    const section = [
      [0.54, -0.46, bronze],
      [0.46, -0.53, brass],
      [-0.21, -0.53, seal],
      [-0.3, -0.525, seal],
      [-0.3, -0.432, bronze],
      [-0.47, -0.429, honey],
      [-0.55, -0.317, burnished],
      [-0.55, -0.263, honey],
      [-0.55, 0.263, honey],
      [-0.55, 0.317, burnished],
      [-0.47, 0.429, honey],
      [-0.3, 0.432, bronze],
      [-0.3, 0.525, seal],
      [-0.21, 0.53, seal],
      [0.46, 0.53, brass],
      [0.54, 0.46, bronze],
      [0.54, -0.46, bronze],
    ] as const;
    w.skin(
      'alloyDoors',
      (i) => section[i]![2],
      section.map((_, i) => i),
      [bottom, top],
      (i, h) => {
        const [x, v] = section[i]!;
        return pos(d + depth * x, h, u + width * v);
      },
      (i, h) => [pullStation + i * width * 0.16, h],
      sign < 0,
    );
  };
}

function liftDoors(w: Works, pos: Place, center: number, sign: number) {
  const stile = casement(w, pos, sign);
  const leaves = [
    [0.01, 5.121, seal],
    [0.01, 5.034, 0x755f45],
    [0.024, 5.001, 0xc4ad85],
    [0.06, 5.001, 0x9b8f75],
    [0.49, 5.001, 0xd6cdba],
    [0.911, 5.001, 0xe1d5bf],
    [1.187, 5.001, 0xb3ab9e],
    [1.23, 5.001, 0xc6bdab],
    [1.313, 5.001, 0x89795e],
  ] as const;
  for (const side of [-1, 1]) {
    const edge = center + 1.344 * side;
    w.skin(
      'alloyDoors',
      (i) => leaves[i]![2],
      leaves.map((_, i) => i),
      [0.069, 3.23],
      (i, h) => {
        const [u, d] = leaves[i]!;
        return pos(d, h, center + side * u);
      },
      (i, h) => [elevatorStation + leaves[i]![0], h],
      side * sign < 0,
    );
    stile(4.998, edge, 0.053, 3.259, 0.339, 0.176);
    w.block('alloyDoors', bronze, ...pos(4.988, 0.174, edge), 0.364, 0.262, 0.205);
    w.block('alloyDoors', burnished, ...pos(4.988, 0.311, edge), 0.364, 0.014, 0.203);
    const cone = center + banks.pocket[2] * side;
    w.block('alloy', seal, ...pos(4.912, 3.219, cone), 0.151, 0.012, 0.327);
    w.block('hot', 0xffdf9e, ...pos(banks.pocket[0], banks.pocket[1], cone), 0.104, 0.01, 0.237);
  }
  w.block('alloy', seal, ...pos(4.92, 0.062, center), 0.57, 0.057, 2.734);
  w.block('alloyDoors', brass, ...pos(4.806, 0.092, center), 0.19, 0.025, 2.627);
  w.block('alloyDoors', 0xa68867, ...pos(4.995, 3.32, center), 0.339, 0.204, 2.88);
  w.block('alloyDoors', burnished, ...pos(4.815, 3.255, center), 0.035, 0.037, 2.863);
  w.block('alloy', seal, ...pos(5.117, 3.578, center), 0.131, 0.295, 0.69);
  for (const side of [-1, 1])
    w.beam(
      'light',
      0xffd293,
      pos(5.036, 3.647, center),
      pos(5.036, 3.543, center + 0.137 * side),
      0.031,
      0.031,
    );
}

function floor(w: Works, pos: Place, sign: number) {
  const across = [
    0, 0.69, 1.13, 1.69, 2.39, 3.09, 3.45, 3.94, 4.13, 4.72, 5.94, 6.61, 7.26, 14.58, 15.27, 16.42,
    17.48,
  ];
  const width = across
    .slice(1)
    .toReversed()
    .map((u) => -u)
    .concat(across);
  const distance = [-0.021, 0.22, 0.57, 2.72, 3.28, 3.59, 4.11, 4.444, 4.73, 4.88, 4.991, 5.59];
  w.skin(
    'pavingLobby',
    (d, u) => {
      const t = Math.abs(u);
      if (t > 17 || d > 4.94 || (d > 3.57 && t >= 7.26 && t <= 14.58)) return 0x624c38;
      if (d < 0.17 || d > 4.86) return 0x967661;
      if (t === 3.94 && d >= 3.28) return 0xffe2af;
      if (d >= 3.28 && (t === 1.13 || t === 2.39)) return 0xffedc4;
      if (d > 4.11) return 0xae9073;
      if (d < 0.57 && t < 4.13) return 0xf9dbae;
      return d > 3.26 ? 0xc6af94 : 0xeee4d4;
    },
    distance,
    width,
    (d, u) => pos(d, banks.stone, u),
    undefined,
    sign > 0,
  );
  w.block('alloy', bronze, ...pos(-0.046, -0.007, 0), 0.205, 0.108, 35.16);
  for (const side of [-1, 1]) {
    w.block('alloy', honey, ...pos(3.358, 0.05, side * 10.94), 0.032, 0.014, 7.545);
    w.block('alloy', bronze, ...pos(2.361, 0.051, side * 4.154), 4.594, 0.015, 0.039);
    w.block('alloy', seal, ...pos(2.361, 0.051, side * 4.206), 4.594, 0.016, 0.072);
  }
}

export function liftBank(w: Works, pos: Place, sign: number) {
  liftBacking(w, pos);
  w.block('alloyDoors', bronze, ...pos(5.058, 1.298, 0), 0.275, 0.674, 0.266);
  w.block('alloy', seal, ...pos(4.907, 1.298, 0), 0.034, 0.612, 0.225);
  for (const s of [-1, 1]) {
    liftDoors(w, pos, banks.center * s, sign);
    w.block('alloyDoors', brass, ...pos(4.883, 1.298 + s * 0.116, 0), 0.036, 0.141, 0.141);
    for (const k of [-1, 1])
      w.beam(
        'light',
        0xffd294,
        pos(4.858, 1.298 + s * 0.129, 0),
        pos(4.858, 1.298 + s * 0.098, k * 0.034),
        0.014,
      );
  }
}

export function entrance(w: Works, x: number, z: number, grade: number) {
  const sign = Math.sign(x);
  const pos = (d: number, h: number, u: number): Point => [x + sign * (d - 55.5), grade + h, z + u];
  const block = (
    material: Finish,
    tint: number,
    d: number,
    h: number,
    u: number,
    depth: number,
    height: number,
    width: number,
  ) => w.block(material, tint, ...pos(d, h, u), depth, height, width);

  block('teak', 0xb08058, 5.73, 4, 0, 0.3, 8.24, 35.9);
  floor(w, pos, sign);
  const post = casement(w, pos, sign);
  block('plate', ivory, -0.5, 8.38, 0, 12.12, 0.51, 39);
  block('alloy', bronze, -0.5, 8.68, 0, 12.35, 0.18, 39.3);
  block('teak', 0xc69e72, -0.42, 8.068, 0, 11.65, 0.13, 38.3);
  block('alloy', seal, 0, 7.9, 0, 0.38, 0.24, 35.4);
  block('alloy', bronze, 0, 7.76, 0, 0.44, 0.13, 35.4);

  portal(w, pos, sign);

  liftBank(w, pos, sign);
  for (const s of [-1, 1]) {
    block('teak', 0xb49167, 5.31, 4.02, 3.94 * s, 0.62, 8.08, 0.36);
    block('hot', 0xffd297, banks.side[0], banks.side[1], banks.side[2] * s, 0.056, 6.9, 0.094);

    const diffuser = [0x5d3724, 0x754623, 0x9b6335, 0x5d3118, 0x331c11, 0x6b4729, 0xb28153];
    w.skin(
      'light',
      (_, j) => diffuser[j]!,
      [4.12, 17.52],
      [0, 1, 2, 3, 4, 5, 6],
      (u, j) => pos(5.32, [0.2, 0.68, 1.3, 2.04, 4.75, 6.85, 7.9][j]!, s * u),
      undefined,
      s * sign < 0,
    );
    for (const u of span(4.26, 17.42, 22)) block('teak', 0xe7b27a, 5.23, 4, u * s, 0.24, 8, 0.221);
    block('teak', 0xb58962, 4.95, 0.56, s * 10.94, 0.8, 1.12, 13.3);
    block('alloy', bronze, 4.86, 1.13, s * 10.94, 1.04, 0.125, 13.39);
    block('light', 0xfed3a4, 5.02, 1.2, s * 10.94, 0.12, 0.06, 12.9);
    block('light', 0xffdaa4, 2.57, 7.985, s * 8.9, 0.09, 0.065, 16.9);
    banquette(w, pos, s, sign);

    block('ashlar', limestone, 2.65, 4.015, s * 17.49, 6.21, 8.09, 0.94);
    block('alloy', bronze, -0.44, 4, s * 17.49, 0.088, 7.8, 0.57);
    block('ashlar', limestone, -0.014, 4.015, s * 5.19, 1.12, 8.09, 1.87);
    block('ashlar', travertine, -0.035, 0.19, s * 5.19, 1.26, 0.43, 2.05);
    block('alloy', bronze, -0.07, 0.42, s * 5.19, 1.22, 0.052, 2.05);
    block('alloy', seal, -0.544, 2.4, s * 5.25, 0.29, 2.36, 0.52);
    block('alloy', bronze, -0.71, 2.4, s * 5.25, 0.21, 2.14, 0.36);
    block('hot', 0xffddaf, -0.859, 2.4, s * 5.25, 0.18, 1.68, 0.22);
    post(0, 4.25 * s, 0, 7.9, 0.33, 0.19);
    block('alloy', bronze, -0.04, 0.235, 4.25 * s, 0.43, 0.53, 0.33);
    post(0, 1.47 * s, 0.115, 3.145, 0.155, 0.1);
    for (const height of [0.41, 2.834]) {
      block('alloy', seal, -0.044, height, s * 1.47, 0.121, 0.148, 0.176);
      block('alloyDoors', brass, -0.099, height, s * 1.47, 0.044, 0.128, 0.17);
      for (const k of [-1, 1])
        for (const o of [-1, 1]) {
          const ring = [
            [0.015, -0.119, seal],
            [0.012, -0.127, brass],
            [0, -0.127, 0x382a16],
          ] as const;
          w.skin(
            'alloyDoors',
            (_, i) => ring[i]![2],
            span(0, turn, 8),
            [0, 1, 2],
            (theta, i) => {
              const [r, d] = ring[i]!;
              return pos(
                d,
                height + 0.034 * o + Math.sin(theta) * r,
                s * 1.47 + k * 0.052 + Math.cos(theta) * r,
              );
            },
            undefined,
            sign < 0,
          );
        }
      const axle = pos(-0.12, height, s * 1.47);
      w.barrel(
        'alloyDoors',
        burnished,
        axle[0],
        axle[2],
        axle[1] - 0.082,
        0.023,
        axle[1] + 0.082,
        0.023,
        8,
      );
      for (const k of [-1, 1])
        block('alloy', bronze, -0.12, height + k * 0.082, s * 1.47, 0.044, 0.016, 0.044);
    }
    post(0, 1.47 * s, 3.36, 7.78, 0.15, 0.094);
    post(0, 6.14 * s, 0.102, 7.78, 0.31, 0.18);
    for (const u of [8.82, 11.55, 14.28, 17.01]) post(0, s * u, 0.102, 7.79, 0.18, 0.114);
    block('alloy', bronze, 0, 3.25, 11.57 * s, 0.13, 0.094, 11);
    block('alloy', seal, -5.48, 7.978, 10.6 * s, 0.36, 0.127, 11.26);
    block('light', 0xffdb9e, -5.48, 7.91, 10.6 * s, 0.14, 0.046, 10.8);

    pulls(w, pos, s * 0.215, sign);
    block('alloy', trim, 6.25, 12.45, s * 16, 1.24, 1.28, 1.36);
    w.beam('alloy', trim, pos(6.2, 12.45, s * 16), pos(-5.5, 8.72, s * 16), 0.18);
  }
}
