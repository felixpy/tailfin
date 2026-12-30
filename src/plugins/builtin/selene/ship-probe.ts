import { Color, type Group } from 'three/webgpu';
import type { VehicleContext } from '@/plugins/sdk';
import { objectiveGlass, type Finishes } from './ship-surfaces';
import { turn } from './ship-drive-hardware';
import { Yard, ink, iron, ivory, ochre, polar, pt, steel, tau, white } from './ship-fabrication';
import type { V } from './ship-fabrication';

const z0 = -11326,
  z1 = -9692;
const columns = 10;
const rows = 3;
const step = tau / columns;
const gold = 0xe9a144;
const vermilion = 0xc35831;
const graphite = 0x25303d;

function lathe(steps: number, origin = pt(0, 0, 0), tiles = 1) {
  return (
    surface: Yard['alloy'],
    tint: number,
    ...profile: [z: number, r: number, shade?: number][]
  ) => surface.revolve(tint, profile, steps, { origin, tiles });
}
const rim = lathe(64);
const casing = lathe(80);

function blankets({ foil, alloy, oxide }: Yard) {
  const at = (j: number) => z0 + ((z1 - z0) * j) / rows;
  const n = 16;
  for (let k = 0; k < columns; k++) {
    const a = k * step;
    for (let j = 0; j < rows; j++) {
      const phi = 3.95 * k + 6.74 * j;
      const height = (u: number, v: number) => {
        const d = Math.min(u, v, 1 - u, 1 - v);
        const edge = 1 - Math.max(0, 1 - d * 6.2) ** 2;
        const s = u * 6 + v * 11 + phi,
          t = 22 * u - 6 * v + phi;
        const pull = Math.abs(Math.sin(s) + 0.35 * Math.sin(t));
        const fold = Math.abs(Math.sin(t + Math.sin(s * 2)));
        return 642 + edge * (13 + 8 * pull + 5 * fold);
      };
      const point = (u: number, v: number) => polar(a + step * u, height(u, v), at(j + v));
      for (let y = 0; y <= n; y++)
        for (let x = 0; x <= n; x++) {
          const u = x / n,
            v = y / n;
          const p = point(u, v);
          const du = point(u + 0.015, v).sub(point(u - 0.015, v));
          const dv = point(u, v + 0.015).sub(point(u, v - 0.015));
          const normal = du.cross(dv).normalize();
          const d = Math.min(u, v, 1 - u, 1 - v);
          const c = new Color(gold).multiplyScalar(
            1.02 - 0.55 * Math.max(0, 1 - 8 * d) + 0.057 * Math.sin(phi),
          );
          const i = foil.vertex(p, normal, c, (k + j) % 2 ? u : 1 - u, j % 2 ? v : 1 - v);
          if (x && y) foil.quad(i - n - 2, i - n - 1, i, i - 1);
        }
    }
    for (const j of [0, 1, 2]) {
      alloy.bar(0xb37019, polar(a, 648, at(j)), polar(a, 648, at(j + 1)), 11, 8);
      for (const d of [-1, 1])
        alloy.bar(0xfbc361, polar(a, 656, at(j), d * 8), polar(a, 656, at(j + 1), d * 8), 3.8);
      const z = at(j + 0.5);
      oxide.shoe(0x5b3818, a, 641, z, 32, 45, 68);
      alloy.shoe(0xd99a3b, a, 671, z, 11, 29, 43);
      alloy.bolt(a, 682, z, 8);
    }
    for (let j = 0; j <= rows; j++) {
      const z = at(j);
      alloy.shoe(iron, a, 636, z, 51, 69, 107);
      alloy.shoe(steel, a, 684, z, 14, 48, 75);
      for (const dir of [-1, 1]) {
        alloy.bolt(a, 698, z + dir * 18, 12);
      }
    }
  }
  for (let j = 0; j <= rows; j++) {
    const z = at(j);
    alloy.band(0x624126, z, 668, 43, 41, 80);
    alloy.band(0xe0a442, z, 677, 24, 16, 80);
    alloy.band(0x815226, z, 681, 10, 7, 80);
  }
}

