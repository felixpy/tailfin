import { Color } from 'three/webgpu';
import {
  ink,
  iron,
  ivory,
  ochre,
  pt,
  steel,
  tau,
  white,
  type Paint,
  type V,
  type Yard,
} from './ship-fabrication';

type Skin = Yard['alloy'];
type Ring = V[];
const at = (x: number, y: number, z: number) => pt(x, 1140 + y, z - 7000);
const plate = 0xadb1ae;
const frame = 0x5d6567;
const deep = 0x242b31;
const up = pt(0, 1, 0);

function plan(x: number, y: number, z: number, w: number, d: number, r: number) {
  const a = w / 2,
    b = d / 2;
  return [
    at(x - a + r, y, z - b),
    at(x - a, y, z - b + r),
    at(x - a, y, z + b - r),
    at(x - a + r, y, z + b),
    at(x + a - r, y, z + b),
    at(x + a, y, z + b - r),
    at(x + a, y, z - b + r),
    at(x + a - r, y, z - b),
  ];
}

function join(s: Skin, color: Paint, base: Ring, top: Ring, pitch = 0) {
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    const a = base[i]!,
      b = base[j]!,
      c = top[j]!,
      d = top[i]!;
    const panels = pitch ? Math.ceil(Math.max(a.distanceTo(b), d.distanceTo(c)) / pitch) : 1;
    for (let k = 0; k < panels; k++) {
      const u = k / panels,
        v = (k + 1) / panels;
      s.face(
        color,
        a.clone().lerp(b, u),
        a.clone().lerp(b, v),
        d.clone().lerp(c, v),
        d.clone().lerp(c, u),
      );
    }
  }
  for (let i = 1; i < 7; i += 2) {
    s.face(color, top[0]!, top[i]!, top[i + 1]!, top[i + 2]!);
    s.face(color, base[i + 2]!, base[i + 1]!, base[i]!, base[0]!);
  }
}

function portlights(y: Yard, a: Ring, b: Ring, rows: number) {
  join(y.alloy, 0x1e2a34, a, b);
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    const axis = a[j]!.clone().sub(a[i]!);
    const count = Math.max(2, Math.round(axis.length() / 22));
    const out = axis.normalize().cross(up);
    const p = (u: number, v: number, h = 1.7) =>
      a[i]!.clone()
        .lerp(a[j]!, u / count)
        .lerp(b[i]!.clone().lerp(b[j]!, u / count), v)
        .addScaledVector(out, h);
    for (let k = 0; k < count; k++) {
      if (k % 5 === 0) y.alloy.bar(steel, p(k, 0), p(k, 1), 3.6);
      for (let row = 0; row < rows; row++) {
        const r = (row + 0.37) / rows,
          t = (row + 0.68) / rows;
        const q = (k * 13 + i * 17 + row * 9) % 29;
        const lit = q < 7 || ((k + 3 * i) % 19 < 3 && row === 0);
        const c = lit ? (q < 4 ? 0xa6cdd7 : 0xd1a575) : q < 15 ? 0x41515b : 0x11191f;
        const pane = lit ? y.lit : y.alloy;
        pane.face(c, p(k + 0.13, r), p(k + 0.83, r), p(k + 0.83, t), p(k + 0.13, t));
      }
    }
    y.alloy.bar(iron, p(0, 0.04), p(count, 0.04), 4);
  }
}

function collar(s: Skin, c: Paint, start: V, end: V, r: number, t = r, n = 16) {
  const normal = end.clone().sub(start).normalize();
  const u = normal
    .clone()
    .cross(Math.abs(normal.y) > 0.95 ? pt(0, 0, 1) : up)
    .normalize();
  const v = normal.clone().cross(u);
  const p = (base: V, size: number, i: number) =>
    base
      .clone()
      .addScaledVector(u, size * Math.cos((i * tau) / n))
      .addScaledVector(v, size * Math.sin((i * tau) / n));
  for (let i = 0; i < n; i++) {
    const a = p(start, r, i),
      b = p(start, r, i + 1),
      d = p(end, t, i),
      e = p(end, t, i + 1);
    s.face(c, a, b, e, d);
    s.face(c, start, b, a, start);
    s.face(c, end, d, e, end);
  }
}

