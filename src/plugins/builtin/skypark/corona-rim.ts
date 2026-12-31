import { Matrix4, Vector3 } from 'three/webgpu';
import type { Surfaces } from './corona-finishes';
import { type Skin, nacelleAngle, radial, tau, tone } from './corona-geometry';
import { type Frame, loft, rail } from './corona-loft';

const lanePitch = 48;
const datum = -7;
const ductR = 19.85;
const spinScale = 0.833;
const count = 72;
const cornerWidth = 24 * (1 - Math.tan(tau / 8 - tau / count));

const elbow = 1631.65;
const keel = 25.2;

function turningDuct(s: Surfaces, at: Frame, x0: number) {
  const sweep = 6;
  const rings = Array.from({ length: sweep + 2 }, (_row, k) => {
    const frame = k === 0;
    const t = Math.max(0, k - 1) / sweep;
    const a = ((1 - t) * Math.PI) / 2;
    return Array.from({ length: count }, (_, i) => {
      const b = (i * tau) / count;
      const x = Math.sin(b),
        y = -Math.cos(b);
      const scale = 1 / Math.max(Math.abs(x), Math.abs(y));
      const h = 1616 - y * scale * (frame ? 14 : 12.7);
      const spread = (frame ? lanePitch / 2 : 21.6) * scale;
      return at(
        x0 + x * (ductR + (spread - ductR) * Math.sin(a)),
        y * ductR * Math.cos(a) - keel * (1 - Math.cos(a)),
        -elbow + (elbow - h) * Math.sin(a),
      );
    });
  });
  const tint = tone(0x15232d);
  for (let k = 1; k < rings.length; k++) {
    const row = rings[k]!,
      prev = rings[k - 1]!;
    const next = rings[Math.min(k + 1, rings.length - 1)]!;
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      if (k === 1) s.alloy.face(0x766d60, [prev[i]!, prev[j]!, row[j]!, row[i]!]);
      const around = row[j]!.clone().sub(row[(i + count - 1) % count]!);
      const along = next[i]!.clone().sub(k === 1 ? row[i]! : prev[i]!);
      const id = s.carbon.vertex(
        row[i]!,
        around.cross(along).normalize(),
        tint,
        i / count,
        k / sweep,
      );
      if (k > 1) {
        const adjacent = i === count - 1 ? id + 1 - count : id + 1;
        s.carbon.quad(id - count, adjacent - count, id, adjacent);
      }
    }
  }

  for (let i = 0; i < 15; i++) {
    const a = ((i + 1.5) * tau) / 15;
    const stay = i % 3 === 0;
    const guide: Frame = (x, y, z) =>
      at(x0 + x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z);
    loft(
      s.alloy,
      stay ? 0x727b80 : 0x4a5865,
      [
        [-1632.79, 11.4, 8.7, -0.44, -0.53],
        [-1631.4, 11.4, 8.7, stay ? 0.54 : 0.28, -0.13],
        [-1628.9, 11.4, 8.7, 1.17, 1.04],
      ],
      guide,
      [
        [-1, 0],
        [-1, 1],
        [1, 1],
        [1, 0],
      ],
    );
  }
}

function rolled(
  skin: Skin,
  tint: number,
  from: Vector3[],
  to: Vector3[],
  previous?: Vector3[],
  following?: Vector3[],
  offset = 0,
  jointed = false,
) {
  const color = tone(tint);
  const seam = tone(tint, 0.14);
  const span = from[0]!.distanceTo(to[0]!) / 34;
  for (let i = 0; i <= count; i++) {
    const k = i % count;
    const chord = from[(k + 1) % count]!.clone().sub(from[(k + count - 1) % count]!);
    const tangent = to[k]!.clone().sub(from[k]!).normalize();
    const incoming = previous
      ? from[k]!.clone().sub(previous[k]!).normalize().add(tangent)
      : tangent;
    const outgoing = following
      ? following[k]!.clone().sub(to[k]!).normalize().add(tangent)
      : tangent;
    const n = chord.clone().cross(incoming).normalize();
    const m = chord.cross(outgoing).normalize();
    const joint = jointed && i % 9 === 4;
    const row = (t: number) => {
      const j = k + Math.sign(t);
      const sample = (ring: Vector3[]) =>
        t ? ring[k]!.clone().lerp(ring[j]!, Math.abs(t)) : ring[k]!;
      const c = joint && !t ? seam : color;
      const u = (2 * (i + t)) / count;
      const id = skin.vertex(sample(from), n, c, u, offset);
      skin.vertex(sample(to), m, c, u, offset + span);
      if (i) skin.strip(id - 2);
    };
    if (joint) row(-0.036);
    row(0);
    if (joint) row(0.036);
  }
}

