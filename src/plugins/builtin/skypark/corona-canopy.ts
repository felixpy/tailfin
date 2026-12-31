import { Group, Mesh } from 'three/webgpu';
import { apertures, sill, windowTop } from '@/plugins/sdk/pool/shell-dimensions';
import { crown } from '@/plugins/sdk/pool/gallery-plan';
import { left, eave } from '@/plugins/sdk/pool/vault-plan';
import type { ShipContext } from './spec';
import { frame, rail, loft, slab } from './corona-loft';
import { tone } from './corona-geometry';
import type { Surfaces } from './corona-finishes';

const ship = frame(0, 0, 0, Math.PI / 2);
const end = apertures[2][1];
const rim = 10.045;

export function canopy(
  ctx: ShipContext,
  s: Surfaces,
  shell: Group,
  deep: boolean,
  top = windowTop(5.3),
) {
  const curve = (t: number) => {
    const a = (t * Math.PI) / 2;
    return [eave + (left - eave) * Math.cos(a), top + (crown - top) * Math.sin(a)] as const;
  };
  const forward = ship;
  const shade = tone(0x868f94);
  const dir = forward(0, 0, -1);
  const lite = (x: number, y: number) =>
    s.windscreen.vertex(forward(x, y, left), dir, shade, x / 4.83, (y - sill) / (top - sill));
  for (const [a, b] of apertures)
    s.windscreen.quad(lite(a, top), lite(b, top), lite(a, sill), lite(b, sill));
  for (const y of [sill, top]) {
    rail(s.alloy, 0x283638, ship, 0, y, left - 0.025, 2 * end + 0.087, 0.099, 0.137);
    rail(s.alloy, 0xb8b6a8, ship, 0, y, left - 0.104, 2 * end + 0.21, 0.057, 0.054);
  }
  for (const side of [-1, 1]) {
    const post = side * (apertures[1][1] + apertures[2][0]) * 0.5;
    rail(s.alloy, 0x243139, ship, post, (sill + top) / 2, left - 0.068, 0.358, top - sill, 0.171);
    rail(s.alloy, 0xbab9b1, ship, post, (sill + top) / 2, left - 0.152, 0.199, top - sill, 0.076);
    rail(
      s.alloy,
      0x544f48,
      ship,
      side * (end + 0.011),
      (sill + top) / 2,
      left - 0.082,
      0.158,
      top - sill,
      0.141,
    );
  }

  for (let i = 0; i < 12; i++) {
    const [z, y] = curve(i / 12),
      [next, h] = curve((i + 1) / 12);
    const length = Math.hypot(next - z, h - y);
    const at = (x: number, u: number, v: number) =>
      ship(
        x,
        y + (u * (h - y) - v * (next - z)) / length,
        z + (u * (next - z) + v * (h - y)) / length,
      );
    const glass = at(0, 0, -1).sub(at(0, 0, 0));
    const point = (x: number, u: number, t: number) =>
      s.windscreen.vertex(at(x, u, 0), glass, shade, x / 4.83, t);
    s.windscreen.quad(
      point(-end, length, (i + 1) / 12),
      point(end, length, (i + 1) / 12),
      point(-end, 0, i / 12),
      point(end, 0, i / 12),
    );
    for (const x of [-end, -4.83, 0, 4.83, end]) {
      rail(s.alloy, 0x807e75, at, x, length / 2, -0.019, 0.127, length + 0.045, 0.19);
    }
    const lip = (side: number, x: number, t: number, extra: number) => {
      const a = (t * Math.PI) / 24;
      const [q, high] = curve(t / 12);
      return ship(side * x, high + Math.sin(a) * extra, q - Math.cos(a) * extra);
    };
    for (const side of [-1, 1]) {
      const trim = (x: number, offset: number, u: number, rise: number, alloy = false) => {
        const face = [
          lip(side, x, i, offset),
          lip(side, x, i + 1, offset),
          lip(side, u, i + 1, rise),
          lip(side, u, i, rise),
        ];
        (alloy ? s.alloy : s.paint).face(
          alloy ? 0xa3947e : 0xe1ddd2,
          side < 0 ? face.toReversed() : face,
        );
      };
      trim(end, 0, end + 0.065, 0.124, true);
      trim(end + 0.065, 0.124, rim - 0.085, 0.124);
      trim(rim - 0.085, 0.124, rim, 0.053);
      const face = [
        lip(side, rim, i, 0.053),
        lip(side, rim, i + 1, 0.053),
        ship(side * rim, top, next),
        ship(side * rim, top, z),
      ];
      s.paint.face(0xd3d1c8, side < 0 ? face.toReversed() : face);
    }
    if (i === 5) rail(s.alloy, 0xa59c89, at, 0, 0, -0.037, 18.48, 0.078, 0.132);
  }
  loft(
    s.paint,
    0xdedcd2,
    [
      [eave - 0.18, 0, 10.24, 7.159, crown - 0.174],
      [eave + 0.12, 0, 10.36, 7.236, crown - 0.174],
      [4.24, 0, 10.48, 7.224, 6.441],
      [7.34, 0, 10.51, 6.722, 6.173],
    ],
    ship,
    slab,
  );
  rail(s.alloy, 0x343f47, ship, 0, crown + 0.109, eave - 0.184, 20.43, 0.144, 0.127);
  rail(s.alloy, 0xb3ab99, ship, 0, crown + 0.087, eave - 0.249, 20.35, 0.047, 0.059);
  rail(s.paint, 0xcecbc1, ship, 0, 3.156, 7.049, 20, 6.316, 0.239);
  for (const side of [-1, 1]) {
    const wall = (x: number, y: number, z: number) => ship(side * (rim - z), y, side * x);
    const row = (
      z: number,
      y: number,
      r: number,
      w: number,
      h: number,
      d: number,
      c: number,
      metal = false,
    ) => rail(metal ? s.alloy : s.paint, c, wall, side * z, y, r, w, h, d);
    row(0, 0.31, 0.13, 14.32, 0.62, 0.29, 0xd8d6d0);
    row(0, 3.578, 0.122, 14.32, 0.496, 0.261, 0xd8d6d0);
    const flank = [
      ship(side * rim, top, eave),
      ship(side * rim, 6.953, eave),
      ship(side * rim, 6.957, 5.84),
      ship(side * rim, 6.362, 7.29),
      ship(side * rim, top, 7.29),
    ];
    s.paint.face(0xd7d5ce, side < 0 ? flank.toReversed() : flank);
    s.paint.face(0x936948, side > 0 ? flank.toReversed() : flank);
    row(eave + 0.034, 5.234, 0, 0.049, 3.078, 0.038, 0x8e8982, true);
    row(3.667, 5.234, 0, 0.038, 3.078, 0.038, 0x888686, true);
    row(0, 3.477, -0.05, 14.31, 0.117, 0.093, 0x827963, true);
    row(0, 0.521, -0.041, 14.31, 0.148, 0.137, 0x817f7b, true);
    const exposure = side === 1 ? 5.47 : 3.59;
    const base = -6.23;
    const back = base + exposure;
    row(-6.63, 1.973, 0.157, 1.059, 3.16, 0.328, 0xd7d5cf);
    row((back + 7.18) / 2, 1.973, 0.157, 7.18 - back, 3.17, 0.32, 0xe1ded6);
    const sideGlass = [
      wall(side * base, 3.489, 0.096),
      wall(side * back, 3.489, 0.096),
      wall(side * back, 0.528, 0.096),
      wall(side * base, 0.528, 0.096),
    ];
    s.windscreen.face(0x98a5a9, side === 1 ? sideGlass : sideGlass.toReversed());
    for (const z of [base, (base + back) * 0.5, back]) {
      row(z, 2.006, 0.032, 0.172, 2.95, 0.24, 0x353c3d, true);
      row(z, 2.006, -0.099, 0.108, 2.95, 0.086, 0xb3ada1, true);
    }
    const vent = back + 1.516;
    row(vent, 2.122, -0.058, 2.057, 1.412, 0.137, 0x958f83, true);
    row(vent, 2.122, -0.132, 1.871, 1.219, 0.064, 0x232931, true);
    for (let i = 0; i < 7; i++)
      row(vent, 1.653 + 0.158 * i, -0.156, 1.839, 0.053, 0.126, 0x918e83, true);
    for (const z of [back + 2.98, back + 5.28]) {
      if (z < 6.94) row(z, 2.011, -0.006, 0.032, 2.874, 0.026, 0x787974, true);
    }
    row(-6.962, 2.111, -0.05, 0.43, 4.16, 0.202, 0xd9d9d3);
  }

  const lit = tone(0xffcf8a, 1.21);
  const deck = frame();
  rail(s.paint, 0x735341, deck, 6.778, 2.731, 0, 0.227, 5.46, 19.711);
  for (const z of [-7.1, -2.3, 2.3, 7.1]) {
    rail(s.paint, 0x2f4547, deck, 6.58, 2.066, z, 0.272, 2.861, 4.336);
    rail(s.paint, 0x805533, deck, 5.852, 0.296, z, 1.32, 0.529, 3.43);
    rail(s.paint, 0xc9b087, deck, 5.79, 0.624, z, 1.33, 0.178, 3.45);
    rail(s.paint, 0x538077, deck, 6.279, 1.027, z, 0.31, 0.758, 3.443);
    rail(s.alloy, 0xa5957c, deck, 6.382, 3.957, z, 0.19, 0.269, 4.21);
    rail(s.lit, lit, deck, 6.315, 3.795, z, 0.115, 0.065, 4.04);
    for (const sign of [-1, 1]) {
      const c = z + sign * 1.153;
      rail(s.paint, 0x453530, deck, 6.387, 2.454, c, 0.167, 1.132, 1.76);
      rail(s.lit, tone(0xf3b466, 0.058), deck, 6.301, 2.454, c, 0.054, 0.923, 1.62);
      for (let i = 0; i < 5; i++)
        rail(s.alloy, 0x8d6b4e, deck, 6.249, 2.451, c + (i - 2) * 0.305, 0.086, 0.91, 0.047);
    }
    rail(s.lit, tone(0xffc986, 0.361), deck, 5.178, 0.131, z, 0.073, 0.028, 3.35);
  }
  rail(s.paint, 0x89644a, deck, 5.189, 4.565, 0, 3.66, 0.238, 19.57);
  for (let k = 0; k < 8; k++) {
    rail(s.paint, 0x765037, deck, 3.576 + 0.439 * k, 4.363, 0, 0.169, 0.223, 19.57);
  }
  rail(s.lit, lit, deck, 3.365, 4.495, 0, 0.085, 0.073, 18.467);
  for (const side of [-1, 1]) {
    rail(s.alloy, 0x76685b, deck, 3.862 * side, 0.051, -1.5, 0.206, 0.091, 15.096);
    rail(s.lit, tone(0x8ad7df, 0.498), deck, 3.816 * side, 0.073, -1.5, 0.046, 0.069, 14.964);
    rail(s.paint, 0xbcb7a3, deck, 3.996 * side, 0.061, -1.5, 0.132, 0.076, 15.016);
  }
  const water = (x: number, z: number) =>
    s.pool.vertex(deck(x, -0.025, z), deck(0, 1, 0), tone(0xb0efed), -z - 10, x + 3.85);
  for (const [a, b] of deep
    ? ([
        [-8.99, -5.36],
        [2.36, 5.99],
      ] as const)
    : ([[-8.99, 5.99]] as const))
    s.pool.quad(water(-3.835, a), water(-3.835, b), water(3.835, a), water(3.835, b));
  s.pool.attach(ctx, shell, false);
  const glass = new Mesh(s.windscreen.geometry(ctx), s.windscreen.finish);
  glass.name = 'Corona · glazing';
  shell.add(glass);
  s.lit.attach(ctx, shell, false);
}
