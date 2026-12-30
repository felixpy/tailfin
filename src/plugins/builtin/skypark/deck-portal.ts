import { ExtrudeGeometry, Path, Shape } from 'three/webgpu';
import type { DeckFrame } from './deck-frame';
import type { ShipId } from './spec';

const enamel = 0xd7dbd6;
const steel = 0x96a4aa;
const gasket = 0x1c2832;
const frame = 0x505f6a;
const saddle = {
  'sky-gate': { half: 4.54, top: 4.16, corner: 0.71, front: -0.22, depth: 0.6 },
  corona: { half: 4.31, top: 3.91, corner: 1.23, front: -0.31, depth: 1.38 },
  nadir: { half: 4.47, top: 4.72, corner: 0.49, front: -0.53, depth: 0.55 },
};

function flange(id: ShipId, inset: number, offset: number, depth: number) {
  const mount = saddle[id];
  const x = mount.half - inset,
    bottom = -2.99 + inset,
    top = mount.top - inset;
  const cut = mount.corner - inset * 0.54;
  const lip = new Shape();
  lip.moveTo(-x + cut, bottom);
  lip.lineTo(x - cut, bottom);
  lip.lineTo(x, bottom + cut);
  lip.lineTo(x, top - cut);
  if (id === 'corona') lip.quadraticCurveTo(x, top, x - cut, top);
  else lip.lineTo(x - cut, top);
  lip.lineTo(-x + cut, top);
  if (id === 'corona') lip.quadraticCurveTo(-x, top, -x, top - cut);
  else lip.lineTo(-x, top - cut);
  lip.lineTo(-x, bottom + cut);
  lip.closePath();
  return new ExtrudeGeometry(lip, {
    depth,
    bevelThickness: 0.026,
    bevelSize: 0.026,
    bevelSegments: 2,
    curveSegments: 8,
  }).translate(0, 0, mount.front - offset);
}

function intake(
  { graphite, steel: alloy, painted }: DeckFrame,
  x: number,
  z: number,
  accent: number,
) {
  painted.box(enamel, [x, 1.383, z], 0.872, 2.838, 0.493, 0.097);
  graphite.box(gasket, [x, 1.449, z - 0.246], 0.672, 2.254, 0.132, 0.053);
  for (let i = 0; i < 11; i++) {
    const y = 1.159 + i * 0.119;
    graphite.box(frame, [x, y, z - 0.312], 0.593, 0.066, 0.058);
    alloy.box(steel, [x, y + 0.036, z - 0.342], 0.596, 0.024, 0.041);
  }
  graphite.box(frame, [x, 0.667, z - 0.319], 0.576, 0.508, 0.045, 0.02);
  alloy.box(steel, [x, 0.698, z - 0.345], 0.184, 0.071, 0.016);
  painted.box(accent, [x, 2.691, z - 0.238], 0.648, 0.066, 0.028);
}

function emergencyCabinet({ graphite, painted, steel: alloy }: DeckFrame, x: number, z: number) {
  graphite.box(frame, [x, 1.377, z], 0.868, 2.82, 0.482, 0.082);
  graphite.box(gasket, [x, 1.587, z - 0.225], 0.781, 1.594, 0.156, 0.04);
  painted.box(0xb5442e, [x, 1.586, z - 0.316], 0.717, 1.527, 0.079, 0.03);
  for (const y of [1.038, 2.143]) {
    alloy.rod(steel, [x - 0.345, y - 0.104, z - 0.338], [x - 0.345, y + 0.104, z - 0.338], 0.025);
  }
  graphite.box(gasket, [x + 0.232, 1.51, z - 0.359], 0.105, 0.308, 0.027, 0.012);
  alloy.box(steel, [x + 0.232, 1.51, z - 0.381], 0.048, 0.242, 0.028, 0.013);
  painted.box(0xf0e5cf, [x, 2.009, z - 0.36], 0.354, 0.091, 0.012);
  for (const h of [0.283, 0.4, 0.517, 2.531, 2.648]) {
    graphite.box(gasket, [x, h, z - 0.239], 0.613, 0.054, 0.019);
  }
}