function port({ alloy, oxide, blanket, foil, enamel, lit }: Yard) {
  const shoulder = [
    [-11509, 460, 0.52],
    [-11502, 523, 0.78],
    [-11490, 578],
    [-11469, 610, 0.94],
    [-11442, 629, 0.69],
    [-11431, 631, 0.72],
    [-11406, 644],
    [-11357, 651],
    [-11327, 644, 0.67],
    [-11305, 639, 0.55],
  ] as const;
  for (let k = 0; k < columns; k++) {
    const a = k * step;
    const dye = new Color(gold).multiplyScalar(0.93 + 0.07 * Math.sin(4.73 * k));
    turn(foil, dye, shoulder, 12, a + 0.006, step - 0.012, 0.69);
    for (let i = 1; i < shoulder.length; i++) {
      const [z, r] = shoulder[i - 1]!,
        [end, outer] = shoulder[i]!;
      alloy.bar(0x976535, polar(a, r, z), polar(a, outer, end), 6, 8);
    }
  }
  alloy.band(0xca801e, -11432, 646, 26, 28, 80);
  casing(oxide, ink, [-11614, 405], [-11535, 513], [-11473, 549], [-11470, 436]);
  casing(alloy, steel, [-11619, 418], [-11542, 514], [-11516, 515], [-11516, 494]);
  alloy.band(ochre, -11541, 509, 18, 28, 80);
  lathe(80, pt(0, 0, 0), 12)(
    blanket,
    white,
    [-11691, 437],
    [-11664, 466],
    [-11593, 466],
    [-11558, 438],
  );
  rim(oxide, 0x24211e, [-11747, 359], [-11747, 391], [-11694, 435], [-11677, 417]);
  alloy.band(steel, -11717, 428, 35, 57, 64);
  alloy.band(iron, -11675, 455, 11, 29, 80);
  alloy.band(steel, -11586, 465, 10, 22, 80);
  rim(alloy, ivory, [-11822, 303], [-11822, 369], [-11785, 411], [-11767, 413], [-11729, 389]);
  alloy.band(iron, -11829, 372, 28, 73, 64);
  rim(oxide, ink, [-11765, 0, 0.24], [-11766, 287, 0.64], [-11832, 310], [-11828, 343]);
  for (let k = 0; k < 16; k++) {
    const a = ((k + 0.5) * tau) / 16;
    const arc = { angle: a - 0.303, span: 0.214 };
    oxide.band(graphite, -11624, 471, 46, 8, 5, arc);
    for (const side of [-1, 1]) {
      enamel.band(k % 4 === 0 ? vermilion : steel, -11624 + side * 13, 477, 13, 9, 5, arc);
    }
    alloy.shoe(iron, a, 459, -11627, 23, 58, 72);
    enamel.shoe(ivory, a, 480, -11627, 13, 38, 53);
    alloy.bolt(a, 493, -11627, 9);
    alloy.shoe(iron, a, 354, -11810, 64, 58, 81);
    alloy.shoe(steel, a, 357, -11858, 48, 44, 47);
    alloy.bolt(a, 418, -11810, 12);
    oxide.revolve(
      ink,
      [
        [-11888, 0],
        [-11888, 10],
        [-11878, 13],
        [-11873, 13],
      ],
      6,
      { origin: polar(a, 383, 0) },
    );
    if (k % 4 === 1) {
      alloy.shoe(iron, a, 469, -11576, 86, 137, 153);
      enamel.shoe(white, a, 545, -11586, 39, 127, 118);
      oxide.block(ink, polar(a, 552, -11648), 38, 82, 39, a);
      lit.block(new Color(0xf9deb1).multiplyScalar(4.6), polar(a, 552, -11671), 17, 60, 21, a);
      for (const s of [-1, 1]) {
        alloy.block(steel, polar(a, 577, -11584, s * 46), 18, 12, 114, a);
        oxide.block(iron, polar(a, 584, -11585, s * 30), 9, 12, 96, a);
      }
      const peg = { origin: polar(a, 337, 0) };
      alloy.revolve(
        ivory,
        [
          [-11952, 0, 0.25],
          [-11952, 12, 0.4],
          [-11942, 21],
          [-11916, 21],
          [-11907, 14],
          [-11864, 14],
          [-11849, 26],
          [-11822, 26],
        ],
        12,
        peg,
      );
      alloy.band(iron, -11840, 31, 19, 12, 12, peg);
      alloy.band(ochre, -11882, 18, 14, 7, 12, peg);
    }
  }
}

