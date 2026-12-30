import * as T from 'three/webgpu';
import type { VehicleContext } from '../index';
import { circle, Parts, patch, type Point } from './furniture-parts';
import { planter } from './furniture-planters';
import { letteredSpines } from './mezzanine-lounge-library';
import { mezzanineUpholstery } from './mezzanine-upholstery';
import { teaSetting } from './poolside-tea';
import { galleryIvy } from './gallery-ivy';
import { chaise } from './poolside-chaises';
import {
  alcoveChaises,
  alcoveTable,
  cushions,
  diveChaise,
  frontChaise,
  pillow,
  rearChaise,
  windowChaises,
  windowTables,
} from './lounge-plan';
import { drinks } from './poolside-table';
import { coldWater } from './club-deck-water';
import { deckPlanters, plinth } from './gallery-plan';
import { hamper } from './poolside-basket';

const teak = 0x936140;
const dark = 0x463021;
const brass = 0xb39970;
const steel = 0xe1e7e7;
const sole = 0x25302f;

function ladder(k: Parts) {
  for (const z of [3.73, 4.27]) {
    const rail = patch(20, 47, (u, v) => {
      const i = Math.round(v * 47) - 25;
      const a = Math.PI * Math.min(1, Math.max(0, (i - 1) / 20));
      const r = 0.24 + 0.021 * Math.cos(u * circle);
      return [
        3.76 - r * Math.cos(a),
        i <= 0 ? -1.15 + ((i + 25) * 1.65) / 25 : i === 22 ? 0.022 : 0.55 + r * Math.sin(a),
        0.021 * Math.sin(u * circle),
      ];
    });
    k.add('metal', steel, rail, [0, 0, z]);
    k.contact([4, 0, z], 0.21, 0.21, 0.64);
    k.turned(
      'metal',
      steel,
      [4, 0, z],
      [
        [0.068, 0],
        [0.068, 0.004],
        [0.065, 0.009],
        [0.031, 0.022],
        [0.025, 0.027],
        [0.021, 0.027],
      ],
    );
    for (const a of [0, 2.094, 4.189]) {
      k.turned(
        'metal',
        brass,
        [4 + 0.049 * Math.sin(a), 0.014, z + 0.049 * Math.cos(a)],
        [
          [0.004, 0],
          [0.004, 0.003],
          [0, 0.003],
        ],
        8,
      );
    }
    k.add('metal', steel, new T.CylinderGeometry(0.019, 0.019, 0.28, 12).rotateZ(Math.PI / 2), [
      3.66,
      -1.145,
      z,
    ]);
    k.add('ceramic', sole, new T.CylinderGeometry(0.046, 0.042, 0.035, 16).rotateZ(Math.PI / 2), [
      3.7825,
      -1.145,
      z,
    ]);
  }
  for (const y of [-0.24, -0.54, -0.84, -1.14]) {
    k.box('metal', steel, [3.52, y, 4], [0.106, 0.034, 0.516], 0.012);
    k.box('ceramic', sole, [3.52, y + 0.017, 4], [0.087, 0.009, 0.477], 0.004);
    for (let i = -2; i <= 2; i++)
      k.box('metal', steel, [3.52 + i * 0.015, y + 0.021, 4], [0.0025, 0.002, 0.45]);
  }
}

