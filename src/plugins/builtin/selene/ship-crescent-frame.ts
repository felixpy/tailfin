import { Color, Vector2 } from 'three/webgpu';
import { type Paint, type Yard } from './ship-fabrication';
import { type Shell } from './ship-district-kit';
import { chalk, graphite, length, limestone, reveal, sidePoint } from './ship-crescent';

type Outline = readonly Vector2[];
const span = (a: Vector2, b: Vector2) => b.clone().sub(a).normalize();
const left = (v: Vector2) => new Vector2(-v.y, v.x);
function allowance(a: Vector2, b: Vector2) {
  if (a.x === b.x && Math.abs(a.x) === length) return 217;
  if (a.y === b.y && Math.abs(a.y) === reveal) return 52;
  return Math.abs(a.y - b.y) < 310 ? 61 : 48;
}

function opening(cell: Outline, inset: number) {
  const pts = cell.map((v, i) => {
    const a = cell[(i + cell.length - 1) % cell.length]!,
      b = cell[(i + 1) % cell.length]!;
    const u = span(a, v),
      w = span(v, b);
    const m = v.clone().addScaledVector(left(u), allowance(a, v) + inset);
    const n = v.clone().addScaledVector(left(w), allowance(v, b) + inset);
    return m.addScaledVector(u, n.sub(m).cross(w) / u.cross(w));
  });
  const corners = pts.map((p, i) => {
    const a = pts[(i + pts.length - 1) % pts.length]!,
      b = pts[(i + 1) % pts.length]!;
    const cut = Math.min(178 + inset * 0.5, p.distanceTo(a) * 0.32, p.distanceTo(b) * 0.32);
    const u = p.clone().addScaledVector(span(p, a), cut);
    const v = p.clone().addScaledVector(span(p, b), cut);
    return { p, u, v };
  });
  const edge: Vector2[] = [],
    lip: Vector2[] = [];
  for (let i = 0; i < cell.length; i++) {
    const j = (i + 1) % cell.length;
    const a = cell[i]!,
      b = cell[j]!,
      { p, u, v } = corners[i]!;
    const steps = Math.ceil(a.distanceTo(b) / 140);
    const roll = 19;
    for (let k = 0; k < roll; k++) {
      const t = k / roll;
      edge.push(a);
      lip.push(u.clone().lerp(p, t).lerp(p.clone().lerp(v, t), t));
    }
    for (let k = 0; k < steps; k++) {
      edge.push(a.clone().lerp(b, k / steps));
      lip.push(v.clone().lerp(corners[j]!.u, k / steps));
    }
  }
  return { edge, lip };
}

function cellFrame(y: Yard, cell: Outline) {
  const { edge, lip } = opening(cell, 0);
  const land = opening(cell, 13).lip;
  const chamfer = opening(cell, 21).lip;
  const seal = opening(cell, 24).lip;
  const throat = opening(cell, 35).lip;
  for (const side of [-1, 1]) {
    const ring = (outline: Outline, d: number) =>
      outline.map((p) => ({
        at: sidePoint(p.x, p.y, side, d),
        u: (1 + p.x / length) * 8,
        v: (1 + p.y / reveal) * 1.5,
      }));
    type Ring = ReturnType<typeof ring>;
    const connect = (skin: Shell, colour: Paint, outer: Ring, inner: Ring) => {
      const tint = new Color(colour);
      const count = outer.length;
      const faces = outer.map((p, i) => {
        const j = (i + 1) % count;
        return inner[j]!.at.clone()
          .sub(p.at)
          .cross(inner[i]!.at.clone().sub(outer[j]!.at))
          .normalize()
          .multiplyScalar(-side);
      });
      let along = 0;
      for (let k = 0; k <= count; k++) {
        const i = k % count,
          prev = (i + count - 1) % count;
        const a = outer[i]!,
          b = inner[i]!;
        const norm = faces[prev]!.clone().add(faces[i]!).normalize();
        if (k) along += b.at.distanceTo(inner[prev]!.at);
        const shell = skin === y.shield;
        const u = along / 118;
        const id = skin.vertex(a.at, norm, tint, shell ? a.u : u, shell ? a.v : 0);
        skin.vertex(b.at, norm, tint, shell ? b.u : u, shell ? b.v : a.at.distanceTo(b.at) / 76);
        if (!k) continue;
        if (a.at.equals(outer[prev]!.at)) {
          if (side > 0) skin.i.push(id, id - 1, id + 1);
          else skin.i.push(id, id + 1, id - 1);
        } else if (side > 0) skin.quad(id, id - 2, id - 1, id + 1);
        else skin.quad(id - 2, id, id + 1, id - 1);
      }
    };
    const top = ring(lip, 1),
      seat = ring(land, -5),
      rim = ring(chamfer, -13),
      bead = ring(seal, -20),
      wall = ring(throat, -89);
    const steps = cell.some((p) => Math.abs(p.x) === length) ? 4 : 1;
    let last = ring(edge, 7);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const next = ring(
        edge.map((p, j) => p.clone().lerp(lip[j]!, t)),
        7 - 6 * t,
      );
      connect(y.shield, chalk, last, next);
      last = next;
    }
    connect(y.shield, chalk, last, top);
    connect(y.enamel, limestone, top, seat);
    connect(y.alloy, 0x999f9f, seat, rim);
    connect(y.oxide, 0x282f37, rim, bead);
    connect(y.alloy, 0x808889, bead, wall);
    connect(y.oxide, graphite, wall, ring(throat, -155));
  }
}

export function framework(y: Yard) {
  const nodes = [
    [-length, 0],
    [-3220, 54],
    [-1120, -50],
    [1110, 62],
    [3220, -65],
    [length, 0],
  ].map(([x, h]) => new Vector2(x, h));
  const outer = [
    [-length, -length],
    [-3650, -2620],
    [-1950, -705],
    [225, 1530],
    [2730, 3810],
    [length, length],
  ];
  const inner = [
    [-length, -length],
    [-3950, -2840],
    [-1515, -195],
    [660, 1930],
    [2660, 3630],
    [length, length],
  ];
  for (const d of [-1, 1]) {
    const bay = d < 0 ? inner : outer;
    const foot = (i: number, j: number) => new Vector2(bay[i]![j], d * reveal);
    const trace = (points: Vector2[]) => cellFrame(y, d === 1 ? points : points.toReversed());
    for (let i = 0; i < nodes.length - 1; i++) {
      const a = nodes[i]!,
        b = nodes[i + 1]!;
      if (i) trace([a, foot(i, 1), foot(i, 0)]);
      trace([a, b, foot(i + 1, 0), foot(i, 1)]);
    }
  }
}
