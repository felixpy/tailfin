import { type Finish, type Kit, type Piece, tau } from './club-kit-parts';
import { ink } from './orbit-table-paper';

type Section = readonly (readonly [r: number, height: number])[];
const enamel: Finish = [0x25282b, 0.34, 0.23];
const bare: Finish = [0xd6d0c2, 0.283, 0.79];
const edge: Finish = [0xe0e0d9, 0.18, 0.85];
const graphite: Finish = [0x414546, 0.32, 0.49];
const leather: Finish = [0x303132, 0.687];
const lacquer: Finish = [0xad4128, 0.298, 0.21];
const optic: Finish = [0x183838, 0.095, 0.485];
const black: Finish = [0x0e171a, 0.405];
const amber: Finish = [0xdca05a, 0.321, 0.48];

function casting(
  b: Piece,
  finish: Finish,
  w: number,
  d: number,
  r: number,
  bottom: number,
  top: number,
  fillet: number,
) {
  const profile = [
    [bottom, 0],
    [bottom, fillet],
    [bottom + fillet, 0],
    [top - fillet, 0],
    [top, fillet],
    [top, 0],
  ] as const;
  b.sheet(finish, 24, profile.length - 1, (u, v) => {
    const i = Math.round(u * 24);
    const q = Math.floor(i / 6) % 4;
    const a = ((q + (i % 6) / 5) * Math.PI) / 2;
    const [y, f] = profile[Math.round(v * (profile.length - 1))]!;
    if (v === 0 || v === 1) return [0, y, 0];
    return [
      (q < 2 ? 1 : -1) * (w * 0.5 - r) + (r - f) * Math.sin(a),
      y,
      (q === 0 || q === 3 ? 1 : -1) * (d * 0.5 - r) + (r - f) * Math.cos(a),
    ];
  });
}

function control(
  b: Piece,
  x: number,
  z: number,
  finish: Finish,
  section: Section,
  n = 24,
  flute = 0,
) {
  b.sheet(finish, n, section.length - 1, (u, v) => {
    const [radius, y] = section[Math.round(v * (section.length - 1))]!;
    const r = radius - (flute && v > 0 && v < 1 && Math.round(u * n) % 2 ? flute : 0);
    return [x + r * Math.sin(u * tau), y, z + r * Math.cos(u * tau)];
  });
}

function dial(b: Piece, x: number, z: number, r: number, finish: Finish) {
  control(b, x, z, graphite, [
    [r - 0.001, 0.077],
    [r + 0.00035, 0.0786],
    [r + 0.00035, 0.0795],
    [r - 0.0002, 0.0798],
  ]);
  control(
    b,
    x,
    z,
    finish,
    [
      [r - 0.0004, 0.0794],
      [r, 0.0798],
      [r, 0.0838],
      [r - 0.0006, 0.0843],
    ],
    64,
    0.00048,
  );
  control(b, x, z, enamel, [
    [r - 0.0005, 0.0842],
    [r - 0.001, 0.08455],
    [0, 0.08455],
  ]);
  for (let i = 0; i < 16; i++) {
    const a = (tau * i) / 16,
      length = i % 4 === 0 ? 0.0029 : 0.0013;
    b.sheet(i === 0 ? lacquer : bare, 1, 1, (u, v) => {
      const radius = r - 0.0012 - v * length;
      return [
        x + radius * Math.sin(a + (u - 0.5) * 0.083),
        0.0846,
        z + radius * Math.cos(a + (u - 0.5) * 0.083),
      ];
    });
  }
  control(
    b,
    x,
    z,
    finish,
    [
      [0.0038, 0.0844],
      [0.0036, 0.0848],
      [0, 0.0848],
    ],
    16,
  );
}

const lensX = 0.006,
  lensY = 0.036;
function barrel(b: Piece, finish: Finish, section: Section, n = 40, flute = 0) {
  b.sheet(finish, n, section.length - 1, (u, v) => {
    const [radius, z] = section[Math.round(v * (section.length - 1))]!;
    const r = radius - (flute && v > 0 && v < 1 && Math.round(u * n) % 2 ? flute : 0);
    return [lensX + r * Math.cos(tau * u), lensY + r * Math.sin(tau * u), z];
  });
}