function cushion(
  k: Parts,
  point: Point,
  width: number,
  h: number,
  length: number,
  angle: number,
  color: number,
) {
  const profile = [
    [0, 0.5, 1],
    [0.6, 0.49, 1],
    [0.91, 0.43, 0.95],
    [0.975, 0.374, 0.86],
    [0.981, 0.338, 0.58],
    [1, 0.324, 1],
    [1, 0.28, 0.82],
    [0.987, 0.26, 0.7],
    [0.995, -0.1, 0.88],
    [0.979, -0.32, 0.76],
    [0.98, -0.39, 0.6],
    [0.94, -0.5, 0.42],
    [0, -0.5, 0.42],
  ] as const;
  const exp = (a: number) => Math.sign(a) * Math.pow(Math.abs(a), 0.26);
  const shell = patch(32, profile.length - 1, (u, v) => {
    const a = (u === 1 ? 0 : u) * circle;
    const [r, y] = profile[Math.round(v * (profile.length - 1))]!;
    return [0.5 * width * r * exp(Math.cos(a)), h * y, 0.5 * length * r * exp(Math.sin(a))];
  });
  const shade: number[] = [];
  const tex = shell.getAttribute('uv');
  const cuts = (size: number) => {
    let run = 0;
    return profile.map(([r, y], i) => {
      if (!i || !r) return 0;
      const [prevR, prevY] = profile[i - 1]!;
      run += Math.hypot(((r - prevR) * size) / 2, (y - prevY) * h);
      return run;
    });
  };
  const across = cuts(width),
    along = cuts(length);
  for (let i = 0; i < tex.count; i++) {
    const j = Math.round(tex.getY(i) * (profile.length - 1));
    const a = circle * tex.getX(i);
    tex.setXY(i, exp(Math.cos(a)) * across[j]!, exp(Math.sin(a)) * along[j]!);
    const tone = profile[j]![2];
    shade.push(tone, tone, tone);
  }
  shell.setAttribute('color', new T.Float32BufferAttribute(shade, 3));
  k.add('linen', color, shell, point, angle);
}

function headBand(
  k: Parts,
  origin: Point,
  tilt: number,
  side: readonly (readonly [number, number])[],
  width: number,
) {
  const belt = [...side, ...side.toReversed().map(([a, b]) => [-a, b] as const), side[0]!];
  const band = patch(
    belt.length - 1,
    1,
    (u, v) => {
      const [a, b] = belt[Math.round(u * (belt.length - 1))]!;
      return [a, b, (v - 0.5) * width];
    },
    true,
  );
  const stitches = [0];
  for (let i = 1; i < belt.length; i++) {
    const [a, b] = belt[i]!,
      [c, d] = belt[i - 1]!;
    stitches.push(stitches[i - 1]! + Math.hypot(c - a, d - b));
  }
  const tex = band.getAttribute('uv');
  for (let i = 0; i < tex.count; i++)
    tex.setXY(i, stitches[Math.round(tex.getX(i) * (belt.length - 1))]!, tex.getY(i) * width);
  k.add('linen', 0x53786e, band, origin, -tilt);
}

function lounger(k: Parts, x: number, z: number, tilt: number) {
  k.contact([x, 0, z], 1.75, 3.13, 0.43);
  k.contact([x, 0, z], 1.16, 2.63, 0.34);
  for (const s of [-1, 1]) {
    k.box('teak', teak, [x + s * 0.425, 0.233, z], [0.066, 0.124, 2.24], 0.012);
    k.box('teak', teak, [x, 0.233, z + s * 1.086], [0.79, 0.124, 0.068], 0.012);
    for (const q of [-1, 1]) {
      const px = x + s * 0.357,
        pz = z + q * 0.935;
      k.contact([px, 0, pz], 0.245, 0.29, 0.88);
      k.box('metal', brass, [px, 0.017, pz], [0.073, 0.034, 0.094], 0.006);
      k.box('teak', dark, [px, 0.142, pz], [0.07, 0.216, 0.09], 0.006);
    }
  }
  for (let i = -7; i <= 7; i++)
    k.box('teak', i % 3 ? teak : 0x835439, [x, 0.294, z + i * 0.137], [0.833, 0.032, 0.112], 0.004);
  const joint = z + cushions.hinge;
  const back = (y: number, d: number): Point => [
    x,
    cushions.rail + y * Math.cos(tilt) + d * Math.sin(tilt),
    joint - y * Math.sin(tilt) + d * Math.cos(tilt),
  ];
  const seatLength = 1.249 - tilt * 0.095;
  cushion(k, [x, 0.379, z - 1.05 + seatLength / 2], 0.81, 0.138, seatLength, 0, 0xf3e8d1);
  k.box('teak', teak, back(0.019, 0.425), [0.79, 0.038, 0.85], 0.01, -tilt);
  cushion(k, back(0.103, 0.425), 0.81, 0.13, 0.836, -tilt, 0xf4ead5);
  cushion(k, back(0.215, pillow.along), 0.62, 0.102, pillow.length, -tilt, 0x80a29a);
  const side = [
    [0.384, -0.003],
    [0.399, 0.002],
    [0.406, 0.07],
    [0.411, 0.147],
    [0.399, 0.157],
    [0.346, 0.166],
    [0.291, 0.17],
  ] as const;
  headBand(k, back(0, pillow.along), tilt, side, 0.078);
  for (const s of [-1, 1]) {
    const px = x + s * 0.35;
    const [, by, bz] = back(0, 0.636);
    const run = z + 0.972 - bz;
    k.box(
      'metal',
      brass,
      [px, (by + 0.31) / 2, bz + run / 2],
      [0.027, 0.024, Math.hypot(run, by - 0.31)],
      0.006,
      Math.atan2(by - 0.31, run),
    );
    k.add('metal', brass, new T.CylinderGeometry(0.023, 0.023, 0.02, 16).rotateZ(Math.PI / 2), [
      x + s * 0.456,
      0.239,
      joint,
    ]);
  }
}

