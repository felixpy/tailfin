import type { Point } from './spec';
import { type Works, ivory, porcelain, span } from './sky-gate-works';
import { brass, limestone, bronze, type Address } from './sky-gate-manor';
import { channelScale, spanX } from './sky-gate-span';
import { type Route } from './sky-gate-walks';
import { bayWidth, storey } from './sky-gate-cabins';

const honey = 0xffd48f;
const green = 0x30514e;
const floor = 1.08;
const terrace = floor + 2 * storey;
const forecourt = 6.8;
const depth = 2.4;
type Face = { at: Route; run: number[]; flip: boolean; width: number; end?: boolean };

function platform(w: Works, site: Address) {
  const { x, y, z, half, run } = site;
  w.block('ashlar', limestone, x, y + 0.31, z, 2 * half + 4.58, 0.88, 2 * run + forecourt * 2);
  w.block('paving', 0xdbbfa1, x, y + 0.9, z, 2 * half + 4.84, 0.36, 2 * run + forecourt * 2 + 0.2);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const h = (5 - i) * 0.18;
      const reach = 0.32 * (i + 0.5);
      w.block(
        'ashlar',
        ivory,
        x,
        y + h / 2 - 0.04,
        z + s * (run + forecourt + 0.1 + reach),
        half * 1.13,
        h + 0.08,
        0.34,
      );
      w.block(
        'ashlar',
        ivory,
        x + s * (half + depth + reach),
        y + h / 2 - 0.04,
        z,
        0.35,
        h + 0.08,
        Math.min(run * 0.49, 48),
      );
    }
  }
}

function pillar(w: Works, at: Route, u: number, h: number) {
  const profile = [
    [floor - 0.1, 0.49, -0.12, limestone],
    [terrace - 0.2, 0.32, 0.02, ivory],
    [terrace + 1.6, 0.3, 0.02, porcelain],
    [h - 1.8, 0.28, -0.1, ivory],
    [h, 0.53, 0.29, limestone],
  ] as const;
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
    [-1, -1],
  ] as const;
  w.skin(
    'ceramic',
    (_, i) => profile[i]![3],
    [0, 1, 2, 3, 4],
    [0, 1, 2, 3, 4],
    (j, i) => {
      const [y, r, inset] = profile[i]!;
      const [a, b] = corners[j]!;
      return at(u + r * a, y, inset + r * b);
    },
  );
}

function frontage(w: Works, face: Face, h: number) {
  const { at, run, flip, width } = face;
  const distance = width - 1.6;
  const count = Math.max(2, Math.round((distance * 2) / bayWidth));
  const windows = span(-distance, distance, Math.ceil(count / 3));
  w.skin(
    'rooms',
    0xffecd0,
    windows,
    [floor, terrace, h],
    (u, y) => at(u, y, -1.6),
    (u, y) => [(u / distance + 1) * count * bayWidth * 0.5, y - floor],
    flip,
  );
  const ledge = (
    m: Parameters<Works['skin']>[0],
    c: number,
    a: number,
    b: number,
    d: number,
    e: number,
  ) => {
    w.skin(
      m,
      c,
      [-1, 1],
      [0, 1],
      (u, v) => {
        const setback = v ? e : d;
        return at(u * (width + setback), v ? b : a, setback);
      },
      undefined,
      flip,
    );
  };
  ledge('teak', 0xdfccb6, terrace - 0.49, terrace - 0.49, -1.61, 1.29);
  ledge('ceramic', ivory, terrace - 0.49, terrace, 1.29, 1.29);
  ledge('paving', 0xdabf98, terrace, terrace, 1.29, -1.61);
  ledge('crystal', 0x94bfc1, terrace, terrace + 1.18, 1.13, 1.13);
  ledge('alloy', brass, terrace + 1.12, terrace + 1.24, 1.14, 1.14);
  ledge('light', honey, terrace - 0.45, terrace - 0.36, 1.313, 1.313);
  ledge('teak', 0xe9bc96, h - 0.56, h - 0.56, -1.62, 1.32);
  ledge('ceramic', ivory, h - 0.56, h + 0.23, 1.32, 1.32);
  if (face.end) ledge('ceramic', porcelain, h + 0.23, h + 0.23, 1.32, 0);
  const door = Math.min(7.1, width * 0.42);
  for (const [i, u] of run.entries()) {
    if (Math.abs(u) < door || (face.end && (i === 0 || i === run.length - 1))) continue;
    pillar(w, at, u, h);
    if (i % 2 === 1 && i < run.length - 1) {
      w.beam('alloy', bronze, at(u, 2, 0.32), at(u, 5.96, 0.32), 0.72, 0.26);
      w.beam('light', honey, at(u, 2.58, 0.49), at(u, 5.81, 0.49), 0.25);
    }
  }
  w.skin(
    'copper',
    0x7faba6,
    [-door, door],
    [-1.59, 1.5, 2.25],
    (u, d) => at(u, 5.37 - 0.16 * d, d),
    undefined,
    !flip,
  );
  w.beam('alloy', brass, at(-door, 4.98, 2.25), at(door, 4.98, 2.25), 0.24, 0.34);
  w.beam('light', honey, at(-door, 4.79, 2.23), at(door, 4.79, 2.23), 0.115, 0.088);
  for (const s of [-1, 1]) {
    w.beam('alloy', bronze, at(s * door, floor, 1.84), at(s * door, 5.12, 1.84), 0.22);
    w.beam('alloy', brass, at(s * door, floor, 1.84), at(s * door, 1.53, 1.84), 0.39);
  }
  w.skin(
    'glass',
    0x65888c,
    [-door, door],
    [floor, 5.5],
    (u, y) => at(u, y, -1.43),
    undefined,
    flip,
  );
  for (const a of span(-door, door, 6))
    w.beam('alloy', brass, at(a, floor, -1.41), at(a, 5.66, -1.41), 0.12);
}

