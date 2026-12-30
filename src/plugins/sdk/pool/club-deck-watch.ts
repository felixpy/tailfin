import * as T from 'three/webgpu';
import { bevel } from './club-lockers-stock';
import { circle, patch, type Parts, type Point } from './furniture-parts';

const centre: Point = [0, 0, 0];
const gold = 0xe1bd86;
const hide = 0xd48b52;

function strap(k: Parts, side: number) {
  const rows: [number, number, number, number][] = [
    [20, 9.9, 3.6, 0],
    [23, 9.9, 3.55, 0],
    [27, 9.8, 3, 0],
    [39, 9.6, 1.3, 0],
    [46, 9.4, 1.1, 0],
    [57, 9.3, 1.1, 0],
  ];
  if (side < 0) {
    rows.push([70, 9.2, 0, 0], [83, 9.1, 0, 0], [92, 9, 0.45, 0], [96, 9, 0.7, 0]);
  } else {
    rows.push([66, 9, 0, 0]);
    for (let j = 0; j < 7; j++) {
      for (let i = 0; i <= 4; i++) {
        const a = (i * Math.PI) / 4;
        rows.push([72 + j * 6.5 - Math.cos(a) * 1.35, 9, 0, Math.sin(a) * 1.35]);
      }
    }
    rows.push([118, 8.9, 0.34, 0], [122, 8.3, 1.05, 0], [125, 5, 2, 0], [127, 1.3, 2.87, 0]);
  }
  const last = rows.length - 1;
  for (const edge of [-1, 1]) {
    const band = patch(6, last, (u, v) => {
      const [z, r, h, hole] = rows[Math.round((side * edge < 0 ? v : 1 - v) * last)]!;
      const [x, y] = [
        [hole, 3.28],
        [Math.max(r * 0.49, r - 1.55), 3.28],
        [r - 0.52, 3.08],
        [r, 2.57],
        [r, 0.53],
        [r - 0.52, 0],
        [hole, 0],
      ][Math.round(6 * u)]! as [number, number];
      return [edge * x, y + h, side * z];
    });
    const normals = band.getAttribute('normal');
    for (let j = 0; j <= last; j++) {
      const i = side * edge < 0 ? j : last - j;
      const a = rows[Math.max(i - 1, 0)]!,
        b = rows[Math.min(i + 1, last)]!;
      const slope = Math.atan2(a[2] - b[2], b[0] - a[0]);
      normals.setXYZ(j * 7, 0, Math.cos(slope), side * Math.sin(slope));
      normals.setXYZ(
        j * 7 + 1,
        edge * Math.sin(0.066),
        Math.cos(slope) * Math.cos(0.066),
        side * Math.sin(slope) * Math.cos(0.066),
      );
    }
    k.add('ceramic', hide, band.scale(0.001, 0.001, 0.001), centre);
    for (let stitch = 24; stitch < (side > 0 ? 121 : 93); stitch += 3.5) {
      const thread = patch(2, 2, (u, v) => {
        const z = stitch + (v - 0.5) * 2.7;
        const j = rows.findIndex(([s]) => s >= z);
        const [a, r, h] = rows[j - 1]!;
        const [b, radius, height] = rows[j]!;
        const t = (z - a) / (b - a);
        const x = edge * (r + t * (radius - r) - 1.93 + 0.23 * (v - 0.5)) + side * (0.5 - u) * 0.47;
        const y = h + t * (height - h) + 3.28 + (u === 0.5 ? 0.21 : 0.02) - (v === 0.5 ? 0 : 0.113);
        return [x, y, side * z];
      });
      k.add('ceramic', 0xf4cd91, thread.scale(0.001, 0.001, 0.001), centre);
    }
  }
  for (const [z, r, h] of [rows[0]!, rows[last]!]) {
    k.add('ceramic', hide, bevel(0.002 * r, 0.0031, 0.001, 0.00046), [
      0,
      (h + 1.56) * 0.001,
      side * z * 0.001,
    ]);
  }
  if (side > 0) {
    for (let i = 0; i < 7; i++) {
      const bore = patch(8, 1, (u, v) => [
        0.00135 * Math.sin(circle * u),
        0.00328 * (1 - v),
        0.00135 * Math.cos(circle * u),
      ]);
      k.add('ceramic', 0x643220, bore, [0, 0, 0.072 + i * 0.0065]);
    }
  }
}

