import type { Piece, Finish, Point } from './club-kit-parts';

const rubber: Finish = [0x325261, 0.415];
const lining: Finish = [0x102125, 0.64];
const lagoon: Finish = [0x40b8ae, 0.373];
const ivory: Finish = [0xe1dec4, 0.472];

function sling(b: Piece, x: number) {
  const edge = [
    [0.007, -0.009],
    [0.007, 0.009],
    [-0.007, 0.009],
    [-0.007, -0.009],
    [0.007, -0.009],
  ] as const;
  b.sheet(rubber, 14, 4, (u, v) => {
    const a = (u - 0.5) * Math.PI;
    const [w, d] = edge[Math.round(v * 4)]!;
    const dx = (0.05 + w) * Math.sin(a);
    const y = -0.111 + (0.131 + w) * Math.cos(a);
    const contact = 0.013 - Math.abs(dx) * Math.tan(Math.PI / 12);
    return [x + dx, Math.abs(a) < 0.3 ? Math.max(y, contact) : y, -0.079 - d];
  });
  for (const s of [-1, 1]) {
    b.block(rubber, [x + s * 0.049, -0.115, -0.075], [0.015, 0.038, 0.036], 0.004);
    b.block(ivory, [x + s * 0.049, -0.115, -0.093], [0.01, 0.005, 0.003]);
  }
}

function pocket(b: Piece, x: number, side: number) {
  const last = 5;
  const stations = [
    [0.111, 0.052, 0.058, 0.042],
    [0.128, 0.054, 0.062, 0.03],
    [0.163, 0.055, 0.061, 0.01],
    [0.192, 0.057, 0.052, 0.002],
    [0.233, 0.055, 0.038, 0],
    [0.261, 0.049, 0.026, 0],
  ] as const;
  const at = (u: number, i: number, inset: number): Point => {
    const [y, r, h, scoop] = stations[i]!;
    const a = (u - 0.5) * Math.PI,
      lift = Math.cos(a);
    return [
      x + (r - inset) * Math.sin(a) + side * (y - 0.111) * 0.04,
      -y - scoop * lift,
      -0.049 - (h - inset) * lift,
    ];
  };
  b.sheet(
    rubber,
    10,
    last,
    (u, v) => at(u, Math.round(v * last), 0),
    (_, v) => 0.74 + 0.26 * v,
  );
  b.sheet(
    lining,
    10,
    2,
    (u, v) => at(1 - u, Math.round(v * last), 0.004),
    (_, v) => 0.51 - 0.39 * v,
  );
  b.sheet(ivory, 10, 2, (u, v) => {
    const [a, y, d] = at(1 - u, 0, 0.004 * v);
    const roll = Math.sin(Math.PI * v);
    return [a, y + 0.002 * roll, d - 0.0012 * roll];
  });
  b.sheet(lining, 10, 1, (u, v) => at(u, last, 0.004 * v));
  for (const row of [2, 3]) {
    b.sheet(lagoon, 8, 1, (u, v) => {
      const t = 0.111 + 0.778 * u;
      const [a, h, d] = at(t, row, 0);
      const [a2, h2, d2] = at(t, row + 1, 0);
      return [a + 0.14 * v * (a2 - a), h + 0.14 * v * (h2 - h), d + 0.14 * v * (d2 - d) - 0.00091];
    });
  }
}

function blade(b: Piece, x: number, side: number) {
  const span = [
    [0.097, 0.046, 0.042],
    [0.134, 0.05, 0.042],
    [0.211, 0.062, 0.042],
    [0.271, 0.069, 0.041],
    [0.339, 0.085, 0.038],
    [0.433, 0.1, 0.041],
    [0.472, 0.099, 0.044],
    [0.492, 0.092, 0.049],
  ] as const;
  const rib = [
    [-1, 0],
    [-1, 0.011],
    [-0.923, 0.016],
    [-0.846, 0.008],
    [-0.52, 0.008],
    [-0.396, 0.004],
    [0, 0.006],
    [0.396, 0.004],
    [0.52, 0.008],
    [0.846, 0.008],
    [0.923, 0.016],
    [1, 0.011],
    [1, 0],
    [0, -0.002],
    [-1, 0],
  ] as const;
  const last = span.length - 1;
  const cross = (i: number, j: number): Point => {
    const [y, width, d] = span[j]!;
    const [q, depth] = rib[i]!;
    const tip = Math.max(0, (j - last + 2) / 2);
    const cut = (0.026 * (1 - Math.abs(q)) - 0.006 * q * side) * tip;
    const drift = (y - 0.097) * 0.032 * side - (side < 0 ? 0.017 : 0) * tip;
    return [x + q * width + drift, -y + cut, -d - depth];
  };
  b.sheet(
    lagoon,
    rib.length - 1,
    last,
    (u, v) => cross(Math.round(u * (rib.length - 1)), Math.round(v * last)),
    (u, v) => 0.55 + 0.41 * v + 0.083 * Math.sin(u * 7),
  );
  b.sheet(rubber, 10, 1, (u, v) => {
    const i = Math.round(u * 10) + 1;
    const [a, y, z] = cross(i, 0);
    return [a, y, v === 1 ? z : -span[0][2] + 0.002 * (1 - Math.abs(rib[i]![0]))];
  });
  b.sheet(rubber, 10, 1, (u, v) => {
    const i = Math.round(u * 10) + 1;
    const [a, y, z] = cross(i, last);
    return [a, y, v === 0 ? z : -span[last]![2] + 0.002 * (1 - Math.abs(rib[i]![0]))];
  });
  for (const [i, ink] of [
    [1, rubber],
    [2, ivory],
    [9, ivory],
    [10, rubber],
  ] as const) {
    b.sheet(ink, 1, last, (u, v) => {
      const [a, y, d] = cross(i + u, Math.round(v * last));
      return [a, y, d - 0.00043];
    });
  }
}

export function trainingFin(b: Piece, x: number, side: number) {
  sling(b, x);
  blade(b, x, side);
  pocket(b, x, side);
}
