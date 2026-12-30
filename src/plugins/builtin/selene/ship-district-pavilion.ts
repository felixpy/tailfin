import { type Yard, type Paint, iron, ivory, steel } from './ship-fabrication';
import { type District, frost, basalt, coal } from './ship-district-kit';
import { at, quarters, swimmingHall } from './ship-district-rooms';

function hall(y: District, panes: Yard) {
  const left = -13.21,
    right = 7.2,
    bottom = -5.5,
    top = 14.5;
  const slab = (a: number, b: number, lo: number, hi: number, z: number, color: Paint = ivory) =>
    y.enamel.face(color, at(a, lo, z), at(a, hi, z), at(b, hi, z), at(b, lo, z));
  slab(left, right, 11.94, top, -10);
  slab(left, -12.64, 0.24, 11.94, -10);
  slab(6.69, right, 0.24, 11.94, -10);
  slab(left, right, bottom, 0.24, -10, iron);
  for (const x of [left, right]) {
    const a = x === left ? 10 : -10;
    y.alloy.face(steel, at(x, bottom, a), at(x, top, a), at(x, top, -a), at(x, bottom, -a));
  }
  y.blanket.face(
    frost,
    at(left, top, -10),
    at(left, top, 10),
    at(right, top, 10),
    at(right, top, -10),
  );
  const stations = [
    [-12.64, -12.64],
    [-5.195, -7.655],
    [-4.965, -7.425],
    [3.925, 5.405],
    [4.155, 5.635],
    [6.69, 6.69],
  ] as const;
  for (let i = 1; i < stations.length; i++) {
    const [a, b] = stations[i - 1]!,
      [c, d] = stations[i]!;
    if (i % 2 === 0) {
      y.alloy.face(frost, at(a, 0.24, -10), at(b, 11.94, -10), at(d, 11.94, -10), at(c, 0.24, -10));
      continue;
    }
    const corners = (z: number) =>
      [at(a, 0.24, z), at(b, 11.94, z), at(d, 11.94, z), at(c, 0.24, z)] as const;
    const out = corners(-10),
      pane = corners(-9.82);
    panes.alloy.face(0x22516d, ...pane);
    for (let k = 0; k < 4; k++) {
      const j = (k + 1) % 4;
      y.oxide.face(coal, out[k]!, out[j]!, pane[j]!, pane[k]!);
    }
  }
  const floor = (shell: Yard['alloy'], coat: Paint, a: number, b: number, f: number, g: number) =>
    shell.face(coat, at(a, bottom, f), at(b, bottom, f), at(b, bottom, g), at(a, bottom, g));
  floor(y.alloy, iron, left, -3.8, -10, 10);
  floor(y.alloy, iron, 3.8, right, -10, 10);
  floor(y.alloy, steel, -3.8, 3.8, -10, -9);
  floor(y.alloy, steel, -3.8, 3.8, 6, 10);
  floor(panes.alloy, 0x357c8b, -3.8, 3.8, -9, 6);
}

function berth(y: District, panes: Yard, x: number, h: number, z: number, id: number) {
  const arc = (w: number, r: number, c: number, d: number) =>
    [
      [c - w, -r],
      [w - c, -r],
      [w, c - r],
      [w, r - c],
      [w - c, r],
      [c - w, r],
      [-w, r - c],
      [-w, c - r],
    ].map(([u, v]) => at(x + u!, h + v!, z + d));
  const plate = arc(3.6, 1.9, 0, 0.56),
    foot = arc(3.49, 1.81, 0.65, 0.56),
    lip = arc(3.38, 1.72, 0.59, 0),
    seat = arc(3.02, 1.42, 0.445, 0.21);
  for (let k = 0; k < 8; k++) {
    const j = (k + 1) % 8;
    y.enamel.face(ivory, plate[j]!, plate[k]!, foot[k]!, foot[j]!);
    y.oxide.face(basalt, foot[j]!, foot[k]!, lip[k]!, lip[j]!);
    y.alloy.face(k === 4 ? steel : iron, lip[j]!, lip[k]!, seat[k]!, seat[j]!);
  }
  const { p, uv } = panes.alloy;
  const first = p.length / 3;
  for (let k = 1; k < 7; k += 2) {
    panes.alloy.face(0x294459, seat[0]!, seat[k + 2]!, seat[k + 1]!, seat[k]!);
  }
  for (let i = first; i < p.length / 3; i++) {
    uv[i * 2] = (p[i * 3 + 1]! - x) / 6.04 + 0.5;
    uv[i * 2 + 1] = (at(x, h, 0).x - p[i * 3]!) / 2.84 + 0.5;
  }
  quarters(y, x, h, z + 0.21, id);
}

export function pavilion(y: District, panes: Yard) {
  y.oxide.block(basalt, at(0, 22.5, 25), 58, 97.5, 30);
  y.blanket.block(ivory, at(-3, 28, 3), 27, 82, 23);
  hall(y, panes);
  swimmingHall(y);
  for (const s of [-1, 1]) {
    const a = s < 0 ? -41 : 7.2,
      b = s < 0 ? -13.21 : 41;
    const x = (a + b) / 2;
    const count = s < 0 ? 3 : 4;
    const gap = (b - a - count * 7.2) * 0.5;
    y.oxide.block(basalt, at(x, 4.5, 3.4), 20, b - a, 16.8);
    y.alloy.block(iron, at(x, -1.7, -8.34), 7.6, b - a, 6.68);
    y.enamel.block(frost, at(x, 12.1, -8.34), 4.8, b - a, 6.68);
    for (const side of [-1, 1]) {
      y.enamel.block(frost, at(x + (side * (b - a - gap)) / 2, 5.9, -8.34), 7.6, gap, 6.68);
    }
    y.alloy.block(steel, at(x, 1, -11.94), 1, b - a, 0.77);
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < count; i++)
        berth(
          y,
          panes,
          x + 7.2 * (i - (count - 1) / 2),
          4 + row * 3.8,
          -12.24,
          i + row * count + (s > 0 ? 6 : 0),
        );
    }
    y.oxide.block(coal, at(x, 10.62, -11.8), 1.5, b - a - 1, 1.8);
    y.enamel.block(ivory, at(x, 11.3, -12.3), 0.88, b - a, 2.6);
  }
  panes.alloy.block(0x47738a, at(0, -8, 0), 1.2, 86, 84);
  panes.alloy.block(0x39566c, at(0, 24, -46), 62, 84, 1.2);
}
