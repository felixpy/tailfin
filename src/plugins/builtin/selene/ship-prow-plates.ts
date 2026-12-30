import { Color } from 'three/webgpu';
import type { Yard, V } from './ship-fabrication';
import type { Frame } from './ship-prow-lines';

function profile(row: number) {
  if (row < 6) return [0, 6] as const;
  if (row < 14) return [11, 14] as const;
  return [19, 25] as const;
}

function tangent(p: V, q: V, r: V) {
  return q.clone().sub(p).normalize().add(r.clone().sub(q).normalize()).normalize();
}

function normal(frames: Frame[], k: number, j: number, rail: number, side: number) {
  const [lo, hi] = profile(rail);
  const shape = frames[k]!.contour;
  const point = shape[j]!;
  const section = tangent(shape[Math.max(j - 1, lo)]!, point, shape[Math.min(j + 1, hi)]!);
  const before = frames[Math.max(0, k - 1)]!.contour[j]!;
  const after = frames[Math.min(k + 1, frames.length - 1)]!.contour[j]!;
  return tangent(before, point, after).cross(section).normalize().multiplyScalar(side);
}

function hatch(z: number, j: number) {
  if (j === 3 && (z === -11520 || z === -6620 || z === -3950)) return 'cooler';
  if (j === 12 && (z === -13320 || z === -10870 || z === -7500 || z === -4430)) return 'access';
  if (j === 20 && (z === -12350 || z === -10080)) return 'access';
  if (j === 1 && (z === -12830 || z === -8200 || z === -4830)) return 'cover';
  return undefined;
}

type Tile = { p: V; n: V };
const metals = { slate: 0x596168, dark: 0x262d33, lip: 0xaeb0a9 };

function recess(
  y: Yard,
  side: number,
  outer: Tile[],
  kind: 'cooler' | 'cover' | 'access',
  paint: Color,
) {
  const face = (sheet: Yard['alloy'], color: Color | number, p: V, q: V, r: V, s: V) => {
    if (side > 0) sheet.face(color, p, q, r, s);
    else sheet.face(color, p, s, r, q);
  };
  const surface = (u: number, v: number, depth: number) => {
    const at = (key: keyof Tile) =>
      outer[0]![key]
        .clone()
        .lerp(outer[1]![key], u)
        .lerp(outer[3]![key].clone().lerp(outer[2]![key], u), v);
    return at('p').addScaledVector(at('n').normalize(), -depth);
  };
  const annulus = (left: number, top: number, depth: number) => [
    surface(left, top, depth),
    surface(1 - left, top, depth),
    surface(1 - left, 1 - top, depth),
    surface(left, 1 - top, depth),
  ];
  const left = kind === 'cooler' ? 0.14 : kind === 'cover' ? 0.116 : 0.312;
  const top = kind === 'cooler' ? 0.208 : kind === 'cover' ? 0.211 : 0.303;
  let edge = outer.map((item) => item.p);
  for (const [du, depth, tint, sheet] of [
    [0, 0, paint, y.shield],
    [0.014, -3, metals.lip, y.alloy],
    [0.029, 7, metals.slate, y.alloy],
    [0.034, 16, metals.dark, y.oxide],
  ] as const) {
    const inner = annulus(left + du, top + du, depth);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      face(sheet, tint, edge[i]!, edge[j]!, inner[j]!, inner[i]!);
    }
    edge = inner;
  }
  face(y.oxide, metals.dark, edge[0]!, edge[1]!, edge[2]!, edge[3]!);
  if (kind === 'cooler') {
    const pitch = (0.92 - 2 * left) / 12;
    for (let i = 0; i < 12; i++) {
      const u = left + 0.04 + pitch * i;
      const end = u + pitch * 0.53;
      face(
        y.alloy,
        0x98a1a1,
        surface(u, 0.258, 11),
        surface(end, 0.258, 1),
        surface(end, 0.742, 1),
        surface(u, 0.742, 11),
      );
    }
  } else {
    const boundary = annulus(left + 0.05, top + 0.062, kind === 'access' ? 8 : 2);
    const coating = kind === 'access' ? 0x798388 : 0xcacac2;
    face(y.blanket, coating, boundary[0]!, boundary[1]!, boundary[2]!, boundary[3]!);
    for (const u of [left + 0.073, 1 - left - 0.073]) {
      y.alloy.bar(metals.lip, surface(u, 0.414, 4), surface(u, 0.586, 4), 3, 6);
    }
  }
}

