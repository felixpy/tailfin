import { tau, type Finish, type Piece, type Point } from './club-kit-parts';

const lagoon: Record<'tread' | 'foam' | 'footbed' | 'band' | 'piping', Finish> = {
  tread: [0x153331, 0.67],
  foam: [0x285b55, 0.56],
  footbed: [0x447972, 0.49],
  band: [0x206058, 0.394],
  piping: [0xc6d1b8, 0.45],
};

const bell = (x: number) => Math.exp(-x * x);
const width = (t: number) =>
  Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 8)) *
  (0.046 + 0.013 * t - 0.009 * bell((t - 0.355) * 7));
const rise = (t: number) =>
  0.008 * Math.max(0, (t - 0.84) / 0.16) ** 2 + 0.002 * Math.max(0, 1 - t / 0.092) ** 2;
const sole = (t: number) => 0.025 - 0.007 * t + 0.002 * bell((t - 0.36) * 9) + rise(t);

export function slide(k: Piece, side: number, colors = lagoon) {
  const { tread, foam, footbed, band, piping } = colors;
  const print = (u: number, t: number, h: number): Point => [
    width(t) * u + side * (0.008 * bell((t - 0.366) * 7) - 0.004 * t),
    h,
    0.139 - t * 0.281 + 0.003 * side * u * Math.sin(Math.PI * t),
  ];
  const edge = (t: number) => sole(t) + 0.005 - 0.001 * Math.cos(t * tau);
  const station = (v: number) => 0.5 - 0.5 * Math.cos(Math.PI * v);
  const profile = (stock: Finish, levels: readonly (readonly [number, number])[]) => {
    k.sheet(stock, 48, levels.length - 1, (u, v) => {
      const t = 0.5 - 0.5 * Math.cos(u * tau),
        direction = u < 0.5 ? 1 : -1;
      const [scale, mix] = levels[Math.round(v * (levels.length - 1))]!;
      const y = 0.0025 + rise(t);
      return print(direction * scale, t, y + (edge(t) - y) * mix);
    });
  };
  profile(tread, [
    [0.956, 0],
    [0.992, 0.098],
    [1, 0.22],
  ]);
  profile(foam, [
    [1, 0.22],
    [1, 0.785],
    [0.989, 0.93],
    [0.975, 1],
  ]);
  k.sheet(tread, 1, 24, (u, v) => {
    const t = station(v);
    return print((0.5 - u) * 1.912, t, 0.0025 + rise(t));
  });
  for (let i = 0; i < 16; i++) {
    const start = 0.047 + 0.057 * i;
    k.sheet(tread, 2, 3, (u, v) => {
      const t = start + [0, 0.005, 0.039, 0.044][Math.round(v * 3)]! + 0.01 * Math.abs(2 * u - 1);
      return print((0.5 - u) * 1.79, t, rise(t) + (v === 0 || v === 1 ? 0.00265 : 0));
    });
  }
  const upper = (u: number, t: number) => {
    const x = (2 * u - 1) * 0.975;
    const rim = t === 0 || t === 1 ? 1 : (x / 0.975) ** 6;
    const arch = (1 - side * x) * 0.00285 * bell((t - 0.368) * 7);
    const base = sole(t) + arch - 0.00167 * bell((t - 0.142) * 9);
    return print(x, t, base + (edge(t) - base) * rim);
  };
  k.sheet(
    footbed,
    10,
    24,
    (u, v) => upper(u, station(v)),
    (u, v) => {
      const t = station(v);
      const x = (2 * u - 1) * side;
      const heel = bell((t - 0.169) * 10) * bell(x * 1.68);
      const ball = bell((t - 0.724) * 8.9) * bell((x + 0.12) * 1.48);
      const shadow = bell((t - 0.661) * 8);
      return 1 - 0.285 * heel - 0.17 * ball - 0.462 * shadow - 0.14 * (2 * u - 1) ** 6;
    },
  );
  for (const t of [0.099, 0.159, 0.219, 0.285, 0.433, 0.803, 0.862, 0.92]) {
    k.sheet(foam, 7, 2, (u, v) => {
      const p = upper(0.118 + 0.764 * u, t + 0.01 * v + 0.013 * (u - 0.5) ** 2);
      p[1] += 0.00082 * (1 - Math.abs(2 * v - 1));
      return p;
    });
  }

  const loop = (u: number, t: number, d: number): Point => {
    const a = (u - 0.5) * Math.PI;
    const across = 0.995 * Math.sin(a);
    const s = 0.535 + 0.271 * t + 0.051 * side * across - 0.028 * Math.cos(a);
    const p = print(across, s, 0.0155 + (0.058 - 0.016 * t + d) * Math.cos(a));
    p[0] += Math.sin(a) * d;
    return p;
  };
  const cover = (finish: Finish, section: readonly (readonly [number, number])[], shade = 1) => {
    k.sheet(
      finish,
      colors === lagoon ? 18 : 22,
      section.length - 1,
      (u, v) => {
        const [t, d] = section[Math.round(v * (section.length - 1))]!;
        return loop(u, t, d);
      },
      (u) => shade * (0.91 + 0.09 * Math.sin(Math.PI * u)),
    );
  };
  cover(band, [
    [0, 0.0025],
    [0.016, 0.004],
    [0.055, 0.0045],
    [0.094, 0.0045],
  ]);
  cover(piping, [
    [0.094, 0.0045],
    [0.106, 0.00495],
    [0.118, 0.0045],
  ]);
  cover(band, [
    [0.118, 0.0045],
    [0.136, 0.0045],
  ]);
  cover(piping, [
    [0.136, 0.0045],
    [0.148, 0.00495],
    [0.16, 0.0045],
  ]);
  cover(band, [
    [0.16, 0.0045],
    [0.43, 0.0045],
    [0.695, 0.0045],
    [0.92, 0.0045],
    [0.984, 0.004],
    [1, 0.0025],
    [1, 0],
  ]);
  cover(
    band,
    [
      [1, 0],
      [0.973, -0.001],
      [0.51, -0.001],
      [0.055, -0.001],
      [0, 0],
      [0, 0.0025],
    ],
    0.42,
  );
  k.shadow(0.082, 0.17, 0.64, side * 0.002, -0.057);
  k.shadow(0.067, 0.129, 0.57, side * 0.002, 0.064);
  return loop;
}
