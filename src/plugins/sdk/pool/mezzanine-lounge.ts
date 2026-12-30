import { CircleGeometry } from 'three/webgpu';
import { chairs, chairX, tables, tableX } from './mezzanine-upholstery';
import { chartLamp, teaLamps } from './club-lanterns';
import { clubFloor as deck } from './gallery-plan';
import { library } from './mezzanine-lounge-library';
import { journal, parchment, rosewood, turn } from './mezzanine-lounge-objects';
import { bronze, heart, joint, satin, type Point, type Shell, type Stock } from './shell-parts';

const hide: Stock = ['metal', 0x864426, 0.47, 0];
const cord: Stock = ['metal', 0x542c21, 0.59, 0];
const green: Stock = ['metal', 0x29473f, 0.47, 0];
const lacquer: Stock = ['wood', 0x69402b, 0.204, 0];
const walnut: Stock = ['wood', 0x472819, 0.242, 0];

function chair(b: Shell, z: number, yaw: number) {
  const x = chairX;

  for (let j = 0; j < 4; j++) {
    const a = yaw + Math.PI * (0.25 + 0.5 * j);
    const p = (r: number, y: number): Point => [x + r * Math.cos(a), deck + y, z + r * Math.sin(a)];
    const foot = p(0.272, 0.048);
    b.rod(bronze, p(0.272, 0), foot, 0.021, 6);
    b.rod(rosewood, foot, p(0.249, 0.211), 0.024, 6);
  }
  turn(
    b,
    x,
    0,
    z,
    [
      [0.209, 0.202, joint],
      [0.321, 0.202, rosewood],
      [0.344, 0.214, bronze],
      [0.36, 0.281, hide],
      [0.357, 0.304, hide],
      [0.302, 0.309, cord],
    ],
    28,
  );
  b.append(
    rosewood,
    new CircleGeometry(0.21, 28).rotateX(Math.PI / 2).translate(x, deck + 0.202, z),
    0.42,
    0.42,
  );
  b.append(
    cord,
    new CircleGeometry(0.303, 28).rotateX(-Math.PI / 2).translate(x, deck + 0.309, z),
    0.606,
    0.606,
  );
}

function table(b: Shell, z: number, setting: 'tea' | 'folio' | 'reading') {
  const x = tableX;
  const r = setting === 'tea' ? 0.216 : 0.292;
  turn(
    b,
    x,
    0,
    z,
    [
      [0.164, 0, joint],
      [0.166, 0.012, bronze],
      [0.052, 0.05, rosewood],
      [0.032, 0.079, bronze],
      [0.023, 0.454, bronze],
      [0.124, 0.517, rosewood],
      [r - 0.021, 0.52, rosewood],
      [r - 0.004, 0.531, walnut],
      [r - 0.002, 0.533, walnut],
      [r - 0.001, 0.535, bronze],
      [r, 0.536, bronze],
      [r, 0.539, bronze],
      [r - 0.001, 0.54, bronze],
      [r - 0.001, 0.547, walnut],
      [r - 0.0013, 0.55, walnut],
      [r - 0.003, 0.553, walnut],
      [r - 0.006, 0.555, walnut],
      [r - 0.009, 0.556, walnut],
      [r - 0.013, 0.556, walnut],
      [r - 0.0138, 0.5558, joint],
      [r - 0.0144, 0.55615, satin],
      [r - 0.0162, 0.55615, satin],
      [r - 0.0168, 0.5558, satin],
      [r - 0.0175, 0.556, joint],
    ],
    60,
  );
  b.append(
    lacquer,
    new CircleGeometry(r - 0.0175, 60).rotateX(-Math.PI / 2).translate(x, deck + 0.556, z),
    2 * (r - 0.0175),
    2 * (r - 0.0175),
  );
  if (setting === 'folio') {
    const top = deck + 0.556;
    b.block(green, [x + 0.035, top + 0.002, z - 0.015], [0.274, 0.004, 0.211]);
    b.block(parchment, [x + 0.035, top + 0.021, z - 0.01], [0.264, 0.034, 0.199]);
    b.block(green, [x + 0.035, top + 0.04, z - 0.015], [0.274, 0.004, 0.211]);
    b.block(green, [x + 0.035, top + 0.021, z - 0.116], [0.274, 0.037, 0.009]);
    for (const u of [-0.063, 0.139]) {
      b.block(bronze, [x + u, top + 0.0423, z - 0.015], [0.002, 0.0007, 0.165]);
    }
    return;
  }
  if (setting === 'reading') journal(b, x + 0.01, 0.556, z - 0.087, 0.18);
}

function readingLamp(b: Shell, z: number) {
  const { x, y } = teaLamps;
  const arm = y + 0.151;
  b.rod(joint, [7.038, arm, z], [7.052, arm, z], 0.068, 20);
  b.rod(bronze, [7.018, arm, z], [7.042, arm, z], 0.061, 20);
  b.rod(satin, [7.006, arm, z], [7.023, arm, z], 0.043, 20);
  b.rod(bronze, [x, arm, z], [7.014, arm, z], 0.011, 12);
  for (const side of [-1, 1])
    b.rod(satin, [x, arm, z + side * 0.012], [x, arm, z + side * 0.025], 0.018, 12);
  b.rod(bronze, [x, y + 0.098, z], [x, arm + 0.014, z], 0.018, 16);
  const enamel: Stock = ['metal', 0x16463f, 0.224, 0.12];
  turn(
    b,
    x,
    y - deck,
    z,
    [
      [0.088, 0.01, bronze],
      [0.099, 0.001, bronze],
      [0.103, 0.004, satin],
      [0.103, 0.011, bronze],
      [0.098, 0.017, bronze],
      [0.087, 0.024, enamel],
      [0.045, 0.092, enamel],
      [0.033, 0.103, enamel],
      [0.031, 0.11, bronze],
      [0.016, 0.113, bronze],
    ],
    24,
  );
  b.rod(['light', 0xffe6bb, 0, 0, 3.65], [x, y - 0.001, z], [x, y + 0.018, z], 0.092, 24);
}

