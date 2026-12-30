import { CatmullRomCurve3, TubeGeometry, Vector3 } from 'three/webgpu';
import { stoneOrigin } from './paving';
import { colonnade } from './colonnade';
import { mezzanineLounge } from './mezzanine-lounge';
import { bronze, heart, reveal, satin, type Stock, type Point, type Shell } from './shell-parts';
import {
  loungeOffset,
  clubFloor as floor,
  galleryEdge,
  hallEnd,
  hallWidth,
  landing,
  run,
  stairCentre,
  plinth,
} from './gallery-plan';

const brass: Stock = ['metal', 0xce9554, 0.243, 0.81];
const handrail: Stock = ['metal', 0xd5a864, 0.233, 0.76];
const nosing: Stock = ['stone', 0xe2cda5, 0.418, 0];
const walnut: Stock = ['wood', 0x76402b, 0.366, 0];
const stringerDepth = 0.303;
const deckDepth = 0.166;
const baseboard: Stock = ['metal', 0x435454, 0.264, 0.62];
const rails = [0.247, 0.49, 0.731, 0.951, 1.01];

function post(b: Shell, x: number, y: number, z: number, strong = false, foot = 0) {
  const spindle = (lo: number, hi: number, r: number, material: Stock) =>
    b.rod(material, [x, y + lo, z], [x, y + hi, z], r, 12);
  spindle(foot, foot + 0.022, strong ? 0.061 : 0.052, reveal);
  spindle(foot + 0.022, foot + 0.047, strong ? 0.054 : 0.041, brass);
  spindle(foot + 0.047, 1.01, strong ? 0.034 : 0.017, bronze);
  spindle(foot + 0.085, foot + 0.104, strong ? 0.044 : 0.029, brass);
  for (const h of [0.247, 0.49, 0.731])
    spindle(h - 0.016, h + 0.016, strong ? 0.038 : 0.023, reveal);
  spindle(0.918, 0.972, strong ? 0.046 : 0.027, brass);
  spindle(0.982, 1.018, 0.032, satin);
}
function rail(b: Shell, path: Point[]) {
  const spine = new CatmullRomCurve3(path.map((p) => new Vector3(...p)));
  for (const h of rails) {
    const top = h > 1;
    const radius = top ? 0.035 : h > 0.9 ? 0.016 : 0.009;
    const tube = new TubeGeometry(spine, path.length - 1, radius, top ? 16 : 8).translate(0, h, 0);
    const uv = tube.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i));
    b.append(
      top ? handrail : h < 0.9 ? bronze : brass,
      tube,
      2 * Math.PI * radius,
      spine.getLength(),
    );
    if (top) {
      for (const t of [0, 1]) {
        const p = spine.getPoint(t),
          tangent = spine.getTangent(t);
        p.y += h;
        const offset = (d: number): Point => [
          p.x + d * tangent.x,
          p.y + d * tangent.y,
          p.z + d * tangent.z,
        ];
        b.rod(satin, offset(-0.036), offset(0.036), 0.038, 16);
      }
    }
  }
}

function balcony(b: Shell) {
  const nearSide = galleryEdge(landing + 0.0001);
  function span(a: number, c: number, parts: number) {
    const rim = (z: number, h = 0, d = 0): Point => [
      (a === landing && z === landing ? nearSide : galleryEdge(z)) + d,
      floor + h,
      z,
    ];
    const length = (c - a) / parts;
    const railPath: Point[] = [];
    for (let j = 0; j <= parts; j++) {
      const z = j === parts ? c : a + length * j;
      post(b, ...rim(z), j === 0 || j === parts);
      if (j === parts) {
        railPath.push(rim(c));
        break;
      }
      const n = 6;
      for (let i = 0; i < n; i++) {
        const p = z + (i * length) / n,
          q = i === n - 1 && j === parts - 1 ? c : z + ((i + 1) * length) / n;
        const inset = (m: Stock, lo: number, hi: number, x: number) =>
          b.face(m, [rim(p, lo, x), rim(q, lo, x), rim(q, hi, x), rim(p, hi, x)], 1, p);
        const origin = stoneOrigin(p, i, z);
        const course = (start: number, end: number, gain: number) =>
          b.face(
            heart,
            [
              [hallWidth, floor, end],
              [hallWidth, floor, start],
              rim(start, 0, -0.052),
              rim(end, 0, -0.052),
            ],
            gain,
            origin,
            -origin,
          );
        course(p, q - 0.0028, 0.98 + 0.123 * Math.sin(origin));
        course(q - 0.0028, q, 0.32);
        const l = floor - deckDepth;
        b.face(
          walnut,
          [
            rim(p, -deckDepth, -0.052),
            [hallWidth, l, p],
            [hallWidth, l, q],
            rim(q, -deckDepth, -0.052),
          ],
          1,
          0,
          p,
        );
        inset(walnut, -deckDepth, 0, -0.052);
        inset(brass, -0.144, -0.021, -0.057);
        inset(baseboard, -0.075, -0.065, -0.061);
        inset(satin, -0.037, -0.011, -0.062);
        b.rod(bronze, rim(p, -0.149, -0.06), rim(q, -0.149, -0.06), 0.016, 8);
        railPath.push(rim(p));
      }
    }
    rail(b, railPath);
  }
  span(hallEnd + 0.01, landing, 6);
  span(landing, 9.9, 14);
  const x = stairCentre(landing);
  for (const [a, c] of [
    [galleryEdge(landing), x - run.half],
    [x + run.half, nearSide],
  ] as const) {
    rail(b, [
      [a, floor, landing],
      [c, floor, landing],
    ]);
    b.block(brass, [(a + c) / 2, floor - 0.082, landing], [c - a, 0.164, 0.066], 0.004);
  }
}

