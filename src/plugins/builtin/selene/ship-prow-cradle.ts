import { Color } from 'three/webgpu';
import { pt, type Yard, type V, ivory, steel } from './ship-fabrication';
import { floodStations, floodOffset, amberLevel } from './ship-bay-light';
import { frames } from './ship-prow-lines';

function floor(side: number) {
  const rows: V[][] = [];
  const rib = (z: number, bottom: number, rise: number, lip: V, foot: V) => {
    const at = (u: number, h: number) => pt(u * foot.x, h, z);
    const depth = foot.y - bottom;
    rows.push([
      at(0, rise),
      at(0.396, rise),
      at(0.75, rise + 0.25 * (lip.y - rise)),
      lip,
      foot,
      at(0.866, bottom + depth * 0.33),
      at(0.595, bottom + 0.063 * depth),
      at(0.21, bottom),
      at(0, bottom),
    ]);
  };
  for (const [z, w, h, b] of [
    [-14462, 92, -621, -667],
    [-14435, 292, -602, -696],
    [-14375, 507, -598, -744],
    [-14270, 728, -599, -795],
    [-14135, 824, -604, -843],
  ] as const) {
    rib(z, b, h, pt(side * w * 0.975, h + 8, z), pt(side * w, b + 29, z));
  }
  for (const f of frames(side)) {
    if (f.z < -13970 || f.z > -9760) continue;
    const bottom = Math.min(-891, f.keel - 88);
    const rise = Math.max(-930, Math.min(-645, f.keel + 119));
    rib(f.z, bottom, rise, f.liner[1]!, f.liner[0]!);
  }
  return rows;
}

function chin(y: Yard, side: number) {
  const rows = floor(side);
  const coats = [0x7e8386, 0x969ea2, 0x6c777e, 0x8e918f, 0xc7c6be, 0xe0ded3, 0xc4c3ba, 0x989997];
  for (let k = 1; k < rows.length; k++) {
    const p = rows[k - 1]!,
      q = rows[k]!;
    for (const [j, coat] of coats.entries()) {
      if (j === 3 && p[0]!.z >= -13970) continue;
      const s = j < 3 ? y.blanket : j === 3 ? y.alloy : y.shield;
      if (side > 0) s.face(coat, p[j]!, q[j]!, q[j + 1]!, p[j + 1]!);
      else s.face(coat, q[j]!, p[j]!, p[j + 1]!, q[j + 1]!);
    }
  }
  runway(y, side, rows);
  for (const row of [rows[0]!, rows.at(-1)!]) {
    for (let j = 0; j < 4; j++) {
      const a = row[j]!,
        b = row[j + 1]!,
        c = row[7 - j]!,
        d = row[8 - j]!;
      if (j === 3) {
        if (side > 0 === (row === rows[0])) y.alloy.face(steel, a, b, d, a);
        else y.alloy.face(steel, d, b, a, d);
      } else if (side > 0 === (row === rows[0])) y.alloy.face(steel, a, b, c, d);
      else y.alloy.face(steel, d, c, b, a);
    }
  }
}

function runway(y: Yard, side: number, rows: V[][]) {
  for (const [i, row] of rows.entries()) {
    const previous = rows[i - 1];
    if (!previous || previous[0]!.z < -13970) continue;
    const point = (f: V[], u: number, h: number) =>
      f[1]!
        .clone()
        .lerp(f[2]!, u)
        .add(pt(0, h, 0));
    const strip = (u: number, h: number, v: number, r: number, c: number) => {
      const a = point(previous, u, h),
        b = point(row, u, h),
        q = point(row, v, r),
        p = point(previous, v, r);
      if (side > 0) y.alloy.face(c, a, b, q, p);
      else y.alloy.face(c, b, a, p, q);
    };
    strip(0.09, -4, 0.112, 5, 0x869398);
    strip(0.112, 5, 0.91, 5, 0x303942);
    strip(0.91, 5, 0.932, -4, 0x869398);
    for (const u of [0.206, 0.816]) {
      strip(u - 0.072, 4, u - 0.032, 17, 0x5b6769);
      strip(u - 0.032, 17, u + 0.032, 17, 0xbec1bb);
      strip(u + 0.032, 17, u + 0.072, 4, 0x616967);
      y.oxide.block(0x4e5555, point(row, u, 16), 33, 18, 26);
    }
    if (row[0]!.z <= -11520) {
      const c = point(row, 0.53, 9);
      y.alloy.block(0x767e82, c, 97, 13, 55);
      y.oxide.block(0x242a2e, c.clone().setY(c.y + 9), 78, 7, 45);
      y.lit.block(new Color(0xf1af5e).multiplyScalar(1.8), c.clone().setY(c.y + 14), 46, 4.6, 12);
    }
  }
}

