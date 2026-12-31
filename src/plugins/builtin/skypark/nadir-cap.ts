import { polar, turn, type Frame } from './nadir-frame';
import { plenum } from './nadir-plenum';
import { deck } from './nadir-deck';
import { fanAngle, fans } from './nadir-lift';
import { nacelle } from './nadir-nacelles';

function flightDeck(frame: Frame) {
  const p = frame.paint;
  const sleeve = (finish: Parameters<Frame['loft']>[0], profile: Parameters<Frame['loft']>[2]) =>
    frame.loft(finish, 0, profile, 0, 0, false);
  frame.loft(p.slate, 0, [
    [896, 821, 52, 10],
    [900, 824, 49, 26],
    [904, 829, 36, 30],
    [904, 829.68, 34.9, 30.55],
  ]);
  sleeve(p.iron, [
    [904, 829.62, 35.2, 30.81],
    [904, 830.33, 34.68, 31.19],
  ]);
  sleeve(p.white, [
    [904, 830.25, 34.85, 31.34],
    [904, 830.57, 34.61, 31.81],
    [904, 832.98, 32.17, 31.91],
    [904, 833.56, 31.84, 32.24],
  ]);
  sleeve(p.vermilion, [
    [904, 833.11, 32.21, 32.12],
    [904, 833.41, 32.12, 32.36],
  ]);
  sleeve(p.iron, [
    [904, 833.43, 32.23, 32.47],
    [904, 833.68, 31.77, 32.46],
    [904, 833.88, 30.33, 31.69],
  ]);
  sleeve(p.glass, [
    [904, 833.76, 30, 31.77],
    [904, 836.67, 30.34, 32.09],
  ]);
  sleeve(p.iron, [
    [904, 836.53, 30.42, 32.21],
    [904, 836.66, 32.09, 33.66],
    [904, 837.12, 32.6, 33.74],
  ]);
  sleeve(p.silver, [
    [904, 836.81, 32.45, 33.86],
    [904, 837, 32.76, 33.94],
  ]);
  frame.loft(p.white, 0, [
    [904, 837.086, 32.83, 34.02],
    [904, 837.39, 33.24, 34.06],
    [904, 838.64, 34, 32.6],
    [901.5, 841.3, 40, 29],
    [899, 843, 48, 22],
    [895, 846, 54, 9],
  ]);
  for (const side of [-1, 1]) {
    for (const [foot, head] of [
      [3.01, 3.18],
      [5.86, 5.86],
      [11.27, 11.42],
    ] as const) {
      frame.strut(
        p.iron,
        0,
        [919.91, 833.72, side * foot],
        [920.12, 836.65, side * head],
        0.26,
        0.33,
      );
      frame.strut(
        p.silver,
        0,
        [920.08, 833.73, side * foot],
        [920.29, 836.66, side * head],
        0.081,
        0.044,
      );
    }
    const x = side * 9.1;
    frame.box(p.iron, 0, [919.97, 831.68, x], 4.03, 1.42, 0.28);
    frame.box(p.dark, 0, [920.12, 831.68, x], 3.77, 1.16, 0.06);
    for (let j = 0; j < 5; j++)
      frame.box(p.slate, 0, [920.18, 831.23 + 0.218 * j, x], 3.69, 0.103, 0.26, 0.45);
    frame.box(p.iron, 0, [920.6, 836.61, side * 7.4], 1.92, 0.11, 0.36);
    frame.box(p.cool, 0, [920.68, 836.56, side * 7.4], 1.59, 0.048, 0.21);
    for (const y of [831.18, 832.18]) {
      frame.strut(p.iron, 0, [919.91, y, side * 6.41], [920.04, y, side * 6.41], 0.19);
      frame.strut(p.silver, 0, [920.04, y, side * 6.41], [920.11, y, side * 6.41], 0.092);
    }
  }
}