function optics({ alloy, oxide, enamel, lit }: Yard, glass: Yard['alloy']) {
  oxide.revolve(
    0x101826,
    [
      [-11774, 176, 0.2],
      [-11826, 207],
      [-11861, 215],
      [-11941, 263],
      [-11953, 266],
      [-11953, 288],
      [-11927, 304],
      [-11818, 285],
      [-11761, 257],
    ],
    72,
  );
  for (let i = 0; i < 5; i++) {
    const z = -11866 - i * 17,
      r = 218 + i * 10;
    alloy.revolve(
      i === 3 ? ochre : graphite,
      [
        [z + 6, r + 2],
        [z, r - 8],
        [z - 4, r + 5],
      ],
      72,
    );
  }
  alloy.band(ivory, -11937, 304, 18, 24, 72);
  alloy.band(steel, -11847, 302, 26, 32, 72);
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12;
    enamel.band(i % 4 === 0 ? vermilion : ivory, -11895, 312, 62, 24, 6, {
      angle: a - 0.231,
      span: 0.462,
    });
    alloy.block(steel, polar(a, 282, -11956), 25, 45, 16, a);
    oxide.block(ink, polar(a, 282, -11967), 12, 23, 7, a);
    if (i % 3 === 0)
      lit.block(new Color(0x73cced).multiplyScalar(5.8), polar(a, 282, -11972), 7, 16, 5, a);
  }

  const n = 64;
  for (let i = 0; i <= 9; i++) {
    const t = i / 9,
      r = t * 206;
    for (let j = 0; j <= n; j++) {
      const a = (tau * j) / n;
      const normal = polar(a, 0.68 * t, -1).normalize();
      const color = new Color(0x101f33)
        .lerp(new Color(0x1c5366), t * t)
        .multiplyScalar(i > 7 ? 0.46 : 1);
      const k = glass.vertex(polar(a, r, -11855 + 70 * t * t), normal, color, j / n, t);
      if (i && j) {
        if (i > 1) glass.i.push(k - n - 2, k - n - 1, k);
        glass.i.push(k, k - 1, k - n - 2);
      }
    }
  }
  for (let j = 0; j < 3; j++) {
    const a = (tau * j) / 3 + 0.4;
    alloy.bar(graphite, polar(a, 38, -11903), polar(a, 228, -11874), 5, 8);
  }
  lathe(24)(alloy, graphite, [-11927, 0], [-11927, 36], [-11916, 47], [-11889, 47], [-11889, 0]);
  alloy.band(ochre, -11915, 49, 9, 8, 24);
}

