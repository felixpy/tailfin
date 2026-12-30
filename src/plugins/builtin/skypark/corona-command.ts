import { Group } from 'three/webgpu';
import { axis, bore, pitch as wellPitch, shoulder } from '@/plugins/sdk/pool/shaft-parts';
import { roofAt, roofPanes } from '@/plugins/sdk/pool/vault-plan';
import {
  apertures,
  shellDimensions,
  sill,
  windowTop,
  wingPost,
  wingRake,
} from '@/plugins/sdk/pool/shell-dimensions';
import { poolBerths, depthBerths } from './pool-berths';
import { canopy } from './corona-canopy';
import { aerial } from './corona-deck';
import { type Finishes, type Surfaces, surfaces } from './corona-finishes';
import { casing, tau } from './corona-geometry';
import { layout } from './corona-layout';
import { pilotShell, wheelhousePane, wingWindows } from './corona-pressure';
import { frame, rail, loft, slab } from './corona-loft';
import type { ShipContext } from './spec';

const berth = poolBerths.corona;
const front = -layout.eye[2] + 5.54;
const centre = layout.eye[1];
const halfDepth = 10.28;
const dock = -berth.origin[2] - halfDepth;

function windowFrame(s: Surfaces) {
  const pane = frame(0, centre, -front);
  wheelhousePane(s, pane, -6, 6, -1.64, 1.98, 0);
  for (const side of [-1, 1]) {
    const cheek = frame(side * 6, centre, -front, (-side * Math.PI) / 2);
    wheelhousePane(
      s,
      cheek,
      Math.min(side * 8.63, 0),
      Math.max(side * 8.63, 0),
      -1.64,
      1.98,
      side * 6,
    );
    for (const [y, depth] of [
      [-1.519, 0.328],
      [1.862, 0.467],
    ] as const) {
      rail(s.alloy, 0xa6aaa6, cheek, side * 4.06, y, -0.077, 8.35, depth, 0.194);
      rail(s.carbon, 0x182123, cheek, side * 4.04, y, -0.032, 8.29, depth + 0.119, 0.078);
    }
    rail(s.alloy, 0x9ca5a2, cheek, side * 0.052, 0.19, -0.045, 0.195, 3.25, 0.135);
    const r = Math.atan2(side * (3.28 - 2.64), 1.591 + 1.212);
    const post = (x: number, y: number, z: number) =>
      pane(
        side * 2.96 + x * Math.cos(r) - y * Math.sin(r),
        0.1895 + y * Math.cos(r) + x * Math.sin(r),
        z,
      );
    const postLength = 3.2 / Math.cos(r);
    rail(s.paint, 0xabaea7, post, 0, 0, -0.042, 0.203, postLength, 0.138);
    rail(s.alloy, 0x5b656c, post, 0, 0, -0.117, 0.09, postLength - 0.03, 0.04);
    rail(s.paint, 0xb4aca1, pane, side * 5.855, 0.17, -0.029, 0.242, 3.36, 0.265);
    rail(s.alloy, 0x656c71, pane, side * 5.855, 0.17, -0.161, 0.121, 3.12, 0.065);
    wingWindows(s, centre, side);
  }
  rail(s.paint, 0xdeddd7, pane, 0, 2.39, 3.81, 12.7, 0.62, 9.3);
  rail(s.carbon, 0x293039, pane, 0, 2.775, -0.71, 12.84, 0.335, 0.58);
  rail(s.alloy, 0xb3a58e, pane, 0, 2.721, -1.015, 12.72, 0.112, 0.091);
  rail(s.alloy, 0x656964, pane, 0, 1.93, -0.08, 12.41, 0.44, 0.57);
  rail(s.paint, 0xbbbcb6, pane, 0, -1.76, -0.165, 12.46, 0.83, 0.42);
  rail(s.paint, 0xb8bab5, pane, 0, -2.34, 3.89, 12.76, 1.03, 8.79);
}

