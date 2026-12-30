import type * as THREE from 'three/webgpu';
import { box, disc, frame, rail, type Finishes } from './cockpit-hardware';
import type { ShipId } from './spec';
import { mullions } from './bridge-glass';

const half = Math.PI / 2;

function stanchion(
  wall: THREE.Group,
  m: Finishes,
  s: number,
  start: number,
  run: number,
  wide: boolean,
) {
  const height = 2570;
  const span = Math.hypot(height, run);
  const rib = frame(wall, [s * (start + run / 2), 295, 0], 0, 0, -s * Math.atan2(run, height));
  const w = wide ? 230 : 174;
  box(rib, m.rubber, [0, 0, 66], [w + 27, span, 132]);
  box(rib, m.fascia, [0, 0, 145], [w, span, 154], 8);
  box(rib, m.liner, [0, 0, 227], [w - 56, span - 46, 42]);
  box(rib, m.carbon, [0, 0, 250], [w - 78, span - 140, 24]);
  for (const side of [-1, 1]) {
    box(rib, m.edge, [side * (w / 2 - 22), 0, 225], [15, span - 180, 19]);
    box(rib, m.satin, [side * (w / 2 + 3), 0, 120], [13, span - 210, 38]);
    const y = side * (span / 2 - 151);
    box(rib, m.liner, [0, y, 166], [w + 67, 302, 262], 8);
    box(rib, m.fascia, [0, y, 247], [w + 40, 243, 121], 7);
    box(rib, m.accent, [0, y - side * 114, 309], [w + 16, 17, 11]);
    box(rib, m.rubber, [0, y + side * 14, 309], [w - 19, 88, 12]);
    for (let k = -1; k <= 1; k++)
      box(rib, m.satin, [0, y + side * 14 + k * 24, 317], [w - 56, 9, 12]);
    for (const h of [-670, 0, 680]) {
      disc(rib, m.rubber, [side * (w / 2 - 48), h, 264], 13, 6, 10);
      disc(rib, m.satin, [side * (w / 2 - 48), h, 268], 8, 6, 6);
    }
  }
  if (wide) {
    for (const h of [-452, -71]) {
      box(rib, m.fascia, [0, h, 297], [107, 72, 99], 6);
      box(rib, m.edge, [0, h, 364], [50, 44, 72], 5);
    }
    disc(rib, m.carbon, [0, -261, 382], 22, 415, 12).rotation.x = half;
    for (const h of [-427, -96]) disc(rib, m.accent, [0, h, 382], 23, 21, 12).rotation.x = half;
  }
}

function sill(wall: THREE.Group, m: Finishes, s: number) {
  const x = -2920 * s;
  box(wall, m.liner, [x, -1285, 86], [5240, 730, 172]);
  box(wall, m.fascia, [x, -956, 157], [5240, 131, 284], 8);
  box(wall, m.rubber, [x, -897, 106], [5240, 48, 177]);
  box(wall, m.carbon, [x, -964, 311], [5240, 114, 48], 9);
  box(wall, m.edge, [x, -949, 336], [5240, 13, 9]);
  box(wall, m.rubber, [x, -1573, 169], [5240, 154, 201]);
  box(wall, m.accent, [x, -1481, 219], [5240, 24, 48]);
  for (let j = 0; j < 5; j++) {
    const u = s * (-5016 + j * 1048);
    box(wall, m.fascia, [u, -1255, 192], [1026, 399, 65], 8);
    box(wall, m.carbon, [u, -1255, 222], [959, 316, 22]);
    box(wall, m.liner, [u, -1162, 232], [802, 51, 32]);
    box(wall, m.satin, [u, -1158, 248], [647, 14, 13]);
    box(wall, m.edge, [u, -1354, 242], [174, 41, 19]);
    box(wall, m.rubber, [u, -1359, 250], [144, 21, 13]);
    box(wall, m.liner, [u, -1554, 273], [703, 42, 16]);
    box(wall, m.lamp, [u, -1546, 280], [450, 8, 10]);
  }
  box(wall, m.liner, [x, 1700, 97], [5240, 480, 194]);
  box(wall, m.rubber, [x, 1461, 113], [5240, 78, 226]);
  box(wall, m.fascia, [x, 1504, 214], [5240, 136, 111]);
  box(wall, m.accent, [x, 1458, 271], [5240, 18, 12]);
  for (const [z, t] of [
    [-5471, 1],
    [-395, -1],
  ] as const) {
    const a = z * s;
    box(wall, m.rubber, [a, 254, 76], [135, 2460, 152]);
    box(wall, m.fascia, [a, 254, 146], [102, 2471, 149]);
    box(wall, m.carbon, [a, 254, 224], [79, 2440, 27]);
    for (const edge of [-1, 1]) {
      const h = edge > 0 ? 1483 : -935;
      rail(wall, m.rubber, [a, h - 385 * edge, 71], [a + s * t * 412, h, 71], 124, 138);
      rail(wall, m.fascia, [a, h - 316 * edge, 149], [a + s * t * 338, h, 149], 78, 161);
    }
  }
}

function filter(p: THREE.Group, m: Finishes, y: number) {
  box(p, m.rubber, [0, y, 11], [717, 403, 28], 6);
  box(p, m.liner, [0, y, 27], [677, 364, 19]);
  for (let i = -4; i <= 4; i++) {
    box(p, m.fascia, [0, y + 38 * i, 49], [638, 16, 56]).rotation.x = -0.39;
  }
  for (const x of [-228, 228]) {
    box(p, m.carbon, [x, y, 61], [17, 371, 44]);
    for (const v of [-157, 157]) disc(p, m.satin, [x, y + v, 85], 9, 8, 6);
  }
}