function objective(k: Kit, b: Piece) {
  barrel(b, bare, [
    [0.029, 0.019],
    [0.031, 0.02],
    [0.031, 0.023],
    [0.03, 0.024],
    [0.028, 0.024],
  ]);
  barrel(b, graphite, [
    [0.028, 0.023],
    [0.029, 0.024],
    [0.029, 0.029],
    [0.032, 0.032],
    [0.032, 0.039],
    [0.033, 0.04],
  ]);
  barrel(b, amber, [
    [0.032, 0.0385],
    [0.0333, 0.039],
    [0.0333, 0.0405],
    [0.032, 0.041],
  ]);
  barrel(b, enamel, [
    [0.032, 0.04],
    [0.035, 0.042],
    [0.035, 0.063],
    [0.033, 0.0645],
  ]);
  barrel(
    b,
    leather,
    [
      [0.0345, 0.043],
      [0.036, 0.044],
      [0.036, 0.061],
      [0.0345, 0.062],
    ],
    112,
    0.0013,
  );
  barrel(b, graphite, [
    [0.032, 0.064],
    [0.034, 0.065],
    [0.034, 0.074],
    [0.033, 0.075],
  ]);
  barrel(b, black, [
    [0.0325, 0.074],
    [0.034, 0.075],
    [0.034, 0.081],
    [0.035, 0.082],
  ]);
  barrel(
    b,
    enamel,
    [
      [0.034, 0.0815],
      [0.0358, 0.0824],
      [0.0358, 0.088],
      [0.035, 0.089],
    ],
    96,
    0.00069,
  );
  barrel(b, graphite, [
    [0.0345, 0.088],
    [0.0355, 0.089],
    [0.0355, 0.094],
    [0.0345, 0.0948],
    [0.0325, 0.0948],
    [0.031, 0.093],
    [0.031, 0.09],
  ]);
  barrel(b, black, [
    [0.0315, 0.0905],
    [0.028, 0.09],
    [0.026, 0.088],
    [0.026, 0.086],
    [0.024, 0.085],
  ]);
  barrel(b, amber, [
    [0.0315, 0.094],
    [0.0325, 0.0949],
    [0.0316, 0.0949],
    [0.031, 0.093],
  ]);
  b.sheet(
    optic,
    40,
    13,
    (u, v) => {
      const stop = 0.075 / 8 / 2;
      const blade = stop / Math.cos(tau * (((u + 0.05) % 0.1) - 0.05));
      const r =
        v < 10 / 13 ? 0.0245 - (0.0245 - blade) * ((13 * v) / 10) : (blade * (1 - v) * 13) / 3;
      return [
        lensX + r * Math.cos(tau * u),
        lensY + r * Math.sin(tau * u),
        0.0851 + 0.0031 * (1 - (1 - v) ** 2),
      ];
    },
    (u, v) =>
      v > 10 / 13
        ? 0.088
        : 0.34 +
          0.23 * Math.cos(10 * u * tau + v * 0.85) * v +
          0.563 * Math.exp(-((v - 0.14) ** 2) * 127),
  );
  ink(k, b, 'focus', [0xffffff, 0.358, 0.208], 20, 1, (u, v) => {
    const a = Math.PI / 2 + (u - 0.6875) * 1.93;
    return [lensX + 0.03409 * Math.cos(a), lensY + 0.03409 * Math.sin(a), 0.0656 + 0.0077 * v];
  });
  for (let j = 0; j < 17; j++) {
    const a = Math.PI / 2 + (j - 8) * 0.121;
    b.sheet(j === 8 ? lacquer : edge, 1, 1, (u, v) => {
      const angle = a + (u - 0.5) * (j === 8 ? 0.045 : 0.019);
      const pitch = tau / 40;
      const radius =
        (0.034 * Math.cos(pitch / 2)) / Math.cos((angle % pitch) - pitch / 2) + 0.000081;
      return [
        lensX + radius * Math.cos(angle),
        lensY + radius * Math.sin(angle),
        0.0752 + v * (j % 2 ? 0.0017 : 0.0034),
      ];
    });
  }
  b.block(lacquer, [lensX - 0.002, lensY + 0.0321, 0.036], [0.0024, 0.0014, 0.0044], 0.0005);
}