function pilothouse(s: Surfaces) {
  casing(
    s.ceramic,
    0xd6d6cf,
    0,
    0,
    3.1,
    [
      [1581, 287, 33.5, 11],
      [1598, 247, 36.2, 11],
      [1607, 185, 19.83, 6],
      [1612, 110, 19.83, 5],
      [1613, 69, 12.4, 5],
      [1617, 57, 12.2, 5],
      [dock, 30, 12.3, 3],
    ],
    pilotShell,
  );
  casing(s.paint, 0xc2c6c0, 0, 0, centre, [
    [1597, 171, 6.41, 0.85],
    [1606.05, 148.98, 5.87, 0.48],
    [1606.655, 142.09, 5.54, 0.264],
    [1611, 76, 5.68, 0.48],
    [front - 8.38, 64, 4.57, 1],
  ]);
  casing(
    s.ceramic,
    0xe6e4dc,
    0,
    0,
    19.88,
    [
      [1583, 186, 6, 2],
      [1598, 178, 6.3, 1.1],
      [1607, 149, 5.714, 0.45],
      [1610, 120, 5.714, 0.45],
      [1613, 71, 5.714, 0.38],
      [1614.6, 15.35, 5.03, 1],
      [1619, 14, 5.1, 0.94],
      [1621.85, 13, 3.6, 0.9],
    ],
    pilotShell,
  );
  casing(s.ceramic, 0xb3b4af, 0, 0, 11.02, [
    [1611, 17.5, 3.76, 1],
    [1615, 13.21, 3.68, 0.73],
    [1620.04, 12.74, 3.7, 0.67],
  ]);
  windowFrame(s);
  for (const sign of [-1, 1]) {
    casing(s.alloy, 0x747b7e, 0, sign * 29, 22.6, [
      [1587, 9, 1.6, 0.5],
      [1596, 16, 4, 1],
      [1603, 12, 2, 0.71],
    ]);
    const apron = frame(sign * 29, 24.6 - 4 / 7, -1600);
    const slope = (x: number, y: number, z: number) => apron(x, y + z / 7, z);
    rail(s.carbon, 0x22303a, slope, 0, 0.024, -0.61, 5.64, 0.11, 2.93);
    rail(s.paint, 0xb8b4a9, slope, 0, 0.097, -0.61, 5.398, 0.106, 2.711);
    for (const edge of [-1, 1]) {
      const lane = edge * 4.11;
      rail(s.alloy, 0xb4aa94, slope, lane, 0.046, 0.212, 1.49, 0.208, 4.24);
      rail(s.carbon, 0x1d262b, slope, lane, 0.151, 0.212, 1.368, 0.066, 4.013);
      for (let i = 0; i < 7; i++) {
        rail(s.alloy, 0x8d9291, slope, lane, 0.211, 0.24 + (i - 3) * 0.529, 1.162, 0.147, 0.235);
      }
      rail(s.alloy, 0x9f9280, slope, edge * 1.935, 0.162, -0.721, 0.263, 0.108, 0.761);
    }
    aerial(s, sign * 0.0182, 1594, 24.3, 35, 0xffbc91);
    const base = frame(sign * 49, 19.88 + 6.3 / 2 - 4 / 24, -1602);
    const panel = (x: number, y: number, z: number) => base(x, y + z / 24, z);
    rail(s.alloy, 0x848887, panel, 0, 0.063, 0, 19, 0.327, 8.6);
    rail(s.carbon, 0x27323e, panel, 0, 0.241, 0, 18.27, 0.132, 7.91);
    for (let k = 0; k < 10; k++) {
      const z = (k - 4.5) * 0.769;
      rail(s.alloy, 0x797f83, panel, 0, 0.349, z, 17.66, 0.145, 0.35);
    }
  }
  casing(s.paint, 0xc3c3ba, 0, 0, 22.7, [
    [1580, 21, 3, 1],
    [1592, 13, 6, 1],
    [1601, 6, 2, 0.7],
  ]);
  aerial(s, 0, 1591, 25.2, 45, 0xff361e);
}

function forebody(s: Surfaces) {
  const spine = frame();
  loft(
    s.ceramic,
    0xd7d7d2,
    [
      [-1619.97, 0, 11.4, -5, -11.9],
      [-1617, 0, 30, 3, -16.7],
      [-1606, 0, 93, 4, -21.6],
      [-1584, 0, 147, 6, -28.5],
      [-1550, 0, 169, 5, -36.7],
      [-1460, 0, 175, -13, -43.8],
      [-1310, 0, 113, -13, -32.2],
      [-1200, 0, 33, -15, -22.3],
    ],
    spine,
  );
  for (const side of [-1, 1]) {
    loft(
      s.alloy,
      0x978269,
      [
        [-1608, side * 27, 2, -7, -18],
        [-1552, side * 78, 6, -24, -37.5],
        [-1460, side * 94, 6, -30, -44.4],
        [-1314, side * 68, 4, -24, -32.5],
        [-1251, side * 43, 1, -20, -27.3],
      ],
      spine,
      slab,
    );
  }
  casing(s.ceramic, 0xd4d4cf, 0, 0, -2.11, [
    [1609, 52, 20, 4],
    [1617, 33, 14, 2],
    [dock - 0.13, 22, 11, 1.6],
  ]);
}

