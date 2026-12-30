import { tau, type Finish, type Piece, type Point } from './club-kit-parts';

const cap: Finish = [0x155b58, 0.33];
const peel: Finish = [0xf29d32, 0.419];
const seam: Finish = [0xd97b29, 0.51];
const milk: Finish = [0xffefcd, 0.36];

export function sunCream(b: Piece) {
  b.shadow(0.049, 0.048, 0.76);
  b.shadow(0.057, 0.092, 0.31, -0.013, 0.029);
  b.turn(
    cap,
    [
      [0, 0.001],
      [0.016, 0.001],
      [0.018, 0],
      [0.019, 0],
      [0.0203, 0.0014],
      [0.0205, 0.008],
      [0.0198, 0.0086],
      [0.0205, 0.0092],
      [0.0205, 0.022],
      [0.019, 0.023],
      [0.018, 0.023],
    ],
    20,
  );
  b.block(cap, [0, 0.0085, -0.0201], [0.011, 0.008, 0.002]);
  b.block(milk, [0, 0.0068, 0.0204], [0.009, 0.0022, 0.001]);

  const body = [
    [0.023, 0.018, 0.018],
    [0.024, 0.018, 0.018],
    [0.028, 0.0215, 0.0215],
    [0.035, 0.023, 0.0217],
    [0.041, 0.0237, 0.021],
    [0.043, 0.024, 0.0208],
    [0.061, 0.0265, 0.0194],
    [0.097, 0.029, 0.0159],
    [0.117, 0.031, 0.011],
    [0.13, 0.033, 0.006],
    [0.143, 0.034, 0.00097],
  ] as const;
  const sides = 24;
  const profile = (u: number, row: number): Point => {
    const [y, w, d] = body[row]!;
    const x = w * Math.sin(u * tau);
    const pinch = Math.exp(-((x + 0.012) ** 2 / 0.000108) - (y - 0.121) ** 2 / 0.00029);
    const bend = Math.max(0, (y - 0.098) / 0.045) ** 2;
    return [x + 0.003 * bend, y, d * Math.cos(u * tau) * (1 - 0.3 * pinch) - 0.004 * bend];
  };
  const band = (dye: Finish, start: number, rows: number) => {
    b.sheet(
      dye,
      sides,
      rows,
      (u, v) => profile(u, start + Math.round(v * rows)),
      (u, v) => 0.86 + 0.14 * Math.sin(0.62 + Math.PI * v) + 0.017 * Math.cos(3 * tau * u),
    );
  };
  band(milk, 0, 4);
  band(cap, 4, 1);
  band(peel, 5, body.length - 6);
  b.block(seam, [0.003, 0.1455, -0.004], [0.068, 0.005, 0.0021]);

  b.sheet(seam, 72, 1, (u, v) => [
    0.003 + 0.066 * (u - 0.5),
    0.1436 + 0.0038 * v,
    -0.00296 + (Math.round(72 * u) % 2) * 0.00019,
  ]);

  const ink = (w: number, t: number): Point => {
    const i = Math.floor(w);
    const s = w - i;
    const side = s + t < 1 ? 0 : 1;
    const p = profile((i + side) / sides, 6 + side);
    const q = profile((i + 1 - side) / sides, 6 + side);
    const r = profile((i + side) / sides, 7 - side);
    for (let j = 0; j < 3; j++) {
      p[j] = p[j]! + Math.abs(side - s) * (q[j]! - p[j]!) + Math.abs(side - t) * (r[j]! - p[j]!);
    }
    p[2] += 0.00031;
    return p;
  };
  b.sheet(milk, 28, 4, (u, v) => {
    const a = u * tau;
    return ink((v - 1) * Math.sin(a) * 1.57, 0.605 + (1 - v) * Math.cos(a) * 0.294);
  });
  b.sheet(milk, 20, 1, (u, v) =>
    ink((u - 0.5) * 4.11, 0.196 + 0.038 * Math.sin(tau * u + 0.33) + v * 0.039),
  );
}
