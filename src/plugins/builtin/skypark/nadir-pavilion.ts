import { Vector3 } from 'three/webgpu';
import { axis, bore, ledge, pitch, shoulder, surface } from '@/plugins/sdk/pool/shaft-parts';
import {
  apertures,
  shellDimensions,
  sill,
  windowTop,
  wingPost,
  wingRake,
} from '@/plugins/sdk/pool/shell-dimensions';
import { veranda } from './nadir-veranda';
import { Frame, turn, type Station } from './nadir-frame';
import { depthBerths, poolBerths } from './pool-berths';
import type { Point, ShipContext } from './spec';

function passage(frame: Frame, [x, y, z]: Point) {
  const p = frame.paint;
  const path = x - 12;
  const r = -z;
  const start = r - 28;
  const end = r + 1.84;
  const middle = (start + end) / 2;
  const length = end - start;
  frame.box(p.iron, 0, [middle, y - 0.31, path], 3.63, 0.62, length);
  frame.box(p.ivory, 0, [middle, y + 3.34, path], 3.65, 0.45, length);
  frame.box(p.iron, 0, [end - 0.08, y + 1.56, path], 3.58, 3.12, 0.16);
  frame.box(p.glass, 0, [end + 0.012, y + 1.62, path], 3.25, 2.64, 0.067);
  for (const s of [-1, 1]) {
    const u = path + s * 1.685;
    const stop = s === 1 ? r - 1.42 : end;
    const center = (start + stop) / 2;
    frame.box(p.iron, 0, [center, y + 1.56, u], 0.17, 3.12, stop - start);
    frame.box(p.glass, 0, [center, y + 1.64, u + s * 0.095], 0.054, 2.45, stop - start);
    const bays = Math.ceil((stop - start) / 3.5);
    for (let i = 1; i <= bays; i++)
      frame.box(
        p.silver,
        0,
        [start + (i * (stop - start)) / bays, y + 1.59, u + s * 0.06],
        0.18,
        3.26,
        0.109,
      );
    frame.box(p.iron, 0, [r + s * 1.426, y + 1.56, path + 1.79], 0.301, 3.12, 0.128);
  }
  frame.box(p.iron, 0, [r + 1.634, y + 1.56, path + 1.72], 0.274, 3.12, 0.331);
  frame.box(p.iron, 0, [r, y - 0.116, path + 1.84], 0.284, 0.232, 2.78);
  frame.box(p.iron, 0, [r, y + 2.99, path + 1.79], 0.3, 0.38, 2.86);
}

function support(frame: Frame, origin: Point) {
  const [x, y, z] = origin;
  const p = frame.paint;
  const r = -z;
  passage(frame, origin);
  for (const s of [-1, 1]) {
    const beam = x + (s === 1 ? 10.45 : -9.54);
    const saddle = x + s * 9.67;
    frame.loft(
      p.slate,
      0,
      [
        [r - 34, y - 15.3, 3.4, 10],
        [r - 30, y - 13.8, 3.5, 14.8],
        [r - 21, y - 7.7, 2.52, 20.8],
        [r - 18, y - 6.18, 2.16, 21.1],
        [r - 10.1, y - 3.6, 1.54, 29.8],
        [r - 8.98, y - 2.28, 1.24, 31.83],
        [r - 8.94, y - 0.51, 1.32, 32.01],
      ],
      beam,
    );
    frame.strut(p.iron, 0, [r - 30, y - 15, beam], [r - 10.42, y - 6.46, beam], 1.36, 1.14);
    frame.strut(p.iron, 0, [r - 10.42, y - 6.46, beam], [r + 6.73, y - 2.36, beam], 0.86, 0.74);
    frame.strut(p.iron, 0, [r - 8.43, y - 0.87, saddle], [r - 20, y + 11, saddle], 0.53, 0.72);
    frame.box(p.iron, 0, [r, y - 0.386, saddle], 0.762, 0.54, 14.36);
    frame.box(p.silver, 0, [r, y - 0.613, saddle + s * 0.357], 0.086, 0.107, 14.24);
    frame.box(p.iron, 0, [r + s * 6.82, y - 0.44, x], 18.71, 0.52, 0.669);
  }
}

