import type { Group } from 'three/webgpu';
import {
  Envelope,
  champagne,
  enamel,
  graphite,
  interval,
  node,
  pearl,
  porcelain,
  rubber,
  titanium,
  white,
  wood,
  type Finish,
} from './promenade-envelope';
import { envelopePaint } from './promenade-envelope-finish';
import { galleryLevels } from './promenade-envelope-range';
import { clerestory } from './promenade-envelope-roof';
import { galleryGlazing } from './promenade-glass';
import { promenade } from './promenade-layout';
import type { ShipContext } from './spec';

const { inside, outside } = promenade;
const carpet: Finish = [0x888579, 0.81, 0.02, 4];
const binding: Finish = [0x535c5a, 0.75, 0.04, 4];
const paving: Finish = [0xcac0af, 0.362, 0.06, 5];
const acoustic: Finish = [0xcfcac0, 0.579, 0.04, 6];
const wainscot: Finish = [0xbcb6aa, 0.45, 0.09];
const woven: Finish = [0xd9d0bf, 0.64, 0.026, 4];

function lining(b: Envelope, angle: number) {
  const seam = [
    [0, 0, 0.276],
    [0.0058, 0.0091, 0.934],
    [0.5, 0.013, 1],
    [0.9942, 0.0091, 0.934],
    [1, 0, 0.276],
  ] as const;
  const warmth = 0.987 + Math.sin(angle * 13.41) * 0.017;
  b.shell.run(
    woven,
    seam.map(([a, d, shade]) => [
      node(angle + a, inside + d, 3.625, shade * warmth, 0.049),
      node(angle + a, inside + d, 0.948, shade * warmth),
    ]),
  );
}

function deck(b: Envelope) {
  b.sweep(paving, [
    [inside, 0, 0.29],
    [86.52, 0, 0.68],
    [86.9, 0, 0.87],
    [87.87, 0, 0.92],
  ]);
  b.sweep(champagne, [
    [87.87, 0],
    [87.894, 0],
  ]);
  b.sweep(binding, [
    [87.894, 0],
    [87.99, 0],
  ]);
  b.sweep(carpet, [
    [87.99, 0],
    [90.68, 0],
  ]);
  b.sweep(binding, [
    [90.68, 0],
    [90.776, 0],
  ]);
  b.sweep(champagne, [
    [90.776, 0],
    [90.8, 0],
  ]);
  b.sweep(paving, [
    [90.8, 0],
    [91.86, 0],
    [92.4, 0, 0.82],
    [92.557, 0, 0.46],
  ]);

  b.sweep(rubber, [
    [92.557, 0, 0.6],
    [92.557, 0.036, 0.51],
    [92.521, 0.054, 0.74],
  ]);
  b.sweep(titanium, [
    [92.521, 0.054, 0.74],
    [92.5, 0.068],
    [92.5, 0.093],
    [92.516, 0.107, 0.8],
  ]);
  b.rolled(pearl, [
    [92.516, 0.107, 0.72],
    [92.557, 0.278],
    [92.581, 0.302],
    [92.697, 0.339],
  ]);
  b.sweep(graphite, [
    [92.697, 0.339],
    [92.763, 0.34, 0.54],
    [92.78, 0.368, 0.39],
  ]);
  b.sweep(champagne, [
    [92.78, 0.368, 0.8],
    [92.797, 0.391],
    [92.84, 0.397],
  ]);
  b.sweep(rubber, [
    [92.84, 0.397],
    [92.867, 0.424, 0.56],
    [outside, 0.424, 0.46],
  ]);
}

