import { Color, ShapeUtils, Vector2 } from 'three/webgpu';
import { ivory, pt, type Yard, type V, type Paint } from './ship-fabrication';
import type { Frame } from './ship-prow-lines';

const ferrite = 0x202832;
const satin = 0x929797;
const enamel = 0xf2eee4;
type Surface = Yard['alloy'];

function frame(side: number) {
  return (sheet: Surface, color: Paint, a: V, b: V, c: V, d: V) => {
    if (side > 0) sheet.face(color, a, b, c, d);
    else sheet.face(color, a, d, c, b);
  };
}

export function bridge(y: Yard, side: number, a: Frame, b: Frame, j: number) {
  const face = frame(side);
  const p = a.contour[j]!,
    q = a.contour[j + 1]!,
    r = b.contour[j + 1]!,
    s = b.contour[j]!;
  const at = (u: number, v: number, h: number) => {
    const point = p.clone().lerp(q, u).lerp(s.clone().lerp(r, u), v);
    point.y += h;
    return point;
  };
  const sweep = (u: number) => ((j + u) / 5) ** 2;
  const rim = (u: number, t: number, h: number) =>
    at(u, 0.06 + 0.38 * sweep(u) + t * (0.89 - 0.45 * sweep(u)), h);
  const pane = (u: number, t: number) => rim(u, t, 3 + 31 * t);
  const paneColor = j < 3 ? 0x162a3a : 0x21374b;
  face(y.shield, enamel, p, rim(0, 0, 0), rim(1, 0, 0), q);
  face(y.alloy, satin, rim(0, 0, 0), pane(0, 0), pane(1, 0), rim(1, 0, 0));
  face(y.oxide, ferrite, pane(0, 0), pane(0, 1), pane(1, 1), pane(1, 0));
  for (let i = 0; i < 2; i++) {
    const u = i / 2 + 0.025,
      v = u + 0.448;
    const glass = (across: number, t: number) => rim(across, t, 5 + 31 * t);
    face(y.alloy, paneColor, glass(u, 0.07), glass(u, 0.94), glass(v, 0.94), glass(v, 0.07));
    if (j !== 0 || i !== 0) {
      const x = i / 2;
      face(y.alloy, ivory, pane(x, 0), pane(x, 1), pane(x + 0.02, 1), pane(x + 0.02, 0));
    }
  }
  face(y.alloy, satin, pane(0, 1), rim(0, 1, 43), rim(1, 1, 43), pane(1, 1));
  face(y.shield, enamel, rim(0, 1, 43), s, r, rim(1, 1, 43));
  if (j === 4) {
    face(y.alloy, satin, rim(1, 0, 0), rim(1, 1, 0), rim(1, 1, 43), pane(1, 0));
    face(y.shield, ivory, rim(1, 1, 0), r, rim(1, 1, 43), rim(1, 1, 0));
  }
}

export function dorsal(y: Yard, side: number, a: Frame, b: Frame, k: number) {
  const face = frame(side);
  if (a.z < -14150 || a.z >= -2270) return;
  const slot = a.slot > 0 || b.slot > 0;
  const span = (f: Frame, u: number, h: number) => {
    const ledge = slot ? f.slot + u * 55 : u * Math.min(206, 0.184 * f.w);
    return pt(side * ledge, f.crown + h, f.z);
  };
  const at = (t: number, u: number, h: number) => span(a, u, h).lerp(span(b, u, h), t);
  const strip = (
    sheet: Surface,
    c: Paint,
    u: number,
    h: number,
    v: number,
    g: number,
    start = 0,
    end = 1,
  ) => {
    face(sheet, c, at(start, u, h), at(end, u, h), at(end, v, g), at(start, v, g));
  };
  if (slot) {
    if (a.z >= -11900 && b.z <= -9760) {
      const port = (f: Frame, u: number, drop: number) =>
        pt(side * f.slot * u, f.crown - drop, f.z);
      const upper = port(a, 0.87, 54),
        aft = port(b, 0.87, 54);
      y.alloy.bar(0x988e7f, upper, aft, 13, 8);
      for (const dz of [-59, 59]) {
        y.alloy.block(satin, pt(side * a.slot * 0.92, a.crown - 66, a.z + dz), 82, 74, 38);
      }
      const brace = port(a, 0.56, 46);
      y.alloy.bar(satin, port(a, 1.035, 91), brace, 26, 8);
      y.alloy.bar(0xe4e1d9, brace, port(a, 0, 37), 31, 8);
      y.oxide.block(0x36404a, brace, 55, 70, 79);
      if (side > 0) y.alloy.block(0xa3a39f, pt(0, a.crown - 35, a.z), 58, 69, 65);
    }
    strip(y.alloy, 0x575f65, 0, -27, 0, 10);
    strip(y.alloy, satin, 0, 10, 0.51, 15);
    strip(y.shield, enamel, 0.51, 15, 1, -2);
    strip(y.alloy, 0x5f676a, 0, 11, 0.12, 15, 0.21, 0.81);
    return;
  }
  if (a.z >= -7500 && a.z < -6620) return;
  strip(y.oxide, ferrite, 0, 6, 0.826, 6);
  strip(y.alloy, 0x778183, 0.826, 6, 0.856, 19);
  strip(y.alloy, satin, 0.856, 19, 0.927, 20);
  strip(y.shield, enamel, 0.927, 20, 1, -3);
  strip(y.alloy, 0x717679, 0, 9, 0.298, 9, 0.062, 0.946);
  strip(y.blanket, 0x535a61, 0.315, 8, 0.754, 8, 0.04, 0.957);
  strip(y.oxide, 0x272f34, 0.36, 10, 0.689, 10, 0.087, 0.92);
  for (const t of [0.119, 0.49, 0.84]) strip(y.alloy, satin, 0, 15, 0.824, 15, t, t + 0.044);
  const width = Math.min(18, (b.z - a.z) * 0.1);
  for (const [u, c] of [
    [0.385, 0xab9e87],
    [0.478, 0x847767],
    [0.657, 0xacb6ba],
  ] as const) {
    y.alloy.bar(c, at(0, u, 19), at(1, u, 19), width * 0.368, 8);
  }
  if (k % 3 === 0) {
    for (let i = 0; i < 9; i++)
      strip(
        y.alloy,
        new Color(satin).multiplyScalar(0.62 + 0.3 * Math.sin(i * 0.7)),
        0,
        19,
        0.295,
        25,
        i * 0.067 + 0.155,
        i * 0.067 + 0.18,
      );
  }
}