function bellmouth(s: Surfaces, at: Frame, lane: number, exhaust: boolean) {
  const x0 = lane * lanePitch;
  const point = (i: number, r: number, h: number, square = false) => {
    const a = (i * tau) / count;
    const x = Math.sin(a),
      y = -Math.cos(a);
    if (square) {
      const m = 1 / Math.max(Math.abs(x), Math.abs(y));
      const corner = lane * x > 0 && Math.abs(Math.abs(x) - Math.abs(y)) < 0.001;
      return at(
        x0 + x * m * (corner ? r - cornerWidth / 2 : r),
        y * m * (corner ? r - cornerWidth / 2 : r),
        -h,
      );
    }
    return at(x0 + x * r, y * r, -h);
  };
  const ring = (r: number, h: number, square = false) =>
    Array.from({ length: count }, (_, i) => point(i, r, h, square));
  turningDuct(s, at, x0);
  for (const side of [-1, 1]) {
    loft(
      s.alloy,
      0x8d969a,
      [
        [-1630, x0 + side * 12, 0.64, -22.1, -25.6],
        [-1625, x0 + side * 11.5, 1.25, -20.4, -26.15],
        [-1607, x0 + side * 9.6, 1.05, -20.6, -26],
        [-1602, x0 + side * 9, 0.89, -22.1, -25.7],
      ],
      at,
      [
        [-1, 0],
        [-1, 1],
        [1, 1],
        [1, 0],
      ],
    );
  }
  const motor = ring(3.09, 1628.4);
  s.carbon.face(0x1b2832, motor);
  const journal = ring(3.09, 1632.89);
  rolled(s.alloy, 0x797d7b, ring(2.39, 1632.89), journal);
  rolled(s.alloy, 0x37474e, journal, motor);
  const lip = [
    [s.carbon, 0x273542, ductR, 1642.18],
    [s.alloy, 0x6d7678, 19.82, 1642.55],
    [s.carbon, 0x3a4858, 19.74, 1648.17],
    [s.carbon, 0x192532, 19.83, 1648.35],
    [s.carbon, 0x405063, 19.64, 1654.2],
    [s.alloy, 0x968e80, 19.64, 1655.09],
    [s.carbon, 0x233442, 19.69, 1655.48],
    [s.alloy, 0x9a9c97, 19.77, 1658.7],
    [s.alloy, 0xc1bbae, 20.07, 1660.47],
    [s.alloy, 0xe6e0d1, 20.4, 1661.4],
    [s.alloy, 0xd5c9b4, 20.78, 1661.99],
    [s.alloy, 0xd5c9b4, 21.2, 1662.3],
    [s.alloy, 0xb0a690, 21.74, 1662.28],
    [s.alloy, 0xa79984, 22.09, 1661.95],
    [s.alloy, 0x6d7476, 22.39, 1660.72],
    [s.carbon, 0x19212a, 22.58, 1659.56],
    [s.alloy, 0x797e7d, 22.89, 1659.47],
    [s.carbon, 0x464d51, 22.89, 1659.03],
    [s.carbon, 0x616366, 24, 1659],
  ] as const;
  const rings = [
    ring(ductR, elbow),
    ...lip.map(([, , r, h], i) => ring(r, h, i === lip.length - 1)),
  ];
  const seat = rings.at(-2)!;
  seat.forEach((p, i) => p.lerp(rings.at(-1)![i]!, 0.39));
  let offset = 0;
  for (let i = 0; i < lip.length; i++) {
    const [material, tint] = lip[i]!;
    const a = rings[i]!,
      b = rings[i + 1]!;
    const first = i === 0 || lip[i - 1]?.[0] !== material;
    const end = lip[i + 1]?.[0] !== material;
    rolled(
      material,
      tint,
      a,
      b,
      first ? undefined : rings[i - 1],
      end ? undefined : rings[i + 2],
      offset,
      i < lip.length - 3,
    );
    offset += a[0]!.distanceTo(b[0]!) / 34;
  }
  if (!exhaust) return;
  for (let i = 0; i < 8; i++) {
    const a = (tau * i) / 8;
    const guide: Frame = (x, y, z) =>
      at(x0 + x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z);
    loft(
      s.alloy,
      0x929897,
      [
        [3.4, 0, 0.86, 6.1, -4.1],
        [5.75, -0.08, 0.56, 5.6, -4],
        [12.5, -0.46, 0.43, 4.8, -3.25],
        [18.68, -1.14, 0.37, 5.5, -2.7],
        [19.89, -1.22, 0.63, 5.78, -3.79],
      ],
      (u, v, r) => guide(r, u, v - 1652),
    );
  }
  let cone = ring(3.19, 1646.02);
  s.carbon.face(0x232e36, cone);
  for (const [r, h] of [
    [4.7, 1647.17],
    [4.8, 1651],
    [4.31, 1654.2],
    [2.86, 1657.2],
    [1, 1659],
  ] as const) {
    const cap = ring(r, h);
    rolled(s.alloy, 0x596472, cap, cone);
    cone = cap;
  }
  s.carbon.face(0x222d34, cone.toReversed());
}

