import {
  bronze,
  cove,
  gasket,
  joint,
  reveal,
  satin,
  type Point,
  type Shell,
  type Stock,
} from './shell-parts';
import { upperOpal } from './orbit-lamp-image';

const pearl: Stock = ['metal', 0xe2e1d9, 0.391, 0.106];
const wall: Stock = ['metal', 0x616d73, 0.426, 0.283];
const graphite: Stock = ['metal', 0x303c42, 0.366, 0.408];
const obsidian: Stock = ['metal', 0x182127, 0.31, 0.543];
const titanium: Stock = ['metal', 0xa4b1b8, 0.251, 0.713];
const amber: Stock = ['light', 0xffdaa5, 0, 0, 1.551];
const flax: Stock = ['wood', 0x794930, 0.472, 0];
const xMin = -13.21,
  xMax = 7.2;
const skin = (z: number) => 14.37881 + Math.min(0, z + 0.52) * 0.246;

export function orbitalRoof(b: Shell) {
  b.block(joint, [-3.006, 14.564, 0], [20.5, 0.135, 20.13]);
  const rails = [-10.53, -5.14, 3.658];
  const seam = [xMin, -10.912, -10.148, -5.522, -4.758, -1.754, 1.28, 3.276, 4.04, 5.82, xMax];
  const run = [-10, -5.511, -0.52, 3.925, 8.047, 10];
  for (let i = 1; i < run.length; i++) {
    const fore = run[i - 1]! + 0.003,
      aft = run[i]! - 0.003;
    const skinBand = (left: number, right: number, drop: number, finish: Stock, tint = 1) => {
      const at = (x: number, z: number): Point => [x, skin(z) - drop, z];
      b.face(
        finish,
        [at(left, fore), at(right, fore), at(right, aft), at(left, aft)],
        tint,
        left,
        fore,
      );
    };
    const flank = (x: number, top: number, low: number, dir: number, finish: Stock) => {
      const point = (v: number, z: number): Point => [x, skin(z) - v, z];
      const a = point(low, fore),
        g = point(top, fore),
        c = point(top, aft),
        d = point(low, aft);
      b.face(finish, dir > 0 ? [a, g, c, d] : [d, c, g, a], 0.86, x, fore);
    };
    skinBand(xMin, xMax, -0.07, graphite);
    for (let j = 1; j < seam.length; j++) {
      const x = seam[j - 1]! + 0.006,
        u = seam[j]! - 0.006;
      if (u - x < 0.8) continue;
      skinBand(x, u, 0, j <= 3 ? wall : pearl, 0.978 + 0.031 * Math.cos(i * 1387 + j * 735));
      for (const side of [-1, 1]) flank(side > 0 ? u : x, -0.076, 0, side, titanium);
    }
    for (const rail of rails) {
      skinBand(rail - 0.382, rail + 0.382, -0.014, obsidian);
      skinBand(rail - 0.216, rail + 0.216, 0.133, rail > 0 ? pearl : graphite);
      for (const s of [-1, 1]) {
        flank(rail + s * 0.216, -0.016, 0.133, s, reveal);
        const x = rail + s * 0.3;
        skinBand(x - 0.016, x + 0.016, -0.002, i % 3 !== 0 ? amber : satin);
        skinBand(x - 0.069, x + 0.069, 0.106, graphite);
        flank(x + s * 0.069, -0.029, 0.106, s, titanium);
        flank(x - s * 0.069, -0.031, 0.106, -s, joint);
      }
      for (const z of [fore, aft]) {
        b.block(graphite, [rail, skin(z) - 0.058, z], [0.755, 0.153, 0.036], 0.007);
      }
    }
    for (const side of [-1, 1])
      flank(side < 0 ? xMin : xMax, skin(fore) - 14.817, 0.04, -side, wall);
  }
  for (const z of [-5.511, -0.52, 8.047]) {
    b.block(joint, [-3.01, skin(z) + 0.023, z], [20.47, 0.133, 0.101]);
    b.block(titanium, [-3.01, skin(z) - 0.04, z], [20.4, 0.029, 0.05], 0.005);
  }
  for (const side of [-1, 1]) {
    const x = side > 0 ? 2.665 : -3.93;
    for (const z of [2.416, 6.244]) {
      b.block(wall, [x, 14.342, z], [0.572, 0.09, 2.122], 0.031);
      b.block(gasket, [x, 14.294, z], [0.496, 0.03, 2.046], 0.011);
      for (let i = -3; i <= 3; i++)
        b.block(titanium, [x + 0.065 * i, 14.272, z], [0.019, 0.03, 1.986], 0.005, 0.72);
    }
  }
}