function partitions(b: Envelope) {
  const w = 0.006;
  for (let a = 0; a < interval; a += 3) {
    b.sweep(
      acoustic,
      [
        [inside, 4.49, 0.84, 0.25],
        [inside, 4.096, 1, 0.12],
        [inside, 3.641, 0.94, 0.065],
      ],
      a + w,
      a + 3 - w,
      3,
    );
    b.sweep(
      graphite,
      [
        [inside, 3.641, 0.53],
        [inside, 3.625, 0.39],
      ],
      a + w,
      a + 3 - w,
      3,
    );
    for (let j = 0; j < 3; j++) lining(b, a + j);
    b.sweep(
      champagne,
      [
        [inside, 0.948, 0.72],
        [86.421, 0.946],
        [86.424, 0.942],
        [86.424, 0.927],
        [86.418, 0.923],
        [inside, 0.922, 0.58],
      ],
      a + w,
      a + 3 - w,
      3,
    );
    b.sweep(
      wainscot,
      [
        [inside, 0.922, 0.64],
        [inside, 0.86, 0.92],
        [inside, 0.28, 0.87],
        [inside, 0.148, 0.53],
      ],
      a + w,
      a + 3 - w,
      3,
    );
    b.shell.run(
      graphite,
      [-w, -w * 0.61, w * 0.61, w].map((offset) => {
        const r = inside - (Math.abs(offset) < w ? 0.012 : 0);
        return [node(a + offset, r, 4.49, 0.56), node(a + offset, r, 0.148, 0.46)];
      }),
    );
  }
  b.sweep(champagne, [
    [inside, 0.148, 0.46],
    [86.416, 0.139],
    [86.416, 0.051, 0.82],
    [inside, 0.042, 0.42],
  ]);
  b.sweep(rubber, [
    [inside, 0.042, 0.51],
    [inside, 0, 0.32],
  ]);

  b.sweep(graphite, [
    [inside, 4.53, 0.68],
    [inside, 4.49, 0.54],
  ]);
  b.rolled(porcelain, [
    [86.986, 4.79, 0.8, 0.28],
    [86.938, 4.72, 0.94, 0.12],
    [86.82, 4.625, 1, 0.065],
    [86.64, 4.557, 1, 0.13],
    [inside, 4.53, 0.76, 0.18],
  ]);
  b.sweep(champagne, [
    [86.97, 4.869, 1, 0.8],
    [87.008, 4.832, 1, 0.41],
    [86.986, 4.79, 0.88, 0.24],
  ]);
  b.rolled(porcelain, [
    [89.12, 5.1],
    [88.32, 5.1, 1, 0.04],
    [87.54, 5.1, 1, 0.18],
    [87.184, 5.1, 1, 0.51],
    [86.964, 5.066, 1, 0.87],
    [86.781, 4.99, 1, 0.65],
    [86.698, 4.926, 0.88, 0.37],
    [86.698, 4.869, 0.56, 0.29],
    [86.97, 4.869, 1, 1.7],
  ]);
}

function pressureBands(b: Envelope) {
  b.sweep(white, [
    [84.4, 6.238, 0.42, -1],
    [85.5, 6.238, 0.67, -1],
    [87.85, 6.14, 1, -1],
    [89.12, 5.98, 0.9, -1],
  ]);
  b.sweep(white, [
    [91.92, 5.98, 0.91, -1],
    [93.36, 5.84, 1, -1],
    [93.95, 5.612, 1, -1],
    [94.077, 5.43, 0.9, -1],
  ]);
  b.sweep(enamel, [
    [94.077, 5.43, 0.9, -1],
    [94.077, 5.176, 1, -1],
  ]);
  b.sweep(titanium, [
    [94.077, 5.176, 0.96, -1],
    [93.941, 5.028, 0.92, -1],
    [93.185, 4.769, 0.59, -1],
  ]);
  b.sweep(graphite, [
    [93.185, 4.769, 0.52, -1],
    [93.03, 4.667, 0.76, -1],
    [outside, 4.667, 0.34, -1],
  ]);
  b.sweep(rubber, [
    [outside, 4.667, 0.66],
    [92.864, 4.667, 0.62],
    [92.843, 4.701, 0.73],
  ]);
  b.sweep(champagne, [
    [92.843, 4.701],
    [92.789, 4.714],
    [92.766, 4.746, 0.72],
  ]);
  b.sweep(graphite, [
    [92.766, 4.746, 0.69],
    [92.65, 4.758, 0.39],
    [92.586, 4.724, 0.72],
  ]);
  b.rolled(porcelain, [
    [92.586, 4.724, 0.88],
    [92.495, 4.747],
    [92.314, 4.94],
    [92.144, 5.044],
    [91.92, 5.1, 0.94],
  ]);
  b.sweep(graphite, [
    [outside, 0.424, 0.34, -1],
    [93.124, 0.424, 0.71, -1],
    [93.36, 0.307, 0.68, -1],
  ]);
  b.sweep(titanium, [
    [93.36, 0.307, 0.86, -1],
    [94.019, 0.125, 1, -1],
    [94.135, 0.008, 0.88, -1],
  ]);
  b.sweep(white, [
    [94.135, 0.008, 0.87, -1],
    [94.135, -0.195, 0.97, -1],
    [93.949, -0.388, 1, -1],
    [92.42, -0.711, 0.92, -1],
    [90.41, -0.828, 0.88, -1],
  ]);
  b.sweep(titanium, [
    [90.41, -0.828, 0.76, -1],
    [87.24, -0.828, 0.9, -1],
    [86.72, -1.038, 0.65, -1],
    [84.4, -1.038, 0.44, -1],
  ]);
}

