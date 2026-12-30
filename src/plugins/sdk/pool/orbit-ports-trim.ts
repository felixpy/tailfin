import type { Point, Shell, Stock } from './shell-parts';

export const left = -13.21,
  right = 7.2;
export const back = -10,
  front = -9.579;
export const sill = 0.24,
  head = 11.94,
  roof = 14.51;

export const apricot: Stock = ['stone', 0xe6d5bf, 0.505, 0.016];
export const ivory: Stock = ['metal', 0xebe6db, 0.409, 0.101];
export const titanium: Stock = ['metal', 0xc1ad8c, 0.279, 0.672];
export const graphite: Stock = ['metal', 0x465058, 0.389, 0.438];
export const seal: Stock = ['metal', 0x212930, 0.664, 0.029];
const amber: Stock = ['metal', 0xe68c38, 0.372, 0.156];
const anodized: Stock = ['metal', 0xb6b9b3, 0.355, 0.518];

export const pane = -9.82;
export const land = 0.055;

export const section: readonly (readonly [z: number, offset: number, stock: Stock])[] = [
  [back, land, graphite],
  [-9.978, 0.035, graphite],
  [-9.929, 0.034, titanium],
  [-9.901, 0.016, seal],
  [-9.887, 0.016, titanium],
  [-9.856, 0.014, seal],
  [-9.841, 0.005, seal],
  [-9.833, 0, seal],
  [-9.806, 0, graphite],
  [-9.792, 0.009, titanium],
  [-9.769, 0.009, titanium],
  [-9.752, 0.018, seal],
  [-9.739, 0.018, graphite],
  [-9.731, 0.012, titanium],
  [-9.683, 0.012, graphite],
  [-9.656, 0.019, seal],
  [-9.645, 0.019, titanium],
  [-9.636, 0.024, titanium],
  [-9.607, 0.025, ivory],
  [-9.589, 0.036, ivory],
  [front, land, ivory],
];

export interface Jamb {
  x(y: number): number;
  half: number;
  roll: number;
}

function axis(base: number, travel: number): Jamb {
  const slope = travel / (head - sill);
  return { x: (y) => base + (y - sill) * slope, half: travel ? 0.115 : 0, roll: -Math.atan(slope) };
}
export const jambs = [
  axis(-12.64, 0),
  axis(-5.08, -2.46),
  axis(4.04, 1.48),
  axis(6.69, 0),
] as const;

function cover(
  b: Shell,
  stock: Stock,
  base: number,
  top: number,
  a: (height: number) => number,
  c: (height: number) => number,
  depth: number,
  value = 1,
) {
  const lip = Math.min(0.009, depth * 0.62);
  const corners = (d: number, z: number): [Point, Point, Point, Point] => {
    const y0 = base + d,
      y1 = top - d;
    return [
      [a(y0) + d, y0, z],
      [c(y0) - d, y0, z],
      [c(y1) - d, y1, z],
      [a(y1) + d, y1, z],
    ];
  };
  const outer = corners(0, front);
  const inner = corners(lip, front + depth);
  b.face(stock, inner, value, inner[0][0], base);
  for (let k = 0; k < 4; k++) {
    const j = (k + 1) % 4;
    b.face(stock, [outer[k]!, outer[j]!, inner[j]!, inner[k]!], value * 0.955);
  }
}

export function header(b: Shell) {
  const center = (left + right) / 2;
  const width = right - left;
  b.block(anodized, [center, 12.054, front + 0.007], [width, 0.103, 0.014]);
  b.block(titanium, [center, 12.012, front + 0.015], [width, 0.012, 0.004]);
  const cuts = [() => left, jambs[1].x, jambs[2].x, () => right];
  for (let i = 1; i < cuts.length; i++) {
    const a = cuts[i - 1]!,
      c = cuts[i]!;
    const count = i === 2 ? 3 : i === 1 ? 2 : 1;
    const span = (y: number, k: number) => a(y) + ((c(y) - a(y)) * k) / count;
    for (let k = 0; k < count; k++) {
      cover(
        b,
        apricot,
        12.115,
        roof,
        (y) => span(y, k) + (k === 0 && i > 1 ? 0.079 : 0.004),
        (y) => span(y, k + 1) - (k === count - 1 && i < 3 ? 0.079 : 0.004),
        0.017,
        0.975 + 0.022 * Math.cos(i + k * 17),
      );
    }
  }
  for (const j of [jambs[1], jambs[2]]) {
    cover(
      b,
      ivory,
      12.111,
      roof,
      (y) => j.x(y) - 0.072,
      (y) => j.x(y) + 0.072,
      0.024,
    );
  }
}

