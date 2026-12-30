import { iron, ivory, steel, type Yard } from './ship-fabrication';
import { type District, basalt, frost, zinc } from './ship-district-kit';
import { at, Room } from './ship-district-rooms';

const warm = 0xffd396;
const panel = 0x9ba4a5;
const graphite = 0x344457;

function cheek(y: District, panes: Yard, s: number) {
  const r = new Room(y, s * 53.92, 0, -4);
  const outer = s * 58.6;
  const box = (coat: number, x: number, h: number, z: number, w: number, t: number, d: number) =>
    y.alloy.block(coat, at(s * x, h, z), t, w, d);
  y.oxide.block(basalt, at(s * 46, 22, -3), 61, 6, 95);
  box(iron, 51.5, -6, -3, 21, 8, 97);
  y.blanket.block(ivory, at(s * 52, 46, -3), 13, 20, 96);
  box(zinc, 53, 39, -4, 17, 3, 96);
  for (const z of [-44.7, 37.6]) {
    y.blanket.block(frost, at(s * 52, 18, z), 41, 16, 9.1);
    box(iron, 58, 18, z, 5.5, 42, 4);
  }
  const lo = -1,
    hi = 38;
  r.side(0x475769, -s * 4.8, (lo + hi) * 0.5, 0, s * 74, hi - lo);
  for (const [i, floor] of [lo, 6.6, 14.2, 21.8, 29.4].entries()) {
    const h = floor + 3.8;
    const bright = i === 1 || i === 4;
    r.side(bright ? 0xc09163 : 0x637b8c, -s * 4.67, h, 0, s * 72, 7.36);
    r.level(graphite, 0, floor + 0.51, 0, 9.25, 73);
    r.level(bright ? 0xc0bfaf : panel, 0, floor + 7.09, 0, 9.25, -73);
    r.level(bright ? warm : 0xb6dbe5, s * 1.3, floor + 7.03, 0, 0.28, -71);
    const z = i % 2 ? -12 : 12;
    r.box(panel, 0, h, z, 9.25, 0.32, 48);
    r.box(0x6e543e, -s * 2, h - 2.65, -z * 2, 5, 2.1, 9);
    r.box(bright ? 0xe4ccab : 0x96b2bd, s * 0.81, h - 2.34, -z * 2, 1, 2.6, 9);
    for (const k of [-1, 1]) r.panel(0x3e4b50, 0, h, k * 12, k * 9.25, 7.28);
    box(i === 0 ? steel : zinc, 54, floor, -4, 12.4, 0.94, 74);
  }
  for (const z of [-34, -17, 0, 17, 34]) {
    box(iron, 58.8, 18, z - 4, 2.7, 40, 1.53);
    box(steel, 60.3, 18, z - 4, 0.7, 39, 0.57);
  }
  const a = s * 36.3;
  panes.alloy.face(
    0x1c4864,
    at(outer, lo, -4 - a),
    at(outer, hi, -4 - a),
    at(outer, hi, -4 + a),
    at(outer, lo, -4 + a),
  );
  box(iron, 44, 21.9, -47.7, 6.7, 58, 5.7);
  for (const [x, z, width, depth] of [
    [48, -51, 4, 5],
    [52.4, -50.5, 5, 4],
    [56, -49.6, 3, 3],
  ] as const)
    box(x === 52.4 ? zinc : steel, x, 18, z, width, 47, depth);
  y.blanket.block(frost, at(s * 47.4, 42, -46), 14.4, 11, 8);
  box(iron, 45.5, 10, -51.6, 5.6, 8, 4.8);
  box(steel, 45.5, 10, -54, 5, 2.4, 0.78);
}

const finish = 0.055;
const bronze = 0x816248;
const elm = 0x946748;