function skylight(w: Works, site: Address, h: number, bays: number[]) {
  const { x, y, z, half: r, run } = site;
  const shoulder = r * 0.6;
  const rise = Math.min(10, shoulder * 0.57);
  const roof = (u: number, t: number, d = 0): Point => [
    x + t * shoulder,
    y + h + 3 + rise * (1 - t * t) + d,
    z + u,
  ];
  const crown = span(-1, 1, 10);
  w.block('paving', 0xc4ad8b, x, y + h - 0.62, z, r * 2, 0.26, run * 2);
  const slot = shoulder * 0.61;
  for (const s of [-1, 1]) {
    w.block('alloy', brass, x + s * slot, y + h - 0.13, z, 0.19, 0.78, run * 2);
    w.block('light', honey, x + s * (slot - 0.11), y + h + 0.14, z, 0.07, 0.11, run * 2);
  }
  w.skin('glass', 0x3c6463, bays, [-slot, slot], (u, a) => [x + a, y + h - 0.33, z + u]);
  for (const u of bays.slice(1, -1)) {
    w.block('ceramic', ivory, x, y + h - 0.07, z + u, slot * 2, 0.51, 0.36);
    w.block('teak', ivory, x, y + h - 0.06, z + u, shoulder * 2, 0.38, 1.78);
  }
  w.skin(
    'pavilion',
    0x8ebfbe,
    bays,
    crown,
    (u, t) => roof(u, t),
    (u, t) => [u * 3.7, t * shoulder * 3.6],
  );
  for (const [i, u] of bays.entries()) {
    const weight = i % 3 === 0 ? 0.28 : 0.14;
    w.skin('ceramic', ivory, [-weight, weight], crown, (d, t) => roof(u + d, t, 0.11));
    w.skin('alloy', brass, [-0.43, 0.16], crown, (d, t) => roof(u + weight, t, d));
  }
  for (const side of [-1, 1]) {
    const p = (u: number, d: number): Point => [x + side * shoulder, y + h + d, z + u];
    w.skin('pavilion', 0x8ebfbe, bays, [1.65, 3], p, (u, v) => [u * 3.7, v * 3.6], side > 0);
    w.beam('alloy', brass, p(-run, 2.86), p(run, 2.86), 0.58, 0.34);
    const spanRoof = (u: number, d: number): Point => [
      x + side * (shoulder + (r + 1.32 - shoulder) * d),
      y + h + 1.8 - 1.57 * d,
      z + u,
    ];
    w.skin('copper', 0x80b8a9, bays, [0, 1], spanRoof, undefined, side < 0);
    for (const u of bays) {
      w.beam('alloy', green, p(u, 1.7), p(u, 3), 0.31);
      w.beam('alloy', 0xb99b6c, spanRoof(u, 0), spanRoof(u, 1), 0.22, 0.28);
    }
    w.skin(
      'ceramic',
      porcelain,
      crown,
      [0, 1],
      (t, v) => (v ? roof(side * run, t, -0.23) : [x + t * shoulder, y + h - 0.62, z + side * run]),
      undefined,
      side < 0,
    );
    w.skin(
      'glass',
      0x7da5a4,
      crown,
      [0, 1],
      (t, v) => roof(side * (run + 0.06), t, v ? -0.43 : -2.42 - rise * (1 - t * t)),
      undefined,
      side < 0,
    );
    for (const t of crown)
      w.beam(
        'alloy',
        brass,
        roof(side * (run + 0.13), t, -0.2),
        roof(side * (run + 0.13), t, -2.42 - rise * (1 - t * t)),
        0.21,
      );
    for (const s of [-1, 1]) {
      w.skin('ceramic', porcelain, [0, 1], [0, 1], (d, v) => {
        const [a, b, c] = spanRoof(s * run, d);
        return [a, v ? b : y + h - 0.56, c];
      });
    }
  }
}

export function station(w: Works, site: Address) {
  const local = { ...site, x: spanX(site.x), half: site.half * channelScale };
  const { x, y, z, half, run } = local;
  const h = terrace + storey * Math.max(2, Math.floor(half / 6));
  const bays = span(-run, run, 2 * Math.max(2, Math.round(run / (bayWidth * 2))));
  const front = span(-half, half, 2 * Math.max(1, Math.round(half / (bayWidth * 2))));
  w.cantilever(0, () => {
    platform(w, local);
    for (const s of [-1, 1]) {
      const side: Route = (u, b, d) => [x + s * (half + d), y + b, z + u];
      frontage(w, { at: side, run: bays, flip: s > 0, width: run }, h);
      const end: Route = (u, b, d) => [x + u, y + b, z + s * (run + d)];
      frontage(w, { at: end, run: front, flip: s < 0, width: half, end: true }, h);
    }
    skylight(w, local, h, bays);
  });
}
