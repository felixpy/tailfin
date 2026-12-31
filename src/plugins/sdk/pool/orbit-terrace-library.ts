import type { Point, Shell, Stock } from './shell-parts';
import { ash, brass, coal, deck, fumed, honey, jade, linen, walnut } from './orbit-terrace-profile';
import { taskLight } from './orbit-terrace-service';
import { lowShelfStrip, readingStrip, shelfStrip } from './orbit-terrace-light';

const cover: Stock = ['metal', 0x374445, 0.57, 0.024];
const bindings: readonly Stock[] = [
  ['metal', 0x30675a, 0.448, 0.024],
  ['metal', 0x31625a, 0.446, 0.024],
  ['metal', 0x8c4c38, 0.51, 0.025],
  ['metal', 0x664436, 0.495, 0.018],
  ['metal', 0xab865b, 0.636, 0.031],
  ['metal', 0x344855, 0.394, 0.027],
  ['metal', 0x384f62, 0.38, 0.029],
  cover,
];
const base = deck + 0.802;
const crown = deck + 2.563;
const shelf = base + 0.641;
const centre = shelfStrip[2];
const width = 3.083;

function volumes(b: Shell, level: number, z: number, count: number) {
  let end = z;
  for (let i = 0; i < count; i++) {
    const binding = (i + Math.floor(Math.abs(z) * 9)) % bindings.length;
    const shade = bindings[binding]!;
    const d = [0.059, 0.059, 0.045, 0.072, 0.052, 0.061, 0.061, 0.078][binding]!;
    const h = [0.321, 0.321, 0.269, 0.286, 0.302, 0.29, 0.29, 0.294][binding]!;
    const x = -12.675 + Math.cos(z * 12 + i * 3.48) * 0.009;
    const c = end + d * 0.5;
    b.block(
      linen,
      [x - 0.119, level + h * 0.5, c],
      [0.214, h - 0.011, d - 0.008],
      0,
      0.784 + 0.12 * Math.sin(i * 2.45),
    );
    for (const s of [-1, 1]) {
      b.block(
        shade,
        [x - 0.12, level + h * 0.5, c + s * (d - 0.004) * 0.5],
        [0.228, h, 0.004],
        0.001,
      );
    }
    b.block(shade, [x - 0.009, level + h * 0.5, c], [0.02, h, d + 0.001], 0.007);
    for (const y of [0.06, 0.089, 0.677, 0.913]) {
      b.block(
        brass,
        [x + 0.001, level + h * y, c],
        [0.002, y === 0.089 ? 0.004 : 0.002, d - 0.012],
      );
    }
    const strokes = binding === 1 || binding === 6 ? 2 : 1;
    for (let k = 0; k < strokes; k++) {
      b.block(
        brass,
        [x + 0.001, level + h * 0.299, c + 0.005 * (k - (strokes - 1) / 2)],
        [0.002, 0.014, 0.0024],
      );
    }
    end += d + 0.005;
  }
  for (const side of [z - 0.012, end + 0.007]) {
    b.block(coal, [-12.782, level + 0.096, side], [0.184, 0.192, 0.012]);
    b.rod(brass, [-12.692, level + 0.142, side], [-12.661, level + 0.142, side], 0.014, 10);
  }
}

function readerRack(b: Shell) {
  const z = centre;
  b.block(coal, [-12.793, deck + 0.053, z], [0.365, 0.106, width - 0.082]);
  b.block(fumed, [-12.765, deck + 0.427, z], [0.43, 0.66, width], 0.012);
  for (let i = 0; i < 4; i++) {
    const c = z + width * ((i + 0.5) / 4 - 0.5);
    b.block(walnut, [-12.541, deck + 0.43, c], [0.022, 0.637, width / 4 - 0.009], 0.006);
    b.block(brass, [-12.521, deck + 0.645, c], [0.025, 0.018, 0.248], 0.004);
  }
  b.block(honey, [-12.744, base - 0.027, z], [0.472, 0.054, width + 0.012], 0.008);
  b.block(ash, [-12.952, (crown + base) * 0.5, z], [0.056, crown - base, width - 0.039], 0.011);
  b.block(walnut, [-12.756, crown - 0.025, z], [0.448, 0.05, width], 0.008);
  b.block(fumed, [-12.76, shelf - 0.021, z], [0.412, 0.042, width - 0.058], 0.004);
  for (const s of [-1, 1]) {
    const end = z + s * (width * 0.5 - 0.017);
    b.block(
      walnut,
      [-12.753, (crown + base - 0.05) * 0.5, end],
      [0.455, crown - base - 0.05, 0.034],
      0.008,
    );
  }
  b.block(coal, [-12.763, base + 0.2995, z], [0.396, 0.599, 0.024]);
  volumes(b, base, z - 1.311, 8);
  volumes(b, base, z - 0.534, 5);
  volumes(b, shelf, z + 0.339, 6);
  for (let i = 0; i < 3; i++) {
    const h = base + 0.056 * i;
    const c = z + 0.696;
    b.block(linen, [-12.784, h + 0.028, c], [0.238, 0.051, 0.365]);
    for (const dh of [0.002, 0.054]) b.block(jade, [-12.781, h + dh, c], [0.25, 0.004, 0.37]);
    b.block(cover, [-12.659, h + 0.028, c], [0.009, 0.052, 0.367]);
  }
  for (const y of [base, shelf]) {
    const p = (s: number, h: number): Point => [-12.591, y + h, z + s * (width * 0.5 - 0.06)];
    for (const s of [-1, 1]) b.rod(brass, p(s, 0), p(s, 0.104), 0.009, 12);
    b.rod(brass, p(-1, 0.098), p(1, 0.098), 0.008, 12);
  }
  taskLight(b, shelfStrip[0], shelfStrip[1] + 0.021, z, shelfStrip[3]);
  taskLight(b, lowShelfStrip[0], lowShelfStrip[1] + 0.021, z, lowShelfStrip[3]);
}

export function readingWall(b: Shell) {
  const z = readingStrip[2],
    w = 2.79;
  readerRack(b);
  b.block(walnut, [-12.706, crown - 0.025, z], [0.55, 0.05, w], 0.009);
  for (const s of [-1, 1]) {
    const a = z + s * 1.127;
    b.block(coal, [-12.948, crown - 0.161, a], [0.075, 0.229, 0.049], 0.008);
    b.rod(brass, [-12.945, crown - 0.243, a], [-12.645, crown - 0.055, a], 0.011, 10);
    b.block(
      jade,
      [-12.944, (crown + base) * 0.5, a + s * 0.226],
      [0.087, crown - base - 0.09, 0.025],
    );
  }
  taskLight(b, readingStrip[0], readingStrip[1] + 0.021, z, readingStrip[3]);
  b.block(honey, [-12.805, base - 0.021, z], [0.361, 0.042, w], 0.006);
  b.block(brass, [-12.635, base + 0.008, z], [0.015, 0.018, w - 0.027], 0.003);
}