function guard(b: Envelope) {
  b.rolled(wood, [
    [92.489, 1.021, 0.81],
    [92.465, 1.034, 0.95],
    [92.46, 1.049],
    [92.466, 1.065],
    [92.484, 1.074],
    [92.512, 1.074],
    [92.531, 1.065],
    [92.536, 1.047, 0.9],
    [92.529, 1.032, 0.78],
  ]);
  b.sweep(champagne, [
    [92.529, 1.032, 0.82],
    [92.514, 1.012],
    [92.488, 1.012, 0.7],
    [92.489, 1.021, 0.87],
  ]);
  for (let a = 0; a < interval; a += 1.5) {
    if (a % 3 === 0) {
      b.sweep(
        champagne,
        [
          [92.487, 1.013, 0.61],
          [92.463, 1.032, 0.94],
          [92.458, 1.049],
          [92.464, 1.067],
          [92.483, 1.076],
          [92.513, 1.076],
          [92.533, 1.066],
          [92.538, 1.047, 0.9],
          [92.531, 1.031, 0.78],
          [92.516, 1.01, 0.61],
          [92.487, 1.01, 0.61],
        ],
        a - 0.013,
        a + 0.013,
        1,
        true,
      );
      b.spar(a, champagne, graphite, [
        [0.858, 92.768, 92.83, 0.041, 0.53],
        [0.923, 92.583, 92.746, 0.042, 0.81],
        [0.974, 92.49, 92.572, 0.035],
        [1.015, 92.488, 92.512, 0.031, 0.9],
      ]);
    } else {
      b.spar(a, champagne, titanium, [
        [0.265, 92.58, 92.684, 0.038, 0.61],
        [0.432, 92.564, 92.617, 0.026, 0.95],
        [0.967, 92.49, 92.529, 0.021],
        [1.015, 92.488, 92.512, 0.035, 0.84],
      ]);
    }
  }
}

function curtain(b: Envelope) {
  for (let a = 0; a < interval; a += 3) {
    const primary = a === 0;
    if (primary) {
      b.spar(a, porcelain, graphite, [
        [-0.14, 92.621, 94.127, 0.405, 0.7],
        [0.342, 92.486, 93.52, 0.292, 0.93],
        [1.14, 92.606, 93.218, 0.143],
        [2.946, 92.633, 93.18, 0.121],
        [4.188, 92.556, 93.343, 0.17],
        [4.741, 92.425, 93.712, 0.315],
        [5.446, 92.316, 94.07, 0.493, 0.84],
      ]);
    } else {
      b.spar(a, champagne, graphite, [
        [0.252, 92.704, 93.305, 0.126, 0.51],
        [0.544, 92.746, 93.021, 0.066, 0.81],
        [2.324, 92.776, 92.994, 0.047],
        [4.318, 92.746, 93.021, 0.066, 0.88],
        [4.837, 92.578, 93.418, 0.149, 0.51],
      ]);
    }
    const middle = (4.667 + 0.424) * 0.5;
    for (const [bottom, top] of [
      [0.424, middle],
      [middle, 4.667],
    ] as const) {
      b.glass.pane(
        [0, 1, 2, 3].map((i) => {
          const u =
            (Math.min(i, 3 - i) * outside * Math.PI) / 180 -
            ((i <= 1 && primary) || (i >= 2 && a === interval - 3) ? 0.123 : 0.055);
          return [
            [node(a + i, outside, bottom).p, u, Math.min(bottom - 0.424, 4.667 - bottom)],
            [node(a + i, outside, top).p, u, Math.min(top - 0.424, 4.667 - top)],
          ];
        }),
      );
    }
  }
}

export function createPromenadeShell(ctx: ShipContext): Group {
  const bay = new Envelope();
  deck(bay);
  partitions(bay);
  pressureBands(bay);
  clerestory(bay);
  curtain(bay);
  guard(bay);
  return galleryLevels(ctx, bay, envelopePaint(ctx), galleryGlazing(ctx));
}
