import { pt, type Yard, type V, type Paint } from './ship-fabrication';
import type { Frame } from './ship-prow-lines';

const seal = 0x161b20;
const lens = 0x213446;
const web = 0x53606a;
const nickel = 0xa5a6a0;
const honey = 0xedc28e;
const cool = 0xa9c3d3;

type Sheet = Yard['alloy'];

function skin(side: number, a: Frame, b: Frame, j: number) {
  const p = a.contour[j]!,
    q = a.contour[j + 1]!,
    r = b.contour[j + 1]!,
    s = b.contour[j]!;
  const at = (u: number, v: number, h: number) => {
    const point = p.clone().lerp(s, u).lerp(q.clone().lerp(r, u), v);
    point.x += h * side;
    return point;
  };
  const face = (sheet: Sheet, c: Paint, d: V, e: V, f: V, g: V) => {
    if (side > 0) sheet.face(c, d, e, f, g);
    else sheet.face(c, e, d, g, f);
  };
  const plate = (
    sheet: Sheet,
    c: Paint,
    start: number,
    end: number,
    top: number,
    bottom: number,
    projection = 0,
  ) => {
    face(
      sheet,
      c,
      at(start, top, projection),
      at(end, top, projection),
      at(end, bottom, projection),
      at(start, bottom, projection),
    );
  };
  const rib = (y: Yard, x: number, w: number, h: number, top = 0, bottom = 1) => {
    const d = at(x, top, 0),
      e = at(x + w, top, 0),
      f = at(x + w, bottom, 0),
      g = at(x, bottom, 0);
    const topLeft = at(x + w * 0.21, top, h),
      topRight = at(x + w * 0.79, top, h),
      bottomRight = at(x + w * 0.79, bottom, h),
      bottomLeft = at(x + w * 0.21, bottom, h);
    face(y.alloy, web, d, topLeft, bottomLeft, g);
    face(y.alloy, web, topRight, e, f, bottomRight);
    face(y.alloy, nickel, topLeft, topRight, bottomRight, bottomLeft);
    face(y.alloy, web, d, e, topRight, topLeft);
    face(y.alloy, web, bottomLeft, bottomRight, f, g);
  };
  return { plate, rib };
}

export function gallery(y: Yard, side: number, a: Frame, b: Frame) {
  const { plate, rib } = skin(side, a, b, 8);
  const length = b.z - a.z;
  const active = a.z >= -13970 && a.z < -2120;
  plate(y.oxide, active ? seal : lens, 0, 1, 0, 1);
  if (!active) return;
  const windows = Math.max(2, Math.round(length / 49));
  const pitch = 1 / windows;
  for (let i = 0; i < windows; i++) {
    const u = (i + 0.05) * pitch,
      v = (i + 0.92) * pitch;
    const k = Math.sin(0.0721 * a.z + i * 2.33 + side);
    plate(y.alloy, k > 0.15 ? lens : 0x29343d, u, v, 0.12, 0.91, 1.6);
    if (k > 0 || i === 2) {
      const lamps = k > 0.6 ? 3 : 1;
      for (let q = 0; q < lamps; q++) {
        const left = u + ((q + 0.11) * (v - u)) / lamps;
        const right = u + ((q + 0.86) * (v - u)) / lamps;
        plate(y.lit, k > 0.36 ? honey : cool, left, right, 0.515, 0.598, 3.6);
      }
    }
  }
  rib(y, 0.006, Math.min(0.081, 12 / length), Math.min(11, a.cut * 0.075));
  plate(y.alloy, web, 0, 1, 0.84, 0.88, 3.4);
}

export function serviceBay(y: Yard, side: number, a: Frame, b: Frame) {
  const { plate, rib } = skin(side, a, b, 16);
  const length = b.z - a.z,
    lip = Math.min(a.cut, b.cut);
  const forward = a.z < -12350,
    coupling = a.z >= -10080 && a.z < -8650;
  const color = forward || a.z >= -2630 ? lens : seal;
  plate(y.oxide, color, 0, 1, 0, 1);
  if (a.z < -14640 || a.z >= -2120 || coupling || (a.z >= -7940 && a.z < -5980)) return;
  if (forward) {
    const count = Math.max(2, Math.round(length / 56));
    for (let i = 0; i < count; i++) {
      const u = (i + 0.12) / count,
        v = (i + 0.95) / count;
      plate(y.alloy, i % 3 === 0 ? 0x233b4b : 0x192631, u, v, 0.15, 0.87, 1.3);
      if ((((i + a.z / 10) % 5) + 5) % 5 < 2) {
        plate(y.lit, i % 3 ? honey : cool, u + 0.04 / count, v - 0.19 / count, 0.48, 0.61, 2.7);
      }
    }
    if (a.z >= -14150) rib(y, 0.01, 0.036, Math.min(8, lip * 0.11));
    return;
  }
  const depth = Math.min(lip * 0.46, 89);
  rib(y, 0.013, Math.min(46 / length, 0.22), depth);
  for (let k = 0; k < 2; k++) {
    const v = 0.137 + k * 0.395;
    plate(y.blanket, k ? 0x323b42 : 0x43505a, 0.23, 0.99, v, v + 0.32, 3.4);
    plate(y.oxide, seal, 0.266, 0.944, v + 0.041, v + 0.271, 6.8);
    plate(y.alloy, web, 0.252, 0.981, v + 0.282, v + 0.315, 9.4);
  }
  for (const edge of [0.073, 0.912]) {
    const p = a.contour[16]!,
      q = a.contour[17]!,
      r = b.contour[16]!,
      s = b.contour[17]!;
    const start = p
      .clone()
      .lerp(q, edge)
      .add(pt(side * depth * 0.25, 0, 0));
    const end = r
      .clone()
      .lerp(s, edge)
      .add(pt(side * depth * 0.25, 0, 0));
    y.alloy.bar(edge > 0.5 ? 0x947f67 : nickel, start, end, Math.min(8, depth * 0.18), 8);
  }
  if (length > 250) {
    rib(y, 0.435, 0.037, depth * 0.68, 0.011, 0.989);
    plate(y.lit, honey, 0.601, 0.811, 0.392, 0.41, 9.9);
    plate(y.lit, cool, 0.821, 0.86, 0.392, 0.41, 9.9);
  }
}