function receiver(s: Surfaces, seat: typeof berth | typeof depthBerths.corona) {
  const x0 = seat.origin[0];
  const station = -seat.origin[2] - halfDepth;
  const spine = frame(...seat.origin);
  if (seat === depthBerths.corona) {
    casing(s.ceramic, 0xd4d4cf, 0, x0, -2.11, [
      [station - 17, 48, 18, 4],
      [station - 4, 30, 13.55, 2],
      [station - 0.11, 19.9, 11.88, 1.6],
    ]);
    for (const side of [-1, 1]) {
      const seatFrame = frame(x0 - axis, seat.origin[1], seat.origin[2], (side * Math.PI) / 12);
      for (const band of [1, 3]) {
        const y = shoulder - band * wellPitch;
        loft(
          s.alloy,
          0x777d83,
          [
            [bore + 0.274, 0, 0.23, y + 0.067, y - 0.067],
            [bore + 0.475, 0, 0.28, y + 0.09, y - 0.09],
            [bore + 1, 0, 0.34, y + 0.58, y - 0.29],
            [15, 0, 0.53, y + band * 1.58 + 2, y + band * 1.58 + 0.56],
            [22, 0, 0.98, -4.31, -6.71],
          ],
          seatFrame,
          slab,
        );
      }
    }
  }
  casing(s.carbon, 0x26333b, 0, x0, -2.06, [
    [station - 2, 19.9, 10.5, 1.2],
    [station - 0.016, 17.2, 9.06, 0.9],
  ]);
  rail(s.paint, 0xd9d8d1, spine, -12.46, 3.36, 5.13, 4.88, 0.52, 15.28);
  rail(s.alloy, 0x949488, spine, -12.46, -0.31, 5.13, 4.88, 0.54, 15.28);
  rail(s.paint, 0xd7d6ce, spine, -14.53, 1.5, 5.13, 0.66, 3.53, 15.28);
  rail(s.paint, 0xcfcfc8, spine, -12.35, 1.55, -2.22, 4.64, 3.26, 0.62);
  loft(
    s.ceramic,
    0xdadbd7,
    [
      [-2.31, 0, 10.63, 7.654, 7.058],
      [-1.57, 0, 10.68, 7.932, 7.016],
      [3.8, 0, 10.92, 8.143, 6.991],
      [7.55, 0, 11.08, 8.448, 6.311],
      [10.42, 0, 11.68, 8.53, 4.244],
      [13.8, 0, 13.44, 9.22, 2.63],
    ],
    spine,
    slab,
  );
  for (const side of [-1, 1]) {
    const x = side * 10.61;
    loft(
      s.paint,
      0xe3e0d6,
      [
        [-7.163, x, 0.44, -0.07, -0.81],
        [-5.7, x, 0.52, -0.07, -1.01],
        [3.3, x, 0.64, -0.07, -1.62],
        [8.2, x, 0.98, -0.07, -2.49],
        [14.72, x, 1.41, -0.07, -3.4],
      ],
      spine,
      slab,
    );
    if (side > 0) {
      loft(
        s.paint,
        0xd3d3ca,
        [
          [7.182, x, 0.391, 6.966, -0.323],
          [7.793, x, 0.526, 7.364, -0.484],
          [10.72, x, 0.927, 7.658, -1.043],
          [13.72, x, 1.153, 7.753, -1.531],
        ],
        spine,
        slab,
      );
      rail(s.alloy, 0x6e6862, spine, x + 0.36, 3.265, 7.56, 0.211, 6.839, 0.221);
      continue;
    }
    if (seat === berth) {
      const curve = roofPanes.filter(({ start }) => roofAt(start) < 6.01 && start < -4.78);
      loft(
        s.paint,
        0xd7d6cb,
        [
          ...curve.map(
            ({ start }) => [start + 0.078, x, 0.605, roofAt(start) - 0.044, -0.23] as const,
          ),
          [-4.45, x, 0.605, 6.01, -0.23],
          [-1.39, x, 0.605, 6.01, -0.23],
        ],
        spine,
        slab,
      );
    } else rail(s.paint, 0xd7d6cb, spine, x, 2.89, -4.275, 1.21, 6.24, 5.77);
    rail(s.paint, 0xd7d6cb, spine, x, 2.89, 4.63, 1.21, 6.24, 6.48);
    rail(s.paint, 0xd7d6cb, spine, x, 4.62, 0, 1.21, 3.36, 3.38);
  }
  rail(s.paint, 0xd2d4d2, spine, 0, 7.316, -2.26, 21.46, 0.514, 0.31);
  rail(s.paint, 0xd2d4d2, spine, 0, -0.42, -7.035, 21.46, 0.73, 0.31);
}