function stair(r: Room) {
  const rise = (7.84 - finish) / 42;
  const run = 6.17 / 21;
  const landing = 1.86;
  const width = 2.8;
  const centre = 4.8;
  for (let side = 0; side < 2; side++) {
    const x = side ? -0.93 : 7.1;
    const y = finish + side * rise * 21;
    for (let step = 1; step <= 21; step++) {
      const h = y + step * rise;
      const u = x - step * run;
      r.level(0xb18a66, u + run / 2, h, centre, run, width);
      r.panel(elm, u + run / 2, h - rise, centre - width / 2, run, 2 * rise);
      r.side(bronze, u + run, h - rise / 2, centre, width, rise);
    }
    for (const s of [-1, 1]) {
      const z = centre + (s * width) / 2;
      const rail = (h: number, t: number, tone: number, offset: number) => {
        const p = (j: number, k: number) => r.point(x - run * j, y + rise * j + h + k, z + offset);
        r.faces.face(tone, p(21, 0), p(21, t), p(0, t), p(0, 0));
      };
      rail(-0.38, 0.38, graphite, -0.025);
      rail(-0.11, 0.053, warm, -0.057);
      rail(1.1, 0.081, steel, -0.025);
      for (let j = 0; j <= 21; j += 3)
        r.box(bronze, x - j * run, y + rise * j + 0.55, z, 0.074, 1.17, 0.082);
      if (!side) r.box(steel, 0, y + rise * 21 + 1.14, z, landing, 0.081, 0.093);
    }
  }
  const mid = finish + 21 * rise;
  r.box(graphite, 0, mid - 0.18, centre, landing, 0.36, width);
  r.panel(warm, 0, mid - 0.079, centre - width / 2 - 0.054, landing, 0.053);
  for (const s of [-1, 1])
    r.box(bronze, 0, mid / 2 - 0.18, centre + s * 1.16, 0.26, mid - 0.36, 0.22);
}

function readingBay(r: Room, s: number) {
  const x = 25 * s;
  r.panel(elm, x, 7.6, 13.62, 35.7, 15.2);
  r.box(0x71645a, x, 7.6, 8.35, 35.8, 0.48, 10.84);
  r.panel(warm, x, 7.45, 2.89, 35.7, 0.113);
  r.box(bronze, x, 8.96, 3.07, 35.68, 0.096, 0.14);
  for (let i = -10; i <= 10; i++) r.box(graphite, x + i * 1.77, 8.39, 3.07, 0.069, 1.15, 0.078);
  for (const h of [finish, 7.84]) {
    r.box(graphite, 12 * s, h + 1.9, 13.3, 5.6, 3.8, 0.79);
    for (const side of [-1, 1])
      r.panel(0x6e7d81, 12 * s + 0.89 * side, h + 1.54, 12.85, 1.75, 3.08);
    r.panel(warm, 12 * s, h + 3.24, 12.78, 3.78, 0.123);
    r.box(bronze, 26 * s, h + 4.74, 12.35, 31, 0.33, 2.76);
    r.level(warm, 26 * s, h + 4.54, 11.43, 30, -0.44);
    for (const ix of [20, 28, 36]) {
      const dark = (ix === 20) === s > 0;
      r.box(bronze, ix * s, h + 2.29, 13.24, 7.68, 4.57, 0.84);
      r.panel(dark ? 0x23434b : 0x47413b, ix * s, h + 2.57, 12.79, 7.02, 3.07);
      r.panel(0xe3cca2, ix * s, h + 1, 12.73, 7.08, 0.27);
      if (dark) {
        r.panel(0x487672, ix * s, h + 2.56, 12.73, 4.74, 2.6);
        r.panel(0xb8bfab, (ix + 1.38) * s, h + 2.57, 12.67, 0.35, 2.81);
      } else {
        for (const k of [-1, 0, 1])
          r.box(steel, ix * s, h + 2.54 + k * 0.77, 12.47, 7.1, 0.103, 0.64);
      }
      r.box(0x424141, ix * s, h + 0.27, 8.36, 5.16, 0.54, 1.03);
      r.box(0x31545b, ix * s, h + 0.65, 8.86, 5.33, 1.18, 0.34);
      r.box(0xcbba98, ix * s, h + 0.62, 8.19, 5.22, 0.17, 0.98);
      r.box(steel, ix * s, h + 0.34, 6.92, 1.89, 0.68, 0.34);
      r.box(0xd0b79c, ix * s, h + 0.74, 6.92, 2.56, 0.12, 0.97);
    }
  }
}