function foundation(y: Yard) {
  const { alloy, oxide, blanket, enamel } = y;
  join(oxide, deep, plan(0, -11, 100, 1180, 2070, 231), plan(0, 57, 100, 1170, 2055, 226));
  join(alloy, steel, plan(0, 57, 100, 1156, 2043, 222), plan(0, 107, 100, 1104, 1970, 207), 143);
  join(oxide, iron, plan(0, 107, 100, 1065, 1920, 195), plan(0, 129, 100, 1050, 1895, 185));
  join(
    blanket,
    ivory,
    plan(-10, 129, -325, 934, 949, 162),
    plan(52, 404, -260, 680, 765, 120),
    135,
  );
  join(oxide, deep, plan(52, 404, -260, 682, 767, 123), plan(52, 473, -260, 682, 767, 123));
  for (const side of [-1, 1]) {
    for (const z of [-595, -368, -128, 139, 398, 686]) {
      const x = side * 472;
      oxide.block(ink, at(x, 143, z), 107, 31, 95);
      alloy.block(iron, at(x, 164, z), 91, 29, 76);
      const foot = at(x, 171, z);
      const tip = at(z < 0 ? 47 + side * 286 : 146 + side * 291, z < 0 ? 395 : 513, z + 36);
      alloy.bar(steel, foot, tip, 29, 8);
      collar(enamel, ivory, foot.clone().lerp(tip, 0.04), foot.clone().lerp(tip, 0.51), 36, 32, 8);
    }
    for (const x of [190, 246]) {
      alloy.bar(steel, at(side * x, 127, -801), at(47 + side * x, 407, -602), 15);
    }
    for (let i = 0; i < 5; i++) {
      oxide.block(deep, at(side * 334, 155, 884 - i * 80), 117, 84, 62);
      blanket.block(i === 3 ? ochre : plate, at(side * 334, 198, 884 - i * 80), 101, 15, 52);
    }
  }
  for (let i = 0; i < 8; i++) {
    const x = (i - 3.5) * 43;
    oxide.block(deep, at(x, 198, -795), 40, 123, 61);
    blanket.block(i % 5 === 1 ? ochre : ivory, at(x, 209, -829), 31, 89, 14);
  }
}

function gallery(y: Yard) {
  const { alloy, oxide, enamel, blanket, lit } = y;
  const tier = (h: number, off: number) =>
    plan(82, h, -286, 1516 + off, 969 + off, 172 + off * 0.26);
  join(alloy, frame, plan(43, 445, -246, 1123, 753, 201), tier(515, 0), 125);
  join(oxide, ink, tier(515, 0), tier(542, -12));
  join(blanket, white, tier(542, 8), tier(596, 18), 99);
  portlights(y, tier(596, -38), tier(651, 0), 3);
  join(enamel, white, tier(651, 31), tier(672, 41));
  join(blanket, ivory, tier(672, 41), tier(706, -42), 141);
  for (const side of [-1, 1]) {
    const edge = 82 + side * 752;
    for (let i = 0; i < 4; i++) {
      const z = -546 + i * 180;
      alloy.bar(frame, at(43 + side * 297, 253, z + 42), at(edge - side * 53, 512, z), 27, 8);
      alloy.bar(steel, at(43 + side * 292, 391, z - 24), at(edge - side * 53, 512, z), 11);
      enamel.block(i === 1 ? ochre : plate, at(edge, 546, z), 35, 52, 67);
    }
    for (const z of [-475, -117]) {
      oxide.block(ink, at(edge + side * 6, 679, z), 26, 26, 87);
      lit.block(side > 0 ? 0x5ab7a1 : 0xe45126, at(edge + side * 18, 678, z), 9, 12, 43);
    }
    for (let j = 0; j < 5; j++) {
      const x = 82 + side * (122 + j * 111);
      oxide.block(deep, at(x, 546, -778), 64, 19, 11);
      lit.block(0xffb65e, at(x, 546, -784), 46, 6, 3);
    }
  }
  for (let i = 0; i < 7; i++) {
    const x = 198 + i * 75;
    oxide.block(deep, at(x, 713, -482), 62, 23, 314);
    blanket.block(i === 5 ? ochre : plate, at(x, 729, -478), 51, 19, 273);
    for (let j = 0; j < 5; j++) alloy.block(iron, at(x, 741, -545 + j * 37), 47, 9, 22);
  }
}

