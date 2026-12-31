import * as T from 'three/webgpu';
import { type Finish, type Kit, type Piece, type Point, tau } from './club-kit-parts';

const steel: Finish = [0xbfc6c2, 0.217, 0.86];
const carbon: Finish = [0x212928, 0.391, 0.26];
const cord: Finish = [0x985437, 0.676];
const stoneware: Finish = [0xa37453, 0.744];
const glaze: Finish = [0x396167, 0.274, 0.023];
const ivory: Finish = [0xe9dfc8, 0.216];
const infusion: Finish = [0x99410d, 0.105];

export function teacup(b: Piece) {
  b.turn(
    stoneware,
    [
      [0, 0.003],
      [0.021, 0.003],
      [0.022, 0],
      [0.0255, 0],
      [0.026, 0.0015],
      [0.026, 0.004],
      [0.028, 0.006],
      [0.032, 0.008],
      [0.034, 0.012],
    ],
    36,
  );
  const clay = (u: number, r: number, h: number): Point => {
    const a = tau * u;
    const warp = Math.max(0, (h - 0.012) / 0.054);
    const ripple = 0.00042 * Math.sin(3 * a + 0.4) + 0.00026 * Math.sin(7 * a);
    const sky = h + warp * 0.00056 * Math.cos(3 * a + 1.9);
    const l = r + warp * ripple;
    return [l * Math.cos(a), sky, -l * Math.sin(a)];
  };
  const band = (
    mat: Finish,
    path: readonly (readonly [number, number])[],
    brightness?: (u: number, v: number) => number,
  ) => {
    b.sheet(
      mat,
      48,
      path.length - 1,
      (u, v) => {
        const [r, h] = path[Math.round(v * (path.length - 1))]!;
        return clay(u, r, h);
      },
      brightness,
    );
  };
  band(
    glaze,
    [
      [0.0335, 0.011],
      [0.034, 0.012],
      [0.037, 0.019],
      [0.039, 0.028],
      [0.0405, 0.042],
      [0.0417, 0.056],
      [0.0424, 0.063],
      [0.0424, 0.0654],
    ],
    (u, v) =>
      0.96 +
      0.125 * Math.sin(u * tau * 5.0 + v * 1.13) +
      0.043 * Math.sin(14.8 * v) -
      0.29 * Math.exp(-v * 9),
  );
  band(
    ivory,
    [
      [0.0424, 0.0654],
      [0.0423, 0.0662],
      [0.0415, 0.0668],
      [0.04, 0.0668],
      [0.0392, 0.0661],
      [0.039, 0.064],
      [0.0383, 0.052],
      [0.037, 0.037],
      [0.035, 0.032],
    ],
    (u, v) =>
      1 -
      0.415 * v -
      0.172 * Math.exp(-((u - 0.406) ** 2) * 228) * Math.exp(-((v - 0.56) ** 2) * 36),
  );
  b.sheet(
    [0xbf9661, 0.31],
    24,
    1,
    (u, v) => {
      const angle = (u - 0.5) * 0.5;
      const width = 0.00096 * Math.sin(0.14 + 2.85 * u) ** 2;
      const h = 0.052 + (0.5 - v) * width + 0.00013 * Math.cos(u * 13);
      return clay(angle, 0.03818 + (h - 0.052) * 0.06, h);
    },
    (u) => 0.87 + 0.13 * Math.cos(5 * tau * u),
  );
  b.sheet(
    infusion,
    48,
    7,
    (u, v) => {
      const [r, y] = (
        [
          [0.03755, 0.0375],
          [0.0366, 0.0366],
          [0.035, 0.03635],
          [0.032, 0.03632],
          [0.026, 0.03632],
          [0.019, 0.03632],
          [0.011, 0.03632],
          [0, 0.03632],
        ] as const
      )[Math.round(v * 7)]!;
      return [r * Math.cos(u * tau), y, -r * Math.sin(u * tau)];
    },
    (u, v) => 0.45 + 0.83 * Math.exp(-((v - 0.24) ** 2) * 21) * (0.7 + 0.3 * Math.sin(tau * u)),
  );
}

export function tether(k: Kit, eye: Point) {
  const [x, y, z] = eye;
  const fixed = k.item([0, 0, 0]);
  const seat = k.item([0.093, 0, -0.309]);
  seat.turn(carbon, [
    [0, 0],
    [0.014, 0],
    [0.014, 0.0013],
    [0.012, 0.002],
    [0, 0.002],
  ]);
  seat.turn(steel, [
    [0.013, 0.0014],
    [0.013, 0.0022],
    [0.011, 0.003],
    [0.009, 0.003],
    [0.008, 0.002],
  ]);
  seat.wire(
    steel,
    [
      [-0.007, 0.002, 0],
      [-0.007, 0.01, 0],
      [-0.005, 0.013, 0],
      [0.005, 0.013, 0],
      [0.007, 0.01, 0],
      [0.007, 0.002, 0],
    ],
    0.00143,
    16,
  );
  fixed.wire(
    steel,
    [
      [x + 0.002, y + 0.003, z + 0.002],
      [x - 0.004, y + 0.004, z - 0.003],
      [x - 0.008, y, z - 0.006],
      [x - 0.005, y - 0.004, z - 0.004],
      [x + 0.002, y - 0.003, z + 0.002],
    ],
    0.0013,
    14,
  );
  seat.wire(
    steel,
    [
      [0, 0.006, 0.014],
      [0, 0.009, 0.003],
      [0, 0.013, -0.003],
      [0, 0.017, 0],
      [0, 0.015, 0.006],
      [0, 0.009, 0.015],
      [0, 0.006, 0.019],
    ],
    0.001,
    16,
  );
  seat.block(carbon, [0, 0.005, 0.023], [0.0062, 0.005, 0.018], 0.002);
  const path = new T.CatmullRomCurve3(
    [
      [x - 0.005, y, z - 0.004],
      [x - 0.018, y - 0.004, z - 0.014],
      [-0.038, 0.018, -0.207],
      [-0.06, 0, -0.22],
      [-0.086, 0, -0.25],
      [-0.069, 0, -0.28],
      [-0.022, 0, -0.286],
      [0.018, 0, -0.25],
      [0.068, 0, -0.247],
      [0.093, 0.003, -0.28],
    ].map(([a, h, c]) => new T.Vector3(a, h, c)),
  );
  const d = path.getPoints(54);
  const frames = d.map((p, i) => {
    const t = d[Math.min(i + 1, d.length - 1)]!.clone()
      .sub(d[Math.max(i - 1, 0)]!)
      .normalize();
    const n = new T.Vector3(-t.z, 0, t.x).normalize();
    const up = n.clone().cross(t);
    return { p, n, up };
  });
  fixed.sheet(
    cord,
    8,
    54,
    (u, v) => {
      const { p, n, up } = frames[Math.round(v * 54)]!;
      const a = u * tau;
      const r = 0.00193;
      const point = p
        .clone()
        .addScaledVector(n, r * Math.cos(a))
        .addScaledVector(up, -r * Math.sin(a));
      return [point.x, Math.max(r, p.y) + point.y - p.y, point.z];
    },
    (u, v) => 0.875 + 0.125 * Math.sin(tau * (u * 2 + v * 23)),
  );
}