function atrium(y: District, panes: Yard) {
  const r = new Room(y, 0, 14.5, -22.4);
  r.panel(0x456170, 0, 7.6, 13.8, 86, 15.2);
  r.level(graphite, 0, finish, 7.02, 86, 14);
  r.level(0xb3b8b0, 0, 15.2 - finish, 7.02, 86, -14);
  stair(r);
  for (const s of [-1, 1]) {
    r.side(graphite, 42.9 * s, 7.6, 7, -s * 14, 15.2);
    readingBay(r, s);
    r.box(0x6c5044, s * 7.52, 7.6, 10, 0.86, 15.2, 4.3);
    r.panel(warm, s * 7.52, 7.6, 7.79, 0.118, 15.2);
    for (const u of [2.24, 4.48, 6.72]) r.box(0x52646b, u * s, 7.58, 13.56, 0.14, 15.18, 0.38);
    for (const h of [7.31, 15.17 - finish]) r.level(warm, s * 25, h - 0.063, 8, 35, -0.46);
  }
  for (const z of [2.6, 11.8]) r.level(warm, 0, 15.14 - finish, z, 85, -0.41);
  y.alloy.block(iron, at(0, 14, -15.6), 1, 86.4, 16);
  y.enamel.block(ivory, at(0, 30.82, -16.7), 2.24, 88, 18.5);
  y.blanket.block(ivory, at(0, 41.31, -9.3), 18.9, 87, 15.1);
  panes.alloy.face(
    0x24516e,
    at(-43, 14.5, -22.4),
    at(-43, 29.7, -22.4),
    at(43, 29.7, -22.4),
    at(43, 14.5, -22.4),
  );
  for (let i = -3; i <= 3; i++) {
    const x = i * 12.15;
    y.alloy.block(zinc, at(x, 22, -22.4), 15.2, 0.48, 0.91);
  }
}

export function promenade(y: District, panes: Yard) {
  for (const s of [-1, 1]) cheek(y, panes, s);
  atrium(y, panes);
  salon(y, panes);
  y.blanket.block(ivory, at(0, 59, -3), 17, 133, 121);
  y.alloy.block(iron, at(0, -8.4, -46), 4.9, 110, 10);
  y.alloy.block(steel, at(0, -5.97, -48.7), 0.72, 89, 3.2);
  for (const h of [-5.1, -0.3]) {
    y.alloy.block(zinc, at(0, h, -12.63), 0.46, 86, 5.71);
    y.enamel.block(ivory, at(0, h, -15.47), 0.28, 87, 0.53);
  }
  for (const x of [-41, -27, -13.21, 7.2, 24, 41]) {
    y.alloy.block(steel, at(x, -2.7, -12), 4.64, 0.47, 4.3);
  }
}