function navigationLight(frame: Frame, a: number) {
  const p = frame.paint;
  const fairing = [
    [887, 916, 916.4, 1.3],
    [883, 919, 924, 3.8],
    [879, 923.2, 929.68, 4.8],
    [875, 926.4, 935.68, 5],
    [871.2, 929, 936.34, 4.75],
    [865, 932.75, 937.53, 3.19],
    [859, 935.41, 936.27, 1.34],
  ] as const;
  frame.ribbon(
    p.slate,
    fairing.map(([r, sill, h, w]) =>
      [
        [-w, sill],
        [-w, h - 1.1],
        [-w * 0.74, h],
        [w * 0.74, h],
        [w, h - 1.1],
        [w, sill],
      ].map(([x, y]) => polar(a, [r, y!, x!])),
    ),
    [0.4, 0.78, 0.97, 1, 0.96, 0.92, 0.48],
  );
  const mount = { center: polar(a, [873.5, 0]), steps: 16 };
  frame.skin(
    p.iron,
    [
      [3.54, 933],
      [3.54, 936.38],
      [2.76, 937.01],
      [1.97, 937.25],
      [1.69, 937.72],
      [1.46, 940.79],
      [1.6, 941.23],
    ],
    mount,
  );
  frame.skin(
    p.silver,
    [
      [1.49, 940.92],
      [1.74, 941.16],
      [1.75, 941.69],
      [1.35, 941.96],
      [0.72, 941.96],
    ],
    mount,
  );
  frame.beacon(a, [873.5, 942.11], 1.24);
}

function pressureRelief(frame: Frame, a: number) {
  const p = frame.paint;
  const profile = [
    [909.464, 878.82],
    [909, 883],
    [905, 894],
    [898, 905],
    [887, 918],
  ] as const;
  const shell = (height: number) => {
    const upper = profile.findIndex((row) => row[1] >= height);
    if (upper === 0) return profile[0][0];
    const [r, y] = profile[upper - 1]!,
      [r1, y1] = profile[upper]!;
    return r + ((r1 - r) * (height - y)) / (y1 - y);
  };
  const arc = (y: number, offset: number, width: number) =>
    [-1, -0.5, 0, 0.5, 1].map((i) => polar(a + (i * width) / 900, [shell(y) + offset, y]));
  const skin = (finish: Parameters<Frame['ribbon']>[0], rows: number[][]) => {
    frame.ribbon(
      finish,
      rows.map(([h, d, w]) => {
        const points = arc(h!, d!, w!);
        if (finish === p.iron || finish === p.slate) {
          const stop = finish === p.iron ? -0.513 : 0.481;
          points.unshift(polar(a - w! / 900, [shell(h!) + stop, h!]));
          points.push(polar(a + w! / 900, [shell(h!) + stop, h!]));
        }
        return points;
      }),
      rows.map((row) => row[3] ?? 1),
    );
  };
  skin(p.iron, [
    [879.1, -0.27, 7, 0.24],
    [880.08, 0.685, 11.05, 0.78],
    [883, 0.738, 12.65],
    [894, 0.773, 11.94],
    [899.45, 0.718, 9.83],
    [900.3, -0.26, 7],
  ]);
  skin(p.dark, [
    [880.89, 0.76, 10.45],
    [883, 0.84, 11.36],
    [894, 0.87, 10.73],
    [898.34, 0.792, 9],
  ]);
  for (let i = 0; i < 5; i++) {
    const y = 883.42 + i * 2.754;
    const w = 11.96 - Math.pow((y - 886) / 8, 2) * 1.224;
    skin(p.slate, [
      [y, 0.65, w, 0.34],
      [y + 0.832, 1.688, w + 0.08],
      [y + 1.229, 0.703, w],
    ]);
  }
}