function rails({ alloy, oxide, enamel, lit }: Yard, side: number) {
  const at = (x: number, h: number, z: number) => pt(side * x, h, z);
  const lampGlass = new Color(0xf6ecd6).multiplyScalar(6.8);
  const lowerGlass = new Color(0xf5b76e).multiplyScalar(4.6);
  let previous: { z: number; soffit: number } | undefined;
  for (const { z, soffit } of frames(side)) {
    if (!floodStations.some((station) => station === z)) continue;
    const high = soffit - 209;
    for (const offset of [126, 161]) {
      const p = at(867, soffit - offset, z);
      if (previous) {
        const q = at(867, previous.soffit - offset, previous.z);
        alloy.bar(offset === 126 ? 0xc6c3b3 : 0xb88b59, q, p, 9, 10);
        for (const t of [0.25, 0.75]) {
          const ctr = q.clone().lerp(p, t);
          oxide.block(0x485259, ctr.clone().setX(side * 875), 27, 39, 29);
          alloy.block(steel, ctr.clone().setX(side * 856), 11, 31, 17);
        }
      }
      oxide.block(0x252e32, p, 54, 52, 54);
      alloy.block(0x70767a, p.clone().setX(side * 837), 11, 43, 44);
    }
    previous = { soffit, z };
    for (const sign of [-1, 1]) {
      const start = sign > 0 ? 9 : -205,
        end = sign > 0 ? high : -466;
      const v = (start + end) * 0.5,
        dy = Math.abs(start - end);
      oxide.block(0x1c252a, at(881, v, z), 22, dy + 24, 128);
      alloy.block(0x68747a, at(865, v, z), 22, dy + 16, 98);
      enamel.block(0x9da49e, at(849, v, z), 14, dy - 18, 69);
      oxide.block(0x2f363e, at(840, v, z), 12, dy - 42, 51);
      for (const edge of [-1, 1]) {
        alloy.block(0x9ca4a2, at(837, v, z + edge * 27), 14, dy - 39, 8);
        const pin = at(837, v + edge * (dy * 0.5 - 48), z);
        alloy.block(steel, pin, 22, 19, 51);
      }
      const lamp = sign > 0 ? 76 : 41;
      const level = sign > 0 ? soffit - floodOffset : amberLevel;
      oxide.block(0x464c51, at(828, level, z), 21, lamp + 31, 44);
      alloy.block(0xcaccc4, at(818, level, z), 9, lamp + 17, 33);
      const lens = sign > 0 ? lampGlass : lowerGlass;
      for (const cell of [-1, 1]) {
        lit.block(lens, at(812, level + cell * lamp * 0.25, z), 5, lamp * 0.45, 16);
        alloy.block(0xa4a099, at(812, level + cell * (lamp * 0.5 + 1.5), z), 16, 3.6, 32);
      }
      if (sign > 0) {
        const shoulder = at(854, high - 32, z);
        const upper = at(766, high + 104, z);
        alloy.bar(0x687378, shoulder, upper, 22, 8);
        const foot = at(705, soffit - 12, z);
        alloy.bar(ivory, upper, foot, 29, 12);
        alloy.bar(0x73797a, upper.clone().lerp(foot, 0.08), upper.clone().lerp(foot, 0.21), 32, 12);
        oxide.block(0x3d4549, upper, 65, 36, 71);
        const pivot = upper.clone().setZ(0);
        alloy.revolve(
          0x777d7b,
          [
            [z - 41, 0],
            [z - 41, 17],
            [z - 34, 22],
            [z + 34, 22],
            [z + 41, 17],
            [z + 41, 0],
          ],
          12,
          { origin: pivot },
        );
        oxide.revolve(
          0x32393d,
          [
            [z - 44, 0],
            [z - 44, 8],
            [z - 40, 12],
          ],
          8,
          { origin: pivot },
        );
        alloy.bar(
          0xb6ae9e,
          shoulder.clone().lerp(upper, 0.2),
          shoulder.clone().lerp(upper, 0.48),
          26,
          12,
        );
        oxide.block(0x282f33, at(705, soffit - 5, z), 127, 22, 99);
        alloy.block(0x8f958f, at(705, soffit - 21, z), 108, 16, 85);
        alloy.block(0x555d60, at(705, soffit - 32, z), 93, 15, 76);
      }
      for (const d of [-1, 1]) {
        const anchor = at(843, v + d * (dy * 0.5 - 16), z);
        alloy.block(0x373f47, anchor, 22, 28, 87);
        for (const k of [-1, 1]) alloy.block(steel, at(828, anchor.y, z + k * 28), 11, 14, 19);
      }
    }
    alloy.block(0x636969, at(861, -102, z + 96), 62, 261, 36);
  }
}

export function cradle(y: Yard, side: number) {
  chin(y, side);
  rails(y, side);
}
