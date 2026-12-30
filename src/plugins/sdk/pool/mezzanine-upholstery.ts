import * as T from 'three/webgpu';
import { circle, patch, type Point, type Parts } from './furniture-parts';
import { clubFloor, loungeOffset, plinth } from './gallery-plan';
import { journal, plant } from './mezzanine-lounge-objects';
import { writingSet } from './mezzanine-postcard';
import { deskJournal } from './mezzanine-lounge-library';
import { teaSetting } from './poolside-tea';
import { teaLamps } from './club-lanterns';

export const chairX = 6.592;
export const tableX = 6.539;
export const chairs = [
  [-7.401, -0.18, 0x769e92, 0xf2ddba],
  [-2.669, -0.203, 0xc38660, 0xe5bf95],
  [-0.852, 0.134, 0xc38660, 0xe5bf95],
  [4.137, -0.14, 0x769e92, 0xf2ddba],
  [5.774, 0.259, 0x769e92, 0xf2ddba],
] as const;
export const tables = [
  [teaLamps.centers[0], 'tea'],
  [teaLamps.centers[1], 'reading'],
  [teaLamps.centers[2], 'folio'],
] as const;

const origin: Point = [0, 0, 0];

function tub(k: Parts, tint: number) {
  const ribs = 34;
  const sections = Array.from({ length: ribs + 1 }, (_, i) => {
    const t = T.MathUtils.clamp((i - 2) / (ribs - 4), 0, 1) * 2 - 1;
    const a = t * 2.11;
    const end = (Math.max(2 - i, i - ribs + 2, 0) * Math.PI) / 4;
    const h = 0.597 + 0.306 * (0.5 + 0.5 * Math.cos(Math.PI * t));
    const rim = 0.35 + 0.037 * (h - 0.597);
    const wrap = Math.sign(t) * 0.026 * Math.sin(end);
    const squeeze = 0.017 * (1 - Math.cos(end));
    const panel = Math.cos(10 * Math.PI * t);
    const section = [
      [0.347, 0.287, 0.48],
      [0.374, 0.373, 0.94],
      [rim + 0.022, h - 0.047, 0.97],
      [rim + 0.016, h - 0.018, 1],
      [rim + 0.006, h - 0.005, 0.88],
      [rim + 0.001, h - 0.004, 0.42],
      [rim + 0.003, h, 1.22],
      [rim - 0.003, h + 0.001, 1.18],
      [rim - 0.006, h - 0.003, 0.46],
      [rim - 0.039, h - 0.002, 1],
      [rim - 0.065, h - 0.016, 1],
      [rim - 0.079, h - 0.043, 0.97],
      [0.273 + 0.005 * panel, 0.475, 0.75 + 0.08 * panel],
      [0.285, 0.412, 0.46],
      [0.286, 0.299, 0.29],
    ] as const;
    let along = 0;
    return section.map(([r, y, gain], j) => {
      const prior = section[j - 1];
      if (prior) along += Math.hypot(r - prior[0], y - prior[1]);
      r -= T.MathUtils.clamp((r - 0.323) / 0.031, -1, 1) * squeeze;
      y -= squeeze * (1 - (2 * (h - y)) / (h - 0.287));
      const p: Point = [
        r * Math.cos(a) - wrap * Math.sin(a),
        y,
        r * Math.sin(a) + wrap * Math.cos(a),
      ];
      return { p, along, gain };
    });
  });
  const n = sections[0]!.length - 1;
  const body = patch(n, ribs, (u, v) => sections[Math.round(v * ribs)]![Math.round(u * n)]!.p);
  const shade: number[] = [];
  const uv = body.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    const v = uv.getY(i);
    const { along, gain } = sections[Math.round(v * ribs)]![Math.round(uv.getX(i) * n)]!;
    uv.setXY(i, along, v * 1.43);
    shade.push(gain, gain, gain);
  }
  body.setAttribute('color', new T.Float32BufferAttribute(shade, 3));
  k.add('linen', tint, body, origin);
  for (const i of [0, ribs]) {
    const tip = patch(1, n / 2, (u, v) => {
      const j = Math.round((v * n) / 2);
      return sections[i]![(i === 0) === (u === 0) ? j : n - j]!.p;
    });
    const pos = tip.getAttribute('position');
    for (let j = 0; j < pos.count; j++) tip.getAttribute('uv').setXY(j, pos.getZ(j), pos.getY(j));
    k.add('linen', tint, tip, origin);
  }
}