function harness({ alloy, oxide, enamel, lit }: Yard) {
  const colors = [ivory, 0xbd4a27, steel, graphite, white];
  for (const a of [0.32, 1.48, 2.87, 3.75, 4.65, 5.57]) {
    const at = (r: number, z: number, s = 0) => polar(a, r, z, s);
    oxide.shoe(ink, a, 567, -11421, 170, 210, 290);
    enamel.shoe(ivory, a, 718, -11415, 89, 181, 257);
    alloy.shoe(graphite, a, 799, -11406, 17, 137, 194);
    for (let j = -3; j <= 3; j++) alloy.block(steel, at(821, -11406 + j * 23), 16, 108, 10, a);
    enamel.block(vermilion, at(764, -11537), 84, 132, 31, a);
    oxide.block(graphite, at(766, -11556), 52, 91, 13, a);
    for (const s of [-27, 0, 27])
      lit.block(s === 0 ? 0xff8b44 : 0x8cdaff, at(767, -11565, s), 13, 13, 9, a);
    for (const sign of [-1, 1]) {
      alloy.bar(ivory, at(638, -11340, sign * 103), at(756, -11430, sign * 92), 16, 8);
      alloy.bar(steel, at(756, -11430, sign * 92), at(464, -11667, sign * 73), 13, 8);
    }
    for (const [i, color] of colors.entries()) {
      const s = (i - 2) * 25;
      const path = [
        at(751, -11338, s),
        at(751, -11187, s),
        at(717, -11123, s),
        at(717, -10940, s),
        at(717, -10824, s + 87),
        at(717, -10218, s + 87),
        at(749, -10162, s + 87),
        at(749, -10070, s + 87),
      ];
      for (let j = 1; j < path.length; j++) {
        const p = path[j - 1]!,
          q = path[j]!;
        const d = q.clone().sub(p).normalize().multiplyScalar(3);
        alloy.bar(color, p.clone().sub(d), q.clone().add(d), 10, 8);
      }
      for (const [z, r, offset] of [
        [-11229, 751, 0],
        [-10133, 749, 87],
      ] as const)
        alloy.band(ochre, z, 12, 34, 5, 8, { origin: at(r, 0, s + offset) });
    }
    for (const [z, s] of [
      [-11032, 0],
      [-10756, 87],
      [-10458, 87],
    ] as const) {
      oxide.block(ink, at(684, z, s), 47, 157, 38, a);
      alloy.block(ivory, at(732, z, s), 17, 151, 38, a);
      for (const dir of [-1, 1]) alloy.block(iron, at(714, z, s + dir * 68), 50, 13, 41, a);
    }
    oxide.block(ink, at(696, -10000, 87), 119, 157, 192, a);
    enamel.block(vermilion, at(767, -10000, 87), 46, 142, 182, a);
    alloy.block(ivory, at(794, -9965, 87), 12, 116, 65, a);
    for (const dir of [-1, 1]) alloy.block(steel, at(791, -10045, 87 + dir * 38), 11, 26, 52, a);
  }
}

function trackers({ alloy, oxide, enamel, lit }: Yard, glass: Yard['alloy']) {
  for (const [a, z, radius] of [
    [1.48, -12278, 839],
    [3.75, -12054, 783],
  ] as const) {
    const axis = { origin: polar(a, radius, 0) };
    const shaft = lathe(16, axis.origin);
    const sensor = lathe(48, polar(a, radius, z));
    const at = (r: number, depth: number, s = 0) => polar(a, r, depth, s);
    for (const dir of [-1, 1]) {
      alloy.bar(ivory, at(760, -11414, dir * 67), at(radius, -11677, dir * 43), 19, 8);
      alloy.bar(iron, at(636, -11315, dir * 75), at(radius, -11677, dir * 43), 12, 8);
      alloy.bar(steel, at(radius, -11677, dir * 43), at(radius, z + 171, dir * 43), 11, 8);
      alloy.bar(ivory, at(445, -11707, dir * 52), at(radius, -11677, dir * 43), 12, 8);
    }
    shaft(
      alloy,
      steel,
      [z + 91, 26],
      [z + 134, 42],
      [z + 226, 42],
      [z + 241, 27],
      [-11748, 27],
      [-11728, 57],
      [-11611, 57],
      [-11588, 0],
    );
    const clamps = Math.round((-11720 - z - 225) / 145);
    for (let i = 1; i <= clamps; i++)
      alloy.band(
        i % 2 ? ivory : vermilion,
        z + 225 + (i * (-11720 - z - 225)) / (clamps + 1),
        59,
        27,
        34,
        12,
        axis,
      );
    oxide.band(graphite, z + 122, 89, 197, 49, 16, axis);
    enamel.band(ivory, z + 117, 102, 137, 19, 16, axis);
    enamel.band(vermilion, z + 69, 106, 32, 11, 16, axis);
    sensor(alloy, steel, [37, 52], [0, 76], [0, 87], [10, 94], [50, 94]);
    sensor(oxide, ink, [42, 0], [42, 58], [6, 74]);
    sensor(glass, 0x183c53, [18, 0], [19, 13], [24, 27], [32, 41], [43, 52, 0.4]);
    sensor(alloy, graphite, [6, 75], [11, 71], [16, 73], [21, 68], [26, 70]);
    lit.band(0x61c6ed, z + 34, 46, 6, 6, 24, axis);
    for (let i = 0; i < 8; i++) {
      const b = (tau * i) / 8;
      alloy.bar(
        steel,
        polar(b, 99, z + 97).add(axis.origin),
        polar(b, 99, z + 163).add(axis.origin),
        6,
        6,
      );
    }
  }
}