function medallion(b: Shell, z: number) {
  const h = deck + 1.498;
  const { x, y, half } = chartLamp;
  const glass: Stock = ['light', 0xffdfac, 0, 0, 4.62];
  b.block(bronze, [7.004, y, z], [0.066, 0.073, 0.326], 0.009);
  for (const side of [-1, 1]) {
    const u = z + side * 0.124;
    b.rod(bronze, [x, y + 0.015, u], [7.008, y + 0.015, u], 0.009, 10);
    b.rod(satin, [x, y, z + side * half], [x, y, z + side * (half + 0.018)], 0.034, 16);
  }
  b.rod(glass, [x, y, z - half], [x, y, z + half], 0.022, 12);
  b.block(bronze, [x - 0.016, y + 0.017, z], [0.056, 0.044, 2 * half], 0.008);
  for (const [stock, r, from, to] of [
    [rosewood, 0.394, 7.003, 7.05],
    [bronze, 0.356, 6.981, 7.004],
    [parchment, 0.332, 6.977, 6.982],
    [satin, 0.269, 6.973, 6.978],
    [green, 0.262, 6.971, 6.974],
  ] as const)
    b.rod(stock, [from, h, z], [to, h, z], r, 32);
  const p = (plane: number, r: number, a: number): Point => [
    plane,
    h + Math.cos(a) * r,
    z + Math.sin(a) * r,
  ];
  for (let i = 0; i < 48; i++) {
    const a = (i * Math.PI) / 24;
    const thick = i % 6 === 0 ? 0.024 : 0.008;
    const r = i % 6 === 0 ? 0.277 : 0.299;
    b.face(rosewood, [
      p(6.975, r, a - thick),
      p(6.975, r, a + thick),
      p(6.975, 0.32, a + thick),
      p(6.975, 0.32, a - thick),
    ]);
  }
  for (let j = 0; j < 8; j++) {
    const a = (j * Math.PI) / 4;
    const r = j % 2 === 0 ? 0.257 : 0.169;
    const center = p(6.942, 0.029, a),
      tip = p(6.968, r, a);
    for (const side of [-1, 1]) {
      const inner = p(6.946, 0.029, a + (side * Math.PI) / 8);
      const outer = p(6.967, 0.095, a + (side * Math.PI) / 8);
      b.face(
        side > 0 ? satin : bronze,
        side > 0 ? [center, inner, outer, tip] : [center, tip, outer, inner],
        side > 0 ? 1 : 0.57,
      );
    }
  }
  b.rod(bronze, [6.934, h, z], [6.972, h, z], 0.032, 20);
}

function panels(b: Shell, start: number, end: number, count: number) {
  const width = end - start;
  const z = (start + end) / 2;
  const w = width / count;
  b.block(rosewood, [7.03, deck + 0.493, z], [0.04, 0.986, width]);
  b.block(heart, [7.02, deck + 0.994, z], [0.06, 0.034, width]);
  b.block(bronze, [6.991, deck + 0.995, z], [0.009, 0.007, width]);
  for (let j = 0; j < count; j++) {
    const center = z + w * (j + 0.5 - count / 2);
    for (const s of [-1, 1]) {
      b.block(rosewood, [7.035, deck + 1.498, center + s * (w / 2 - 0.056)], [0.03, 0.855, 0.019]);
      b.block(heart, [7.019, deck + 1.498, center + s * (w / 2 - 0.052)], [0.009, 0.855, 0.008]);
      b.block(rosewood, [7.035, deck + 1.498 + s * 0.437, center], [0.03, 0.019, w - 0.093]);
    }
  }
}

export function mezzanineLounge(b: Shell) {
  const aft = -9.4275,
    fore = 9.6875;
  const axis = (aft + fore) * 0.5;
  const span = fore - aft;
  const veneer: Stock = ['wood', 0x8e5335, 0.414, 0];
  b.block(veneer, [7.079, deck + 1.085, axis], [0.058, 2.17, span]);
  b.block(rosewood, [7.018, deck + 2.009, axis], [0.064, 0.049, span]);
  b.block(bronze, [6.982, deck + 2.019, axis], [0.008, 0.007, span]);
  b.block(heart, [6.994, deck + 0.041, axis], [0.04, 0.082, span]);
  b.block(bronze, [6.97, deck + 0.041, axis], [0.008, 0.045, span]);
  panels(b, aft, -6.451, 3);
  library(b);
  panels(b, -3.599, 0.121, 3);
  medallion(b, chartLamp.z);
  panels(b, 3.405, fore, 5);
  for (const [z, yaw] of chairs) chair(b, z, yaw);
  for (const [z, setting] of tables) {
    table(b, z, setting);
    readingLamp(b, z);
  }
}