function salon(y: District, panes: Yard) {
  const r = new Room(y, 0, -24.7, 20);
  r.panel(panel, 0, 6.8, 13.25, 84, 13.6);
  r.level(graphite, 0, finish, 6.7, 84, 13.4);
  r.level(panel, 0, 13.6 - finish, 6.7, 84, -13.4);
  r.level(warm, 0, 13.43, 8, 83, -0.46);
  for (const side of [-1, 1]) {
    r.side(0x735038, 42 * side, 6.8, 6.65, -side * 13.28, 13.6);
    r.panel(0x98674b, 6.83 * side, 6.8, 12.82, 3.4, 13.6);
    r.panel(warm, side * 6.83, 6.8, 12.78, 0.15, 13.35);
  }
  for (const [x, width, z, depth] of [
    [-24, 36, 6.77, 13.02],
    [32, 20, 8.23, 10.04],
  ] as const) {
    r.box(0xb79673, x, 6.8, z, width, 0.52, depth);
    r.panel(warm, x, 6.53, z - depth / 2 - 0.04, width, 0.13);
    r.box(graphite, x, 8.14, z - depth / 2 + 0.19, width, 0.1, 0.13);
    for (const s of [-1, 0, 1])
      r.box(steel, x + s * (width / 2 - 0.1), 7.6, z - depth / 2 + 0.19, 0.13, 1.1, 0.13);
  }
  r.box(0x78513c, -26.1, 10.32, 11.82, 31.61, 6.34, 2.8);
  for (const x of [-36.8, -26.1, -15.4]) {
    r.panel(0x463b36, x, 10.3, 10.37, 9.92, 5.22);
    for (const dy of [-1.56, 0, 1.56]) {
      r.panel(0xaa8863, x, 10.3 + dy, 10.34, 9.8, 0.34);
    }
    r.panel(0xffce88, x, 12.77, 10.32, 9.59, 0.084);
    r.box(0x73604e, x, 7.63, 5.04, 7.8, 1.11, 1.42);
  }
  r.box(0x795238, -23.54, 0.59, 8.77, 25.2, 1.09, 1.34);
  r.box(ivory, -23.54, 1.21, 8.72, 25.56, 0.15, 1.64);
  r.panel(warm, -23.54, 1.093, 8.06, 24.84, 0.058);
  r.level(warm, -23.54, 6.45, 9.12, 31, -0.34);
  r.panel(0x3e2e29, -24, 2.37, 13.19, 34, 4.62);
  for (const x of [-35.9, -27.91, -19.92, -11.93]) {
    r.box(bronze, x, 4.23, 12.23, 7.94, 0.27, 1.96);
    r.level(warm, x, 4.05, 11.75, 7.72, -0.36);
    for (const h of [1.13, 2.17, 3.21]) r.box(0x9c7650, x, h, 12.65, 7.82, 0.146, 1.18);
    for (const dx of [-2.7, 0, 2.7]) {
      r.box(0x55483e, x + dx, 0.38, 6.42, 0.34, 0.71, 0.34);
      r.box(0x386163, x + dx, 0.81, 6.42, 0.66, 0.16, 0.66);
    }
  }
  r.panel(0x554539, 14.97, 6.8, 13.15, 13.93, 13.6);
  for (let i = 0; i < 7; i++) r.box(0xa3764c, 9.2 + i * 1.88, 6.8, 12.68, 0.29, 13.6, 0.91);
  r.box(0x563622, 14.8, 9.2, 6.24, 13.02, 0.41, 6.2);
  r.level(warm, 14.8, 8.94, 6.24, 12.5, -0.84);
  r.panel(0xffce84, 14.8, 9.13, 3.07, 12.67, 0.18);
  for (const x of [9.04, 20.56]) r.box(graphite, x, 11.41, 6.24, 0.11, 4.38, 0.18);
  r.panel(0x445d66, 32, 10.76, 13.12, 18.94, 5.42);
  for (const x of [30.21, 35.36]) r.box(0x8da2a1, x, 9.72, 10.6, 1.12, 5.32, 3.81);
  for (const x of [10.1, 17.5, 24.9, 32.3]) {
    r.box(0x8d684c, x, 0.43, 5.41, 3.84, 0.86, 1.72);
    r.box(ivory, x, 0.91, 5.41, 4.26, 0.11, 2.2);
    r.box(0x815642, x, 0.69, 6.86, 4.14, 1.38, 0.68);
  }
  for (const h of [-25.3, -10.5]) y.blanket.block(ivory, at(0, h, 26), 1.2, 87, 17);
  for (const x of [-42, -28, -14, 0, 14, 28, 42]) {
    y.alloy.block(zinc, at(x, -18, 20), 14.1, 0.56, 1.3);
  }
  panes.alloy.face(
    0x265574,
    at(-42, -24.7, 20),
    at(-42, -11.1, 20),
    at(42, -11.1, 20),
    at(42, -24.7, 20),
  );
}
