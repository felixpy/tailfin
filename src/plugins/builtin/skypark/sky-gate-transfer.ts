import type { Point } from './spec';
import { type Works, ivory, porcelain, slate, trim, span } from './sky-gate-works';
import { type Route, parapet } from './sky-gate-walks';

export function transferHall(w: Works, z: number, y: number, rx: number, rz: number) {
  const width = rx * 0.73;
  const length = rz * 0.64;
  const crown = rx * 0.29;
  const brass = 0xaa835b;
  const roof = (u: number, t: number, h = 0): Point => [
    width * u * (1 - 0.23 * t ** 2),
    y + 20 + h + crown * (1 - 0.52 * t ** 2) * (1 - u ** 2),
    z + length * t,
  ];
  const foot = (u: number, t: number, h = 0): Point => {
    const [x, , d] = roof(u, t);
    return [x, y + h, d];
  };
  const stations = [-1, -0.82, -0.62, -0.4, -0.2, 0, 0.2, 0.4, 0.62, 0.82, 1];
  const cross = span(-1, 1, 32);
  const glass = 0x2a4b55;
  const uv = (u: number, t: number) => [u * width, length * t] as const;
  w.skin('pavilion', glass, cross, stations, (u, t) => roof(u, t), uv, true);
  for (const s of [-1, 1]) {
    const end = (u: number, h: number) => (h ? roof(u, s) : foot(u, s));
    const side = (t: number, h: number) => (h ? roof(s, t) : foot(s, t));
    w.skin('pavilion', glass, cross, [0, 1], end, undefined, s < 0);
    w.skin('pavilion', glass, stations, [0, 1], side, undefined, s > 0);
    for (const u of cross) {
      if (Math.abs(u) < 0.065) continue;
      w.beam('alloy', trim, end(u, 0), end(u, 1), 1.5);
    }
    for (const t of stations) {
      w.beam('plate', porcelain, foot(s * 0.928, t, -0.4), roof(s, t), 7, 6);
      w.beam('alloy', slate, foot(s * 0.928, t), roof(s * 0.61, t), 4, 5);
    }

    for (const [from, to] of [
      [0.26, 0.51],
      [0.535, 0.93],
      [0.95, 1.035],
    ] as const) {
      const slats = span(s * from, s * to, 8);
      const rim = to > 1;
      w.skin('plate', rim ? porcelain : ivory, slats, stations, (u, t) => roof(u, t, 5), uv, s > 0);
      w.skin('alloy', slate, slats, stations, (u, t) => roof(u, t, 1), uv, s < 0);
      for (const edge of [from, to]) {
        w.skin(
          'alloy',
          edge === from ? brass : trim,
          stations,
          [1, 5],
          (t, h) => roof(s * edge, t, h),
          undefined,
          edge === to ? s > 0 : s < 0,
        );
      }
      for (const tip of [-1, 1]) {
        w.skin('alloy', trim, slats, [1, 5], (u, h) => roof(u, tip, h), undefined, s !== tip);
      }
    }
    for (const d of [0.14, 0.255, 0.52, 0.94]) {
      w.skin(
        'alloy',
        d === 0.14 ? trim : slate,
        [d - 0.005, d + 0.005],
        stations,
        (u, t) => roof(u * s, t, 0.6),
        uv,
        s > 0,
      );
    }
    const lane: Route = (u, h, d) => [s * (width * 0.28 + d), y + h, z + length * u];
    const walk = span(-0.96, 0.96, 24);
    w.block('ashlar', porcelain, s * width * 0.28, y + 1.35, z, 71, 3, length * 1.92);
    for (const offset of [-34, 34]) {
      parapet(w, (u, h, d) => lane(u, h + 2.85, d + offset), walk);
    }
  }
  for (const t of stations) {
    const widthT = Math.abs(t) === 1 ? 0.012 : 0.004;
    const flanges = [t - widthT, t + widthT];
    for (const edge of flanges) {
      w.skin('alloy', slate, cross, [-5, 1.05], (u, h) => roof(u, edge, h), undefined, edge < t);
    }
    w.skin('alloy', trim, cross, flanges, (u, q) => roof(u, q, 1.05), uv, true);
    w.skin('alloy', slate, cross, flanges, (u, q) => roof(u, q, -5), uv);
    w.beam('alloy', trim, foot(0, t, -0.4), roof(0, t, -1), 6.5);
    w.block('plate', ivory, 0, y + 3, z + length * t, 11, 6.5, 12);
  }
}