function trackingArray({ alloy, blanket, oxide, lit }: Yard) {
  const a = 0.34,
    co = Math.cos(a),
    si = Math.sin(a);
  const panel = (u: number, v: number, z: number) =>
    at(750 + co * u - si * v, 823 + si * u + co * v, z);
  for (const z of [-426, -316, -206]) {
    oxide.block(deep, at(751, 719, z), 82, 31, 49);
    alloy.bar(steel, at(772, 716, z), panel(-22, 5, z), 14, 8);
    alloy.bar(frame, at(723, 716, z), panel(-22, 5, z), 10, 8);
    alloy.bar(iron, panel(-34, 0, z), panel(0, 0, z), 19, 12);
  }
  alloy.block(iron, panel(0, 0, -316), 31, 151, 336, a);
  for (const end of [-1, 1]) {
    blanket.block(ivory, panel(7, 71 * end, -316), 36, 15, 347, a);
    blanket.block(plate, panel(8, 0, -316 + 163 * end), 37, 143, 14, a);
  }
  for (let i = 0; i < 12; i++)
    for (let j = 0; j < 5; j++) {
      const p = panel(17, (j - 2) * 24, -459 + 26 * i);
      oxide.block(i % 4 === 0 ? 0x333a41 : 0x414e57, p, 9, 21, 23, a);
    }
  lit.block(0xe78c42, panel(27, 71, -451), 6, 7, 39, a);
}

function gantry({ alloy, oxide, lit }: Yard) {
  oxide.block(deep, at(82, 573, -788), 1122, 13, 41);
  for (const h of [581, 594]) alloy.bar(steel, at(-475, h, -808), at(639, h, -808), 2.4);
  for (let i = 0; i <= 26; i++) {
    const x = -475 + i * 42.85;
    alloy.bar(iron, at(x, 573, -808), at(x, 595, -808), 2.4);
    if (i % 3 === 1) {
      alloy.bar(steel, at(x, 535, -762), at(x, 571, -806), 5.5);
      lit.block(0x83c9de, at(x, 577, -810), 8, 6, 5);
    }
  }
  for (const x of [-376, -207, -38]) {
    oxide.block(deep, at(x, 714, -622), 157, 23, 121);
    alloy.block(steel, at(x, 727, -622), 144, 14, 107);
    for (let k = 0; k < 8; k++)
      alloy.block(frame, at(x + 16 * k - 56, 741, -622), 10, 21, 91, 0.22);
  }
}

function exchange(y: Yard) {
  const { alloy, oxide, enamel, blanket, lit } = y;
  join(blanket, plate, plan(39, 129, 506, 838, 729, 127), plan(146, 510, 564, 627, 591, 97), 108);
  join(oxide, deep, plan(146, 510, 564, 641, 610, 96), plan(171, 836, 513, 612, 516, 85));
  join(blanket, ivory, plan(-81, 474, 205, 353, 423, 54), plan(-81, 657, 222, 282, 368, 43), 77);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const z = 357 + 130 * i;
      blanket.bar(
        i === 2 ? ochre : ivory,
        at(143 + s * 290, 521, z + 38),
        at(172 + s * 309, 812, z),
        31,
        8,
      );
      alloy.bar(iron, at(143 + s * 263, 507, z + 95), at(172 + s * 311, 812, z - 41), 13);
    }
    for (const k of [0, 1, 2]) {
      const x = 178 + s * (62 + k * 53);
      alloy.bar(steel, at(x, 255, 923), at(x, 827, 759), 16);
      oxide.block(ink, at(x, 208, 922), 47, 160, 63);
      alloy.block(steel, at(x, 289, 929), 38, 43, 58);
    }
  }
  const crown = (h: number, b: number) => plan(172, h, 488, 971 + b, 585 + b, 107);
  join(alloy, frame, plan(171, 783, 508, 620, 480, 82), crown(844, 30), 105);
  join(blanket, white, crown(844, 30), crown(895, 51), 102);
  portlights(y, crown(895, -33), crown(937, 3), 2);
  join(enamel, ivory, crown(937, 38), crown(967, 58));
  join(blanket, plate, crown(967, 58), crown(992, -43), 113);
  for (const s of [-1, 1]) {
    alloy.bar(steel, at(169 + s * 262, 570, 410), at(171 + s * 456, 840, 329), 23);
    alloy.bar(steel, at(169 + s * 262, 570, 575), at(171 + s * 456, 840, 618), 23);
    for (let j = 0; j < 4; j++) {
      const x = 171 + s * (165 + j * 66);
      oxide.block(deep, at(x, 1003, 650), 43, 42, 111);
      blanket.block(ivory, at(x, 1029, 650), 39, 18, 96);
    }
  }
  for (let i = 0; i < 5; i++) {
    const x = -156 + i * 47;
    oxide.block(deep, at(x, 1012, 441), 42, 64, 237);
    alloy.block(steel, at(x, 1050, 432), 31, 23, 219);
  }
  lit.block(0xe37732, at(-339, 952, 434), 16, 12, 92);
}