function spectrometer({ alloy, oxide, enamel, lit }: Yard, glass: Yard['alloy']) {
  const a = 5.57;
  const at = (r: number, z: number, s = 0) => polar(a, r, z, s);
  for (const dir of [-1, 1]) {
    const s = dir * 64;
    alloy.bar(steel, at(735, -11445, s), at(739, -11765, s), 19, 10);
    alloy.bar(ivory, at(454, -11643, s), at(739, -11765, s), 16, 8);
    alloy.bar(iron, at(617, -11353, s), at(739, -11765, s), 11, 8);
    const origin = at(748, -11985, s);
    const tube = lathe(16, origin);
    tube(alloy, ivory, [0, 25], [0, 39], [9, 50], [103, 50], [128, 38], [185, 38]);
    tube(oxide, graphite, [17, 0], [17, 27], [1, 28], [1, 32]);
    tube(glass, 0x1c4758, [5, 0], [7, 14], [18, 25, 0.4]);
    enamel.band(vermilion, 38, 54, 22, 9, 16, { origin });
    alloy.band(steel, 97, 54, 12, 9, 16, { origin });
    lit.band(0x479bc3, 4, 28, 4, 4, 16, { origin });
  }
  oxide.block(ink, at(739, -11795), 137, 243, 117, a);
  enamel.shoe(white, a, 794, -11798, 32, 237, 122);
  for (let i = -3; i <= 3; i++) alloy.block(graphite, at(830, -11793, i * 24), 9, 14, 75, a);
  alloy.bar(steel, at(739, -11792), at(739, -12200), 8, 8);
  const nose = lathe(12, at(739, -12236));
  nose(alloy, ochre, [0, 0], [0, 9], [19, 18], [54, 18], [65, 8]);
}

function collar({ alloy, oxide, enamel, blanket }: Yard) {
  casing(alloy, 0xba8b4d, [-9709, 648], [-9640, 651], [-9601, 605], [-9598, 491, 0.37]);
  alloy.band(0xf19d34, -9658, 666, 42, 40, 80);
  rim(oxide, ink, [-9603, 526], [-9510, 513], [-9496, 490]);
  alloy.band(steel, -9552, 533, 27, 58, 64);
  rim(enamel, ivory, [-9512, 491], [-9496, 529], [-9462, 531], [-8992, 522], [-8980, 450]);
  lathe(64, pt(0, 0, 0), 12)(blanket, white, [-9451, 537], [-9053, 535]);
  alloy.band(iron, -9022, 544, 56, 52, 64);
  alloy.band(steel, -9007, 552, 23, 17, 64);
  rim(oxide, ink, [-8998, 516], [-8959, 495], [-8946, 413], [-8946, 0]);
  for (let k = 0; k < 12; k++) {
    const a = (k * tau) / 12;
    alloy.block(iron, polar(a, 533, -9434), 55, 94, 163, a);
    enamel.block(ivory, polar(a, 559, -9430), 26, 65, 123, a);
    if (k % 3 !== 0) continue;
    oxide.block(iron, polar(a, 530, -9217), 55, 164, 168, a);
    alloy.block(steel, polar(a, 564, -9217), 43, 122, 143, a);
    oxide.block(ink, polar(a, 587, -9217), 9, 95, 107, a);
    for (let i = -2; i <= 2; i++) {
      alloy.block(0x928679, polar(a, 595, -9217 + i * 19), 9, 91, 9, a);
    }
  }
}

