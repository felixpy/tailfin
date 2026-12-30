import type { Surfaces } from './corona-finishes';
import { radial, tone, type Skin } from './corona-geometry';
import type { Frame } from './corona-loft';

const steel = 0x76797a;
const brass = 0xba9d73;
const trim = 0x26333a;

function face(
  s: Skin,
  c: number,
  p: Frame,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  shade?: number[],
) {
  s.face(
    c,
    [
      p(x - w / 2, y + h / 2, z),
      p(x + w / 2, y + h / 2, z),
      p(x + w / 2, y - h / 2, z),
      p(x - w / 2, y - h / 2, z),
    ],
    shade,
  );
}

function cap(
  s: Skin,
  c: number,
  p: Frame,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  const l = x - w / 2,
    r = x + w / 2,
    b = y - h / 2,
    t = y + h / 2;
  const corners = [
    [l, t],
    [r, t],
    [r, b],
    [l, b],
  ] as const;
  const near = corners.map(([i, j]) => p(i, j, z));
  const far = corners.map(([i, j]) => p(i, j, z + d));
  s.face(c, near);
  for (const i of w > h ? [0, 2] : [1, 3]) {
    const j = (i + 1) % 4;
    s.face(c, [near[j]!, near[i]!, far[i]!, far[j]!]);
  }
}

function glazing(
  s: Surfaces,
  p: Frame,
  length: number,
  bottom: number,
  top: number,
  count: number,
) {
  const normal = p(0, 0, -1)
    .sub(p(0, 0, 0))
    .normalize();
  const tint = tone(0xb0bbb8);
  const pane = (u: number, y: number) =>
    s.windscreen.vertex(p(length * (u - 0.5), y, 0), normal, tint, u * count, y);
  s.windscreen.quad(pane(0, top), pane(1, top), pane(0, bottom), pane(1, bottom));
}

function transfer(s: Surfaces, p: Frame, length: number, bays: number, mid: boolean) {
  const n = bays * 3;
  glazing(s, p, length, 64.55, 71.71, n);
  cap(s.paint, 0xc9c9c4, p, 0, 64.778, -0.263, length, 0.52, 3.76);
  cap(s.alloy, steel, p, 0, 65.125, -0.098, length, 0.151, 0.288);
  cap(s.alloy, trim, p, 0, 71.271, -0.21, length, 0.646, 0.415);
  cap(s.alloy, brass, p, 0, 70.937, -0.229, length, 0.097, 0.348);
  face(s.lit, 0x365567, p, 0, 67.985, 3.574, length, 6.56, [0.229, 0.229, 0.981, 0.981]);
  cap(s.paint, 0x726052, p, 0, 70.85, 0.117, length, 0.282, 3.544);
  face(s.lit, 0xffd693, p, 0, 70.611, 1.514, length, 0.121);
  face(s.lit, 0xc6a477, p, 0, 70.262, 3.556, length, 0.862, [0.669, 0.669, 0.026, 0.026]);
  face(s.lit, 0xd3a96b, p, 0, 65.436, 3.541, length, 0.791, [0.558, 0.558, 0.025, 0.025]);
  cap(s.alloy, brass, p, 0, 66.215, 0.928, length, 0.094, 0.122);
  face(s.lit, 0xd3a067, p, 0, 66.148, 0.974, length, 0.051);
  for (let i = 0; i <= bays; i++) {
    const x = length * (i / bays - 0.5);
    cap(s.alloy, steel, p, x, 67.977, -0.118, 0.178, 6.008, 0.343);
    if (i === 0 || i === bays) continue;
    if (mid && i % 3 !== 0) continue;
    cap(s.alloy, trim, p, x, 67.985, 2.928, 1.489, 5.982, 0.912);
    face(s.lit, 0xd4ae7d, p, x, 67.997, 2.903, 1.171, 5.785, [0.238, 0.238, 0.382, 0.382]);
    cap(s.paint, 0xb4ae9f, p, x, 67.951, 2.092, 0.554, 6.054, 1.557);
    for (const sign of [-1, 1]) {
      const foot = (dx: number, y: number) => p(x + sign * dx, y, 2.083);
      const edge = [
        foot(0.248, 69.04),
        foot(0.42, 69.901),
        foot(0.951, 70.452),
        foot(1.876, 70.834),
        foot(0.248, 70.834),
      ];
      s.paint.face(0xcbbfa3, sign > 0 ? edge.toReversed() : edge);
      face(s.lit, 0xfac380, p, x + sign * 0.21, 68.296, 2.057, 0.071, 4.947);
    }
    cap(s.alloy, steel, p, x, 65.648, 0.923, 0.083, 1.212, 0.146);
  }
}