function heel(frame: Frame, a: number, wide: boolean) {
  const p = frame.paint;
  const w = wide ? 2.62 : 1.09;
  const band = (r: number, h: number, spread: number) =>
    [-1, -0.86, 0.86, 1].map((s) => polar(a, [Math.abs(s) === 1 ? 909.04 : r, h, s * w * spread]));
  frame.ribbon(
    p.iron,
    [
      band(908.978, 869.47, 0.84),
      band(909.81, 869.79, 0.96),
      band(909.91, 870.21, 1),
      band(909.91, 871.81, 1),
      band(909.91, 872.19, 1.01),
      band(909.93, 872.44, 0.978),
      band(909.81, 873.22, 0.704),
    ],
    [0.227, 0.614, 0.984, 0.989, 0.892, 0.764, 0.487],
  );
  const row = (r: number, h: number, half: number) =>
    [-1, -0.928, 0.928, 1].map((s) => polar(a, [Math.abs(s) === 1 ? 909.844 : r, h, s * half * w]));
  frame.ribbon(
    p.silver,
    [
      row(909.846, 870.098, 0.68),
      row(910, 870.419, 0.843),
      row(910, 871.562, 0.843),
      row(909.846, 871.79, 0.699),
    ],
    [0.515, 0.879, 1, 0.62],
  );
}

function splice(frame: Frame, a: number) {
  const p = frame.paint;
  const row = (height: number, r: number, half: number) =>
    [-1, -0.926, 0.926, 1].map((s) =>
      polar(a, [Math.abs(s) === 1 ? 907.012 : r, height, s * half]),
    );
  frame.ribbon(
    p.iron,
    [
      row(881.48, 909.14, 2.621),
      row(882.11, 909.717, 3.651),
      row(882.64, 909.791, 3.773),
      row(886.892, 909.465, 3.526),
      row(887.29, 909.306, 3.43),
      row(887.91, 907.06, 2.391),
    ],
    [0.179, 0.486, 0.902, 0.969, 0.795, 0.278],
  );
  const reveal = (h: number, x0: number, x1: number, d: number) =>
    [x0, x1].map((x) => polar(a, [909.781 - (h - 882.58) * 0.072 + d, h, x]));
  const plate = (x0: number, x1: number, y0: number, y1: number, chamfer: number) => {
    frame.ribbon(
      p.silver,
      [
        reveal(y0, x0 + chamfer, x1 - chamfer, -0.145),
        reveal(y0 + 0.205, x0, x1, 0.206),
        reveal(y1 - 0.263, x0, x1, 0.207),
        reveal(y1, x0 + chamfer, x1 - chamfer, -0.139),
      ],
      [0.41, 0.855, 1.046, 0.49],
    );
  };
  plate(-3.37, 3.37, 882.321, 882.963, 0.182);
  plate(-3.19, 3.19, 886.459, 887.221, 0.195);
  for (const hand of [-1, 1]) {
    plate(hand < 0 ? -3.261 : 2.779, hand < 0 ? -2.779 : 3.261, 882.734, 886.692, 0.032);
    const at = (x: number, h: number, d: number) => reveal(h, hand * x, 0, d)[0]!;
    const channel = (h: number) => {
      const points = [
        at(2.116, h, 0.214),
        at(2.27, h, 0.058),
        at(2.679, h, 0.054),
        at(2.781, h, 0.206),
      ];
      return hand < 0 ? points.toReversed() : points;
    };
    frame.ribbon(p.dark, [channel(882.753), channel(886.636)], [0.617, 0.914]);
    frame.ribbon(p.iron, [
      reveal(883.369, hand * 2.301 - 0.073, hand * 2.301 + 0.073, 0.071),
      reveal(883.519, hand * 2.301 - 0.073, hand * 2.301 + 0.073, 0.143),
      reveal(885.613, hand * 2.301 - 0.073, hand * 2.301 + 0.073, 0.143),
      reveal(885.784, hand * 2.301 - 0.073, hand * 2.301 + 0.073, 0.072),
    ]);
  }
  plate(-2.121, 2.121, 882.736, 886.686, 0.032);
  for (const x of [-1.619, 1.619]) {
    for (const y of [883.471, 885.91]) {
      const ring = (r: number, d: number) =>
        Array.from({ length: 9 }, (_v, k) => {
          const b = ((k + 0.5) * turn) / 8;
          const h = y + r * Math.sin(b);
          return [909.781 - (h - 882.58) * 0.072 + d, h, x + r * Math.cos(b)] as const;
        });
      const lip = ring(0.093, 0.216);
      const head = [ring(0.204, 0.201), ring(0.165, 0.259), ring(0.098, 0.259), lip];
      frame.ribbon(
        p.iron,
        head.map((band) => band.map((v) => polar(a, v))),
        [0.208, 1.192, 0.952, 0.268],
      );
      frame.face(p.dark, a, lip.slice(0, 8).toReversed(), 0.418);
    }
  }
}

