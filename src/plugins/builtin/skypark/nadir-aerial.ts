import { Vector3 } from 'three/webgpu';
import { turn, type Frame } from './nadir-frame';

const deck = 1108;
const centre = 329;

function radome(frame: Frame, x: number) {
  const p = frame.paint;
  const at = new Vector3(x, deck, centre);
  const shell = { center: at, steps: 48, tiles: 5, courses: 0.85 };
  frame.skin(
    p.slate,
    [
      [29, -0.25, 0.32],
      [28.5, 0.57, 0.67],
      [25, 1.48],
      [23.1, 2.85],
      [22, 3.27],
      [17, 3.27, 0.48],
    ],
    shell,
  );
  frame.skin(
    p.iron,
    [
      [19, 3.17],
      [19, 4.35],
      [20.6, 4.35],
      [20.73, 5.16],
      [19.62, 5.46],
    ],
    shell,
  );
  frame.skin(
    p.silver,
    [
      [20.84, 4.62],
      [20.84, 4.96],
      [20.54, 5.2],
    ],
    shell,
  );
  const skin = Array.from({ length: 12 }, (_, i) => {
    const a = (i * Math.PI) / 22;
    return [
      i === 11 ? 0 : 20.1 * Math.cos(a),
      5.22 + 16.4 * Math.sin(a),
      i === 0 ? 0.72 : 1,
    ] as const;
  });
  frame.skin(p.ivory, skin, shell);
  for (let i = 0; i < 12; i++) {
    const a = (i * turn) / 12;
    const u = x + 22.26 * Math.sin(a),
      z = centre - 22.26 * Math.cos(a);
    frame.box(
      p.iron,
      a,
      [
        22.26 + x * Math.sin(a) - centre * Math.cos(a),
        deck + 3.19,
        x * Math.cos(a) + centre * Math.sin(a),
      ],
      0.72,
      0.46,
      1.23,
    );
    frame.strut(p.silver, 0, [-z, deck + 3.34, u], [-z, deck + 3.57, u], 0.23);
  }
}

type Section = readonly [
  elevation: number,
  z: number,
  halfWidth: number,
  halfLength: number,
  shade?: number,
];

function profile([h, z, w, d]: Section, a: number) {
  const c = Math.cos(a);
  return new Vector3(w * Math.sin(a) * (1 - 0.24 * c), deck + h, centre + z - d * c);
}

export function aerial(frame: Frame) {
  const p = frame.paint;
  function wrap(finish: Parameters<Frame['ribbon']>[0], ...sections: Section[]) {
    frame.ribbon(
      finish,
      sections.map((row) => Array.from({ length: 49 }, (_, i) => profile(row, (i * turn) / 48))),
      sections.map((s) => s[4] ?? 1),
      (at, _normal, i) => [i / 6, (at.y - deck) / 42],
    );
  }
  wrap(
    p.slate,
    [-0.26, 5, 50, 88, 0.32],
    [0.34, 5, 49, 87, 0.58],
    [1.6, 5, 45.5, 83],
    [1.78, 5, 40, 77],
    [1.78, 5, 37, 74, 0.51],
  );
  wrap(p.dark, [1.58, 5, 38, 75], [2.61, 5, 38, 75], [3.27, 5, 39.6, 76.6]);
  wrap(
    p.iron,
    [2.82, 5, 39.3, 76.2, 0.63],
    [3.26, 5, 41.1, 78.1],
    [4.41, 5, 41.1, 78.1],
    [6.12, 5, 39.76, 76.86],
  );
  wrap(p.silver, [3.84, 5, 41.21, 78.24], [4.23, 5, 41.27, 78.31], [4.65, 5, 41.02, 78.02]);
  wrap(
    p.white,
    [5.72, 5, 40, 77, 0.72],
    [7.49, 4, 39.9, 75.68],
    [10.62, 3.65, 38, 71],
    [14.1, 3.09, 34.26, 64.9],
    [19.74, 3, 29.7, 57],
    [31.64, 5.8, 23.9, 47.1],
    [55, 18, 16.2, 30.82],
    [62.15, 22.32, 15.1, 27.13],
    [62.74, 22.64, 14, 25.4],
  );
  wrap(p.iron, [62.47, 22.43, 14.46, 26.27], [70.13, 24.42, 14.46, 26.27]);
  wrap(p.silver, [62.86, 22.6, 14.51, 26.39], [63.43, 22.75, 14.57, 26.52]);
  wrap(p.glass, [63.84, 22.99, 14.57, 26.4], [69.56, 24.27, 14.57, 26.4]);
  wrap(
    p.ivory,
    [69.74, 24.35, 14.51, 26.28],
    [70.38, 24.55, 15.16, 27.07],
    [71.8, 24.79, 15.1, 26.96],
    [76.54, 26.12, 14.3, 24.6],
  );
  wrap(p.vermilion, [76.48, 26, 14.31, 24.65], [80.26, 26.94, 13.14, 21.69]);
  wrap(
    p.slate,
    [80.23, 26.93, 13.19, 21.75],
    [81.41, 27.03, 12.58, 20.71],
    [82.14, 27.03, 10.28, 17.14],
    [82.25, 27, 0.63, 0.77],
  );
  frame.strut(p.iron, 0, [-356, 1190], [-356, 1193.1], 1.92);
  frame.strut(p.silver, 0, [-356, 1192.72], [-356, 1193.54], 2.01);
  frame.beacon(0, [-356, 1194.04], 1.31);
  for (const side of [-1, 1]) {
    radome(frame, 82 * side);
    for (let k = 0; k < 7; k++) {
      const angle = side * (1.14 + 0.14 * k);
      const panel = (s: Section) => [-0.033, 0.033].map((dx) => profile(s, angle + dx));
      frame.ribbon(
        p.iron,
        [
          panel([11.6, 3.5, 37.7, 70]),
          panel([12.8, 3.36, 36.88, 68.48]),
          panel([17.23, 3.06, 32.21, 60.74]),
        ],
        [0.55, 0.79, 0.54],
      );
    }
  }
}