function poolShell(ctx: ShipContext, m: Finishes, deep: boolean) {
  const shell = new Group();
  const seat = deep ? depthBerths.corona : berth;
  shell.name = deep ? 'Dive shaft shell' : 'Panorama pool shell';
  shell.position.fromArray(seat.origin);
  shell.rotation.y = seat.yaw;
  const s = surfaces(m);
  const p = frame();
  const { height } = shellDimensions(ctx);
  const top = windowTop(height);
  const rake = wingRake(ctx.id);
  const inner = wingPost.anchor + wingPost.depth;
  canopy(ctx, s, shell, deep, top);
  rail(s.paint, 0xe3dfd0, p, -7.12, sill / 2, 0, 0.27, sill + 0.01, 20);
  const end = apertures[2][1];
  for (const side of [-1, 1]) {
    for (const [a, b, run] of [
      [apertures[1][1], apertures[2][0], rake],
      [end, 10, rake * 0.7],
    ] as const) {
      const z = (side * (a + b)) / 2,
        r = (b - a) / 2;
      loft(
        s.paint,
        0xd2d0c6,
        [
          [z - r, 0, 1, wingPost.height, 0],
          [z + r, 0, 1, wingPost.height, 0],
        ],
        (x, y, d) => p(x < 0 ? -7.266 : inner + (y * run) / wingPost.height, y, d),
        [
          [-1, 0],
          [-1, 1],
          [1, 1],
          [1, 0],
        ],
      );
    }
  }
  if (deep) {
    const point = (i: number, r: number, square = false) => {
      const a = (tau * i) / 48;
      const x = Math.sin(a),
        z = -Math.cos(a);
      const l = square ? r / Math.max(Math.abs(x), Math.abs(z)) : r;
      return p(l * x, -1.56, l * z - 1.5);
    };
    for (let i = 0; i < 48; i++) {
      s.alloy.face(0x747e7e, [
        point(i, 3.81),
        point(i, 3.85, true),
        point(i + 1, 3.85, true),
        point(i + 1, 3.81),
      ]);
    }
    for (const sign of [-1, 1]) {
      rail(s.glass, 0x1f6873, p, 0, -0.8, -1.5 + sign * 5.68, 7.7, 1.52, 3.66);
    }
  } else rail(s.glass, 0x19626a, p, 0, -0.8, -1.5, 7.7, 1.52, 15.02);
  for (const side of [-1, 1]) {
    rail(s.paint, 0xede7da, p, side * 5.54, -0.18, 0, 3.56, 0.44, 20);
    rail(s.alloy, 0x858786, p, side * 3.94, -0.91, -1.5, 0.226, 1.51, 15.37);
  }
  rail(s.paint, 0xe3dfd0, p, 0, -0.18, -9.55, 8, 0.44, 1.1);
  rail(s.paint, 0xe3dfd0, p, 0, -0.18, 7.97, 8, 0.44, 4.07);
  rail(s.alloy, 0x776750, p, 0, -0.96, -9.04, 7.78, 1.36, 0.17);
  rail(s.alloy, 0x776750, p, 0, -0.96, 6.02, 7.78, 1.36, 0.17);
  for (const part of [s.paint, s.glass, s.alloy]) part.attach(ctx, shell);
  return shell;
}

export function command(ctx: ShipContext, s: Surfaces, m: Finishes) {
  pilothouse(s);
  forebody(s);
  receiver(s, berth);
  receiver(s, depthBerths.corona);
  return [poolShell(ctx, m, false), poolShell(ctx, m, true)] as const;
}