function expansion(
  y: Yard,
  side: number,
  tiles: Tile[],
  j: number,
  tint: Color,
  uv: (along: number, across: number) => [number, number],
  span: number,
) {
  const section = (u: number, v: number, depth: number) => {
    const a = tiles[0]!,
      b = tiles[1]!,
      c = tiles[2]!,
      d = tiles[3]!;
    const n = a.n.clone().lerp(b.n, u).lerp(d.n.clone().lerp(c.n, u), v).normalize();
    const p = a.p.clone().lerp(b.p, u).lerp(d.p.clone().lerp(c.p, u), v).addScaledVector(n, -depth);
    return { p, n };
  };
  const left = 0.34 - span * 0.5,
    right = left + span;
  const quad = (s: Yard['alloy'], paint: number, a: V, b: V, c: V, d: V) => {
    if (b.equals(c)) {
      if (side > 0) s.face(paint, b, c, d, a);
      else s.face(paint, b, a, d, c);
    } else if (side > 0) s.face(paint, a, b, c, d);
    else s.face(paint, a, d, c, b);
  };
  const shield = (u: number, v: number) => {
    const { p, n } = section(u, v, 0);
    return y.shield.vertex(p, n, tint, ...uv(u, v));
  };
  for (const [u, w] of [
    [0, left],
    [right, 1],
  ] as const) {
    const a = shield(u, 0),
      b = shield(w, 0),
      c = shield(w, 1),
      d = shield(u, 1);
    if (side > 0) y.shield.quad(a, b, c, d);
    else y.shield.quad(a, d, c, b);
  }
  const at = (u: number, v: number, d: number) => section(left + u * span, v, d).p;
  const endA = j === 2 || j === 11 || j === 19;
  const z = tiles[0]!.p.z;
  const freight = z >= -8650 && z < -3060;
  const endB = j === 5 || j === 13 || j === (freight ? 20 : 21);
  let prev = 0,
    level = 0;
  for (const [u, d, sheet, paint] of [
    [0.103, 0.5, y.alloy, 0xc5c2b9],
    [0.168, 3, y.alloy, 0x8d867a],
    [0.22, 12, y.oxide, 0x565453],
    [0.77, 12, y.oxide, 0x191e22],
    [0.82, 3, y.alloy, 0x6d6762],
    [0.927, 0.5, y.alloy, 0xbca886],
    [1, 0, y.alloy, 0xbab4ad],
  ] as const) {
    const a = at(prev, 0, level),
      b = at(u, 0, d),
      c = at(u, 1, d),
      e = at(prev, 1, level);
    quad(sheet, paint, a, b, c, e);
    if (endA) quad(y.oxide, 0x34363a, at(prev, 0, 0), at(u, 0, 0), b, a);
    if (endB) quad(y.oxide, 0x34363a, at(u, 1, 0), at(prev, 1, 0), e, c);
    prev = u;
    level = d;
  }
  for (const [u, r, coat] of [
    [0.385, 4.3, 0x94897b],
    [0.607, 3.2, 0xb2996c],
  ] as const)
    y.alloy.bar(coat, at(u, 0, 7), at(u, 1, 7), r, 6);
  const along = j % 2 ? 0.69 : 0.31;
  let start = along - 0.09;
  level = 6;
  for (const [v, d] of [
    [along - 0.054, -2],
    [along + 0.054, -2],
    [along + 0.09, 6],
  ] as const) {
    quad(
      y.alloy,
      0xb3afa7,
      at(0.15, start, level),
      at(0.85, start, level),
      at(0.85, v, d),
      at(0.15, v, d),
    );
    start = v;
    level = d;
  }
}

export function tile(y: Yard, side: number, frames: Frame[], k: number, j: number, tint: Color) {
  const point = (f: number, r: number) => ({
    p: frames[f]!.contour[r]!,
    n: normal(frames, f, r, j, side),
  });
  const vertices = [point(k - 1, j), point(k, j), point(k, j + 1), point(k - 1, j + 1)];
  const opening = hatch(frames[k - 1]!.z, j);
  if (opening) return recess(y, side, vertices, opening, tint);

  const count = 3;
  const u0 = (k - 1 + Math.floor(j / 2) + (side > 0 ? 1 : 0)) / count;
  const [lo, hi] = profile(j);
  const v0 = (j - lo) / (hi - lo);
  const uv = (u: number, v: number): [number, number] => [u0 + u / count, v0 + v / (hi - lo)];
  const z = frames[k - 1]!.z;
  if (
    ((j >= 2 && j <= 5) || (j >= 11 && j <= 13) || (j >= 19 && j <= 21)) &&
    (z === -12700 || z === -8650 || z === -5700 || z === -3520)
  ) {
    const joint = z === -8650 || z === -5700 ? 86 : 49;
    return expansion(y, side, vertices, j, tint, uv, joint / (frames[k]!.z - z));
  }
  const ids = vertices.map(({ p, n }, i) =>
    y.shield.vertex(p, n, tint, ...uv(i === 1 || i === 2 ? 1 : 0, i < 2 ? 0 : 1)),
  );
  if (side > 0) y.shield.quad(ids[0]!, ids[1]!, ids[2]!, ids[3]!);
  else y.shield.quad(ids[0]!, ids[3]!, ids[2]!, ids[1]!);
}
