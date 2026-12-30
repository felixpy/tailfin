import { freightRail } from './capsule-berth';
import { forwardClevis } from './ship-cradle';
import { returnLine } from './ship-freight-bend';
import {
  iron,
  ivory,
  ochre,
  polar,
  pt,
  steel,
  tau,
  white,
  type V,
  type Yard,
} from './ship-fabrication';

const carbon = 0x1b2022,
  basalt = 0x373b3d,
  nickel = 0x989c9a;
const signal = 0xcb4924,
  copper = 0xa3552f;
const mid = freightRail.centerZ;
const frames = [-1420, -60, 1270];

function pressureVessel(y: Yard, origin: V) {
  const { oxide, alloy, enamel, blanket, foil } = y;
  const o = { origin, tiles: 10 };
  oxide.revolve(
    carbon,
    [
      [-2310, 0],
      [-2310, 195],
      [-2200, 310],
      [-2040, 403],
      [-1770, 447],
      [-1470, 454],
      [1510, 454],
      [1840, 414],
      [2150, 286],
      [2240, 216],
      [2240, 0],
    ],
    40,
    o,
  );
  for (let i = 0; i < 10; i++) {
    const a = (i * tau) / 10;
    const wedge = { origin, angle: a - tau / 20 + 0.006, span: tau / 10 - 0.012 };
    blanket.revolve(
      i % 4 === 1 ? ivory : white,
      [
        [-2314, 193, 0.51],
        [-2275, 272],
        [-2200, 352],
        [-2070, 418],
        [-1910, 458],
        [-1830, 466],
      ],
      4,
      wedge,
    );
    const b = a - tau / 20;
    alloy.bar(iron, polar(b, 347, -2200).add(origin), polar(b, 413, -2070).add(origin), 9);
    alloy.bar(iron, polar(b, 413, -2070).add(origin), polar(b, 461, -1840).add(origin), 9);
    alloy.block(basalt, polar(b, 414, -2066).add(origin), 24, 34, 42, b);
    alloy.block(steel, polar(b, 462, -1906).add(origin), 27, 61, 92, b);
    if (i % 2 === 0) {
      oxide.block(carbon, polar(a, 450, -1940).add(origin), 31, 113, 67, a);
      alloy.block(nickel, polar(a, 461, -1955).add(origin), 24, 95, 29, a);
      y.lit.block(0xf7cc91, polar(a, 466, -1925).add(origin), 13, 68, 15, a);
    }
  }
  enamel.revolve(
    ivory,
    [
      [-1840, 451],
      [-1840, 466],
      [-1810, 472],
      [-1652, 477],
      [-1652, 449],
    ],
    40,
    o,
  );
  enamel.band(signal, -1814, 478, 52, 38, 40, o);
  enamel.band(ivory, -1630, 476, 43, 32, 40, o);
  alloy.band(steel, -1564, 470, 65, 32, 40, o);
  blanket.revolve(
    ivory,
    [
      [1350, 451],
      [1350, 474],
      [1550, 468],
      [1700, 449],
      [1790, 417, 0.52],
    ],
    40,
    o,
  );
  foil.revolve(
    steel,
    [
      [1760, 452],
      [1930, 395],
      [2090, 335],
      [2175, 275],
    ],
    40,
    o,
  );
  alloy.band(basalt, 1770, 461, 92, 72, 40, o);
  alloy.band(copper, 1829, 449, 36, 60, 40, o);
  alloy.band(iron, 2122, 346, 64, 88, 40, o);
  for (let i = 0; i < 10; i++) {
    const a = (tau * i) / 10;
    alloy.bar(nickel, polar(a, 443, 1802).add(origin), polar(a, 335, 2135).add(origin), 16);
    alloy.block(iron, polar(a, 428, 1852).add(origin), 53, 78, 101, a);
    enamel.block(i % 2 ? ivory : signal, polar(a, 461, 1838).add(origin), 24, 59, 64, a);
  }
  for (const [lo, hi] of [
    [-1340, -139],
    [20, 1191],
  ] as const) {
    for (let i = 0; i < 10; i++) {
      const a = ((i - 0.5) * tau) / 10;
      const trim = i === 2 || i === 3;
      const tint = trim ? iron : i % 3 === 0 ? white : ivory;
      const r = trim ? 460 : 475;
      blanket.revolve(
        tint,
        [
          [lo, 448, 0.33],
          [lo + 27, r, 0.82],
          [lo + 373, r],
          [hi - 334, r],
          [hi - 22, r, 0.87],
          [hi, 447, 0.4],
        ],
        4,
        { origin, angle: a + 0.011, span: tau / 10 - 0.022 },
      );
      const b = a + tau / 10;
      alloy.bar(iron, polar(b, 458, lo - 8).add(origin), polar(b, 458, hi + 8).add(origin), 12);
    }
  }
}

