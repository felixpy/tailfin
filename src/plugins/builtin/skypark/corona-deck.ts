import {
  casing,
  pitch,
  radial,
  sweep,
  tau,
  tone,
  type Section,
  type Skin,
} from './corona-geometry';
import { galleries } from './corona-gallery';
import type { Surfaces } from './corona-finishes';
import { collectors, collectorHeight, root, tip as collectorTip } from './corona-collectors';

export function aerial(
  s: Surfaces,
  angle: number,
  r: number,
  foot: number,
  tip: number,
  light: number,
  positionLight = false,
) {
  const offset = radial(angle, r, 0);
  const bridge = tip - foot > 8;
  const sections = bridge ? 48 : 24;
  const shell = (surface: Skin, tint: number, profile: Section[]) =>
    sweep(surface, tint, profile, 0, tau, sections, { offset, smooth: true, v: 0.12, u: 0.19 });
  shell(s.alloy, 0x938c82, [
    [0.41, tip - 0.12],
    [0.58, tip - 0.47],
    [0.706, foot + 3.04],
    [0.77, foot + 2.24],
    [0.98, foot + 2.03],
  ]);
  shell(s.carbon, 0x26303c, [
    [0.98, foot + 2.03],
    [1.01, foot + 1.97],
    [1.28, foot + 1.941],
    [1.34, foot + 1.833],
    [1.307, foot + 1.776],
  ]);
  shell(s.lit, 0xfab982, [
    [1.307, foot + 1.776, 0.55],
    [1.316, foot + 1.701, 1.65],
    [1.323, foot + 1.651, 0.85],
  ]);
  shell(s.alloy, 0x8d8070, [
    [1.323, foot + 1.651],
    [1.443, foot + 1.608],
    [1.56, foot + 1.57],
  ]);
  shell(s.paint, 0xd2cfc3, [
    [1.56, foot + 1.57],
    [1.91, foot + 1.41],
    [2.12, foot + 1.14],
    [2.207, foot + 0.891, 0.91],
    [2.199, foot + 0.867, 0.82],
  ]);
  shell(s.carbon, 0x52483b, [
    [2.199, foot + 0.867],
    [2.215, foot + 0.834],
  ]);
  shell(s.paint, 0xc2bdb0, [
    [2.215, foot + 0.834],
    [2.236, foot + 0.817],
    [2.266, foot + 0.696, 0.75],
  ]);
  shell(s.carbon, 0x3f3528, [
    [2.266, foot + 0.696],
    [2.321, foot + 0.669],
    [2.328, foot + 0.641],
  ]);
  shell(s.alloy, 0x695d50, [
    [2.328, foot + 0.641],
    [2.41, foot + 0.636],
    [2.664, foot + 0.636],
    [2.733, foot + 0.556],
    [2.734, foot + 0.49],
    [2.78, foot - 1.15],
  ]);
  if (bridge) {
    for (let i = 0; i < 12; i++) {
      const at = radial(((i + 0.5) * tau) / 12, 2.505, foot).add(offset);
      sweep(
        s.carbon,
        0x343533,
        [
          [0.079, 0.669],
          [0.124, 0.668],
          [0.128, 0.632],
        ],
        0,
        tau,
        12,
        { offset: at },
      );
      sweep(
        s.alloy,
        0xb1a586,
        [
          [0.041, 0.798],
          [0.086, 0.798],
          [0.103, 0.781],
          [0.103, 0.66],
        ],
        i,
        tau,
        6,
        { offset: at, u: 0.012, v: 0.009 },
      );
      sweep(
        s.carbon,
        0x342816,
        [
          [0.03, 0.772],
          [0.041, 0.798],
        ],
        i,
        tau,
        6,
        { offset: at },
      );
      const bottom = Array.from({ length: 6 }, (_, k) =>
        radial(i + (k * tau) / 6, 0.03, 0.772).add(at),
      );
      s.carbon.face(0x40382a, bottom.toReversed());
    }
    shell(s.alloy, 0x746553, [
      [0.551, tip - 1.18],
      [0.695, tip - 1.253],
      [0.694, tip - 1.613],
      [0.532, tip - 1.68],
    ]);
    shell(s.carbon, 0x374147, [
      [0.55, foot + 2.643],
      [0.803, foot + 2.581],
      [0.811, foot + 2.419],
      [0.644, foot + 2.388],
    ]);
  }
  shell(s.alloy, 0x55565a, [
    [0.817, tip + 0.142],
    [0.951, tip + 0.079],
    [0.966, tip + 0.03],
    [0.94, tip - 0.21],
    [0.789, tip - 0.354],
    [0.533, tip - 0.415],
  ]);
  sweep(
    positionLight ? s.lit : s.beacon,
    tone(light, positionLight ? 3.6 : 1),
    [
      [0.796, tip + 1.179, 0.038],
      [0.836, tip + 1.05, 0.105],
      [0.868, tip + 0.989, 0.473],
      [0.866, tip + 0.921, 0.215],
      [0.872, tip + 0.818, 0.756],
      [0.875, tip + 0.711, 1.217],
      [0.867, tip + 0.644, 0.128],
      [0.877, tip + 0.551, 0.881],
      [0.873, tip + 0.392, 0.418],
      [0.865, tip + 0.354, 0.162],
      [0.869, tip + 0.31, 0.338],
      [0.861, tip + 0.23, 0.127],
      [0.845, tip + 0.11, 0.051],
    ],
    0,
    tau,
    sections,
    { offset },
  );
  shell(s.alloy, 0x9d9380, [
    [0, tip + 1.46],
    [0.446, tip + 1.443],
    [0.762, tip + 1.342],
    [0.875, tip + 1.234],
    [0.883, tip + 1.144],
    [0.793, tip + 1.111],
  ]);
  if (!bridge) return;
  shell(s.windscreen, 0xffffff, [
    [0.823, tip + 1.148],
    [0.888, tip + 1.024],
    [0.901, tip + 0.616],
    [0.884, tip + 0.11],
  ]);
  for (let i = 0; i < 6; i++) {
    const a = (i * tau) / 6;
    const origin = offset.x * Math.sin(a) - offset.z * Math.cos(a);
    const lateral = offset.x * Math.cos(a) + offset.z * Math.sin(a);
    casing(s.alloy, 0x938572, a, lateral, tip + 0.627, [
      [origin + 0.819, 0.079, 1.152, 0.019],
      [origin + 0.923, 0.055, 1.133, 0.019],
    ]);
  }
}