function rim(frame: Frame) {
  const p = frame.paint;
  const outer = { steps: 384, tiles: 96, courses: 4 };
  frame.skin(
    p.slate,
    [
      [770, 735, 0.68],
      [782, 735, 0.9],
      [813, 740],
      [855, 753],
      [886, 769],
      [897, 780],
      [895, 784, 0.72],
      [889, 786, 0.41],
    ],
    outer,
  );
  frame.band(p.iron, 901, 783, 7, 12, 384);
  frame.band(p.silver, 901.4, 785, 1.3, 7, 384);
  frame.skin(
    p.red,
    [
      [887, 861, 0.36],
      [904, 863, 0.73],
      [909, 868],
      [909.44, 874],
      [909, 883],
      [905, 894],
      [898, 905],
      [887, 918],
      [872, 931],
      [857, 940],
      [843, 945],
      [837, 946.2],
      [832, 945.4],
      [829, 942],
      [829, 930, 0.62],
    ],
    outer,
  );
  frame.skin(
    p.dark,
    [
      [838, 939],
      [829, 933],
      [826, 911, 0.42],
      [821, 898, 0.38],
      [800, 889.8, 0.42],
      [780, 889.8, 0.68],
    ],
    outer,
  );
  frame.band(p.silver, 909.66, 871, 2, 5, 384);
  frame.band(p.iron, 906, 864, 4, 18, 384);
  frame.skin(
    p.vermilion,
    [
      [905.5, 893.6],
      [904.99, 894.48],
      [899.53, 902.96],
    ],
    { ...outer, courses: 0.2 },
  );
  for (let i = 0; i < 48; i++) {
    const a = (i * turn) / 48;
    const half = (i % 4 === 0 ? 0.005 : 0.0017) / 2;
    const profile = [
      [909.44, 871.05],
      [909.839, 872.04],
      [909.998, 874],
      [909.782, 879],
      [909.63, 883],
      [905.63, 894],
      [898.57, 905.18],
      [887.55, 918.32],
      [872.4, 931.43],
      [857.27, 940.47],
      [843, 945.61],
      [837, 946.81],
      [832, 945.97],
      [828.54, 942.19],
      [828.46, 939.53],
      [829.5, 937.76],
    ] as const;
    const rows = profile.map(([r, h]) => {
      const across = (u: number, v: number) =>
        polar(a + u * half, [r + v * (r > 843 ? -1 : 0.94), h - (h > 938 ? v : 0)]);
      return [across(-1, 1.37), across(-0.91, 0), across(0.91, 0), across(1, 1.37)];
    });
    frame.ribbon(p.iron, rows, [], (at, _n, column) => [
      column / 6,
      at.y / 6,
      column === 0 || column === 3 ? 0.382 : 1,
    ]);
    heel(frame, a, i % 4 === 0);
    if (i % 4 === 0) {
      splice(frame, a);
      navigationLight(frame, a);
    }
    if (i % 4 === 2) pressureRelief(frame, a);
  }
}

export function cap(frame: Frame) {
  rim(frame);
  flightDeck(frame);
  for (let i = 0; i < fans; i++) {
    const a = fanAngle(i);
    nacelle(frame, a);
    plenum(frame, a);
  }
  deck(frame);
}