function cradle(frame: Frame, [x, y, z]: Point) {
  const p = frame.paint;
  const center = new Vector3(x - axis, y, z);
  const upper = shoulder - pitch;
  const lower = shoulder - pitch * 3;
  for (const h of [upper, lower]) {
    const section = [
      [bore + 0.272, h - 0.075],
      [bore + 0.503, h - 0.432],
      [bore + 0.84, h - 0.496],
      [bore + 1.06, h - 0.335],
      [bore + 1.06, h + 0.335],
      [bore + 0.84, h + 0.496],
      [bore + 0.503, h + 0.432],
      [bore + 0.272, h + 0.075],
    ] as const;
    frame.skin(p.iron, section, { angle: Math.PI, arc: turn / 6, steps: 8, center });
    for (const sign of [-1, 1]) {
      const end = section.map(
        ([r, t]) => [-z - r * Math.cos(turn / 12), y + t, center.x + sign * r * 0.5] as const,
      );
      frame.face(p.iron, 0, sign > 0 ? end.toReversed() : end, 0.72);
      const side = center.x + sign * 3.125;
      const bearing: Station = [-z - 9.59, y + h, side];
      frame.box(p.silver, 0, bearing, 1.29, 1.27, 0.658);
      frame.strut(p.slate, 0, [66.1, y - 12.24, side], bearing, 1.14, 1.01);
    }
  }
}

function circulation(frame: Frame) {
  const rows = Array.from({ length: 43 }, (_, j) => {
    const z = -9.002 + (j * 15.004) / 42;
    return Array.from({ length: 23 }, (_cell, i) => {
      const x = -3.804 + (i * 7.608) / 22;
      const wave =
        0.012 * Math.sin(x * 3.19 + z * 1.06 + Math.sin(z * 0.8)) +
        0.009 * Math.cos(x * 1.631 - z * 4.23) +
        0.007 * Math.sin(x * 6.69 - z * 2.47);
      return new Vector3(x, surface + wave, z);
    });
  });
  frame.ribbon(frame.paint.glazing, rows);
}

function basin(frame: Frame, deep: boolean, bottom: number) {
  const p = frame.paint;
  for (const s of [-1, 1]) {
    frame.box(p.ivory, 0, [-axis, bottom / 2, s * 3.92], 0.24, -bottom, 15.48);
    frame.box(p.ivory, 0, [-axis + s * 7.62, bottom / 2], 7.62, -bottom, 0.24);
    frame.box(p.ivory, 0, [-axis, -0.236, s * 5.5], 3.4, 0.472, 15);
  }
  frame.box(p.ivory, 0, [9.5, -0.236], 14.4, 0.472, 1);
  frame.box(p.ivory, 0, [-8, -0.236], 14.4, 0.472, 4);
  circulation(frame);
  if (!deep) {
    frame.face(p.glazing, 0, [
      [9, bottom, -3.82],
      [9, bottom, 3.82],
      [-6, bottom, 3.82],
      [-6, bottom, -3.82],
    ]);
    return;
  }
  const corners = [
    [9.08, 3.89],
    [-6.08, 3.89],
    [-6.08, -3.89],
    [9.08, -3.89],
  ] as const;
  for (let q = 0; q < 4; q++) {
    const [a, b] = corners[q]!,
      [c, d] = corners[(q + 1) % 4]!;
    const edge = (i: number): Station => [a + ((c - a) * i) / 12, bottom, b + ((d - b) * i) / 12];
    const lip = (i: number): Station => {
      const angle = ((q + 0.5) * turn) / 4 + (i * turn) / 48;
      return [-axis + 3.83 * Math.cos(angle), bottom, 3.83 * Math.sin(angle)];
    };
    for (let i = 0; i < 12; i++)
      frame.face(p.ivory, 0, [lip(i), edge(i), edge(i + 1), lip(i + 1)], 0.69);
  }
}

function visor(frame: Frame, out: number) {
  const p = frame.paint;
  const curve = [
    [7.201, 3.789, 0.34],
    [7.335, 3.89, 0.64],
    [7.374, 3.997, 0.93],
    [7.347, 4.113, 0.94],
    [7.257, 5.238, 1],
    [7.128, 5.418, 0.967],
    [6.787, 5.536, 1],
    [6.205, 5.637, 1],
    [3.601, 5.79, 0.966],
    [0.015, 5.87, 1],
    [-3.611, 5.806, 1],
    [-6.176, 5.63, 0.97],
    [-7.042, 5.49, 1],
    [-7.172, 5.441, 0.92],
    [-7.268, 5.356, 0.86],
    [-7.306, 5.27, 0.63],
  ] as const;
  const end = 10.172;
  const pressureRib = (apertures[1][1] + apertures[2][0]) / 2;
  const seams = [
    -end,
    -10.062,
    -10.021,
    -pressureRib - 0.023,
    -pressureRib + 0.023,
    pressureRib - 0.023,
    pressureRib + 0.023,
    10.021,
    10.062,
    end,
  ];
  for (let i = 1; i < curve.length; i++) {
    const [a, h, shade] = curve[i - 1]!,
      [b, k, tone] = curve[i]!;
    for (let j = 1; j < seams.length; j++) {
      const left = seams[j - 1]!,
        right = seams[j]!;
      const light = j % 2 === 0 ? 0.192 : j === 5 ? 0.978 : 1;
      frame.face(
        p.ivory,
        out,
        [
          [a, h, left],
          [b, k, left],
          [b, k, right],
          [a, h, right],
        ],
        [shade * light, tone * light, tone * light, shade * light],
      );
    }
    for (const s of [-1, 1]) {
      const t = s * end;
      const cap: Station[] = [
        [7.07, 5.269, t],
        [a, h, t],
        [b, k, t],
      ];
      frame.face(p.ivory, out, s > 0 ? cap : cap.toReversed(), 0.76);
    }
  }
}