function pad(k: Parts, tint: number) {
  const profile = [
    [0.878, 0.304, 0.31],
    [0.97, 0.321, 0.74],
    [1, 0.379, 0.98],
    [0.982, 0.402, 0.931],
    [0.97, 0.41, 0.49],
    [0.98, 0.412, 0.94],
    [0.977, 0.417, 1.03],
    [0.961, 0.419, 0.55],
    [0.935, 0.424, 0.98],
    [0.847, 0.437, 1],
    [0.59, 0.444, 1],
    [0.32, 0.439, 1],
    [0, 0.436, 0.99],
  ] as const;
  const steps = profile.length - 1;
  const seat = patch(36, steps, (u, v) => {
    const a = u * circle;
    const [r, y] = profile[Math.round(v * steps)]!;
    const nose = T.MathUtils.smoothstep(-Math.cos(a), 0.36, 0.94);
    const tuck = 0.00155 * Math.cos(a * 11) * r ** 5;
    const radius = r * (0.287 + 0.072 * nose) + tuck;
    return [radius * Math.cos(a), y + tuck, -radius * Math.sin(a)];
  });
  const pos = seat.getAttribute('position'),
    uv = seat.getAttribute('uv');
  const rgb: number[] = [];
  for (let j = 0; j < pos.count; j++) {
    const [r, y, gain] = profile[Math.round(steps * uv.getY(j))]!;
    const radius = 1 + Math.max(0, 0.407 - y) / 0.299;
    const x = pos.getX(j);
    uv.setXY(j, x * radius, pos.getZ(j) * radius);
    const ao =
      1 - 0.61 * T.MathUtils.smoothstep(r, 0.74, 1) * T.MathUtils.smoothstep(x, -0.245, -0.12);
    const w = gain * ao;
    rgb.push(w, w, w);
  }
  seat.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
  k.add('linen', tint, seat, origin);
}

export function mezzanineUpholstery(k: Parts) {
  plant(k, [loungeOffset + 6.576, clubFloor, -8.311], 0.43);
  plant(k, [loungeOffset + 6.576, clubFloor, 6.611], 2.27);
  for (const [x, y, z] of [
    [6.956, plinth, 2.414],
    [6.962, plinth, 6.15],
    [6.94, plinth, -8.34],
    [4.564, clubFloor, -10.296],
    [7.012, clubFloor, 8.445],
    [3.11, 0, -11.698],
    [-5.775, 0, -10.78],
  ] as const)
    plant(k, [x, y, z], Math.abs(z));

  for (const [z, yaw, frame, seat] of chairs) {
    k.place(
      loungeOffset + chairX,
      z,
      -yaw,
      (b) => {
        tub(b, frame);
        pad(b, seat);
        b.contact(origin, 1.05, 1.05, 0.38);
        for (const x of [-1, 1])
          for (const s of [-1, 1])
            b.contact([(x * 0.272) / Math.SQRT2, 0, (s * 0.272) / Math.SQRT2], 0.117, 0.117, 0.79);
      },
      clubFloor,
    );
  }
  deskJournal(k);
  for (const [z, setting] of tables) {
    const x = tableX + loungeOffset;
    k.contact([x, clubFloor, z], 0.595, 0.595, 0.68);
    k.contact([x, clubFloor, z], 0.447, 0.447, 0.64);
    const top = clubFloor + 0.556;
    if (setting === 'folio') {
      k.contact([x + 0.035, top, z - 0.015], 0.418, 0.33, 0.66);
      k.place(x + 0.035, z - 0.015, 0, writingSet, top + 0.042);
    } else {
      const reading = setting === 'reading';
      if (reading) {
        k.contact([x + 0.01, top, z - 0.087], 0.309, 0.376, 0.68);
        journal(k, x + 0.01, 0.556, z - 0.087, 0.18);
      }
      teaSetting(k, [x - 0.043, top, z + (reading ? 0.143 : 0.023)], 0xfff4da);
    }
  }
}