export function shoe(b: Shell) {
  const z = front + 0.007;
  const w = right - left,
    center = (right + left) / 2;
  b.block(graphite, [center, 0.087, z], [w, 0.17, 0.014]);
  b.block(anodized, [center, 0.038, front + 0.019], [w, 0.068, 0.01], 0.003);
  b.block(titanium, [center, 0.168, front + 0.015], [w, 0.017, 0.006], 0.002);
  for (let i = 1; i < jambs.length; i++) {
    const a = jambs[i - 1]!.x(0.124) + 0.204;
    const c = jambs[i]!.x(0.124) - 0.204;
    const x = (a + c) / 2;
    b.block(seal, [x, 0.115, front + 0.015], [c - a, 0.057, 0.004]);
    for (const y of [0.104, 0.126])
      b.block(anodized, [x, y, front + 0.019], [c - a - 0.014, 0.012, 0.007], 0.002);
    const vents = Math.ceil((c - a) / 1.32);
    for (let k = 0; k <= vents; k++) {
      const centre = a + 0.008 + ((c - a - 0.016) * k) / vents;
      b.block(graphite, [centre, 0.115, front + 0.02], [0.016, 0.061, 0.01], 0.003);
      b.rod(anodized, [centre, 0.115, front + 0.025], [centre, 0.115, front + 0.026], 0.004, 8);
    }
  }
}

function bolt(b: Shell, x: number, y: number, z: number) {
  b.rod(graphite, [x, y, z - 0.001], [x, y, z + 0.001], 0.009, 12);
  b.rod(titanium, [x, y, z + 0.0005], [x, y, z + 0.0025], 0.0065, 6);
  b.rod(seal, [x, y, z + 0.002], [x, y, z + 0.0028], 0.0032, 6);
}

export function postTrim(b: Shell, j: Jamb) {
  if (!j.half) {
    const s = j.x(0) < 0 ? -1 : 1;
    const x = j.x(0) + s * 0.097;
    b.block(titanium, [x, 6.09, front + 0.004], [0.029, 11.778, 0.011], 0.003);
    b.block(graphite, [x + s * 0.022, 6.09, front + 0.003], [0.011, 11.778, 0.009]);
    return;
  }
  const node = (a: number, c: number, bottom: number, top: number) => {
    const width = (y: number) => bottom + ((top - bottom) * (y - a)) / (c - a);
    cover(
      b,
      ivory,
      a,
      c,
      (y) => j.x(y) - width(y),
      (y) => j.x(y) + width(y),
      0.025,
    );
  };
  node(0.013, 0.179, 0.159, 0.056);
  node(0.179, 0.581, 0.056, 0.046);
  node(head - 0.528, head + 0.061, 0.046, 0.056);
  node(head + 0.061, head + 0.372, 0.056, 0.159);
  for (const y of [0.106, 12.086])
    for (const s of [-1, 1]) bolt(b, j.x(y) + s * 0.058, y, front + 0.025);
  for (const [lo, hi] of [
    [0.589, 4.449],
    [4.46, 8.772],
    [8.783, head - 0.535],
  ] as const) {
    cover(
      b,
      seal,
      lo - 0.003,
      hi + 0.003,
      (y) => j.x(y) - 0.053,
      (y) => j.x(y) + 0.053,
      0.002,
    );
    cover(
      b,
      ivory,
      lo,
      hi,
      (y) => j.x(y) - 0.046,
      (y) => j.x(y) + 0.046,
      0.009,
    );
    for (const y of [lo + 0.049, hi - 0.049]) {
      bolt(b, j.x(y), y, front + 0.009);
    }
  }
}

export function servicePanel(b: Shell, j: Jamb, id: number) {
  const h = 1.326;
  const ca = Math.cos(j.roll),
    sa = Math.sin(j.roll);
  const at = (u: number, v: number, d: number): Point => [
    j.x(h) + ca * u - sa * v,
    h + sa * u + ca * v,
    front + d,
  ];
  b.block(titanium, at(0, 0, 0.012), [0.083, 0.189, 0.009], 0.004, 1, j.roll);
  b.block(graphite, at(0, 0, 0.018), [0.072, 0.139, 0.005], 0.002, 1, j.roll);
  b.block(seal, at(0, 0.027, 0.0204), [0.06, 0.057, 0.0008], 0, 1, j.roll);
  for (const s of [-1, 1]) {
    const [x, y] = at(0, s * 0.082, 0.016);
    bolt(b, x, y, front + 0.016);
  }
  const mark = (x: number, y: number, w: number, t: number, stock: Stock = ivory) => {
    const pt = (u: number, v: number) => at(u * 0.001, v * 0.001, 0.0215);
    b.face(stock, [pt(x, y), pt(x + w, y), pt(x + w, y + t), pt(x, y + t)]);
  };
  mark(-23, 41, 46, 3, ['light', 0xe9ad65, 0, 0, 0.892]);
  mark(-22, -8, 3, 28);
  mark(-20, 17, 12, 3);
  mark(-9, 5, 3, 12);
  mark(-20, 3, 12, 3);
  if (id === 1) {
    mark(16, -8, 3, 28);
    mark(10, 15, 7, 3);
  } else {
    for (const [x, y, w, t] of [
      [5, 17, 15, 3],
      [17, 5, 3, 13],
      [5, 4, 15, 3],
      [5, -7, 3, 12],
      [5, -8, 15, 3],
    ] as const)
      mark(x, y, w, t);
  }
  b.block(seal, at(0, -0.043, 0.022), [0.048, 0.024, 0.004], 0.001, 1, j.roll);
  b.block(anodized, at(0, -0.043, 0.025), [0.036, 0.011, 0.005], 0.002, 1, j.roll);
  b.block(amber, at(0.009, -0.043, 0.0277), [0.003, 0.009, 0.001], 0, 1, j.roll);
}