function lock(y: Yard, origin: V, end: number) {
  const { oxide, alloy, enamel, lit } = y;
  const front = end < 0;
  const z = front ? -2310 : 2210;
  const o = { origin };
  const point = (a: number, r: number, d: number) => polar(a, r, z + end * d).add(origin);
  const lip: [number, number][] = [
    [-63, 243],
    [-22, 271],
    [36, 271],
    [65, 255],
    [65, 199],
    [37, 187],
    [0, 187],
  ];
  const section = lip.map(([d, r]) => [z + end * d, r] as const);
  alloy.revolve(nickel, front ? section.toReversed() : section, 32, o);
  oxide.band(carbon, z + end * 4, 289, 41, 44, 32, o);
  enamel.band(front ? iron : signal, z + end * 51, 269, 20, 30, 32, o);
  const cap: [number, number][] = [
    [z + end * 37, 190],
    [z + end * 43, 174],
    [z + end * 43, 148],
    [z + end * 19, 130],
    [z + end * 19, 0],
  ];
  oxide.revolve(basalt, front ? cap.toReversed() : cap, 32, o);
  alloy.band(iron, z + end * 48, 172, 28, 23, 32, o);
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12;
    const jaw = i % 3 === 0;
    oxide.block(carbon, point(a, 248, 47), jaw ? 112 : 66, jaw ? 91 : 49, jaw ? 136 : 66, a);
    alloy.block(
      jaw ? steel : iron,
      point(a, 248, jaw ? 111 : 76),
      jaw ? 94 : 58,
      jaw ? 72 : 42,
      42,
      a,
    );
    if (jaw) {
      enamel.block(front ? nickel : ivory, point(a, 281, 136), 28, 58, 26, a);
      lit.block(0xffc285, point(a, 226, 134), 14, 51, 12, a);
    }
  }
  for (const side of [-1, 1]) {
    alloy.block(iron, pt(side * 55, 0, z + end * 29).add(origin), 102, 159, 19);
    enamel.block(ivory, pt(side * 53, 0, z + end * 40).add(origin), 88, 28, 12);
  }
}