function clasp(k: Parts) {
  for (const z of [-0.0428, -0.053]) {
    for (const side of [-1, 1])
      k.add('ceramic', 0xa75732, bevel(0.0014, 0.0086, 0.0056, 0.00062), [
        side * 0.0101,
        0.0043,
        z,
      ]);
    for (const y of [0.00055, 0.00805])
      k.add('ceramic', 0xa75732, bevel(0.02, 0.0011, 0.0056, 0.00043), [0, y, z]);
  }
  for (const side of [-1, 1])
    k.add(
      'metal',
      gold,
      bevel(0.0021, 0.0023, 0.0135, 0.00065),
      [side * 0.0102, 0.0019, -0.1006],
      -0.117,
    );
  k.add('metal', gold, bevel(0.021, 0.0023, 0.002, 0.00063), [0, 0.00115, -0.10655]);
  k.add('metal', gold, bevel(0.0014, 0.0016, 0.0128, 0.00052), [0, 0.00359, -0.1009], -0.092);
  k.contact([0, 0, -0.106], 0.034, 0.009, 0.65);
}

function dial(k: Parts) {
  k.turned(
    'metal',
    gold,
    centre,
    [
      [0.015, 0],
      [0.018, 0.0014],
      [0.0196, 0.0029],
      [0.0196, 0.0089],
      [0.0192, 0.0095],
      [0.0188, 0.0112],
      [0.018, 0.0119],
      [0.0169, 0.012],
      [0.0165, 0.0116],
      [0.0165, 0.009],
    ],
    40,
  );
  k.turned(
    'ceramic',
    0xfbeacf,
    centre,
    [
      [0.01655, 0.009],
      [0, 0.009],
    ],
    40,
  );
  for (let i = 0; i < 12; i++) {
    const a = (i * circle) / 12;
    const length = i % 3 ? 0.0023 : 0.0038;
    const mark = new T.BoxGeometry(i % 3 ? 0.00075 : 0.00135, 0.00032, length);
    k.add('metal', 0x594332, mark.translate(0, 0.00916, -0.0152 + length * 0.5).rotateY(a), centre);
  }
  for (const [angle, length, width, height, tint] of [
    [1, 0.0092, 0.0014, 0.00953, 0x112736],
    [-0.847, 0.013, 0.00093, 0.00985, 0x112736],
    [-3.55, 0.014, 0.00036, 0.01017, 0xbe4625],
  ] as const) {
    const hand = new T.BoxGeometry(width, 0.00032, length + 0.003);
    k.add(
      'ceramic',
      tint,
      hand.translate(0, height, (0.003 - length) * 0.5).rotateY(angle),
      centre,
    );
  }
  k.turned(
    'metal',
    gold,
    centre,
    [
      [0.00116, 0.009],
      [0.00116, 0.0105],
      [0, 0.0107],
    ],
    12,
  );
  k.turned(
    'glass',
    0xc3e5e6,
    centre,
    [
      [0.0167, 0.0115],
      [0.015, 0.01225],
      [0.011, 0.01266],
      [0, 0.01296],
    ],
    32,
  );
  const crown = new T.CylinderGeometry(0.0026, 0.0026, 0.0036, 16).rotateZ(Math.PI / 2);
  k.add('metal', gold, crown, [0.0206, 0.0058, 0]);
  for (const side of [-1, 1]) {
    for (const x of [-0.011, 0.011]) {
      const lug = bevel(0.0032, 0.0049, 0.0104, 0.00081).rotateX(side * 0.256);
      k.add('metal', gold, lug, [x, 0.0063, side * 0.0186]);
    }
    k.add('metal', gold, new T.CylinderGeometry(0.0013, 0.0013, 0.0255, 10).rotateZ(Math.PI / 2), [
      0,
      0.005,
      side * 0.0216,
    ]);
  }
}

function watch(k: Parts) {
  k.contact(centre, 0.061, 0.065, 0.85);
  for (const side of [-1, 1]) {
    k.contact([0, 0, side * 0.046], 0.035, 0.091, 0.66);
    k.contact([0, 0, side * (side > 0 ? 0.093 : 0.079)], 0.031, side > 0 ? 0.093 : 0.051, 0.77);
    strap(k, side);
  }
  clasp(k);
  dial(k);
}

export function wristwatch(k: Parts, top: number) {
  k.place(-0.073, 0.009, 0.252, watch, top);
}
