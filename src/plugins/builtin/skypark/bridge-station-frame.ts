import * as THREE from 'three/webgpu';
import { desk } from './bridge-footings';
import { handled } from './bridge-handling';
import { box, disc, frame, rail, type Finishes } from './cockpit-hardware';
import type { ShipId } from './spec';

type Group = THREE.Group;

function shoe(leg: Group, m: Finishes) {
  box(leg, m.rubber, [0, -1640, 0], [desk.width, 20, desk.length], 9);
  box(leg, m.fascia, [0, -1617, 0], [392, 33, 802], 12);
  box(leg, m.satin, [0, -1601, 0], [385, 9, 788], 4);
  box(leg, m.carbon, [0, -1583, 0], [342, 34, 701], 10);
  const deck = frame(leg, [0, -1597, 0], -Math.PI / 2);
  for (const x of [-146, 146]) {
    for (const z of [-370, 370]) {
      disc(deck, m.rubber, [x, z, 2], 15, 4, 14);
      disc(deck, m.satin, [x, z, 9], 10, 11, 6);
    }
  }
}

function rack(leg: Group, m: Finishes) {
  box(leg, m.fascia, [0, -1274, -49], [355, 611, 604], 29);
  box(leg, m.liner, [0, -1262, 248], [335, 560, 119], 20);
  for (const y of [-1132, -1391]) {
    box(leg, m.rubber, [0, y, 305], [314, 248, 23], 9);
    box(leg, m.fascia, [0, y, 323], [292, 217, 34], 9);
    box(leg, m.carbon, [0, y + 37, 344], [249, 98, 18], 9);
    for (const x of [-98, 98]) box(leg, m.satin, [x, y + 42, 360], [19, 27, 49], 6);
    box(leg, m.edge, [0, y + 42, 382], [222, 24, 21], 9);
    for (let j = 0; j < 3; j++) box(leg, m.liner, [0, y - 37 - j * 20, 342], [215, 10, 9]);
  }
  for (const sign of [-1, 1]) {
    const side = frame(leg, [sign * 173, -1274, -34], 0, (sign * Math.PI) / 2);
    box(side, m.liner, [0, 0, 5], [521, 485, 16], 7);
    box(side, m.carbon, [0, 0, 15], [495, 458, 17], 8);
    box(side, m.rubber, [0, -55, 23], [404, 253, 9], 4);
    for (let i = 0; i < 8; i++)
      box(side, m.fascia, [0, -160 + i * 32, 29], [404, 13, 10]).rotation.x = -0.29;
    box(side, m.edge, [0, 133, 23], [372, 21, 7], 3);
    box(side, m.accent, [0, 171, 23], [372, 39, 8], 3);
    for (const s of [-1, 1]) box(side, m.satin, [s * 226, 0, 23], [11, 373, 8], 3);
  }
}

function returnArm(leg: Group, m: Finishes) {
  const section = frame(leg, [0, -1275, 0], 0, Math.PI / 2);
  function profile(
    finish: THREE.Material,
    outer: number,
    inner: number,
    end: number,
    depth: number,
    bevel: number,
  ) {
    const shape = new THREE.Shape();
    shape.moveTo(-end, -outer);
    shape.lineTo(12, -outer);
    shape.bezierCurveTo(1.44 * outer, -outer, 1.44 * outer, outer, 12, outer);
    shape.lineTo(-end, outer);
    shape.lineTo(-end, inner);
    shape.lineTo(12, inner);
    shape.bezierCurveTo(1.44 * inner, inner, 1.44 * inner, -inner, 12, -inner);
    shape.lineTo(-end, -inner);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      curveSegments: 22,
      bevelEnabled: true,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 3,
    });
    geo.translate(0, 0, -depth * 0.5);
    section.add(new THREE.Mesh(geo, finish));
  }
  profile(m.edge, 296, 188, 320, 278, 10);
  profile(m.carbon, 270, 205, 293, 300, 4);
  profile(m.satin, 255, 222, 267, 314, 3);
  profile(m.accent, 239, 231, 246, 324, 1.5);
  for (const h of [-245, 245]) {
    box(leg, m.satin, [0, -1275 + h, 309], [261, 97, 36], 13);
    box(leg, m.fascia, [0, -1275 + h, 327], [217, 62, 16], 7);
    for (const x of [-83, 83]) disc(leg, m.liner, [x, -1275 + h, 336], 10, 5, 8);
  }
}