function cargoDoor(y: Yard, origin: V, a: number, z: number, marks: number) {
  const { alloy, enamel, oxide, lit } = y;
  const at = (r: number, s: number, d: number) => polar(a, r, z + d, s).add(origin);
  const ring = (r: number, h: number, w: number, c: number) => [
    at(r, c - h, -w),
    at(r, h - c, -w),
    at(r, h, c - w),
    at(r, h, w - c),
    at(r, h - c, w),
    at(r, c - h, w),
    at(r, -h, w - c),
    at(r, -h, c - w),
  ];
  let last = ring(388, 242, 491, 86);
  for (const [r, h, w, c, tint] of [
    [486, 232, 476, 83, basalt],
    [511, 209, 451, 78, nickel],
    [511, 192, 438, 73, steel],
    [499, 184, 426, 70, carbon],
    [502, 172, 413, 63, basalt],
    [508, 167, 407, 57, ivory],
  ] as const) {
    const next = ring(r, h, w, c);
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      alloy.face(tint, last[i]!, last[j]!, next[j]!, next[i]!);
    }
    last = next;
  }
  for (let i = 1; i < 7; i += 2) oxide.face(carbon, last[0]!, last[i]!, last[i + 1]!, last[i + 2]!);
  for (const s of [-1, 1]) {
    const d = s * 198;
    y.blanket.block(s === 1 ? white : ivory, at(512, 0, d), 18, 292, 381, a);
    alloy.block(iron, at(522, 0, s * 30), 11, 285, 21, a);
    for (const b of [-1, 1]) {
      alloy.block(iron, at(509, 204 * b, d), 33, 36, 317, a);
      alloy.bar(nickel, at(529, 204 * b, d - 145), at(529, 204 * b, d + 145), 10);
      for (const off of [-131, 131]) alloy.block(basalt, at(526, 204 * b, d + off), 45, 63, 28, a);
      for (const off of [-95, 0, 95]) alloy.block(steel, at(523, b * 74, d + off), 11, 15, 27, a);
      oxide.block(carbon, at(523, b * 121, s * 237), 14, 24, 201, a);
      enamel.block(b === 1 ? copper : nickel, at(531, b * 121, s * 227), 13, 13, 146, a);
    }
    alloy.block(basalt, at(516, 0, s * 439), 51, 176, 46, a);
    for (const b of [-1, 1]) {
      enamel.block(ochre, at(533, 69 * b, s * 427), 43, 26, 84, a);
      alloy.block(steel, at(532, 69 * b, s * 374), 32, 18, 48, a);
    }
    lit.block(0xffd4a3, at(543, 0, s * 440), 16, 81, 16, a);
  }
  for (let i = 0; i < marks; i++) {
    const d = 201 + (i - (marks - 1) / 2) * 90;
    const stripe = (r: number) =>
      [at(r, -88, d - 52), at(r, 88, d - 4), at(r, 88, d + 52), at(r, -88, d + 4)] as const;
    const top = stripe(525),
      base = stripe(517);
    enamel.face(signal, ...top);
    for (let j = 0; j < 4; j++) {
      const k = (j + 1) % 4;
      enamel.face(copper, base[j]!, base[k]!, top[k]!, top[j]!);
    }
  }
  oxide.block(basalt, at(522, 0, -247), 16, 137, 205, a);
  for (let i = 0; i < 7; i++) alloy.block(nickel, at(533, 0, -324 + 26 * i), 18, 119, 10, a);
}

function exchanger(y: Yard, origin: V, side: number) {
  const { oxide, alloy, enamel } = y;
  const a = -Math.PI / 2 - side * 0.66;
  const at = (r: number, z: number, t = 0) => polar(a, r, z, t).add(origin);
  for (const center of [-743, 602]) {
    const stagger = center < 0 ? 1 : -1;
    const inset = center + 131 * stagger;
    oxide.block(basalt, at(467, center), 64, 255, 987, a);
    alloy.block(nickel, at(494, inset), 27, 239, 685, a);
    oxide.block(carbon, at(507, inset), 31, 192, 629, a);
    for (let i = 0; i < 15; i += 2) {
      const z = inset + 42 * (i - 7);
      alloy.block(i % 5 === 2 ? steel : iron, at(530, z), 47, 181, 15, a);
      alloy.block(nickel, at(552, z), 8, 152, 9, a);
    }
    const trunk = center - 352 * stagger;
    y.foil.block(steel, at(508, trunk), 77, 227, 237, a);
    for (const t of [-1, 1]) {
      alloy.block(steel, at(514, trunk + t * 81), 103, 247, 24, a);
      alloy.bar(iron, at(523, inset - 327, 113 * t), at(523, inset + 327, 113 * t), 16);
      for (const edge of [-1, 1]) {
        const z = inset + edge * 328;
        alloy.block(nickel, at(529, z, 111 * t), 70, 34, 55, a);
        enamel.block(edge === stagger ? copper : ivory, at(558, z, 111 * t), 22, 21, 33, a);
      }
    }
  }
}