function rims(s: Surfaces) {
  const substrate: Section[] = [
    [1124, -10],
    [1124, 8],
    [1112, 16],
    [1115, 20],
    [1123, 20],
    [1129, 15],
    [1572, 15],
    [1577, 20],
    [1585, 20],
    [1594, 15],
    [1596, 9],
    [1596, -9],
    [1590, -17],
    [1575, -20],
    [1124, -20],
    [1106, -15],
    [1124, -10],
  ];
  const sectors = 256;
  sweep(s.carbon, 0x222831, substrate, 0, tau, sectors);
  const inner: Section[] = [
    [1107, 17.5, 0.74],
    [1108.2, 19.45],
    [1111.8, 21.9],
    [1115.5, 22.78],
    [1115.8, 22.25, 0.59],
    [1119.8, 22.15, 0.53],
    [1120.3, 22.97],
    [1123.55, 22.63],
    [1125.8, 21.55],
    [1127.38, 19.6, 0.85],
    [1129.2, 15, 0.29],
  ];
  const outer: Section[] = [
    [1569.4, 15, 0.26],
    [1570.1, 17.8, 0.59],
    [1572.85, 21.3],
    [1574.52, 22.14],
    [1575.1, 21.67, 0.58],
    [1578.65, 21.58, 0.58],
    [1579.15, 22.59],
    [1583.6, 22.35],
    [1585.8, 21.7],
    [1589.28, 19.96],
    [1591.8, 17.24, 0.76],
  ];
  sweep(s.ceramic, 0xcdcfcc, inner, 0, tau, sectors, { u: 103, v: 0.76 });
  sweep(s.ceramic, 0xe0dfd9, outer, 0, tau, sectors, { u: 146, v: 0.77, shiftV: 0.17 });
  sweep(
    s.alloy,
    0x7e8283,
    [
      [1116, 22, 0.46],
      [1116, 23.05],
      [1116.4, 23.35],
      [1119.1, 23.35],
      [1119.5, 23.03],
      [1119.5, 22, 0.43],
    ],
    0,
    tau,
    sectors,
    { u: 104, v: 0.16 },
  );
  sweep(
    s.alloy,
    0x878174,
    [
      [1575.27, 21.37, 0.49],
      [1575.27, 22.5],
      [1575.58, 22.82],
      [1578.08, 22.82],
      [1578.47, 22.5],
      [1578.47, 21.37, 0.51],
    ],
    0,
    tau,
    sectors,
    { u: 147, v: 0.18 },
  );
  for (let i = 0; i < 32; i++) {
    const angle = i * pitch;
    collectors(s, i);
    if (i % 4 === 2 || i % 8 === 0)
      aerial(s, angle, root, collectorHeight(root) + 0.7, collectorHeight(root) + 5.5, 0xff4d34);
    if (i % 4 === 0 && i) {
      const lamp = i === 8 ? 0x34f79e : i === 24 ? 0xff2e1a : i === 16 ? 0xfff1da : 0xff9b67;
      aerial(
        s,
        angle,
        collectorTip,
        collectorHeight(collectorTip) + 0.7,
        collectorHeight(collectorTip) + 5.5,
        lamp,
        i % 8 === 0,
      );
    }
  }
}