function reflector({ alloy, enamel, oxide }: Yard, mount: V, center: V, axis: V, r: number) {
  const n = axis.normalize();
  const h = n
    .clone()
    .cross(pt(0, 0, 1))
    .normalize();
  const v = n.clone().cross(h);
  const along = (distance: number) => center.clone().addScaledVector(n, distance);
  const at = (i: number, t: number, back = 0) => {
    const a = (i * tau) / 24;
    return along((0.32 * t * t + back) * r)
      .addScaledVector(h, r * t * Math.cos(a))
      .addScaledVector(v, r * t * Math.sin(a));
  };
  const origin = along(-0.31 * r);
  const hinge = mount.clone().lerp(origin, 0.67);
  const spread = pt(0, 0, 1);
  for (const sign of [-1, 1]) {
    const foot = mount.clone().addScaledVector(spread, sign * 0.47 * r);
    const pin = hinge.clone().addScaledVector(spread, sign * 0.15 * r);
    alloy.bar(steel, foot, pin, r * 0.049);
    alloy.bar(ivory, pin, origin, r * 0.039);
    alloy.block(iron, pin, r * 0.19, r * 0.21, r * 0.14);
  }
  alloy.bar(iron, mount, origin, r * 0.13, 10);
  alloy.bar(steel, origin, center, r * 0.22, 12);
  const focus = along(0.78 * r);
  for (let i = 0; i < 24; i++) {
    for (let j = 0; j < 4; j++) {
      const t = j / 4,
        b = (j + 1) / 4;
      enamel.face(white, at(i, t), at(i, b), at(i + 1, b), at(i + 1, t));
      oxide.face(iron, at(i, t, -0.04), at(i + 1, t, -0.04), at(i + 1, b, -0.04), at(i, b, -0.04));
    }
    alloy.bar(ivory, at(i, 1, -0.02), at(i + 1, 1, -0.02), 0.03 * r);
    if (i % 4 === 0) alloy.bar(steel, at(i, 0.75), at(i, 1), 0.01 * r);
    if (i % 3 === 0) alloy.bar(steel, origin, at(i, 1, -0.04), 0.035 * r);
    if (i % 8 === 0) alloy.bar(steel, at(i, 1), focus, 0.019 * r);
  }
  alloy.bar(steel, along(0.64 * r), along(0.83 * r), 0.09 * r, 8);
  oxide.bar(ink, along(0.77 * r), along(0.88 * r), 0.045 * r, 8);
  alloy.block(steel, along(0.83 * r), r * 0.13, r * 0.13, r * 0.13);
}

export function probe(ctx: VehicleContext, exterior: Group, paint: Finishes) {
  const y = new Yard();
  const lenses = new Yard();
  const { alloy, oxide, enamel, lit } = y;
  blankets(y);
  port(y);
  optics(y, lenses.alloy);
  harness(y);
  trackers(y, lenses.alloy);
  spectrometer(y, lenses.alloy);
  collar(y);
  reflector(y, pt(151, 424, -9060), pt(496, 848, -9060), pt(0.39, 0.72, -0.67), 217);
  reflector(y, pt(-213, -364, -9165), pt(-400, -766, -9208), pt(-0.18, -0.85, -0.55), 146);
  const z = -9460;
  const at = (height: number) => pt(-54, height, z);
  alloy.block(iron, at(563), 123, 114, 126);
  enamel.block(ivory, at(645), 86, 65, 97);
  alloy.bar(iron, at(610), at(807), 24, 10);
  alloy.bar(ivory, at(673), pt(-54, 511, z + 216), 12);
  alloy.bar(steel, at(675), pt(-194, 504, z - 27), 11);
  alloy.bar(ivory, at(691), pt(62, 508, z - 27), 11);
  alloy.bar(steel, at(755), at(1442), 10);
  oxide.block(iron, at(843), 52, 75, 45);
  alloy.block(steel, at(1418), 46, 65, 46);
  lit.block(0xffd595, at(1463), 13, 25, 13);
  y.attach(ctx, exterior, paint);
  lenses.attach(ctx, exterior, { ...paint, alloy: objectiveGlass(ctx) });
}
