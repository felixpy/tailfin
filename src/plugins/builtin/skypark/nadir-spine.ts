import { polar, turn, type Frame } from './nadir-frame';
import { guides, clamps } from './nadir-guides';
import { shaftFoot } from './nadir-foot';
import { promenade } from './nadir-promenade';
import { galleryWindows } from './nadir-windows';

const contour = [
  [76, -958],
  [71, -938],
  [64, -906],
  [59, -870],
  [56.4, -822],
  [56.6, -785],
  [59, -695],
  [65, -548],
  [71, -367],
  [77, -208],
  [79, -139],
  [78, -91],
  [75, -58],
  [70, -33],
  [64, -11],
  [62, 4],
] as const;

function bearing(frame: Frame, r: number, y: number, span: number) {
  const p = frame.paint;
  const course = { steps: 96, tiles: 9, courses: 0.58 };
  const wet = r + 5.86;
  clamps(frame, r, y, span);
  frame.skin(
    p.slate,
    [
      [r - 0.87, y - span, 0.23],
      [r + 2.26, y - span, 0.37],
      [r + 3.83, y - span + 1.58, 0.75],
      [r + 5.42, y - 3.85],
      [wet, y - 2.61],
      [wet, y + 1.71],
      [r + 5.43, y + 3.73],
      [r + 3.38, y + span - 0.37],
      [r - 1.65, y + span, 0.36],
    ],
    course,
  );
  frame.skin(
    p.iron,
    [
      [wet - 0.17, y - 2.06],
      [wet + 0.24, y - 2.01],
      [wet + 0.38, y - 1.86],
      [wet + 0.38, y + 1.38],
      [wet - 0.27, y + 1.73],
    ],
    course,
  );
  frame.skin(
    p.silver,
    [
      [wet + 0.38, y + 0.042],
      [wet + 0.46, y + 0.093],
      [wet + 0.46, y + 0.498],
      [wet + 0.378, y + 0.661],
    ],
    course,
  );
}

function interchange(frame: Frame) {
  const p = frame.paint;
  const section = { steps: 128, tiles: 11, courses: 0.55 };
  frame.skin(
    p.white,
    [
      [70, -399, 0.39],
      [72.73, -399, 0.56],
      [74.15, -396],
      [78.41, -384],
      [79.98, -381],
      [80.69, -379],
      [81.06, -376],
      [81.06, -375.3, 0.64],
      [75, -375.3, 0.18],
    ],
    section,
  );
  frame.skin(
    p.iron,
    [
      [77, -375.65, 0.33],
      [78.7, -374.7],
      [78.7, -359.6],
      [79.16, -358.68],
    ],
    section,
  );
  for (let i = 0; i < 32; i++) {
    const lift = i % 8 === 0;
    frame.skin(
      lift ? p.glass : p.cabin,
      [
        [78.82, -373.52, 0.74],
        [78.82, -361.26, 0.87],
      ],
      {
        angle: (i * turn) / 32,
        arc: turn / 32,
        steps: 4,
        tiles: 4 / 32,
        courses: 3 / 8,
        windowOffset: [(i * 3) % 8, (i * 13) % 32],
      },
    );
  }
  for (const sign of [-1, 1]) {
    const y = -367 + sign * 7.36;
    frame.band(p.silver, 81.25, y, 1.16, 3.21, 128);
  }
  frame.skin(
    p.white,
    [
      [77, -359.12, 0.45],
      [81.02, -359.12, 0.81],
      [81.02, -353.2],
      [80.42, -350.93],
      [76, -341.72],
      [74, -339.51, 0.72],
      [70, -339, 0.38],
    ],
    section,
  );
  frame.skin(
    p.vermilion,
    [
      [81.08, -357.16],
      [81.14, -356.87],
      [81.14, -353.862],
      [80.91, -353.61],
    ],
    section,
  );
  for (const y of [-369.43, -365.35]) {
    frame.skin(
      p.iron,
      [
        [78.67, y - 0.21, 0.51],
        [79.34, y - 0.06, 0.76],
        [79.37, y + 0.14],
        [78.67, y + 0.19, 0.58],
      ],
      { steps: 96 },
    );
  }
  for (let i = 0; i < 64; i++) {
    const a = (i * turn) / 64;
    if (i % 8 === 0) {
      frame.loft(p.slate, a, [
        [78.4, -375.6, 5.26, 5.11],
        [78.4, -372.07, 4.3, 5.01],
        [78.4, -362.11, 4.31, 5.01],
        [78.4, -358.73, 5.69, 5.17],
      ]);
      frame.box(p.iron, a, [80.953, -367], 2.26, 8.86, 0.456);
      frame.box(p.silver, a, [81.16, -367], 0.469, 8.18, 0.171);
    } else {
      frame.box(p.iron, a, [79.18, -367], 0.816, 14.33, 1.39);
    }
    if (i % 8 === 1 || i % 8 === 6) {
      const mount = a + turn / 128;
      frame.box(p.iron, mount, [79.19, -361.31], 3.42, 0.43, 1.25);
      frame.box(p.warm, mount, [79.66, -361.54], 2.41, 0.118, 0.29);
    }
  }
}

