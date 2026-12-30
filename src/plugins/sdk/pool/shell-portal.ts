import { entryScreen } from './vault-screen';
import {
  bronze,
  edge,
  heart,
  joint,
  reveal,
  satin,
  slab,
  teak,
  type Shell,
  type Stock,
} from './shell-parts';

const bronzePull: Stock = ['metal', 0xcfb695, 0.226, 0.81];
const light: Stock = ['light', 0xffd4a1, 0, 0, 3.35];
const backing: Stock = ['stone', 0x8d806c, 0.75, 0];

function doors(b: Shell) {
  b.block(joint, [0, 1.397, 10.042], [2.39, 2.794, 0.131], 0.012);
  b.block(reveal, [0, 0.008, 9.988], [2.24, 0.016, 0.174], 0.002);
  b.block(bronze, [0, 2.757, 9.974], [2.26, 0.035, 0.127], 0.004);
  for (const s of [-1, 1]) {
    b.block(heart, [s * 0.555, 1.378, 10.015], [1.102, 2.709, 0.116], 0.008);
    for (let i = 0; i < 7; i++) {
      const x = 0.022 + (i + 0.5) * 0.152;
      b.block(
        teak,
        [x * s, 1.407, 9.956],
        [0.15, 2.593, 0.039],
        0.0024,
        0.76 + 0.09 * Math.cos(i * 31.67 + 17),
      );
    }
    b.block(satin, [s * 0.018, 1.379, 9.943], [0.011, 2.669, 0.022], 0.002);
    b.block(bronze, [s * 0.552, 0.071, 9.944], [1.083, 0.087, 0.027], 0.004);
    b.block(bronze, [s * 1.121, 1.385, 9.984], [0.038, 2.769, 0.123], 0.003);
    b.block(reveal, [s * 0.141, 1.259, 9.93], [0.061, 1.076, 0.022], 0.006);
    for (const y of [0.849, 1.669]) {
      b.rod(bronze, [s * 0.141, y, 9.936], [s * 0.141, y, 9.908], 0.028);
      b.rod(bronzePull, [s * 0.141, y, 9.916], [s * 0.141, y, 9.846], 0.012);
    }
    b.rod(bronzePull, [s * 0.141, 0.788, 9.849], [s * 0.141, 1.73, 9.849], 0.016);
    for (const y of [0.806, 1.71])
      b.rod(reveal, [s * 0.141, y - 0.003, 9.849], [s * 0.141, y + 0.003, 9.849], 0.0167);
    b.block(edge, [s * 1.232, 1.422, 9.996], [0.162, 2.844, 0.181], 0.006);
    b.block(reveal, [s * 1.358, 1.444, 9.986], [0.083, 2.888, 0.107], 0.005);
    b.block(satin, [s * 1.339, 1.432, 9.923], [0.015, 2.864, 0.032], 0.003);
  }
  b.block(edge, [0, 2.953, 9.996], [2.628, 0.211, 0.181], 0.006);
  b.block(reveal, [0, 2.814, 9.988], [2.304, 0.061, 0.088], 0.004);
  b.block(light, [0, 2.793, 9.938], [2.21, 0.008, 0.028], 0.001);
}

function slidingFrame(b: Shell) {
  for (const s of [-1, 1]) {
    b.block(joint, [s * 1.709, 1.383, 9.82], [1.206, 2.766, 0.067], 0.009);
    b.block(heart, [s * 1.717, 1.413, 9.794], [1.138, 2.681, 0.071], 0.006);
    for (let i = 0; i < 6; i++) {
      b.block(
        teak,
        [s * (1.275 + i * 0.176), 1.407, 9.758],
        [0.168, 2.523, 0.018],
        0.005,
        0.71 + 0.073 * Math.cos(9.51 * i),
      );
    }
    b.block(reveal, [s * 2.295, 1.382, 9.86], [0.081, 2.764, 0.29], 0.006);
    b.block(reveal, [s * 1.146, 1.377, 9.796], [0.103, 2.754, 0.119], 0.006);
    b.block(bronze, [s * 1.136, 1.379, 9.74], [0.015, 2.758, 0.021], 0.002);
    b.block(bronze, [s * 2.286, 1.379, 9.732], [0.014, 2.758, 0.038], 0.002);
    b.block(reveal, [s * 1.189, 1.357, 10.139], [0.203, 2.714, 0.355], 0.006);
    b.block(satin, [s * 1.094, 1.359, 10.076], [0.023, 2.718, 0.035], 0.004);
    b.block(bronze, [s * 1.711, 0.066, 9.746], [1.156, 0.13, 0.04], 0.006);
    b.block(light, [s * 1.103, 1.43, 9.73], [0.012, 2.278, 0.014], 0.004);
  }
  b.block(reveal, [0, 2.789, 10.123], [2.521, 0.192, 0.34], 0.008);
  b.block(joint, [0, 2.846, 9.874], [4.681, 0.176, 0.346], 0.009);
  b.block(bronze, [0, 2.763, 9.776], [4.67, 0.032, 0.153], 0.006);
  b.block(light, [0, 2.744, 9.804], [2.116, 0.015, 0.061], 0.004);
  b.block(reveal, [0, 2.966, 9.756], [2.28, 0.353, 0.139], 0.018);
  b.block(satin, [0, 2.966, 9.696], [2.198, 0.328, 0.043], 0.009);
  b.block(heart, [0, 2.99, 9.893], [2.179, 0.245, 0.212], 0.009);
  b.block(reveal, [0, 0.003, 9.951], [2.237, 0.014, 0.418], 0.003);
  for (const z of [9.824, 9.908, 10.067])
    b.block(joint, [0, 0.009, z], [2.218, 0.008, 0.021], 0.002);
}