function cooler(s: Surfaces, at: Frame, sign: number) {
  const p = (t: number, d: number, y: number) =>
    at(sign * (108.35 + 32.1 * t + d), (7.1 + 1.2 * t) * y, -1632 + 22 * t);
  const face = (skin: Skin, tint: number, points: Vector3[]) =>
    skin.face(tint, sign > 0 ? points : points.toReversed());
  const strip = (skin: Skin, tint: number, d: number, y: number, e: number, v: number) =>
    face(skin, tint, [p(0, d, y), p(1, d, y), p(1, e, v), p(0, e, v)]);
  strip(s.ceramic, 0xb9b9b2, -2.36, 1.12, 0.42, 0.98);
  strip(s.alloy, 0x9d886b, 0.42, 0.98, 0.95, 0.84);
  strip(s.alloy, 0x665a4b, 0.95, 0.84, 0.1, 0.76);
  strip(s.carbon, 0x25333b, 0.1, 0.76, 0.1, -0.76);
  strip(s.alloy, 0x83745f, 0.1, -0.76, 0.88, -0.85);
  strip(s.ceramic, 0xb5b5b0, 0.88, -0.85, -2.41, -1.08);
  for (const y of [0.58, 0.35, 0.12, -0.11, -0.34, -0.57]) {
    strip(s.alloy, 0xa6a49d, 0.04, y + 0.09, 0.86, y);
    strip(s.alloy, 0x727777, 0.86, y, 0.81, y - 0.034);
    strip(s.alloy, 0x474d51, 0.81, y - 0.034, 0.07, y + 0.024);
  }
  for (const t of [0.33, 0.67]) {
    const post = (d: number, t0: number, t1: number) => [
      p(t0, d, -0.76),
      p(t1, d, -0.76),
      p(t1, d, 0.76),
      p(t0, d, 0.76),
    ];
    const lip = post(1.04, t - 0.003, t + 0.003),
      heel = post(0.08, t - 0.008, t + 0.008);
    face(s.alloy, 0x989a92, lip);
    for (const i of [1, 3]) {
      const j = (i + 1) % 4;
      face(s.alloy, 0x5f6669, [lip[j]!, lip[i]!, heel[i]!, heel[j]!]);
    }
  }
  for (const t of [0, 1]) {
    const i = t ? 1.115 : -0.115;
    const outside = [p(i, -3.1, 0.98), p(t, 0.95, 0.84), p(t, 0.88, -0.85), p(i, -3.1, -0.98)];
    const jamb = [p(t, 0.1, -0.76), p(t, 0.88, -0.85), p(t, 0.95, 0.84), p(t, 0.1, 0.76)];
    face(s.ceramic, 0xc1c1b8, t ? outside.toReversed() : outside);
    face(s.alloy, 0x746854, t ? jamb.toReversed() : jamb);
  }
}

