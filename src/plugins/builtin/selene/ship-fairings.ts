import { Color } from 'three/webgpu';
import { type Yard, pt, ivory, iron } from './ship-fabrication';
import { frames, type Frame } from './ship-prow-lines';
import { bridge, coaming, dorsal } from './ship-prow-bridge';
import { tile } from './ship-prow-plates';
import { freightFairing } from './ship-freight-fairing';
import { gallery, serviceBay } from './ship-panels';

const pearl = 0xf4f0e7;
const titanium = 0xa8a9a5;
const graphite = 0x2d343b;
const carbon = 0x151c24;

function liner(y: Yard, side: number, a: Frame, b: Frame) {
  if (!a.liner.length) return;
  const start = a.liner;
  const end = b.liner.length
    ? b.liner
    : [
        pt(0, b.keel, b.z),
        pt(0, -720, b.z),
        pt(0, 876, b.z),
        pt(0, 955, b.z),
        pt(0, 1030, b.z),
        pt(0, b.crown, b.z),
      ];
  for (let j = 0; j < start.length - 1; j++) {
    const p = start[j]!,
      q = start[j + 1]!,
      r = end[j + 1]!,
      s = end[j]!;
    if (!p.x && !q.x && !r.x && !s.x) continue;
    const tint = [titanium, 0x777f82, iron, 0x6c7174, 0x89929a][j]!;
    const surface = j === 1 || j === 3 ? y.blanket : y.alloy;
    if (p.equals(q)) surface.face(tint, p, side > 0 ? s : r, side > 0 ? r : s, p);
    else if (side > 0) surface.face(tint, p, s, r, q);
    else surface.face(tint, s, p, q, r);
  }
}

function close(y: Yard, f: Frame, side: number, front: boolean) {
  const axis = pt(0, f.waist, f.z);
  for (let i = 1; i < f.contour.length; i++) {
    const a = f.contour[i - 1]!,
      b = f.contour[i]!;
    const c = front ? (i >= 15 && i <= 19 ? carbon : ivory) : iron;
    if (front === side > 0) y.alloy.face(c, axis, a, b, axis);
    else y.alloy.face(c, axis, b, a, axis);
  }
}

function strip(y: Yard, side: number, stations: Frame[], k: number, j: number, tint: Color) {
  const a = stations[k - 1]!,
    b = stations[k]!;
  const p = a.contour[j]!,
    q = a.contour[j + 1]!,
    r = b.contour[j + 1]!,
    s = b.contour[j]!;
  if (a.z === -14480 && j < 5) return bridge(y, side, a, b, j);
  if (a.z >= -8650 && b.z <= -3060 && j >= 21 && j < 24) {
    if (j === 21) freightFairing(y, side, a, b);
    return;
  }
  if (j === 8) return gallery(y, side, a, b);
  if (j === 16) return serviceBay(y, side, a, b);
  if (j < 6 || (j >= 11 && j < 14) || j >= 19) return tile(y, side, stations, k, j, tint);
  const finish = y.alloy;
  if (side > 0) finish.face(tint, p, s, r, q);
  else finish.face(tint, s, p, q, r);
}

export function shoulder(y: Yard, side: number) {
  const stations = frames(side);
  const palette = [
    pearl,
    pearl,
    pearl,
    pearl,
    pearl,
    ivory,
    titanium,
    graphite,
    carbon,
    graphite,
    titanium,
    pearl,
    pearl,
    pearl,
    titanium,
    graphite,
    carbon,
    graphite,
    titanium,
    pearl,
    pearl,
    pearl,
    0xd3d1c9,
    0xb9b8b1,
    0xa5a7a5,
  ];
  for (let k = 1; k < stations.length; k++) {
    const a = stations[k - 1]!,
      b = stations[k]!;
    liner(y, side, a, b);
    dorsal(y, side, a, b, k);
    for (let j = 0; j < palette.length; j++) {
      const shade = 0.982 + 0.036 * Math.sin(35.83 * k + 51.16 * j);
      strip(y, side, stations, k, j, new Color(palette[j]).multiplyScalar(shade));
    }
  }
  coaming(y, side);
  close(y, stations[0]!, side, true);
  close(y, stations.at(-1)!, side, false);
}