function suspension(leg: Group, m: Finishes) {
  const side = frame(leg, [0, -1276, 0], 0, Math.PI / 2);
  for (const s of [-1, 1]) {
    box(side, m.fascia, [0, 267 * s, 0], [704, 81, 304], 12);
    box(side, m.accent, [0, 264 * s, 154], [596, 19, 11], 4);
    box(side, m.accent, [0, 264 * s, -154], [596, 19, 11], 4);
    rail(side, m.edge, [260, -230, 107 * s], [-260, 230, 107 * s], 96, 67, 14);
    rail(side, m.carbon, [228, -202, 141 * s], [-228, 202, 141 * s], 53, 16, 6);
    rail(side, m.accent, [186, -165, 151 * s], [-186, 165, 151 * s], 19, 6, 3);
    for (const t of [-1, 1]) {
      const bearing = frame(side, [t * 260, s * 223, 0]);
      disc(bearing, m.liner, [0, 0, 0], 63, 322, 24);
      for (const sign of [-1, 1]) {
        disc(bearing, m.satin, [0, 0, 165 * sign], 48, 14, 24);
        disc(bearing, m.carbon, [0, 0, 174 * sign], 29, 14, 12);
        disc(bearing, m.edge, [0, 0, 182 * sign], 17, 9, 6);
      }
    }
  }
  rail(side, m.satin, [-260, -223, 0], [260, 223, 0], 59, 59, 25);
  rail(side, m.carbon, [-244, -210, 0], [30, 24, 0], 104, 105, 35);
  rail(side, m.fascia, [13, 11, 0], [62, 53, 0], 109, 113, 28);
  rail(side, m.accent, [53, 46, 0], [74, 64, 0], 106, 108, 12);
}

function footwell(p: Group, m: Finishes) {
  box(p, m.liner, [0, -1269, -574], [1452, 607, 132], 18);
  box(p, m.rubber, [0, -1269, -509], [1276, 525, 31], 14);
  box(p, m.carbon, [0, -1302, -495], [1206, 380, 27], 12);
  for (let i = 0; i < 6; i++)
    box(p, m.liner, [0, -1180 - 26 * i, -474], [1045, 15, 28], 4).rotation.x = 0.34;
  for (const s of [-1, 1]) {
    rail(p, m.carbon, [s * 579, -1477, -488], [s * 579, -1440, -329], 61, 48, 9);
    box(p, m.fascia, [s * 577, -1272, -478], [58, 386, 26], 7);
  }
  const step = frame(p, [0, -1437, -325], 0, Math.PI / 2);
  disc(step, m.satin, [0, 0, 0], 24, 1212, 18);
  handled(disc(step, m.grip, [0, 0, 0], 30, 1036, 18), [-10, 26, 17], [36, 28, 268]);
}

export function structure(p: Group, m: Finishes, id: ShipId) {
  for (const s of [-1, 1]) {
    const leg = frame(p, [s * desk.legX, 0, desk.legZ]);
    shoe(leg, m);
    if (id === 'sky-gate') rack(leg, m);
    else if (id === 'corona') returnArm(leg, m);
    else suspension(leg, m);
  }
  footwell(p, m);
  box(p, m.rubber, [0, -977, -82], [2114, 58, 994], 22);
  box(p, m.carbon, [0, -947, -82], [2124, 77, 1027], 22);
  box(p, m.edge, [0, -900, -80], [2194, 54, 1060], 24);
  box(p, m.liner, [0, -873, -80], [2176, 35, 1048], 15);
  box(p, m.carbon, [0, -909, 442], [2122, 35, 24], 9);
  box(p, id === 'corona' ? m.satin : m.accent, [0, -912, 455], [2035, 10, 7], 3);
  box(p, m.rubber, [0, -660, -493], [2118, 400, 247], 44);
  for (const s of [-1, 1]) {
    box(p, m.fascia, [s * 1056, -825, 76], [60, 115, 645], 23);
    box(p, m.satin, [s * 1056, -766, 87], [28, 8, 522], 4);
    box(p, m.liner, [s * 1054, -912, 0], [68, 61, 811], 18);
    box(p, m.satin, [s * 1086, -904, 0], [16, 13, 758], 4);
    box(p, m.fascia, [s * 838, -969, 389], [419, 45, 52], 9);
    box(p, m.edge, [s * 838, -951, 404], [402, 12, 32], 5);
  }
}
