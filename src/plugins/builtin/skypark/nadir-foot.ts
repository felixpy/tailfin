import { polar, type Frame } from './nadir-frame';

const stations = [
  [-956.35, 0.368, 0.049, 1.52],
  [-955.08, 0.359, 0.049, 1.66],
  [-951, 0.325, 0.045, 1.51],
  [-945, 0.286, 0.039, 1.34],
  [-938, 0.246, 0.034, 1.15],
  [-930, 0.208, 0.029, 0.98],
  [-921, 0.177, 0.022, 0.74],
  [-916, 0.165, 0.019, 0.61],
  [-910, 0.157, 0.015, 0.43],
  [-907, 0.155, 0.014, 0.29],
  [-906, 0.155, 0.012, 0.18],
  [-905.56, 0.155, 0.007, 0.11],
  [-905.42, 0.155, 0.004, -0.08],
] as const;

function radius(y: number) {
  return 73.42 - (y + 938) * (y <= -938 ? 0.25 : 7 / 32);
}

function shoe(frame: Frame, a: number, side: number) {
  const fold = [
    [-1, -0.21],
    [-0.972, 0.074],
    [-0.938, 0.54],
    [-0.838, 0.93],
    [-0.78, 1],
    [0.78, 1],
    [0.838, 0.93],
    [0.938, 0.54],
    [0.972, 0.074],
    [1, -0.21],
  ] as const;
  const section = (y: number, center: number, width: number, rise: number) =>
    fold.map(([s, f]) =>
      polar(a + side * center + s * width, [radius(y) + (f < 0 ? f : f * rise), y]),
    );
  const rows = stations.map(([y, center, width, rise]) => section(y, center, width, rise));
  frame.ribbon(frame.paint.slate, rows, [], (point, _, i, j) => {
    const [, , width] = stations[j]!;
    const [s, f] = fold[i]!;
    return [0.18 + s * width * 1.85, (point.y + 963) / 51, 0.49 + 0.51 * f];
  });
  frame.ribbon(
    frame.paint.iron,
    [
      section(-956.56, 0.369, 0.055, 1.52),
      section(-956.32, 0.367, 0.055, 1.91),
      section(-955.68, 0.363, 0.055, 2.03),
      section(-955.43, 0.361, 0.054, 1.96),
      section(-955.14, 0.36, 0.053, 1.78),
      section(-955.03, 0.359, 0.049, 1.52),
    ],
    [0.39, 0.71, 0.96, 1, 0.78, 0.37],
  );

  const hatch = (u: number, v: number, d: number) => {
    const across = (j: number) => rows[j]![4]!.clone().lerp(rows[j]![5]!, 0.5 + u);
    const pt = across(1).lerp(across(2), 0.47 + v);
    const r = Math.hypot(pt.x, pt.z);
    return pt.set(pt.x * (1 + d / r), pt.y, pt.z * (1 + d / r));
  };
  const cover = (w: number, h: number, d: number) => [
    hatch(-w * 0.8, -h, d),
    hatch(w * 0.8, -h, d),
    hatch(w, -h * 0.72, d),
    hatch(w, h * 0.72, d),
    hatch(w * 0.8, h, d),
    hatch(-w * 0.8, h, d),
    hatch(-w, h * 0.72, d),
    hatch(-w, -h * 0.72, d),
    hatch(-w * 0.8, -h, d),
  ];
  frame.ribbon(
    frame.paint.iron,
    [
      cover(0.223, 0.207, -0.113),
      cover(0.216, 0.192, 0.107),
      cover(0.193, 0.164, 0.119),
      cover(0.188, 0.159, -0.048),
    ],
    [0.33, 0.79, 0.82, 0.28],
  );
  for (const u of [-0.196, 0.196]) {
    const tab = (h: number, d: number) => [hatch(u - 0.022, h, d), hatch(u + 0.022, h, d)];
    frame.ribbon(
      frame.paint.silver,
      [tab(-0.056, -0.039), tab(-0.043, 0.14), tab(0.043, 0.14), tab(0.056, -0.039)],
      [0.52, 0.89, 1, 0.52],
    );
  }
}

function intake(frame: Frame, a: number, side: number) {
  const p = frame.paint;
  const row = (h: number, offset: number, inset: number, flange = false) => {
    const y = -955.87 + h;
    const lo = 0.127 + inset + h * 0.00069;
    const hi = 0.298 - inset - h * 0.0071;
    const r = radius(y) + offset;
    const points = [0, 1, 2, 3].map((i) =>
      polar(a + side * (lo + ((hi - lo) * (side > 0 ? i : 3 - i)) / 3), [r, y]),
    );
    if (flange) {
      const u = a + side * (side > 0 ? lo : hi);
      const v = a + side * (side > 0 ? hi : lo);
      points.unshift(polar(u - 0.0008, [radius(y) - 0.05, y]));
      points.push(polar(v + 0.0008, [radius(y) - 0.05, y]));
    }
    return points;
  };
  frame.ribbon(
    p.iron,
    [
      row(-0.28, 0.19, -0.004, true),
      row(6.36, 0.21, -0.004, true),
      row(7.03, 0.157, 0.002, true),
      row(7.46, 0.079, 0.011, true),
      row(7.64, -0.09, 0.014, true),
    ],
    [0.42, 0.87, 0.89, 0.78, 0.4],
  );
  frame.ribbon(p.dark, [
    row(-0.21, 0.22, 0),
    row(6.1, 0.23, 0),
    row(6.71, 0.219, 0.007),
    row(6.98, 0.21, 0.012),
  ]);
  for (let i = 0; i < 7; i++) {
    const h = 0.41 + i * 0.937;
    const margin = i === 6 ? 0.003 : 0;
    frame.ribbon(
      p.iron,
      [
        row(h - 0.19, 0.196, margin),
        row(h + 0.097, 0.536, margin),
        row(h + 0.194, 0.538, margin),
        row(h + 0.442, 0.182, margin),
      ],
      [0.34, 0.72, 1, 0.43],
    );
  }
  const b = a + side * 0.196;
  frame.strut(
    p.iron,
    b,
    [radius(-955.97) + 0.44, -955.97],
    [radius(-948.83) + 0.46, -948.83],
    0.127,
    0.35,
  );
}

export function shaftFoot(frame: Frame, a: number) {
  for (const side of [-1, 1]) {
    shoe(frame, a, side);
    intake(frame, a, side);
  }
}