function services(y: Yard, origin: V, side: number) {
  const { alloy, oxide, enamel } = y;
  for (const a of [-Math.PI / 2, -Math.PI / 2 + side * 0.79]) {
    const at = (r: number, z: number, t = 0) => polar(a, r, z, t).add(origin);
    const seats = [-1160, -704, freightRail.saddleZ, 216, 647, 1024];
    const launchSide = side < 0 && a === -Math.PI / 2;
    for (const t of [-51, 51]) {
      const tint = t > 0 ? nickel : iron;
      const r = 18;
      if (launchSide) returnLine(y, at(552, 0, t), tint, seats);
      else alloy.bar(tint, at(552, -1542, t), at(552, 1485, t), r, 8);
      for (const end of [-1, 1]) {
        if (launchSide && end < 0) continue;
        const z = end === 1 ? 1485 : -1542;
        alloy.bar(tint, at(552, z, t), at(459, z + end * 93, t), r, 8);
        alloy.block(basalt, at(548, z, t), 52, 48, 62, a);
        alloy.block(steel, at(552, z - 41 * end, t), 2 * r + 10, 2 * r + 10, 25, a);
      }
    }
    for (const z of seats) {
      oxide.block(basalt, at(497, z), 69, 163, 58, a);
      if (z !== freightRail.saddleZ) {
        alloy.block(0x58616a, at(533, z), 21, 152, 41, a);
        if (launchSide && z < 0) continue;
        for (const t of [-51, 51]) {
          alloy.revolve(
            0x777f83,
            [
              [-22, 17],
              [-22, 22],
              [-18, 25],
              [18, 25],
              [22, 22],
              [22, 17],
            ],
            12,
            { origin: at(552, z, t) },
          );
        }
        continue;
      }
      alloy.block(nickel, at(537, z), 27, 189, 43, a);
      for (const t of [-84, 84]) alloy.block(iron, at(555, z, t), 66, 22, 36, a);
      enamel.block(
        steel,
        at(freightRail.saddleRadius, z),
        freightRail.saddleThickness,
        freightRail.saddleWidth,
        28,
        a,
      );
    }
    for (const z of [-1650, 1592]) {
      alloy.block(iron, at(473, z), 87, 193, 89, a);
      enamel.block(ochre, at(509, z), 32, 148, 46, a);
    }
  }
}

function umbilical(y: Yard, origin: V, side: number) {
  const { alloy, enamel, oxide } = y;
  const a = Math.PI / 2 + side * 1.27;
  const port = (r: number, z: number) => polar(a, r, z - 60).add(origin);
  const at = (x: number, depth: number, z: number) => pt(side * x, -depth, mid - 60 + z);
  oxide.block(carbon, port(520, 0), 86, 202, 204, a);
  alloy.block(nickel, port(570, 0), 44, 169, 185, a);
  alloy.block(basalt, at(196, 1079, 0), 160, 93, 180);
  for (const z of [-42, 42]) {
    const line = z < 0 ? iron : copper;
    const elbow = at(196, 1490, z);
    const knee = at(266, 1687, z);
    alloy.bar(line, at(196, 1100, z), elbow, 26, 10);
    alloy.bar(line, elbow, knee, 26, 10);
    alloy.bar(line, knee, port(556, z), 26, 10);
    alloy.block(iron, elbow, 68, 78, 68, side * 0.17);
    alloy.block(iron, knee, 69, 83, 69, side * 0.72);
    oxide.block(basalt, port(606, z), 64, 72, 72, a);
    enamel.block(ochre, port(625, z), 16, 85, 81, a);
    for (let i = 0; i < 6; i++)
      alloy.block(i === 5 ? nickel : basalt, at(196, 1124 + i * 24, z), 69, 13, 68);
  }
  alloy.block(steel, at(196, 1370, 0), 67, 41, 153);
  enamel.block(ivory, at(196, 1370, 77), 49, 29, 11);
}

function ferrule(y: Yard, tint: number, a: V, b: V, r: number) {
  const axis = b.clone().sub(a).normalize();
  const across = axis
    .clone()
    .cross(pt(0, 0, 1))
    .normalize();
  const up = axis.clone().cross(across);
  const offset = (i: number) =>
    across
      .clone()
      .multiplyScalar(r * Math.cos((i * tau) / 6))
      .addScaledVector(up, r * Math.sin((i * tau) / 6));
  for (let i = 0; i < 6; i++) {
    const v = offset(i),
      w = offset(i + 1);
    const p = a.clone().add(v),
      q = a.clone().add(w);
    const s = b.clone().add(v),
      t = b.clone().add(w);
    y.alloy.face(tint, p, q, t, s);
    y.alloy.face(iron, a, q, p, a);
    y.alloy.face(iron, b, s, t, b);
  }
}