function returnGrille(s: Surfaces, a: number, line: number) {
  sweep(
    s.ceramic,
    0xd5d1c7,
    [
      [1471.3, -19.7, 0.36],
      [1464, -22, 0.62],
      [1440, -24],
      [1416, -25],
      [1402, -22],
      [1400, -19.6, 0.3],
    ],
    a,
    line,
    5,
    { u: 2, v: 1.2 },
  );
  sweep(
    s.ceramic,
    0xd5d1c7,
    [
      [1290, -19.6, 0.3],
      [1288, -22],
      [1275, -25],
      [1213, -23],
      [1210, -21, 0.51],
      [1207.1, -19.4, 0.32],
    ],
    a,
    line,
    5,
    { u: 2, v: 1.3 },
  );
  sweep(
    s.carbon,
    0x1b2730,
    [
      [1401, -20.6],
      [1289, -20.6],
    ],
    a,
    line,
    6,
  );
  for (const r of [1398, 1296]) {
    sweep(
      s.alloy,
      0xa49173,
      [
        [r, -20],
        [r, -24.9],
        [r - 5, -24.9],
        [r - 5, -20],
      ],
      a,
      line,
      6,
    );
  }
  for (let i = 0; i < 9; i++) {
    const t = a + (line * i) / 9;
    casing(s.alloy, i % 3 === 0 ? 0xa99372 : 0x697780, t + line / 18, 0, -22.3, [
      [1294, 6.8, 4.5, 0.6],
      [1345, 8, 5.2, 1.1],
      [1395, 6.8, 4.5, 0.6],
    ]);
  }
  sweep(
    s.lit,
    tone(0xffc58a, 1.4),
    [
      [1392, -22.5],
      [1388, -22.5],
    ],
    a + line * 0.16,
    line * 0.056,
    1,
  );
}

function belly(s: Surfaces) {
  const ribs: Section[] = [
    [1578, -19, 0.54],
    [1560, -22, 0.8],
    [1511, -23.1],
    [1490, -22.7],
    [1486, -21.3, 0.68],
    [1480.4, -19.7, 0.36],
  ];
  const span: Section[] = [
    [1471.3, -19.7, 0.36],
    [1464, -22, 0.62],
    [1452, -24],
    [1400, -25],
    [1250, -25],
    [1213, -23],
    [1210, -21, 0.51],
    [1207.1, -19.4, 0.32],
  ];
  const keel: Section[] = [
    [1199.8, -19.3, 0.36],
    [1192, -23, 0.85],
    [1148, -23.4],
    [1122, -20.6],
    [1116, -17.8, 0.58],
  ];
  const step = pitch / 2;
  const lightHousing: Section[] = [
    [1207, -19.6],
    [1206, -21.4],
    [1205, -21.4],
    [1205, -20.9],
  ];
  const lightReturn: Section[] = [
    [1202, -20.9],
    [1202, -21.4],
    [1201, -21.4],
    [1200, -19.6],
  ];
  for (let i = 0; i < 64; i++) {
    const a = i * step;
    const color = tone(0xcac9bf, 0.94 + 0.055 * Math.sin(i * 17.11));
    const inset = tone(0xbfc4c4, 0.9 + 0.064 * Math.sin(i * 12.97));
    const shiftV = (i % 3) / 3;
    const lamp = i % 2 === 0;
    const line = step - 0.0015;
    if (lamp) {
      s.ceramic.lamps = [radial(a + 0.011, 1203.5, -22.1)];
      s.alloy.lamps = s.ceramic.lamps;
    }
    sweep(s.ceramic, inset, ribs, a, line, 5, { u: 2, v: 2.6, shiftV });
    if ((i >= 24 && i <= 26) || (i >= 30 && i <= 33)) returnGrille(s, a, line);
    else sweep(s.ceramic, color, span, a, line, 5, { u: i % 3 ? 2 : -2, v: 7, shiftV });
    sweep(s.ceramic, i % 4 === 2 ? inset : color, keel, a, line, 5, { u: 1.7, v: 2.1, shiftV });
    if (lamp) {
      sweep(
        s.alloy,
        0x69727b,
        [
          [1477, -20],
          [1477, -24],
          [1472, -24],
          [1472, -20],
        ],
        a,
        0.071,
        4,
      );
      sweep(s.alloy, 0x746e65, lightHousing, a + 0.005, 0.012, 1);
      sweep(s.alloy, 0x746e65, lightReturn, a + 0.005, 0.012, 1);
      sweep(
        s.lit,
        tone(0xffc584, 1.4),
        [
          [1205, -20.9],
          [1202, -20.9],
        ],
        a + 0.005,
        0.012,
        1,
      );
      s.alloy.lamps = [];
      s.ceramic.lamps = [];
    }
  }
}

export function deck(s: Surfaces) {
  rims(s);
  belly(s);
  galleries(s);
}