function serviceSpine(b: Shell) {
  b.block(obsidian, [0, 6.524, 9.875], [3.074, 13.048, 0.29], 0.033);
  b.block(graphite, [0, 6.467, 9.727], [1.898, 12.93, 0.037], 0.014);
  for (let i = 0; i < 9; i++) {
    const y = 0.714 + 1.432 * i;
    b.block(wall, [0, y, 9.687], [1.858, 1.412, 0.062], 0.013, 0.749 + 0.022 * Math.sin(i * 22));
    for (const s of [-1, 1]) {
      b.block(titanium, [s * 1.19, y, 9.681], [0.251, 0.476, 0.149], 0.011);
      for (const h of [-0.149, 0.149])
        b.rod(reveal, [s * 1.304, y + h, 9.646], [s * 1.307, y + h, 9.589], 0.023, 6);
    }
  }
  for (const s of [-1, 1]) {
    b.block(graphite, [s * 1.512, 6.594, 9.71], [0.253, 13.15, 0.405], 0.028);
    b.block(titanium, [s * 1.462, 6.541, 9.497], [0.067, 13.033, 0.065], 0.008);
    b.block(joint, [s * 1.611, 6.579, 9.498], [0.057, 13.065, 0.03], 0.006);
    b.block(amber, [s * 1.611, 6.579, 9.47], [0.018, 12.884, 0.025], 0.004, 0.787);
    const a = s * 1.45;
    for (const y of [0.12, 3.511, 6.819, 9.612, 12.478]) {
      b.block(wall, [a, y, 9.525], [0.278, 0.204, 0.155], 0.016);
      b.block(titanium, [a, y, 9.45], [0.281, 0.075, 0.049], 0.008);
    }
  }
  b.block(graphite, [0, 13.287, 8.938], [3.396, 0.767, 1.957], 0.062);
  b.block(obsidian, [0, 12.925, 8.908], [2.951, 0.098, 1.886], 0.028);
  b.block(wall, [0, 13.299, 7.947], [3.217, 0.575, 0.112], 0.026);
  b.block(joint, [0, 13.319, 7.876], [1.913, 0.421, 0.039], 0.011);
  for (let i = -2; i <= 2; i++)
    b.block(titanium, [0, 13.31 + 0.076 * i, 7.845], [1.876, 0.012, 0.056], 0.002, 0.489);
}

function boardLight(b: Shell) {
  const opal: Stock = ['light', 0xffdfb4, 0, 0, 3.087];
  const white: Stock = ['light', 0xe9f6ff, 0, 0, 4.35];
  b.block(reveal, [0, 12.876, 8.195], [2.562, 0.051, 0.437], 0.024);
  b.face(white, [
    [-1.201, 12.847, 8.056],
    [1.201, 12.847, 8.056],
    [1.201, 12.847, 8.331],
    [-1.201, 12.847, 8.331],
  ]);
  for (const s of [-1, 1]) {
    const x = s * upperOpal[0];
    b.block(graphite, [x, 9.058, 9.884], [0.504, 3.184, 0.165], 0.062);
    b.block(bronze, [x, 9.058, 9.784], [0.336, 2.938, 0.119], 0.041);
    b.block(joint, [x, 9.058, 9.72], [0.281, 2.808, 0.059], 0.026);
    b.block(opal, [x, upperOpal[1], upperOpal[2]], [0.18, 2.627, 0.141]);
    for (const side of [-1, 1]) {
      b.rod(bronze, [x + side * 0.129, 7.66, 9.628], [x + side * 0.129, 10.456, 9.628], 0.019, 12);
      b.block(bronze, [x, 9.058 + 1.356 * side, 9.653], [0.328, 0.132, 0.195], 0.018);
      b.block(titanium, [x, 9.058 + 1.172 * side, 9.655], [0.316, 0.043, 0.174], 0.008);
      for (let i = 0; i < 8; i++) {
        const offset = (i + 0.5) * 0.147 + 0.274;
        b.block(
          flax,
          [x + side * offset, 9.05, 9.896],
          [0.123, 3.564, 0.112],
          0.008,
          0.97 + 0.08 * Math.sin(i * 2),
        );
      }
    }
  }
}

export function orbitalReturn(b: Shell) {
  b.block(joint, [-3.006, 7.244, 10.107], [20.504, 14.55, 0.21]);
  for (const [from, to, n, stock] of [
    [-13.315, -7.221, 4, graphite],
    [-7.221, -4.907, 2, flax],
    [-4.907, -1.51, 2, wall],
    [-1.51, 1.51, 2, obsidian],
    [1.51, 4.873, 2, wall],
    [4.873, 7.25, 2, graphite],
  ] as const) {
    const width = (to - from) / n;
    for (let i = 0; i < n; i++) {
      const x = from + (i + 0.5) * width;
      const stops = [0, 3.19, 6.996, 10.42, 14.501];
      for (let j = 1; j < stops.length; j++) {
        const height = stops[j]! - stops[j - 1]!;
        const y = stops[j]! - height * 0.5;
        b.block(
          stock,
          [x, y, 9.987],
          [width - 0.011, height - 0.014, 0.098],
          0.004,
          0.942 + 0.071 * Math.sin(x * 15 + y),
        );
      }
      if (stock === flax) {
        for (let k = 0; k < 12; k++) {
          b.block(
            flax,
            [x + ((k - 5.5) * width) / 12, 7.207, 9.894],
            [width / 12 - 0.027, 14.37, 0.114],
            0.007,
            0.87 + 0.114 * Math.cos(k * 8),
          );
        }
      }
    }
  }
  serviceSpine(b);
  boardLight(b);
  for (const s of [-1, 1]) {
    const x = s * 2.62;
    b.block(reveal, [x, 1.57, 9.898], [0.238, 1.87, 0.125], 0.026);
    b.block(bronze, [x, 1.57, 9.842], [0.149, 1.742, 0.082], 0.012);
    b.block(cove, [x, 1.57, 9.818], [0.081, 1.573, 0.055], 0.012);
    for (const y of [3.61, 7.04, 10.89]) {
      b.block(graphite, [s * 3.237, y, 9.927], [3.163, 0.078, 0.107], 0.014);
      b.block(titanium, [s * 3.236, y + 0.031, 9.87], [3.11, 0.013, 0.047], 0.002);
    }
    b.block(joint, [s * 4.877, 7.19, 9.718], [0.314, 14.38, 0.45], 0.015);
    b.block(wall, [s * 4.845, 7.19, 9.493], [0.207, 14.38, 0.135], 0.016);
    b.block(bronze, [s * 4.789, 7.19, 9.418], [0.027, 14.36, 0.031], 0.005);
  }
}