function column(frame: Frame) {
  const p = frame.paint;
  for (let i = 0; i < 4; i++) {
    const a = (i * turn) / 4;
    guides(frame, a, contour);
    shaftFoot(frame, a);
    const sweep = turn / 4 - 0.174;
    frame.skin(
      p.white,
      contour.map(([r, y]) => [r + 2.42, y]),
      { angle: a + turn / 8, arc: sweep, steps: 36, tiles: 3, courses: 23 },
    );
    for (const sign of [-1, 1]) {
      frame.ribbon(
        p.silver,
        contour.map(([r, y]) => {
          const strip = [
            polar(a + sign * 0.084, [r + 2.32, y]),
            polar(a + sign * 0.085, [r + 2.47, y]),
            polar(a + sign * 0.086, [r + 2.54, y]),
            polar(a + sign * 0.104, [r + 2.54, y]),
            polar(a + sign * 0.106, [r + 2.37, y]),
          ];
          return sign === 1 ? strip : strip.toReversed();
        }),
      );
      frame.ribbon(
        p.iron,
        contour.map(([r, y]) =>
          (sign === 1 ? [-1.45, 2.47] : [2.47, -1.45]).map((d) =>
            polar(a + sign * 0.085, [r + d, y]),
          ),
        ),
      );
    }
  }
  for (const [r, y] of [
    [76, -958],
    [62, 3],
  ] as const) {
    frame.band(p.iron, r + 3.74, y, 4.6, 6, 128);
    frame.band(p.silver, r + 4, y - 1.12, 0.92, 2.8, 128);
  }
  bearing(frame, 59, -695, 8.69);
  interchange(frame);
  bearing(frame, 78, -91, 12.67);
}