function cradle(y: Yard, origin: V, side: number) {
  const { oxide, alloy, enamel } = y;
  for (const z of frames) {
    const o = { origin };
    oxide.band(basalt, z, 499, 175, 57, 40, o);
    for (const d of [-53, 53]) alloy.band(nickel, z + d, 516, 33, 45, 40, o);
    for (let i = 0; i < 12; i++) {
      const a = (i * tau) / 12;
      alloy.block(iron, polar(a, 510, z).add(origin), 41, 80, 171, a);
      enamel.block(i % 3 ? steel : copper, polar(a, 529, z).add(origin), 24, 59, 91, a);
      for (const d of [-64, 64])
        alloy.block(nickel, polar(a, 531, z + d).add(origin), 18, 43, 17, a);
    }
  }
  for (const lane of [-1, 1]) {
    const a = Math.PI / 2 - side * lane * 0.69;
    const base = (z: number) => pt(side * (392 + lane * 196), -988, mid + z);
    const rail = (z: number) => polar(a, 555, z).add(origin);
    alloy.block(basalt, base(-75), 118, 103, 2910);
    alloy.bar(nickel, rail(-1464), rail(1314), 29, 8);
    for (const z of frames) {
      const root = base(z),
        shoe = rail(z);
      if (z === frames[0]) forwardClevis(y, root);
      else {
        oxide.block(carbon, root.clone().setY(-932), 208, 64, 259);
        alloy.block(iron, root, 187, 123, 224);
        alloy.block(steel, root.clone().setY(-1043), 161, 32, 204);
      }
      alloy.block(iron, shoe, 137, 143, 215, a);
      enamel.block(ivory, polar(a, 623, z).add(origin), 38, 131, 183, a);
      oxide.block(basalt, polar(a, 641, z).add(origin), 19, 87, 126, a);
      for (const d of [-46, 46]) {
        alloy.block(nickel, polar(a, 652, z + d).add(origin), 21, 74, 18, a);
        alloy.block(iron, polar(a, 648, z + d, 40).add(origin), 15, 15, 17, a);
      }
      alloy.bar(basalt, root, shoe, 52, 8);
      for (const t of [-1, 1]) {
        const p = root.clone().add(pt(0, 0, t * 80));
        const q = shoe.clone().add(pt(0, 0, t * 80));
        alloy.bar(iron, p, q, 23);
        ferrule(y, t > 0 ? nickel : ochre, p.clone().lerp(q, 0.63), p.clone().lerp(q, 0.83), 32);
      }
    }
    for (let i = 1; i < frames.length; i++) {
      const z0 = frames[i - 1]!,
        z1 = frames[i]!;
      for (let k = 0; k < 4; k++) {
        const u = z0 + ((z1 - z0) * k) / 4,
          v = z0 + ((z1 - z0) * (k + 1)) / 4;
        const top = base(k % 2 === 0 ? u : v),
          bottom = rail(k % 2 === 0 ? v : u);
        alloy.bar(basalt, top, bottom, 25);
        ferrule(y, steel, top.clone().lerp(bottom, 0.37), top.clone().lerp(bottom, 0.54), 30);
        if (k) alloy.bar(iron, base(u), rail(u), 13);
        if (k % 2 === 0) alloy.block(basalt, bottom, 84, 103, 120, a);
      }
      for (const d of [-1, 1]) {
        const from = base(d < 0 ? z0 : z1),
          to = rail(d < 0 ? z1 : z0);
        oxide.bar(carbon, from, to, 10);
        ferrule(y, nickel, from.clone().lerp(to, 0.71), from.clone().lerp(to, 0.8), 17);
      }
    }
  }
}

export function freight(yard: Yard) {
  for (const side of [-1, 1]) {
    const origin = pt(freightRail.offset * side, freightRail.height, mid);
    pressureVessel(yard, origin);
    lock(yard, origin, -1);
    lock(yard, origin, 1);
    const outside = side > 0 ? 0 : Math.PI;
    cargoDoor(yard, origin, outside, -745, side > 0 ? 1 : 2);
    cargoDoor(yard, origin, outside, 603, side > 0 ? 1 : 2);
    services(yard, origin, side);
    exchanger(yard, origin, side);
    umbilical(yard, origin, side);
    cradle(yard, origin, side);
  }
}