function aerial(y: Yard, x: number, h: number, z: number, len: number) {
  const p = (f: number) => at(x, h + len * f, z);
  collar(y.oxide, ink, p(0), p(0.12), len * 0.119, len * 0.11);
  collar(y.alloy, steel, p(0.11), p(0.46), len * 0.08, len * 0.042);
  collar(y.enamel, ivory, p(0.46), p(0.71), len * 0.049, len * 0.034);
  collar(y.alloy, iron, p(0.71), p(0.99), len * 0.019, len * 0.009, 8);
  collar(y.lit, 0xff471b, p(0.98), p(1), len * 0.015, len * 0.015, 8);
}

function mast(y: Yard) {
  const { alloy, oxide, enamel, blanket, lit } = y;
  const shaft = (h: number) => at(211, h, 464);
  collar(oxide, deep, shaft(988), shaft(1048), 169);
  collar(blanket, ivory, shaft(1048), shaft(1121), 157, 121);
  collar(alloy, iron, shaft(1121), shaft(1440), 68, 39, 10);
  collar(enamel, white, shaft(1410), shaft(1531), 59, 43);
  const leg = (i: number, k: number) => {
    const a = (i * tau) / 4 + tau / 8,
      r = 147 - k * 18;
    return at(211 + Math.cos(a) * r, 1076 + 91 * k, 464 + Math.sin(a) * r);
  };
  for (let k = 0; k < 5; k++) {
    for (let i = 0; i < 4; i++) {
      alloy.bar(steel, leg(i, k), leg(i, k + 1), 11);
      alloy.bar(frame, leg(i, k), leg(i + 1, k), 9);
      alloy.bar(ivory, leg(i, k), leg(i + 1, k + 1), 6);
    }
  }
  collar(alloy, ochre, shaft(1259), shaft(1296), 118, 118, 8);
  for (const side of [-1, 1]) {
    const root = at(211 + side * 60, 1350, 464),
      tip = at(211 + side * 403, 1350, 464);
    alloy.bar(steel, root, tip, 24, 8);
    alloy.bar(iron, shaft(1172), tip, 14);
    alloy.bar(ivory, shaft(1430), tip, 8);
    for (let i = 1; i < 5; i++) {
      const x = 211 + side * (90 + 69 * i);
      const w = i === 4 ? 42 : 31;
      oxide.block(deep, at(x, 1350, 464), w + 12, 56, 77);
      blanket.block(i === 1 ? ochre : white, at(x, 1366, 425), w, 127, 21);
      alloy.bar(steel, at(x, 1350, 478), at(x, 1431, 478), 6);
    }
    aerial(y, 211 + side * 394, 1350, 464, side > 0 ? 274 : 173);
    lit.block(0xf44c24, at(211 + side * 418, 1350, 464), 11, 18, 37);
  }
  collar(alloy, steel, shaft(1501), shaft(1533), 68, 62);
  aerial(y, 211, 1524, 464, 319);
  aerial(y, -161, 987, 322, 294);
  const radar = (h: number) => at(546, h, -87);
  collar(oxide, ink, radar(700), radar(747), 127);
  collar(alloy, steel, radar(747), radar(773), 119);
  const profile = [103, 108, 102, 88, 64, 26, 8];
  for (let i = 0; i < profile.length - 1; i++) {
    collar(
      enamel,
      white,
      radar(773 + 25 * i),
      radar(798 + 25 * i),
      profile[i]!,
      profile[i + 1],
      24,
    );
  }
  aerial(y, 315, 705, -102, 326);
  aerial(y, 674, 705, 45, 222);
}
function antenna(y: Yard) {
  const { alloy, oxide, enamel, blanket, foil, lit } = y;
  const center = at(-388, 1161, -241);
  const axis = pt(-0.45, 0.54, -0.71).normalize();
  const u = up.clone().cross(axis).normalize();
  const v = axis.clone().cross(u);
  const p = (x: number, height: number, z: number) =>
    center.clone().addScaledVector(u, x).addScaledVector(v, height).addScaledVector(axis, z);
  const offset = 92,
    f = 436,
    focus = f - offset ** 2 / (4 * f);
  const shell = (r: number, a: number, dz = 0) => {
    const h = r * Math.sin(a);
    return p(r * Math.cos(a), h, (r * r - 2 * offset * h) / (4 * f) + dz);
  };
  const rim = 392;
  for (let i = 0; i < 72; i++) {
    const a = (i * tau) / 72,
      b = ((i + 1) * tau) / 72;
    for (let k = 0; k < 9; k++) {
      const inner = 41 + 39 * k,
        outer = inner + 39;
      const tint = new Color(white).multiplyScalar(0.911 + 0.068 * Math.sin(13.4 * i + 1.72 * k));
      blanket.face(tint, shell(inner, a), shell(outer, a), shell(outer, b), shell(inner, b));
      alloy.face(
        plate,
        shell(inner, b, -7),
        shell(outer, b, -7),
        shell(outer, a, -7),
        shell(inner, a, -7),
      );
    }
    enamel.face(white, shell(rim, a, -14), shell(rim, b, -14), shell(rim, b), shell(rim, a));
    alloy.bar(ivory, shell(rim, a, -18), shell(rim, b, -18), 6);
    alloy.bar(frame, shell(rim, a, -45), shell(rim, b, -45), 5);
    alloy.bar(steel, shell(rim, a, -18), shell(rim, b, -45), 3);
    if (i % 3 !== 0) continue;
    for (let k = 0; k < 4; k++) {
      const r = 72 + k * 80,
        t = r + 80;
      const h = -132 + 22 * k,
        j = h + 22;
      alloy.bar(ivory, shell(r, a, h), shell(t, a, j), 6);
      alloy.bar(steel, shell(r, a, h), shell(t, a, -8), 4);
      alloy.bar(steel, shell(t, a, j), shell(t, a, -7), 4);
      if (k < 3) alloy.bar(iron, shell(t, a, j), shell(t, a + tau / 24, j), 4);
    }
  }
  collar(oxide, deep, p(0, 0, -231), p(0, 0, 4), 104, 53, 24);
  collar(blanket, white, p(0, 0, 4), p(0, 0, 23), 52, 47, 24);
  collar(alloy, steel, p(0, 0, -143), p(0, 0, -119), 112);
  collar(foil, ochre, p(0, 0, -273), p(0, 0, -216), 82, 102);
  for (let i = 0; i < 3; i++) {
    const a = (tau * i) / 3 + tau / 12;
    const tip = p(Math.cos(a) * 26, offset + Math.sin(a) * 26, focus);
    for (const delta of [-0.085, 0.085]) {
      alloy.bar(frame, shell(330, a + delta), tip, 5);
      alloy.bar(steel, shell(314, a + delta, 2), shell(344, a + delta, 2), 9);
    }
    for (const t of [0.23, 0.46, 0.71]) {
      alloy.bar(ivory, shell(330, a - 0.085).lerp(tip, t), shell(330, a + 0.085).lerp(tip, t), 3.2);
    }
  }
  const head = (z: number) => p(0, offset, focus + z);
  collar(oxide, ink, head(-61), head(-12), 36, 19);
  collar(alloy, steel, head(-17), head(6), 23, 31);
  collar(foil, ochre, head(6), head(58), 32, 28);
  collar(enamel, white, head(58), head(74), 31, 21);
  collar(lit, 0xde522a, head(74), head(81), 9);
  const pivot = p(0, 0, -130);
  const base = (h: number) => at(pivot.x, h, pivot.z + 7000);
  collar(oxide, deep, base(698), base(743), 206, 199, 32);
  collar(blanket, ivory, base(743), base(803), 198, 174, 32);
  collar(alloy, iron, base(803), base(824), 179, 179, 32);
  collar(enamel, white, base(824), base(848), 164, 148, 24);
  collar(alloy, iron, p(-164, 0, -130), p(164, 0, -130), 41);
  for (const s of [-1, 1]) {
    const hub = p(121 * s, 0, -130);
    const root = base(831).addScaledVector(u, 106 * s);
    for (const d of [-1, 1]) {
      const heel = root.clone().addScaledVector(pt(-u.z, 0, u.x), d * 81);
      alloy.bar(frame, heel, hub, 34, 8);
      enamel.bar(ivory, heel.clone().lerp(hub, 0.07), heel.clone().lerp(hub, 0.81), 37, 8);
    }
    collar(enamel, ivory, p(s * 95, 0, -130), p(s * 150, 0, -130), 74);
    collar(alloy, ochre, p(s * 150, 0, -130), p(s * 165, 0, -130), 56);
    collar(oxide, deep, p(s * 165, 0, -130), p(s * 173, 0, -130), 31);
  }
}

export function tower(yard: Yard) {
  foundation(yard);
  gallery(yard);
  gantry(yard);
  trackingArray(yard);
  exchange(yard);
  mast(yard);
  antenna(yard);
}