function finder(b: Piece) {
  b.block(enamel, [0.049, 0.0685, 0.019], [0.031, 0.0165, 0.004], 0.0018);
  b.block(bare, [0.051, 0.0685, 0.0207], [0.023, 0.013, 0.0013], 0.0005);
  b.block(optic, [0.051, 0.0685, 0.0213], [0.0205, 0.0109, 0.0015], 0.0006);
  b.block(enamel, [-0.028, 0.069, 0.019], [0.0125, 0.0085, 0.004], 0.0012);
  b.block(optic, [-0.028, 0.069, 0.021], [0.0105, 0.0067, 0.001], 0.0004);
  b.block(black, [0.051, 0.068, -0.0195], [0.024, 0.017, 0.008], 0.0027);
  b.block(optic, [0.051, 0.068, -0.0237], [0.018, 0.011, 0.001], 0.0004);
}

export function camera(k: Kit, b: Piece) {
  casting(b, enamel, 0.138, 0.039, 0.0106, 0, 0.009, 0.0015);
  casting(b, bare, 0.138, 0.039, 0.0106, 0.0088, 0.0101, 0.00041);
  casting(b, leather, 0.1377, 0.0392, 0.0106, 0.01, 0.061, 0.0009);
  casting(b, graphite, 0.138, 0.039, 0.0106, 0.0607, 0.062, 0.0005);
  casting(b, bare, 0.138, 0.039, 0.0106, 0.06185, 0.078, 0.0014);
  b.block(leather, [-0.052, 0.033, 0.0205], [0.024, 0.053, 0.013], 0.0057);
  b.block(enamel, [-0.052, 0.059, 0.021], [0.024, 0.005, 0.012], 0.0022);
  b.block(bare, [-0.032, 0.034, 0.019], [0.008, 0.009, 0.0066], 0.002);
  b.block(enamel, [0.001, 0.034, -0.019], [0.114, 0.05, 0.0045], 0.002);
  b.block(leather, [0.001, 0.034, -0.021], [0.108, 0.046, 0.002], 0.0008);
  b.block(graphite, [0.059, 0.034, -0.0195], [0.004, 0.051, 0.0056], 0.0017);
  b.block(black, [0.006, 0.078, -0.004], [0.019, 0.0017, 0.018], 0.0004);
  for (const s of [-1, 1]) {
    b.block(edge, [0.006 + s * 0.008, 0.079, -0.004], [0.0031, 0.0033, 0.0178], 0.0004);
    b.block(bare, [s * 0.069, 0.054, 0.002], [0.0078, 0.008, 0.0075], 0.002);
  }
  control(
    b,
    0.006,
    -0.003,
    amber,
    [
      [0.0015, 0.0787],
      [0, 0.0789],
    ],
    12,
  );
  dial(b, -0.021, -0.003, 0.0123, bare);
  dial(b, 0.047, -0.002, 0.0107, graphite);
  control(b, -0.05, 0.006, graphite, [
    [0.008, 0.077],
    [0.008, 0.08],
    [0.0065, 0.081],
    [0.004, 0.081],
  ]);
  control(b, -0.05, 0.006, lacquer, [
    [0.0053, 0.0805],
    [0.0058, 0.0825],
    [0.005, 0.0835],
    [0, 0.08395],
  ]);
  b.wire(
    graphite,
    [
      [-0.05, 0.079, 0.006],
      [-0.049, 0.079, -0.007],
      [-0.044, 0.079, -0.014],
      [-0.035, 0.079, -0.017],
    ],
    0.00163,
    12,
  );
  b.block(enamel, [-0.03, 0.079, -0.0186], [0.017, 0.0031, 0.0053], 0.0012);
  b.block(bare, [0.046, 0.08496, -0.002], [0.0117, 0.00125, 0.0027], 0.0005);
  control(
    b,
    0.041,
    -0.002,
    graphite,
    [
      [0.00166, 0.0853],
      [0.00166, 0.0865],
      [0, 0.0865],
    ],
    12,
  );
  ink(k, b, 'serial', [0xc8bfa8, 0.315, 0.633], 1, 1, (u, v) => [
    0.0338 - u * 0.014,
    0.07806,
    -0.0035 + v * 0.0055,
  ]);
  finder(b);
  objective(k, b);
}