function suppression(p: THREE.Group, m: Finishes) {
  box(p, m.carbon, [0, -186, 15], [712, 1150, 60]);
  box(p, m.rubber, [0, -191, 45], [620, 1094, 29]);
  for (const x of [-133, 133]) {
    const tank = frame(p, [x, -252, 161], -half);
    disc(tank, m.red, [0, 0, 0], 98, 668, 24);
    disc(tank, m.red, [0, 0, 358], 98, 52, 24, 69);
    disc(tank, m.red, [0, 0, 397], 69, 29, 24, 36);
    disc(tank, m.satin, [0, 0, 432], 34, 53, 12);
    disc(tank, m.rubber, [0, 0, 468], 53, 24, 16);
    disc(tank, m.ivory, [0, 0, 111], 99, 92, 24);
    disc(tank, m.accent, [0, 0, 177], 99, 16, 24);
    box(tank, m.rubber, [0, -96, 107], [47, 14, 40]);
    for (const h of [-266, 233]) {
      disc(tank, m.liner, [0, 0, h], 107, 56, 20);
      disc(tank, m.satin, [0, 0, h], 108, 17, 20);
      box(tank, m.fascia, [0, 79, h], [194, 71, 65]);
    }
    rail(p, m.satin, [x, 188, 162], [x, 341, 97], 23, 27);
    box(p, m.carbon, [x, 318, 104], [53, 37, 51], 4);
    disc(p, m.satin, [x, 175, 206], 39, 31, 16);
    disc(p, m.ivory, [x, 175, 223], 33, 9, 16);
    box(p, m.rubber, [x, 175, 230], [7, 47, 6]).rotation.z = -0.67;
  }
  for (const h of [-739, 350]) {
    box(p, m.fascia, [0, h, 122], [674, 53, 238]);
    box(p, m.accent, [0, h, 237], [548, 28, 24]);
  }
  filter(p, m, 697);
}

function breakers(p: THREE.Group, m: Finishes) {
  filter(p, m, 685);
  filter(p, m, -655);
  for (let i = -2; i <= 2; i++) {
    const y = i * 150;
    box(p, m.liner, [0, y, 32], [691, 139, 57], 5);
    box(p, m.carbon, [0, y, 69], [657, 107, 23]);
    box(p, m.edge, [-213, y, 87], [157, 41, 15]);
    box(p, i === 0 ? m.amber : m.green, [-79, y, 87], [28, 12, 15]);
    for (let j = 0; j < 4; j++) {
      const x = 7 + 79 * j;
      box(p, m.rubber, [x, y, 91], [61, 79, 31]);
      box(p, j === 1 && i === -1 ? m.accent : m.fascia, [x, y + 5, 111], [43, 49, 33]).rotation.x =
        0.16;
    }
  }
}

function serviceWall(wall: THREE.Group, m: Finishes, s: number) {
  box(wall, m.liner, [s * 995, 145, 131], [2630, 3590, 262]);
  box(wall, m.carbon, [s * 981, -1453, 284], [2594, 394, 209]);
  for (const z of [-210, 1010, 2192]) {
    const x = s * z;
    box(wall, m.carbon, [x, 4, 328], [183, 3041, 303]);
    box(wall, m.fascia, [x, 4, 474], [148, 3013, 78]);
    box(wall, m.satin, [x, 4, 511], [48, 3000, 13]);
    for (const y of [-1010, 1075]) {
      box(wall, m.rubber, [x, y, 493], [155, 215, 79], 8);
      box(wall, m.accent, [x, y, 532], [153, 83, 12]);
    }
  }
  for (const z of [398, 1597]) {
    const bay = frame(wall, [s * z, -38, 401]);
    box(bay, m.fascia, [0, 0, -74], [1019, 2528, 156], 9);
    box(bay, m.edge, [0, 1099, 12], [976, 206, 34]);
    box(bay, m.accent, [0, 1034, 31], [965, 29, 18]);
    for (let i = -1; i <= 1; i++)
      box(bay, m.carbon, [i * 127, 1122, 31], [63, 73, 24]).rotation.z = -0.42;
    box(bay, m.carbon, [0, -1070, 18], [941, 202, 47]);
    box(bay, m.liner, [0, -1082, 44], [775, 77, 19]);
    box(bay, m.satin, [0, -1098, 57], [517, 18, 18]);
    if (z === 398 && s === -1) suppression(bay, m);
    else if (z === 398 || s < 0) breakers(bay, m);
    else {
      box(bay, m.rubber, [0, 0, 12], [903, 1870, 21]);
      for (const h of [-464, 464]) {
        box(bay, m.fascia, [0, h, 44], [871, 899, 59], 8);
        box(bay, m.liner, [0, h + 287, 78], [601, 109, 24]);
        box(bay, m.edge, [0, h + 287, 99], [436, 32, 57], 7);
        box(bay, m.carbon, [0, h - 256, 73], [704, 132, 23]);
        for (let i = -1; i <= 1; i++) box(bay, m.rubber, [0, h - 256 + i * 36, 88], [620, 17, 13]);
      }
    }
    box(wall, m.liner, [s * z, 1306, 358], [962, 126, 229]);
    box(wall, m.lamp, [s * z, 1291, 471], [683, 28, 15]);
  }
}

export function wallSection(body: THREE.Group, m: Finishes, id: ShipId, s: number) {
  const wall = frame(body, [s * 5950, 0, 0], 0, -s * half);
  sill(wall, m, s);
  const { forward, aft } = mullions[id];
  stanchion(wall, m, s, -4033, forward, true);
  stanchion(wall, m, s, -2103, aft, false);
  serviceWall(wall, m, s);
}
