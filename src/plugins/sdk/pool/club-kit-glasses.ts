import { brass, dark, metal, tau, type Piece, type Finish, type Point } from './club-kit-parts';

const rubber: Finish = [0x223b43, 0.599];
const silicone: Finish = [0x306362, 0.323];
const seal: Finish = [0x637f83, 0.34];
const acetate: Finish = [0x492a1f, 0.204];
const polarised: Finish = [0x28372d, 0.123, 0.29];
const mirror: Finish = [0x145474, 0.105, 0.61];
const trim: Finish = [0xc48543, 0.27, 0.66];

function eyepiece(b: Piece, s: number, swim: boolean) {
  const x = s * (swim ? 0.035 : 0.034),
    y = swim ? 0.0188 : 0.0235;
  const shape = (n: number) => Math.sign(n) * Math.abs(n) ** (swim ? 0.84 : 0.756);
  const point = (u: number, q: number, z: number): Point => {
    const c = shape(Math.cos(u * tau)),
      h = shape(Math.sin(u * tau));
    const offset = q * c * (swim ? 0.03 : 0.029) * (swim ? 1 : 1 + 0.106 * h);
    return [x + offset, y * (1 + h * q), z - 0.005 * h * q - (0.004 * offset * s) / 0.03];
  };
  const edge = (surface: Finish, section: readonly (readonly [number, number])[]) => {
    b.sheet(surface, 20, section.length - 1, (u, v) => {
      const [q, z] = section[Math.round(v * (section.length - 1))]!;
      return point(u, q, z);
    });
  };
  if (swim) {
    edge(rubber, [
      [0, -0.005],
      [0.86, -0.005],
      [1, -0.003],
      [1, 0.001],
      [0.87, 0.003],
      [0.824, 0.008],
    ]);
    edge(seal, [
      [0.824, 0.007],
      [0.966, 0.008],
      [0.963, 0.0115],
      [0.846, 0.013],
    ]);
    edge(dark, [
      [0.846, 0.013],
      [0.838, 0.016],
      [0.79, 0.017],
    ]);
    edge(trim, [
      [0.79, 0.017],
      [0.76, 0.0177],
      [0.732, 0.0175],
    ]);
    edge(mirror, [
      [0.732, 0.0175],
      [0.623, 0.0187],
      [0.41, 0.02],
      [0.2, 0.0206],
      [0, 0.0208],
    ]);
  } else {
    edge(acetate, [
      [0.88, -0.004],
      [0.962, -0.004],
      [1, -0.0025],
      [1, 0.001],
      [0.956, 0.003],
      [0.902, 0.003],
      [0.875, 0.001],
      [0.88, -0.004],
    ]);
    edge(polarised, [
      [0.9, -0.001],
      [0.763, 0.0002],
      [0.42, 0.002],
      [0, 0.0026],
    ]);
    edge(polarised, [
      [0, -0.0005],
      [0.63, -0.001],
      [0.9, -0.0022],
    ]);
  }
  b.shadow(0.046, 0.024, 0.64, x, 0.002);
}

function straps(b: Piece, s: number) {
  b.block(dark, [s * 0.065, 0.018, 0.005], [0.011, 0.015, 0.009], 0.002);
  b.block(metal, [s * 0.067, 0.018, 0.001], [0.008, 0.012, 0.004], 0.001);
  b.block(rubber, [s * 0.066 + 0.002, 0.012, -0.017], [0.0085, 0.011, 0.014], 0.001);
  for (const side of [-1, 1]) {
    const at = (u: number, v: number): Point => {
      const a = (u * Math.PI) / 2;
      const flare = Math.sin(a),
        tuck = Math.cos(a);
      const tail = 1 - Math.pow(1 - u, 6);
      const radius = 0.0031;
      const ripple = 0.005 * Math.sin(4 * Math.PI * u + 0.63 * s) * Math.sin(Math.PI * u);
      const roll = (0.24 + 0.57 * side) * Math.sin(u * Math.PI) ** 2;
      const edge = radius * Math.sin(v * tau);
      const width = radius * 0.34 * Math.cos(v * tau);
      const lift = Math.hypot(radius * Math.cos(roll), radius * 0.34 * Math.sin(roll));
      const w = width * Math.cos(roll) - edge * Math.sin(roll);
      const slack = (0.0098 + 0.006 * s * tuck) * flare * flare;
      const offset = side * (0.0015 + slack) + w;
      return [
        s * (0.066 + offset) * tuck + 0.017 * flare + ripple,
        lift + 0.015 * (1 - tail) + edge * Math.cos(roll) + width * Math.sin(roll),
        0.006 - (0.169 + offset) * flare,
      ];
    };
    b.sheet(
      silicone,
      17,
      6,
      (u, v) => at(s < 0 ? 1 - u : u, v + 1 / 12),
      (_, v) => 0.813 + 0.187 * Math.sin(tau * v),
    );
  }
  b.shadow(0.043, 0.113, 0.31, 0.052 * s + 0.007, -0.086);
}

export function goggles(b: Piece) {
  for (const s of [-1, 1]) {
    eyepiece(b, s, true);
    straps(b, s);
  }
  b.wire(
    dark,
    [
      [-0.014, 0.022, 0.012],
      [0, 0.028, 0.016],
      [0.014, 0.022, 0.012],
    ],
    0.00277,
    9,
  );
  b.shadow(0.064, 0.031, 0.38, 0.017, -0.161);
}

export function sunglasses(b: Piece) {
  for (const s of [-1, 1]) {
    eyepiece(b, s, false);
    b.block(acetate, [s * 0.064, 0.036, -0.001], [0.012, 0.008, 0.009], 0.002);
    b.block(brass, [s * 0.065, 0.037, 0.003], [0.0058, 0.0016, 0.0013]);
    b.block(brass, [s * 0.067, 0.035, -0.01], [0.004, 0.005, 0.014], 0.001);
    b.wire(
      acetate,
      [
        [s * 0.066, 0.035, -0.006],
        [s * 0.068, 0.031, -0.051],
        [s * 0.067, 0.024, -0.091],
        [s * 0.062, 0.012, -0.117],
        [s * 0.056, 0.00244, -0.137],
      ],
      0.0024,
      14,
    );
    b.shadow(0.012, 0.036, 0.46, s * 0.059, -0.12);
  }
  b.wire(
    acetate,
    [
      [-0.012, 0.032, 0.001],
      [0, 0.036, 0.001],
      [0.012, 0.032, 0.001],
    ],
    0.0029,
    8,
  );
}