function sconces(b: Shell, s: number) {
  const x = s * 2.62;
  b.block(reveal, [x, 1.57, 9.941], [0.243, 1.783, 0.072], 0.011);
  b.block(bronze, [x, 1.57, 9.896], [0.196, 1.748, 0.049], 0.009);
  b.block(light, [x, 1.57, 9.875], [0.132, 1.56, 0.047], 0.018);
  for (const dx of [-0.064, 0.064])
    b.rod(bronzePull, [x + dx, 0.761, 9.851], [x + dx, 2.379, 9.851], 0.007);
  for (const y of [0.77, 2.37]) b.block(bronzePull, [x, y, 9.874], [0.159, 0.048, 0.085], 0.006);
}

function stoneWall(
  b: Shell,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  cols: number,
  rows: number,
) {
  const w = (x1 - x0) / cols,
    d = (y1 - y0) / rows;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const x = x0 + (i + 0.5) * w,
        y = y0 + (j + 0.5) * d;
      b.block(
        slab,
        [x, y, 10.031],
        [w - 0.004, d - 0.005, 0.101],
        0.003,
        0.97 + 0.067 * Math.cos(17 * y + 71 * x),
      );
    }
}

export function portal(b: Shell, h: number, connected = false, returnHall = false) {
  const curved = h < 10;
  const left = curved ? -4.78 : -7.2;
  const back = (a: number, c: number) =>
    b.block(backing, [(a + c) / 2, h / 2, 10.133], [c - a, h + 0.16, 0.2]);
  if (connected || returnHall) {
    back(left, -1.24);
    back(1.24, 7.2);
    const lintel = returnHall ? 2.72 : 2.63;
    b.block(backing, [0, (h + lintel) / 2, 10.133], [2.48, h - lintel, 0.2]);
  } else back(left, 7.2);
  const divisions = h > 10 ? [0.133, 4.49, 9.07, h] : [0.133, h];
  for (let row = 1; row < divisions.length; row++) {
    const start = divisions[row - 1]!,
      end = divisions[row]!;
    if (row === 1) stoneWall(b, -1.408, 1.408, 3.065, end, 2, 2);
    else stoneWall(b, -1.408, 1.408, start, end, 2, 5);
    for (const s of [-1, 1]) {
      stoneWall(b, s === 1 ? 1.408 : -4.78, s === 1 ? 4.78 : -1.408, start, end, 3, 5);
      b.block(satin, [4.786 * s, (start + end) * 0.5, 9.978], [0.024, end - start, 0.073], 0.004);
      if (s === -1 && curved) {
        entryScreen(b, h);
        continue;
      }
      b.block(joint, [s * 5.99, (start + end) * 0.5, 10.013], [2.418, end - start, 0.091]);
      for (let j = 0; j < 24; j++) {
        const x = (4.844 + j * 0.1) * s;
        const d = 0.043 + 0.008 * Math.cos(j * 1.277);
        b.block(
          j % 4 === 0 ? heart : teak,
          [x, (start + end) * 0.5, 9.969 - d / 2],
          [0.083, end - start - 0.017, d],
          0.007,
          0.86,
        );
      }
    }
    if (row > 1) {
      b.block(heart, [0, start, 9.925], [14.39, 0.17, 0.162], 0.009);
      b.block(bronze, [0, start - 0.056, 9.837], [14.39, 0.018, 0.024], 0.003);
      b.block(light, [0, start + 0.062, 9.904], [14.36, 0.01, 0.16]);
    }
  }
  for (const s of [-1, 1]) {
    b.block(reveal, [s * 4.3, 0.063, 9.986], [5.8, 0.126, 0.071], 0.003);
    b.block(bronze, [s * 4.3, 0.136, 9.955], [5.8, 0.016, 0.048], 0.003);
    sconces(b, s);
  }
  if (returnHall) slidingFrame(b);
  else if (!connected) doors(b);
}