function staircase(b: Shell) {
  const { count, rise, tread, half } = run;
  const at = (i: number, offset: number, y: number): Point => {
    const z = run.z - i * tread;
    return [stairCentre(z) + offset, y, z];
  };
  for (let i = 0; i < count; i++) {
    const h = plinth + (i + 1) * rise,
      level = h - rise;
    const strip = (m: Stock, u: number, v: number, y: number, w: number, val = 1) => {
      b.face(
        m,
        [at(i + u, -w, y), at(i + u, w, y), at(i + v, w, y), at(i + v, -w, y)],
        val,
        0,
        i * tread,
      );
    };
    strip(nosing, 0, 1, h, half, 0.954 + 0.04 * Math.sin(i * 7));
    strip(brass, 0.04, 0.089, h + 0.001, half);
    const lo = Math.max(plinth - 0.006, level - stringerDepth);
    const hi = Math.max(plinth - 0.006, h - stringerDepth);
    b.face(
      walnut,
      [at(i + 1, -half, hi), at(i + 1, half, hi), at(i, half, lo), at(i, -half, lo)],
      0.89,
      0,
      i * tread,
    );
    const fascia = (m: Stock, y: number, t: number, z: number) => {
      b.face(m, [at(i, -half, y), at(i, half, y), at(i, half, t), at(i, -half, t)], 1, 0, z);
    };
    fascia(walnut, level, h, i);
    b.rod(brass, at(i, -half, h - 0.012), at(i, half, h - 0.012), 0.014, 10);
    for (const s of [-1, 1]) {
      const w = half * s;
      const p = (j: number, y: number, offset = 0): Point => at(i + j, w + offset * s, y);
      const side = 0.054;
      const high = level + 0.18;
      const outer = [
        p(0, lo, side),
        p(1, hi, side),
        p(1, high + rise, side),
        p(0, high, side),
      ] as const;
      const inner = [
        p(0, lo, -side),
        p(1, hi, -side),
        p(1, high + rise, -side),
        p(0, high, -side),
      ] as const;
      const surface = (a: Point, d: Point, c: Point, e: Point, tone = 1) =>
        b.face(walnut, s > 0 ? [a, d, c, e] : [e, c, d, a], tone, i * tread);
      surface(...outer);
      surface(inner[3], inner[2], inner[1], inner[0]);
      surface(outer[3], outer[2], inner[2], inner[3]);
      surface(inner[0], inner[1], outer[1], outer[0], 0.75);
      if (i === 0) surface(inner[0], outer[0], outer[3], inner[3]);
      if (i === count - 1) surface(outer[1], inner[1], inner[2], outer[2]);
      for (const y of [-0.214, 0.038, 0.157])
        b.rod(
          brass,
          p(0, Math.max(plinth, level + y), side),
          p(1, Math.max(plinth, h + y), side),
          y > 0.1 ? 0.017 : 0.008,
          10,
        );
      if (i % 2 === 0) post(b, ...p(0, level), i === 0, 0.147);
      if (i === count - 1) post(b, ...p(1, h), true, 0.158);
    }
  }
  const lower = floor - stringerDepth;
  const upper = floor - deckDepth;
  b.face(walnut, [
    at(count, half, lower),
    at(count, -half, lower),
    at(count, -half, upper),
    at(count, half, upper),
  ]);
  b.block(
    brass,
    [stairCentre(landing), lower + 0.017, landing],
    [half * 2 + 0.082, 0.011, 0.011],
    0.003,
  );
  for (const s of [-1, 1])
    rail(
      b,
      Array.from({ length: count * 3 + 1 }, (_, i) => at(i / 3, s * half, plinth + (i * rise) / 3)),
    );
}
export function mezzanine(b: Shell) {
  balcony(b);
  b.translated([loungeOffset, 0, 0], mezzanineLounge);
  colonnade(b);
  staircase(b);
}