function teaTable(k: Parts, x: number, z: number, setting = teaSetting) {
  k.contact([x, 0, z], 0.62, 0.68, 0.57);
  k.contact([x, 0, z], 0.42, 0.42, 0.68);
  k.turned(
    'teak',
    0x855638,
    [x, 0, z],
    [
      [0.143, 0],
      [0.149, 0.019],
      [0.139, 0.053],
      [0.059, 0.333],
      [0.064, 0.397],
      [0.078, 0.436],
      [0.181, 0.47],
      [0.214, 0.47],
      [0.216, 0.49],
      [0.21, 0.494],
      [0, 0.494],
    ],
    32,
  );
  k.turned(
    'metal',
    brass,
    [x, 0, z],
    [
      [0.216, 0.474],
      [0.217, 0.476],
      [0.217, 0.48],
      [0.216, 0.482],
    ],
  );
  setting(k, [x, 0.494, z + 0.042]);
}

export function createFurniture(ctx: VehicleContext): T.Group {
  const k = new Parts();
  if (ctx.id === 'selene') {
    ladder(k);
    lounger(k, diveChaise.x, diveChaise.z, diveChaise.slope);
    teaTable(k, 5.655, -4.759);
    planter(k, 6.29, -8.31, 0.88);
  } else {
    k.place(0, -4.746, 0, ladder);
    for (const { x, z, yaw, slope, floor } of alcoveChaises)
      k.place(x, z, yaw, (b) => lounger(b, 0, 0, slope), floor);
    k.place(...alcoveTable, 0, (b) => teaTable(b, 0, 0), plinth);
    for (const { x, z, yaw, slope } of windowChaises)
      k.place(x, z, yaw, (b) => chaise(b, slope, 0xb37a43));
    teaTable(k, ...windowTables[0], coldWater);
    teaTable(k, ...windowTables[1]);
    for (const [x, z] of deckPlanters) planter(k, x, z, 0.821);
    k.place(frontChaise.x, frontChaise.z, frontChaise.yaw, (b) =>
      chaise(b, frontChaise.slope, 0xb47b48),
    );
    k.place(rearChaise.x, rearChaise.z, rearChaise.yaw, (b) => {
      const angle = rearChaise.slope;
      const back = chaise(b, angle, 0xa6734d);
      headBand(
        b,
        back(pillow.along, 0),
        angle,
        [
          [0.316, -0.064],
          [0.339, -0.061],
          [0.394, -0.002],
          [0.4, 0.001],
          [0.4, 0.03],
          [0.396, 0.034],
          [0.298, 0.034],
        ],
        0.065,
      );
      cushion(b, back(pillow.along, 0.081), 0.654, 0.103, pillow.length, -angle, 0x859f92);
    });
    drinks(k);
    hamper(k);
    galleryIvy(k);
    mezzanineUpholstery(k);
    letteredSpines(k);
  }
  return k.finish(ctx);
}