function shaftSill({ painted, graphite, steel: alloy }: DeckFrame, accent: number) {
  const fairing = new Shape();
  fairing.moveTo(0.33, -1.71);
  fairing.lineTo(0.33, -2.23);
  fairing.quadraticCurveTo(0.33, -2.87, -0.51, -3.43);
  fairing.lineTo(-1.45, -4.041);
  fairing.lineTo(-2.69, -4.041);
  fairing.lineTo(-2.69, -1.71);
  fairing.closePath();
  const shell = new ExtrudeGeometry(fairing, {
    depth: 3.31,
    bevelSize: 0.052,
    bevelThickness: 0.064,
    bevelSegments: 3,
    curveSegments: 8,
  }).rotateY(Math.PI / 2);
  for (const side of [-1, 1]) {
    const x = side * 5.979;
    graphite.box(gasket, [x, -1.646, 0.11], 2.67, 0.197, 0.84, 0.046);
    painted.add(accent, shell.clone().translate(x - 1.655, 0, 0));
    graphite.box(gasket, [x, -2.002, -0.386], 2.21, 0.251, 0.083, 0.017);
    for (const sign of [-1, 1]) {
      alloy.box(steel, [x + sign * 0.78, -2.002, -0.422], 0.47, 0.059, 0.022);
    }
  }
  shell.dispose();
  graphite.box(frame, [0, -3.392, 1.42], 8.76, 1.36, 2.33, 0.15);
  painted.box(accent, [0, -3.312, 0.262], 8.69, 0.384, 0.271, 0.099);
}

function cantilever({ painted, steel: alloy, graphite }: DeckFrame, accent: number) {
  const web = new Shape();
  web.moveTo(0.71, -0.442);
  web.lineTo(10.673, -0.442);
  web.lineTo(10.673, -0.666);
  web.lineTo(0.71, -2.654);
  web.closePath();
  const line = (x: number) => -2.796 + x * 0.1995;
  for (let i = 0; i < 4; i++) {
    const l = 1.36 + i * 2.037,
      r = l + 1.729;
    const corner = 0.087;
    const hole = new Path();
    hole.moveTo(l + corner, -0.668);
    hole.lineTo(r - corner, -0.668);
    hole.quadraticCurveTo(r, -0.668, r, -0.668 - corner);
    hole.lineTo(r, line(r) + 0.266);
    hole.quadraticCurveTo(r, line(r) + 0.167, r - corner, line(r) + 0.148);
    hole.lineTo(l + corner, line(l) + 0.186);
    hole.quadraticCurveTo(l, line(l) + 0.167, l, line(l) + 0.26);
    hole.lineTo(l, -0.668 - corner);
    hole.quadraticCurveTo(l, -0.668, l + corner, -0.668);
    web.holes.push(hole);
  }
  for (const s of [-1, 1]) {
    const x = s * 2.35;
    const girder = new ExtrudeGeometry(web, {
      depth: 0.15,
      bevelSize: 0.017,
      bevelThickness: 0.018,
      bevelSegments: 1,
      curveSegments: 4,
    });
    painted.add(enamel, girder.rotateY(Math.PI / 2).translate(x - 0.075, 0, 0));
    graphite.beam(frame, [x, -2.62, -0.875], [x, -0.631, -10.806], 0.279, 0.139, 0.021);
    painted.beam(
      accent,
      [x + s * 0.139, -2.586, -1.057],
      [x + s * 0.139, -0.66, -10.676],
      0.014,
      0.071,
    );
    for (let i = 0; i < 4; i++) {
      const z = 1.17 + i * 2.037;
      alloy.rod(steel, [x - 0.119, -0.724, -z], [x + 0.119, -0.724, -z], 0.063, 10);
      alloy.rod(
        steel,
        [x - 0.119, line(z) + 0.242, -z],
        [x + 0.119, line(z) + 0.242, -z],
        0.063,
        10,
      );
    }
    graphite.box(gasket, [x, -0.496, -10.76], 0.338, 0.342, 0.362, 0.042);
    alloy.rod(steel, [x - 0.186, -0.532, -10.76], [x + 0.186, -0.532, -10.76], 0.102, 12);
  }
  for (let i = 0; i < 5; i++) {
    const z = -1.184 - i * 2.037;
    graphite.box(frame, [0, -0.427, z], 4.69, 0.146, 0.156);
    for (const s of [-1, 1]) {
      alloy.box(steel, [s * 0.71, -0.492, z], 0.246, 0.211, 0.074);
    }
  }
  for (const x of [-0.714, 0.714]) {
    graphite.box(gasket, [x, -0.461, -5.327], 0.187, 0.136, 10.647);
    alloy.rod(steel, [x, -0.54, -0.42], [x, -0.54, -10.536], 0.049, 10);
  }
}