export function crossing(s: Surfaces, a: number) {
  const stations = [
    [1107, 22.5],
    [1230, 19.5],
    [1470, 19.5],
    [1603, 22.5],
  ] as const;
  for (const side of [-1, 1]) {
    for (let i = 1; i < stations.length; i++) {
      const [r, half] = stations[i - 1]!,
        [next, width] = stations[i]!;
      const span = next - r;
      const place = (x: number, y: number, z: number) => {
        const offset = span / 2 - side * x;
        return radial(a, r + offset, y, side * (half + ((width - half) * offset) / span - z));
      };
      transfer(s, place, span, Math.round(span / 8), true);
    }
    const r = side > 0 ? 1603 : 1107;
    transfer(s, (x, y, z) => radial(a, r - side * z, y, side * x), 45, 6, false);
  }
}

export function landing(s: Surfaces, a: number, r: number, side: number) {
  const p = (x: number, y: number, z: number) => radial(a, r + side * (24 - z), y, side * x);
  glazing(s, p, 46.77, 21.95, 60.95, 12);
  for (let j = 0; j < 6; j++) {
    const y = 21 + j * 7;
    const lobby = j === 3 || j === 0;
    const cove = j === 1 || j === 4 ? 0xc3c7bd : 0xffcb86;
    const floor = j === 0 ? 22 : y;
    const h = Math.min(60, y + 7) - floor;
    cap(s.paint, 0xb9b6ae, p, 0, floor, -0.146, 47.73, 0.579, 5.876);
    cap(s.alloy, brass, p, 0, floor + 0.358, -0.084, 47.52, 0.12, 0.336);
    cap(s.alloy, brass, p, 0, floor + 1.54, 0.9, 47, 0.111, 0.142);
    glazing(s, (x, yy, z) => p(x, yy, z + 1.026), 47, floor + 0.29, floor + 1.51, 12);
    face(s.lit, 0x263747, p, 0, floor + h / 2, 4.924, 47, h, [0.277, 0.277, 0.976, 0.976]);
    cap(s.paint, 0x938777, p, 0, floor + h - 0.691, 0.248, 47, 0.321, 4.951);
    face(s.lit, cove, p, 0, floor + h - 0.882, 1.906, 46.2, 0.104);
    if (h < 4.8) continue;
    for (const x of [-11.7, 0, 11.7]) {
      const t = floor + 0.285;
      const skin = lobby ? 0x856649 : 0x6e7475;
      const w = lobby ? 6.168 : 4.484;
      cap(s.paint, skin, p, x, t + 2.682, 4.688, w, 5.387, 0.319);
      face(s.lit, cove, p, x, t + 3.774, 4.635, w - 0.244, 3.185, [0.491, 0.491, 0.034, 0.034]);
      cap(s.alloy, brass, p, x, t + 1.867, 4.271, 3.564, 3.764, 0.457);
      face(s.lit, 0x201b18, p, x, t + 1.753, 4.262, 3.36, 3.482);
      face(s.lit, 0x89847a, p, x, t + 1.633, 4.247, 3.018, 3.26, [0.325, 0.325, 0.077, 0.077]);
      face(s.alloy, trim, p, x, t + 1.633, 4.191, 0.055, 3.262);
      face(s.lit, cove, p, x, t + 3.438, 4.224, 0.566, 0.115);
      for (const sign of [-1, 1]) {
        face(s.lit, cove, p, x + sign * 1.727, t + 1.821, 4.226, 0.091, 3.308);
      }
    }
  }
  for (const x of [-19.45, -15.57, -11.7, -7.8, -3.9, 0, 3.9, 7.8, 11.7, 15.57, 19.45]) {
    cap(s.alloy, steel, p, x, 40.766, -0.223, 0.184, 37.521, 0.501);
  }
  for (const sign of [-1, 1]) {
    for (const x of [7.79, 15.574]) {
      cap(s.alloy, trim, p, sign * x, 40.671, -0.557, 0.883, 38.289, 1.541);
      cap(s.alloy, steel, p, sign * x, 40.671, -0.68, 0.627, 38.115, 0.266);
      face(s.paint, 0xd4cab6, p, sign * x, 40.736, -0.695, 0.172, 37.897);
    }
    cap(s.alloy, brass, p, sign * 26.967, 41.141, -3.173, 1.38, 36.111, 4.59);
    face(s.lit, 0xd5a262, p, sign * 26.967, 41.184, -3.178, 0.207, 33.2);
  }
}