function nacelle(s: Surfaces, at: Frame) {
  const layer = (h: number, w: number, y: number, t: number) => {
    const round = h === 1659 ? 0 : h === 1661.6 ? 0.52 : 1;
    const arc = Array.from({ length: 24 }, (_, i) => {
      const corner = Math.floor(i / 6);
      const q = (i % 6) / 5;
      const theta = ((corner + q) * tau) / 4;
      const a = (corner * tau) / 4;
      const b = a + tau / 4;
      const ox = Math.sin(a) * (1 - q) + Math.sin(b) * q;
      const oy = Math.cos(a) * (1 - q) + Math.cos(b) * q;
      const x = (corner < 2 ? 1 : -1) * (w - t) + t * (ox * (1 - round) + Math.sin(theta) * round);
      const v =
        (corner === 0 || corner === 3 ? 1 : -1) * (y - t) +
        t * (oy * (1 - round) + Math.cos(theta) * round);
      return at(x, v, -h);
    });
    return arc;
  };
  let last = layer(1659, 72, 24, cornerWidth);
  function lip(
    skin: Skin,
    colour: number,
    h: number,
    w: number,
    y: number,
    t: number,
    throat = false,
  ) {
    const next = layer(h, w, y, t);
    let u = 0;
    for (let i = 0; i < last.length; i++) {
      const j = (i + 1) % last.length;
      const width = (last[i]!.distanceTo(last[j]!) + next[i]!.distanceTo(next[j]!)) / 136;
      if (i === 11 && throat) {
        skin.face(colour, [last[i]!, next[i]!, at(72, -keel, -1602), at(72, -keel, -1630)]);
        skin.face(colour, [at(-72, -keel, -1630), at(-72, -keel, -1602), next[j]!, last[j]!]);
      } else {
        const point = (k: number, x: number) => {
          const a = ((Math.floor(k / 6) + (k % 6) / 5) * tau) / 4;
          const chord = at(Math.cos(a), -Math.sin(a), 0).sub(at(0, 0, 0));
          const delta = next[k]!.clone().sub(last[k]!);
          const v = delta.length() / 34;
          const n = delta.cross(chord).normalize();
          const c = tone(colour);
          const id = skin.vertex(last[k]!, n, c, x, 0);
          skin.vertex(next[k]!, n, c, x, v);
          return id;
        };
        const l = point(i, u),
          r = point(j, u + width);
        skin.quad(l, l + 1, r, r + 1);
      }
      u += width;
    }
    last = next;
  }
  lip(s.alloy, 0x778081, 1661.6, 72.55, 24.56, cornerWidth + 0.42);
  lip(s.alloy, 0xc5c1b3, 1663, 73.85, 25.33, cornerWidth + 1.54);
  lip(s.ceramic, 0xe3e0d7, 1661.5, 78, 25.9, 9.6);
  lip(s.ceramic, 0xdfded8, 1655, 84, 26, 12.3);
  lip(s.paint, 0xcccac0, 1648, 89, 26, 14.1);
  lip(s.alloy, 0x87827b, 1647.61, 89.14, 25.89, 14.1);
  lip(s.ceramic, 0xd8d6d0, 1647.26, 89.38, 25.91, 14.1);
  lip(s.ceramic, 0xe3e2dd, 1635, 97, 25.66, 15.8);
  lip(s.ceramic, 0xdcdcd3, 1630, 102, keel, 16.5);
  lip(s.ceramic, 0xdcdcd3, 1602, 142, keel, 16.4, true);
  lip(s.ceramic, 0xc1c4c1, 1597, 151, 23.8, 15);
  lip(s.paint, 0xb2b5b5, 1576, 170, 14.3, 12.4);
  lip(s.paint, 0xb7b9b4, 1554, 221, 12.8, 10);
  s.carbon.face(0x363f48, last.toReversed());
  for (const sign of [-1, 1]) {
    loft(
      s.ceramic,
      0xe5dfd0,
      [
        [-1655, sign * 78, 6, 15, -16],
        [-1632, sign * 96, 12, 21, -21],
        [-1610, sign * 126, 14, 22, -19.2],
        [-1593, sign * 170, 19, 20, -14.7],
        [-1573, sign * 201, 23, 18, -14.2],
        [-1557, sign * 233, 12, 13, -15],
      ],
      at,
    );
    cooler(s, at, sign);
    const x = sign * 24;
    rail(s.carbon, 0x23282e, at, x, 0, -1659.04, 0.14, 47.97, 0.22);
    for (const up of [-1, 1]) {
      rail(s.carbon, 0x20272b, at, x, up * 20.92, -1659.08, 1.76, 4.98, 0.34);
      rail(s.alloy, 0x83817b, at, x, up * 20.92, -1659.22, 1.38, 4.66, 0.29);
      for (const y of [19.43, 22.41]) {
        s.carbon.face(
          0x253239,
          Array.from({ length: 8 }, (_, i) =>
            at(
              x + 0.225 * Math.sin((i * tau) / 8),
              up * y + 0.225 * Math.cos((i * tau) / 8),
              -1659.39,
            ),
          ),
        );
      }
    }
    rail(s.alloy, 0x8b8980, at, sign * 27, 25.19, -1616, 11.8, 0.61, 3.35);
    rail(s.carbon, 0x2b383e, at, sign * 27, 25.33, -1616, 11.23, 0.46, 2.93);
    rail(s.lit, tone(0xffedd6, 1.1), at, sign * 27, 25.43, -1616, 10.66, 0.44, 2.23);
  }
}

export function rimBanks(s: Surfaces) {
  const mounts: Matrix4[] = [];
  for (let i = 0; i < 8; i++) {
    const a = nacelleAngle(i);
    const at: Frame = (x, y, z) => radial(a, -z, y + datum, x);
    const exhaust = Math.cos(a) < 0;
    for (const skin of [s.carbon, s.alloy, s.ceramic]) {
      skin.lamps = [-1, 1].map((side) => at(side * 27, 26.24, -1616));
    }
    nacelle(s, at);
    for (const lane of [-1, 0, 1]) {
      bellmouth(s, at, lane, exhaust);
      const origin = at(lane * lanePitch, 0, -(exhaust ? 1598 : 1599.3));
      mounts.push(
        new Matrix4()
          .makeRotationY(-a)
          .scale(new Vector3(spinScale, spinScale, 0.66))
          .setPosition(origin),
      );
    }
    for (const skin of [s.carbon, s.alloy, s.ceramic]) skin.lamps = [];
  }
  return mounts;
}