function lounge(frame: Frame, out: number, height: number) {
  const p = frame.paint;
  frame.box(p.ivory, 0, [0, height + 0.026], 14.51, 0.077, 20.334);
  frame.box(p.ivory, 0, [0, height / 2, 7.074], 0.314, height + 0.02, 20.05);
  for (const s of [-1, 1])
    frame.box(p.ivory, 0, [s * 10.079, height / 2], 14.449, height + 0.01, 0.193);
  frame.box(p.ivory, 0, [0, (height + 2.782) / 2, 6.119], 1.812, height - 2.782, 19.98);
  frame.face(
    p.ivory,
    out,
    [
      [-5.209, 2.78, -10],
      [-5.209, height, -10],
      [-5.209, height, 10],
      [-5.209, 2.78, 10],
    ],
    0.107,
  );
  veranda(frame, height);
}

function gallery(frame: Frame, height: number) {
  const p = frame.paint;
  const out = -turn / 4;
  const high = windowTop(height);
  visor(frame, out);
  lounge(frame, out, height);
  frame.box(p.ivory, out, [6.74, sill / 2 - 0.01], 20.003, sill + 0.021, 1.116);
  const rake = wingRake('nadir');
  const inner = -wingPost.anchor - wingPost.depth;
  const head = inner - rake;
  frame.box(
    p.ivory,
    out,
    [(7.272 + head) / 2, (high + height) / 2],
    20.003,
    height - high + 0.001,
    7.272 - head,
  );
  for (const side of [-1, 1]) {
    for (const [a, b, run] of [
      [apertures[1][1], apertures[2][0], rake],
      [apertures[2][1], 10, rake * 0.7],
    ] as const) {
      const rib = (t: number): Station[] => [
        [7.272, 0, t],
        [7.272, wingPost.height, t],
        [inner - run, wingPost.height, t],
        [inner, 0, t],
      ];
      const near = rib(side > 0 ? a : -b),
        far = rib(side > 0 ? b : -a);
      for (const i of [0, 2]) {
        frame.face(p.ivory, out, [near[i]!, near[i + 1]!, far[i + 1]!, far[i]!]);
      }
      frame.face(p.ivory, out, near.toReversed());
      frame.face(p.ivory, out, far);
    }
  }
  for (const [start, end] of apertures) {
    const rim = (r: number, t: number, y: number): Station[] => [
      [r, sill - y, start - t],
      [r, high + y, start - t],
      [r, high + y, end + t],
      [r, sill - y, end + t],
    ];
    const pane = rim(7.16, -0.025, -0.025);
    const inset = rim(7.32, 0, 0);
    const flange = rim(7.32, 0.053, 0.051);
    const backing = rim(7.239, 0.053, 0.051);
    frame.face(p.glazing, out, pane);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      frame.face(p.ivory, out, [inset[i]!, inset[j]!, pane[j]!, pane[i]!], 0.086);
      frame.face(p.ivory, out, [flange[i]!, flange[j]!, inset[j]!, inset[i]!], 0.22);
      frame.face(p.ivory, out, [backing[i]!, backing[j]!, flange[j]!, flange[i]!], 0.13);
    }
  }
}

function substitute(ctx: ShipContext, frame: Frame, deep: boolean) {
  const berth = deep ? depthBerths.nadir : poolBerths.nadir;
  support(frame, berth.origin);
  if (deep) cradle(frame, berth.origin);
  const shell = new Frame(ctx, frame.paint);
  const { height, bottom } = shellDimensions(ctx);
  basin(shell, deep, deep ? ledge : bottom);
  gallery(shell, height);
  const proxy = shell.assemble();
  proxy.name = deep ? 'Dive shaft shell' : 'Panorama pool shell';
  proxy.position.fromArray(berth.origin);
  proxy.rotation.y = berth.yaw;
  return proxy;
}
export function pavilions(ctx: ShipContext, frame: Frame) {
  return [substitute(ctx, frame, false), substitute(ctx, frame, true)] as const;
}
