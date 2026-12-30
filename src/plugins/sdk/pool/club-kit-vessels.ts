import { brass, dark, metal, tau, type Finish, type Piece, type Point } from './club-kit-parts';

const enamel: Finish = [0xf3e4c7, 0.225, 0.03];
const lake: Finish = [0x205d60, 0.264, 0.056];
const umber: Finish = [0xb5532e, 0.44];
const copper: Finish = [0xe49e65, 0.334, 0.21];

const enamelFoot = 0.035;
const cork: Finish = [0xd49a62, 0.693];
const coffee: Finish = [0x693015, 0.172];

export function mug(b: Piece) {
  b.turn(
    umber,
    [
      [0.053, 0],
      [0.056, 0.0015],
      [0.056, 0.0055],
      [0.054, 0.0066],
      [0.051, 0.0066],
      [0.05, 0.005],
    ],
    32,
  );
  b.sheet(
    cork,
    32,
    6,
    (u, v) => {
      const r = [0.05, 0.046, 0.042, 0.038, enamelFoot, 0.031, 0][Math.round(v * 6)]!;
      return [r * Math.sin(u * tau), 0.005, r * Math.cos(u * tau)];
    },
    (u, v) => {
      const heel = Math.max(0, Math.min(1, (v - 0.4) * 3.1));
      const damp = Math.exp(-Math.pow((v - 0.34) * 11, 2)) * (0.5 + 0.45 * Math.sin(tau * u + 0.6));
      return 0.96 + 0.076 * Math.sin(19 * tau * u + 15 * v) - 0.65 * heel - 0.46 * damp;
    },
  );
  b.turn(
    enamel,
    [
      [0, 0.007],
      [0.031, 0.007],
      [0.032, 0.005],
      [enamelFoot, 0.005],
      [0.036, 0.008],
      [0.039, 0.011],
      [0.04, 0.014],
      [0.044, 0.088],
      [0.045, 0.09],
    ],
    32,
  );
  b.turn(
    lake,
    [
      [0.045, 0.09],
      [0.046, 0.091],
      [0.0463, 0.0935],
      [0.045, 0.0955],
      [0.042, 0.096],
      [0.041, 0.095],
      [0.0405, 0.093],
    ],
    32,
  );
  const line = 0.064;
  b.sheet(
    enamel,
    32,
    6,
    (u, v) => {
      const stain = 0.0012 * Math.cos(3 * tau * u) + 0.00023 * Math.sin(11 * tau * u);
      const y = [0.093, 0.088, 0.079 + stain, 0.077 + stain, 0.076 + stain, 0.071, line][
        Math.round(6 * v)
      ]!;
      const r = 0.0405 - (0.093 - y) * 0.047;
      return [r * Math.sin(u * tau), y, r * Math.cos(u * tau)];
    },
    (u, v) => (0.95 - 0.68 * v) * (v === 0.5 ? 0.7 + 0.26 * Math.cos(tau * u + 0.67) : 1),
  );
  b.turn(
    coffee,
    [
      [0.0405 - (0.093 - line) * 0.047, line],
      [0.0388, line - 0.0012],
      [0.0381, line - 0.0016],
      [0.036, line - 0.0018],
      [0, line - 0.0018],
    ],
    32,
  );
  b.wire(
    lake,
    [
      [0.041, 0.077, 0],
      [0.06, 0.078, 0],
      [0.074, 0.066, 0],
      [0.066, 0.039, 0],
      [0.053, 0.026, 0],
      [0.037, 0.027, 0],
    ],
    0.0052,
    19,
  );
  b.shadow(0.086, 0.086, 0.76);
  b.shadow(0.047, 0.024, 0.22, 0.052, 0);
}

const step = tau / 28;
function wall(a: number) {
  const face = (Math.floor(a / step) + 0.5) * step;
  return (0.039 * Math.cos(step / 2)) / Math.cos(a - face);
}

function condensation(b: Piece) {
  const paint: Finish = [0x447878, 0.072, 0.075];
  for (let i = 0; i < 27; i++) {
    const theta = 0.487 + 1.11 * Math.sin(0.93 * i + 0.22);
    const y = 0.017 + 0.00339 * i;
    const w = 0.00069 + 0.00124 * Math.cos(4.18 * i) ** 6;
    const h = w * (1.04 + 0.54 * Math.sin(1.31 * i) ** 2);
    b.sheet(
      paint,
      7,
      2,
      (u, v) => {
        const r = Math.cos((v * Math.PI) / 2);
        const a = theta + (w / 0.039) * r * Math.cos(u * tau);
        const radius = wall(a) - 0.00009 + w * 0.72 * Math.sin((v * Math.PI) / 2);
        return [Math.sin(a) * radius, y + h * r * Math.sin(u * tau), Math.cos(a) * radius];
      },
      (u, v) => 0.91 + 0.18 * v - 0.16 * Math.sin(u * tau),
    );
  }
}

