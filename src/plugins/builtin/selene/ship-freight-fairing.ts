import { pt, type Yard, type V } from './ship-fabrication';
import type { Frame } from './ship-prow-lines';

function section(f: Frame, side: number) {
  const at = (r: number, h: number) => pt(side * r, h, f.z);
  const blend = Math.max(0, Math.min(1, (f.z + 8650) / 1490, (-3060 - f.z) / 1180));
  const radius = f.w * 0.744 + 273;
  const keel = f.keel;
  const stop = keel - 422;
  const contour = f.contour;
  const shell = (j: number) => {
    const index = 21 + j / 4;
    const k = Math.floor(index);
    return contour[k]!.clone().lerp(contour[k + 1]!, index - k);
  };
  const shape = [
    contour[21]!,
    at(radius + 32, keel + 165),
    at(radius + 57, keel - 86),
    at(radius + 53, keel - 238),
    at(radius + 35, keel - 257),
    at(radius + 19, keel - 286),
    at(radius + 23, keel - 311),
    at(radius, stop + 42),
    at(radius - 54, stop),
    at(radius - 119, stop + 24),
    at(radius - 212, keel - 153),
    at(1072, keel),
    contour[24]!,
  ];
  return shape.map((p, j) => shell(j).lerp(p, blend));
}

function join(s: Yard['alloy'], side: number, tint: number, a: V, b: V, c: V, d: V) {
  if (side > 0) s.face(tint, a, b, c, d);
  else s.face(tint, b, a, d, c);
}

export function freightFairing(y: Yard, side: number, a: Frame, b: Frame) {
  const p = section(a, side),
    q = section(b, side);
  const tints = [
    0xdadbd6, 0xe4e1d6, 0xd2d1c8, 0x969ea1, 0x2b353b, 0x747c82, 0xc5c6c1, 0xb2b1a9, 0x747776,
    0x51575b, 0x333d44, 0x424a4f,
  ];
  for (const [j, tint] of tints.entries()) {
    const skin = j === 4 || j > 8 ? y.oxide : j === 3 || j === 5 || j === 8 ? y.alloy : y.shield;
    join(skin, side, tint, p[j]!, q[j]!, q[j + 1]!, p[j + 1]!);
  }
  if (a.z < -7940 || b.z > -3950) return;
  const seam = (t: number, h: number) =>
    p[4]!
      .clone()
      .lerp(q[4]!, t)
      .add(pt(side * h, -13, 0));
  y.alloy.bar(0x9f8969, seam(0, -5), seam(1, -5), 5, 8);
  for (const z of [-6970, -5610, -4280]) {
    if (z < a.z || z >= b.z) continue;
    const t = (z - a.z) / (b.z - a.z);
    const web = (k: number, off: number, h: number) =>
      p[k]!.clone()
        .lerp(q[k]!, t + off / (b.z - a.z))
        .add(pt(side * h, 0, 0));
    for (const [left, right] of [
      [-61, -44],
      [44, 61],
    ] as const) {
      for (let j = 1; j < 8; j++) {
        const top = j <= 3 ? 3 : 10;
        const bottom = j < 3 ? 3 : 10;
        join(
          y.alloy,
          side,
          0x9da1a1,
          web(j, left, top),
          web(j, right, top),
          web(j + 1, right, bottom),
          web(j + 1, left, bottom),
        );
      }
    }
  }
}