const brow = [
  [0, 459, 0, 389, -14859],
  [384, 479, 334, 397, -14771],
  [637, 494, 572, 462, -14564],
  [914, 522, 878, 488, -14427],
  [998, 401, 944, 374, -14308],
  [1032, 128, 891, 141, -14221],
  [1007, -172, 872, -147, -14150],
  [977, -489, 829, -421, -14041],
  [924, -642, 760, -577, -14060],
  [708, -712, 648, -612, -14306],
  [484, -693, 442, -605, -14391],
  [221, -664, 192, -586, -14446],
  [0, -652, 0, -591, -14464],
] as const;

function radome(y: Yard) {
  const plane = (p: Vector2) => pt(p.x, p.y, -14788 + 0.000165 * p.x * p.x + 0.376 * (424 - p.y));
  const edge = [
    [0, 383],
    [328, 386],
    [566, 408],
    [776, 444],
    [882, 325],
    [872, 107],
    [866, -158],
    [825, -425],
    [765, -548],
    [635, -605],
    [428, -623],
    [195, -628],
    [0, -630],
  ] as const;
  const rim = edge.map(([x, h]) => new Vector2(x, h));
  const opposite = rim
    .slice(1, -1)
    .toReversed()
    .map((p) => new Vector2(-p.x, p.y));
  const outside = [...rim, ...opposite];
  for (const side of [-1, 1]) {
    const face = frame(side);
    const at = (i: number, depth: number) => {
      const [x, h, u, v, z] = brow[i]!;
      return pt((x + (u - x) * depth) * side, h + (v - h) * depth, z - 10);
    };
    const lead = (i: number) => {
      const p = plane(rim[i]!);
      p.x *= side;
      return p;
    };
    for (let j = 1; j < rim.length; j++) {
      face(y.shield, enamel, at(j - 1, 0.8), at(j, 0.8), lead(j), lead(j - 1));
    }
  }
  const ports = [
    [0, 0, 362, 306, 48],
    [-643, -448, 126, 91, 24],
    [562, -490, 125, 102, 24],
  ] as const;
  const holes = ports.map(([x, h, outer, r, n]) => {
    const ring = Array.from({ length: n }, (_, i) => {
      const a = (i * Math.PI * 2) / n;
      return new Vector2(x + outer * Math.cos(a), h + outer * Math.sin(a));
    });
    const point = (i: number, d: number, z: number) => {
      const uv = ring[i]!.clone().lerp(new Vector2(x, h), 1 - d / outer);
      const p = plane(uv);
      p.z += z;
      return p;
    };
    const courses = [
      [outer, 0],
      [outer - 6, -4],
      [r + 12, -3],
      [r, 12],
      [r, 74],
      [r + 21, 101],
    ] as const;
    const paint = [0xa4a8a8, 0x3e464b, 0x75838b, 0x1e252d, 0x555d62];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      for (let k = 1; k < courses.length; k++) {
        const [a, s] = courses[k - 1]!,
          [b, t] = courses[k]!;
        y.alloy.face(paint[k - 1]!, point(i, a, s), point(i, b, t), point(j, b, t), point(j, a, s));
      }
    }
    return ring;
  });
  const triangles = ShapeUtils.triangulateShape(outside, holes);
  const vertices = [...outside, ...holes.flat()].map(plane);
  const points = vertices.map((p) => {
    const normal = pt(0.00033 * p.x, -0.376, -1).normalize();
    const tint = new Color(0xdedbd3).multiplyScalar(0.94 + (0.18 * p.y) / 600);
    return y.enamel.vertex(p, normal, tint, p.x / 205, p.y / 198);
  });
  for (const [a, b, c] of triangles) y.enamel.i.push(points[a!]!, points[c!]!, points[b!]!);
}

export function coaming(y: Yard, side: number) {
  if (side === 1) radome(y);
  const face = frame(side);
  const point = (i: number, t: number, offset: number) => {
    const [x, h, u, v, z] = brow[i]!;
    return pt((x + (u - x) * t) * side, h + (v - h) * t, z + offset);
  };
  const bands = [
    [0, 48],
    [0, 1],
    [0.18, -33],
    [0.72, -37],
    [0.83, -28],
    [0.84, -18],
    [1, -10],
    [1, 55],
    [0.74, 86],
    [0, 48],
  ] as const;
  const dyes = [satin, ivory, enamel, 0x9da3a4, ferrite, satin, 0x505962, 0x434b53, 0x343941];
  for (let i = 1; i < brow.length; i++) {
    for (let j = 1; j < bands.length; j++) {
      const [v, r] = bands[j]!,
        [u, s] = bands[j - 1]!;
      face(
        j === 3 ? y.shield : y.alloy,
        dyes[j - 1]!,
        point(i - 1, u, s),
        point(i, u, s),
        point(i, v, r),
        point(i - 1, v, r),
      );
    }
  }
}
