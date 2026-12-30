import { polar, turn, type Frame } from './nadir-frame';

import { at } from './nadir-apron-layout';
import { hull, type Ring, windows, carriage } from './nadir-undercarriage';

export function tender(frame: Frame, a: number) {
  const p = frame.paint;
  const shell = (
    finish: typeof p.iron,
    profile: readonly Ring[],
    x = 0,
    start = 0,
    end = turn,
    count = 24,
  ) => {
    frame.ribbon(
      finish,
      profile.map(([u, w, h, y]) =>
        Array.from({ length: count + 1 }, (_, i) => {
          const t = start + ((end - start) * i) / count;
          return polar(a, at(u, y + h * Math.sin(t), x + w * Math.cos(t)));
        }),
      ),
    );
  };
  shell(p.white, hull, 0, 0, turn, 48);
  shell(
    p.slate,
    [
      [-24, 1.87, 1.65, 1.53],
      [-18, 2.81, 2.53, 0.75],
      [-12, 3.42, 3.47, 0.12],
      [-8, 3.51, 3.67, 0],
      [12, 3.51, 3.67, 0],
      [19, 3.41, 3.62, -0.1],
      [24, 2.95, 2.96, -0.42],
      [27, 2.3, 2.08, -0.84],
      [29, 1.34, 1.25, -1.07],
    ],
    0,
    3.61,
    5.81,
    15,
  );
  const foil = (side: number, w: number, base: number, y: number, thick: number) => {
    const span = [
      [1, 0],
      [0.82, 0.43],
      [0.48, 1],
      [0, 0.85],
      [-0.8, 0.19],
      [-1, 0],
      [-0.61, -0.17],
      [0.25, -0.46],
      [0.9, -0.19],
      [1, 0],
    ] as const;
    return (side > 0 ? span.toReversed() : span).map(([chord, dy]) =>
      polar(a, at(base + chord * thick, y + dy * (thick * 0.104), side * w)),
    );
  };
  for (const s of [-1, 1]) {
    const begin = s > 0 ? -0.24 : Math.PI + 0.108;
    shell(
      p.red,
      [
        [-20, 2.58, 2.2, 1.1],
        [-12, 3.46, 3.56, 0.06],
        [-7, 3.52, 3.66, 0],
        [16, 3.51, 3.68, 0],
        [21, 3.33, 3.45, -0.12],
        [25, 2.79, 2.67, -0.52],
      ],
      0,
      begin,
      begin + 0.123,
      3,
    );
    frame.ribbon(p.ivory, [
      foil(s, 2.1, -0.86, -1.22, 6.4),
      foil(s, 9, -2.45, -1, 4.37),
      foil(s, 20, -7.51, 0.1, 2.52),
      foil(s, 27, -11.8, 1.1, 1.35),
      foil(s, 27.73, -12.5, 1.63, 1.12),
    ]);
    frame.ribbon(p.red, [
      foil(s, 27.73, -12.5, 1.63, 1.12),
      foil(s, 28.83, -13.78, 4.86, 0.52),
      foil(s, 28.85, -13.95, 4.97, 0.05),
    ]);
    frame.ribbon(p.slate, [
      foil(s, 0, -25, 2.57, 3),
      foil(s, 11.3, -29.3, 3.98, 1.22),
      foil(s, 11.5, -29.5, 4, 0.08),
    ]);
    windows(frame, a, s);
    const x = s * 10.6;
    frame.strut(p.iron, a, at(-2.8, -0.71, x), at(-0.31, -2.58, x), 0.8, 1.4);
    shell(
      p.white,
      [
        [-3.56, 0.99, 1, -3.51],
        [-2.68, 1.55, 1.56, -3.51],
        [1, 1.95, 1.85, -3.51],
        [1.827, 1.944, 1.837, -3.51],
      ],
      x,
      0,
      turn,
      48,
    );
    shell(
      p.iron,
      [
        [-4.21, 0.93, 0.96, -3.51],
        [-3, 1.33, 1.24, -3.51],
      ],
      x,
      0,
      turn,
      24,
    );
    shell(
      p.silver,
      [
        [1.827, 1.944, 1.837, -3.51],
        [2.239, 1.914, 1.81, -3.51],
        [2.424, 1.843, 1.735, -3.51],
        [2.51, 1.753, 1.646, -3.51],
        [2.507, 1.673, 1.568, -3.51],
        [2.394, 1.615, 1.515, -3.51],
        [2.246, 1.584, 1.488, -3.51],
      ],
      x,
      0,
      turn,
      48,
    );
    shell(
      p.dark,
      [
        [2.246, 1.584, 1.488, -3.51],
        [2.05, 1.561, 1.466, -3.51],
        [1.48, 1.51, 1.41, -3.51],
        [1.48, 0.08, 0.08, -3.51],
      ],
      x,
      0,
      turn,
      48,
    );
    shell(
      p.iron,
      [
        [1.35, 0.37, 0.37, -3.51],
        [1.757, 0.361, 0.361, -3.51],
        [2.202, 0.129, 0.129, -3.51],
        [2.261, 0.013, 0.013, -3.51],
      ],
      x,
      0,
      turn,
      24,
    );
    for (let j = 0; j < 17; j++) {
      const phi = (turn * j) / 17;
      const blade = (radius: number, lag: number, reach: number) =>
        [-0.154, 0.071, 0.169].map((t) => {
          const angle = phi + lag + t;
          return polar(
            a,
            at(
              reach - t * 0.53,
              -3.51 + radius * Math.sin(angle),
              x + radius * 1.068 * Math.cos(angle),
            ),
          );
        });
      frame.ribbon(
        p.slate,
        [blade(1.379, 0.22, 1.75), blade(0.866, 0.027, 1.675), blade(0.313, 0, 1.616)],
        [0.48, 0.517, 0.218],
        (_p, _n, i) => [i / 7, 0.252, i === 0 ? 1.981 : 0.762],
      );
    }
  }
  carriage(frame, a);
  const rudder = (h: number, u: number, w: number, d: number) =>
    (
      [
        [1, 0],
        [0.5, 1],
        [-1, 0],
        [0.5, -1],
        [1, 0],
      ] as const
    ).map(([v, t]) => polar(a, at(u + w * v, h, t * d)));
  frame.ribbon(p.red, [
    rudder(2, -22, 6, 0.71),
    rudder(5, -24, 4.42, 0.61),
    rudder(13, -28.9, 2.32, 0.41),
  ]);
  frame.ribbon(p.white, [
    rudder(13, -28.9, 2.32, 0.41),
    rudder(14, -29.4, 2.15, 0.34),
    rudder(14.35, -29.6, 2.1, 0.19),
  ]);
  frame.ribbon(p.iron, [rudder(14.35, -29.6, 2.1, 0.19), rudder(14.54, -29.65, 1.81, 0.05)]);
}