function cooler(frame: Frame, a: number) {
  const p = frame.paint;
  const outline = [
    [73.78, -1119.4, 7.03],
    [76.41, -1118.3, 8.24],
    [80.31, -1111, 9.76],
    [85.04, -1092, 10.08],
    [86.03, -1083, 9.83],
    [85.93, -1081.86, 8.94],
    [84.32, -1081.07, 7.63],
  ] as const;
  const profile = (width: number, depth: number) =>
    outline.map(([r, y, w]) => polar(a, [r + depth, y, w * width]));
  const left = profile(-1, -1.72),
    right = profile(1, -1.72);
  const face = profile(0, 0);
  const cheeks = outline.map(([r, y, w], i) => [
    left[i]!,
    polar(a, [r + 0.16, y, -w]),
    polar(a, [r + 0.56, y, -w + 0.84]),
    polar(a, [r + 0.56, y, -w + 1.26]),
    polar(a, [r, y, -w + 1.68]),
    face[i]!,
    polar(a, [r, y, w - 1.68]),
    polar(a, [r + 0.56, y, w - 1.26]),
    polar(a, [r + 0.56, y, w - 0.84]),
    polar(a, [r + 0.16, y, w]),
    right[i]!,
  ]);
  frame.ribbon(p.iron, cheeks, [0.36, 0.61, 0.53, 0.45, 0.47, 0.65, 1]);
  const widthAt = (h: number) => {
    const k = outline.findIndex((row) => row[1] > h);
    const [x, y, w] = outline[k - 1]!,
      [xx, yy, ww] = outline[k]!;
    const t = (h - y) / (yy - y);
    return [x + t * (xx - x), w + t * (ww - w)] as const;
  };
  for (let i = 0; i < 15; i++) {
    const h = -1116.12 + 2.107 * i;
    const lip = (dy: number, d: number) => {
      const [r, half] = widthAt(h + dy);
      return [-1, 1].map((sign) => polar(a, [r + d, h + dy, sign * (half - 1.39)]));
    };
    frame.ribbon(
      p.slate,
      [
        lip(-0.81, -0.08),
        lip(-0.19, 0.536),
        lip(-0.081, 0.594),
        lip(0.084, 0.594),
        lip(0.183, 0.553),
        lip(0.879, -0.04),
      ],
      [0.14, 0.43, 0.79, 0.91, 0.87, 0.28],
    );
  }
  for (const side of [-1, 1]) {
    const flange = outline.map(([r, y, w]) => [
      polar(a, [r - 1.61, y, side * (w + 0.49)]),
      polar(a, [r + 0.16, y, side * (w + 0.23)]),
      polar(a, [r + 0.54, y, side * (w - 0.47)]),
      polar(a, [r + 0.39, y, side * (w - 0.737)]),
    ]);
    frame.ribbon(p.slate, side < 0 ? flange : flange.map((row) => row.toReversed()));
  }
  const header = [
    [85.72, -1084.92, 15.83, 1.17],
    [85.94, -1083.9, 16.43, 1.51],
    [85.93, -1082.14, 15.96, 1.64],
    [85.02, -1081.16, 14.63, 1.11],
  ] as const;
  frame.loft(p.iron, a, header);
  frame.box(p.dark, a, [86.76, -1082.51], 7.74, 0.581, 0.19);
  frame.box(p.silver, a, [86.791, -1082.16], 7.99, 0.163, 0.513);
  frame.box(p.warm, a, [86.857, -1082.4], 5.29, 0.14, 0.112);
}

function observation(frame: Frame) {
  const p = frame.paint;
  const shell = { steps: 128, tiles: 14, courses: 3 };
  frame.skin(
    p.white,
    [
      [78, -1019],
      [86, -1019],
      [86.5, -1009],
      [86.1, -1000],
      [84.63, -989],
      [78.1, -957],
    ],
    shell,
  );
  frame.skin(
    p.red,
    [
      [86.34, -1009.5, 0.74],
      [86.691, -1009],
      [86.67, -1000],
      [85.04, -989],
      [83.862, -982.21],
      [83.071, -981.86],
    ],
    { ...shell, courses: 1.33 },
  );
  frame.band(p.silver, 86.4, -1019, 2, 9, 128);
  galleryWindows(frame, 82, -1052, -1019, 32, 3);
  frame.band(p.iron, 87.25, -1053, 3.7, 9, 128);
  frame.skin(
    p.white,
    [
      [54, -1148],
      [63, -1140],
      [72, -1127],
      [79, -1111],
      [84, -1092],
      [86, -1076],
      [86.6, -1053],
      [78, -1052],
    ],
    shell,
  );
  frame.skin(
    p.slate,
    [
      [40, -1117, 0.14],
      [40, -1146, 0.41],
      [41, -1156, 0.76],
      [45, -1155],
      [54, -1148],
    ],
    shell,
  );
  frame.band(p.iron, 46, -1155.7, 3, 6, 128);
  frame.band(p.silver, 46.2, -1156.4, 0.67, 2, 128);
  for (let i = 0; i < 8; i++) cooler(frame, (turn * (i + 0.5)) / 8);
}

export function spine(frame: Frame) {
  const p = frame.paint;
  promenade(frame);
  frame.band(p.iron, 65, 25, 2.36, 9, 80);
  frame.band(p.silver, 65.18, 24.61, 0.48, 1.24, 80);
  column(frame);
  observation(frame);
}