export function deckPortal(parts: DeckFrame, id: ShipId, accent: number) {
  const { graphite, painted, steel: alloy } = parts;
  const { half, top, front, depth } = saddle[id];
  if (id === 'nadir') shaftSill(parts, accent);
  graphite.add(gasket, flange(id, 0, 0, depth - front));
  painted.add(enamel, flange(id, 0.082, 0.116, 0.12));
  graphite.add(frame, flange(id, 0.277, 0.194, 0.086));
  const mounting = front - 0.39;
  intake(parts, -3.431, mounting, accent);
  emergencyCabinet(parts, 3.431, mounting);
  graphite.box(gasket, [0, -2.308, mounting], 5.752, 0.561, 0.461, 0.054);
  graphite.box(frame, [0, -2.287, mounting - 0.223], 5.332, 0.354, 0.096, 0.032);
  const fascia = top - 3.51;
  graphite.box(gasket, [0, 3.107 + fascia / 2, mounting], 5.68, fascia, 0.537, 0.076);
  cantilever(parts, accent);
  painted.box(enamel, [0, top - 0.459, mounting - 0.254], 5.57, 0.092, 0.132, 0.024);
  for (let j = 0; j < Math.floor((fascia - 0.158) / 0.093); j++) {
    alloy.box(steel, [0, 3.194 + j * 0.093, mounting - 0.271], 5.46, 0.043, 0.066);
  }
  for (const x of [-2.67, -0.782, 0.782, 2.67])
    graphite.box(frame, [x, 3.114 + fascia / 2, mounting - 0.298], 0.068, fascia - 0.11, 0.083);
  for (const s of [-1, 1]) {
    const root = 2.35 * s;
    graphite.box(frame, [root, -1.342, mounting], 0.71, 2.604, 0.646, 0.042);
    painted.beam(
      enamel,
      [root, -2.354, mounting - 0.196],
      [root, -0.486, -3.304],
      0.218,
      0.176,
      0.023,
    );
    alloy.rod(
      steel,
      [root - s * 0.214, -2.349, mounting - 0.282],
      [root + s * 0.214, -2.349, mounting - 0.282],
      0.176,
      16,
    );
    graphite.beam(
      frame,
      [s * 3.468, -0.316, mounting - 0.017],
      [root, -0.422, -4.213],
      0.215,
      0.203,
      0.016,
    );
    graphite.box(gasket, [s * 3.468, -0.268, mounting], 0.744, 0.572, 0.561, 0.054);
    for (let j = 0; j < 7; j++) {
      const x = (half - 0.179) * s;
      const y = -1.562 + 0.674 * j;
      alloy.rod(steel, [x, y, front - 0.132], [x, y, front - 0.184], 0.059, 12);
      graphite.rod(frame, [x, y, front - 0.18], [x, y, front - 0.197], 0.034, 6);
    }
  }
}