export function bottle(b: Piece) {
  const flask: Finish = [0x8bafa4, 0.294, 0.125];
  b.turn(dark, [
    [0, 0.0028],
    [0.029, 0.0028],
    [0.032, 0],
    [0.035, 0],
    [0.038, 0.004],
    [0.038, 0.009],
  ]);
  b.turn(
    [0x578b85, 0.268, 0.065],
    [
      [0.037, 0.007],
      [0.039, 0.011],
      [0.039, 0.1125],
    ],
  );
  b.turn(
    [0x467b74, 0.218],
    [
      [0.039, 0.1125],
      [0.039, 0.1137],
    ],
  );
  b.turn(flask, [
    [0.039, 0.1137],
    [0.039, 0.158],
    [0.0387, 0.166],
    [0.0374, 0.173],
    [0.032, 0.181],
    [0.026, 0.186],
    [0.024, 0.191],
    [0.024, 0.201],
  ]);
  b.turn(metal, [
    [0.024, 0.19],
    [0.0255, 0.191],
    [0.0255, 0.195],
    [0.024, 0.196],
  ]);
  b.turn(dark, [
    [0.024, 0.195],
    [0.029, 0.195],
    [0.029, 0.213],
    [0.027, 0.216],
    [0.018, 0.217],
    [0.011, 0.217],
    [0.011, 0.226],
    [0.007, 0.228],
    [0, 0.228],
  ]);
  b.turn(umber, [
    [0.011, 0.22],
    [0.014, 0.221],
    [0.014, 0.226],
    [0.012, 0.229],
    [0.006, 0.228],
  ]);
  b.sheet(lake, 84, 3, (u, v) => {
    const knurl = Math.round(84 * u) % 3 === 0 ? 0.02995 : 0.02869;
    const r = v === 0 || v === 1 ? 0.02862 : knurl;
    const y = [0.197, 0.199, 0.211, 0.213][Math.round(v * 3)]!;
    return [Math.sin(u * tau) * r, y, Math.cos(u * tau) * r];
  });
  b.wire(
    dark,
    [
      [0.019, 0.193, -0.012],
      [0.035, 0.193, -0.019],
      [0.045, 0.208, -0.014],
      [0.044, 0.215, -0.002],
      [0.027, 0.214, 0.006],
    ],
    0.0029,
  );
  for (let i = 0; i < 13; i++) {
    const y = 0.0125 + i * 0.01228;
    const major = i % 2 === 0;
    const marks = major ? [-0.294, -step, 0, step, 0.294] : [-0.156, 0, 0.156];
    b.sheet(major ? enamel : lake, marks.length - 1, 1, (u, v) => {
      const a = marks[Math.round(u * (marks.length - 1))]!;
      const r = wall(a) + 0.00012;
      return [r * Math.sin(a), y + v * (major ? 0.00165 : 0.001), r * Math.cos(a)];
    });
  }
  b.shadow(0.061, 0.061, 0.81);
  b.shadow(0.111, 0.09, 0.29, -0.03, 0);
  condensation(b);
}

export function wristband(b: Piece) {
  const loop = (u: number, r: number, y: number): Point => [
    Math.sin(tau * u) * (0.039 + r),
    y,
    Math.cos(tau * u) * (0.031 + r),
  ];
  const edge = [
    [0, 0.0006],
    [0.001, 0.0016],
    [0.001, 0.018],
    [0, 0.019],
    [-0.003, 0.019],
    [-0.003, 0.0006],
    [0, 0.0006],
  ] as const;
  b.sheet(umber, 28, edge.length - 1, (u, v) => {
    const [r, y] = edge[Math.round(v * (edge.length - 1))]!;
    return loop(u, r, y - 0.0006);
  });
  b.block(copper, [0, 0.011, 0.029], [0.039, 0.022, 0.012], 0.004);
  b.block(dark, [0, 0.011, 0.035], [0.031, 0.017, 0.003], 0.0013);
  b.block(brass, [0, 0.011, 0.037], [0.013, 0.009, 0.0013]);
  for (let i = 0; i < 4; i++) {
    const a = 0.125 + i * 0.036;
    b.block(dark, loop(a, 0.001, 0.0086), [0.0022, 0.004, 0.0022]);
  }
  b.shadow(0.062, 0.045, 0.42);
}
