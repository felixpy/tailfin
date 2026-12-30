import * as T from 'three/webgpu';
import { box, decal, disc, frame, rail, screw, type Finishes } from './cockpit-hardware';
import { encoder } from './bridge-encoder';
import type { Point, ShipId } from './spec';
import { facePlate } from './bridge-contact';

type Panel = T.MeshStandardMaterial;

function pfd(p: T.Group, m: Finishes, sheet: Panel, legends: Panel, id: ShipId) {
  const ring = id === 'corona';
  box(p, m.rubber, [0, 0, -52], [713, 707, 131], ring ? 56 : 25);
  box(p, ring ? m.edge : m.fascia, [0, 0, -4], [707, 694, 64], ring ? 45 : 17);
  const panel = box(p, m.faceStock, [0, 0, 21], [692, 672, 28], ring ? 28 : 14);
  facePlate(panel.geometry, 'director', m.carbon.color);
  box(p, m.satin, [0, 0, 38], [673, 477, 9], 4);
  box(p, m.rubber, [0, 0, 45], [665, 470, 15], 7);
  decal(p, sheet, [0, 0, 54], 645, 448, [448, 0, 640, 448]);
  for (const s of [-1, 1]) {
    box(p, m.carbon, [s * 329, 0, 53], [7, 461, 10], 3);
    box(p, m.carbon, [0, s * 230, 53], [655, 6, 10], 2.5);
    for (const a of [-1, 1]) screw(p, m, s * 324, a * 290, 35);
    box(p, m.liner, [0, s * 243, 37], [651, 8, 4], 2);
  }
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * 103;
    box(p, m.rubber, [x, 288, 42], [93, 51, 17], 6);
    box(p, m.carbon, [x, 288, 52], [86, 46, 14], 5);
    decal(p, legends, [x, 288, 60], 72, 38, [1088 + i * 74, 352, 74, 54]);
  }
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 161;
    box(p, m.rubber, [x, -283, 36], [115, 62, 22], 10);
    const roll = frame(p, [x, -283, 44], 0, Math.PI / 2);
    disc(roll, m.satin, [0, 0, 0], 26, 87, 20);
    disc(roll, m.liner, [0, 0, 0], 27, 72, 26);
    for (const end of [-1, 1]) disc(roll, m.edge, [0, 0, end * 38], 28, 5, 26);
    for (let k = -2; k <= 2; k++) {
      const a = k * 0.46;
      box(
        p,
        k === 0 ? m.edge : m.carbon,
        [x, -283 + 27 * Math.sin(a), 44 + 27 * Math.cos(a)],
        [68, 3, 3],
        1,
      ).rotation.x = -a;
    }
  }
}

function carrier(p: T.Group, m: Finishes, sheet: Panel, legends: Panel) {
  for (const s of [-1, 1]) {
    const q = frame(p, [s * 505, 0, -9], 0, -s * 0.12);
    box(q, m.liner, [0, 0, -47], [319, 629, 146], 32);
    box(q, m.fascia, [0, 0, 11], [301, 610, 55], 17);
    box(q, m.carbon, [0, 0, 40], [284, 583, 19], 9);
    box(q, m.rubber, [0, 42, 51], [264, 370, 17], 7);
    box(q, m.satin, [0, 62, 60], [245, 204, 4], 2);
    decal(q, sheet, [0, 62, 63], 239, 189, [s < 0 ? 0 : 1088, 0, 448, 352]);
    decal(q, sheet, [0, 195, 61], 176, 35, [s < 0 ? 1088 : 1312, 408, 224, 40]);
    if (s < 0) decal(q, sheet, [0, -86, 61], 209, 52, [0, 352, 448, 96]);
    else {
      for (const edge of [-1, 1]) {
        const x = edge * 65;
        box(q, m.fascia, [x, -85, 60], [88, 57, 9], 4);
        box(q, m.rubber, [x, -85, 67], [77, 49, 12], 4);
        decal(q, legends, [x, -85, 74], 29, 31, [edge < 0 ? 0 : 48, 448, 48, 48]);
        box(q, m.accent, [x, -52, 62], [80, 6, 6], 2);
      }
    }
    for (const edge of [-1, 1]) {
      encoder(q, m, [edge * 66, -217, 52], 31, edge * 0.4 + s * 0.12);
      box(q, m.satin, [0, edge * 269, 52], [246, 11, 6], 3);
      screw(q, m, edge * 111, 245, 50);
      box(q, m.satin, [s * 150, edge * 106, 52], [36, 51, 48], 7);
      box(q, m.accent, [s * 150, edge * 106, 76], [26, 37, 11], 5);
    }
    box(q, m.carbon, [s * 150, 0, 74], [29, 191, 31], 12);
    box(q, m.edge, [s * 150, 0, 87], [11, 134, 5], 2);
    box(q, m.carbon, [0, 311, 48], [303, 17, 87], 8);
  }
}

function roundDisplay(q: T.Group, screen: Panel, r: number, rect: Point) {
  const disk = new T.CircleGeometry(r, 72);
  const uv = disk.getAttribute('uv');
  const [x, y, d] = rect;
  const map = screen.emissiveMap!.image as HTMLCanvasElement;
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, (x + uv.getX(i) * d) / map.width, 1 - (y + (1 - uv.getY(i)) * d) / map.height);
  const lens = new T.Mesh(disk, screen);
  lens.position.z = 76;
  q.add(lens);
}

function annulus(p: T.Group, m: Finishes, sheet: Panel) {
  for (const s of [-1, 1]) {
    const q = frame(p, [s * 519, 10, -15], 0, -s * 0.18);
    box(q, m.liner, [0, -87, -57], [277, 425, 128], 56);
    disc(q, m.edge, [0, 0, -11], 157, 107, 64, 170);
    disc(q, m.carbon, [0, 0, 42], 161, 28, 64);
    disc(q, m.satin, [0, 0, 55], 157, 16, 64, 151);
    disc(q, m.rubber, [0, 0, 65], 142, 16, 64);
    roundDisplay(q, sheet, 131, s < 0 ? [67, 41, 314] : [1136, 0, 352]);
    for (let i = 0; i < 32; i++) {
      const collet = frame(q, [0, 0, 0], 0, 0, (i * Math.PI) / 16);
      box(collet, i % 4 ? m.liner : m.satin, [0, 156, 62], [i % 4 ? 6 : 22, 14, 14], i % 4 ? 0 : 3);
    }
    for (const d of [-1, 1]) {
      rail(q, m.satin, [d * 95, 120, -29], [d * 72, 230, -32], 39, 65, 9);
      box(q, m.fascia, [d * 69, 227, 0], [48, 78, 73], 17);
      encoder(q, m, [d * 70, -231, 16], 33, d * 0.8 + s * 0.12);
    }
    box(q, m.carbon, [0, 228, 35], [241, 78, 28], 14);
    if (s < 0) decal(q, sheet, [0, 228, 50], 168, 53, [139, 2, 170, 51]);
    else decal(q, sheet, [0, 228, 50], 191, 39, [1312, 408, 224, 40]);
    box(q, m.fascia, [0, -229, -3], [264, 116, 42], 22);
    box(q, m.satin, [0, -230, 17], [33, 71, 6], 3);
    box(q, m.liner, [0, -232, 21], [13, 56, 5], 2);
  }
}

function survey(p: T.Group, m: Finishes, sheet: Panel) {
  for (const s of [-1, 1]) {
    const tall = s > 0;
    const offset = tall ? 60 : -20;
    const height = tall ? 781 : 622;
    const q = frame(p, [s * 495, offset, 0], tall ? 0.105 : 0, -s * 0.115);
    box(q, m.liner, [0, 0, -57], [289, height, 123], 20);
    box(q, m.satin, [0, 0, 5], [275, height - 14, 21], 8);
    box(q, m.carbon, [0, 0, 15], [269, height - 21, 21], 9);
    box(q, m.rubber, [0, 33, 30], [246, tall ? 466 : 364, 16], 7);
    if (tall) {
      decal(q, sheet, [-13, 37, 40], 207, 309, [1194, 0, 236, 352]);
      decal(q, sheet, [0, 216, 40], 168, 31, [1312, 408, 224, 40]);
      for (let i = 0; i < 21; i++)
        box(q, i % 5 ? m.edge : m.accent, [104, 145 - i * 14, 41], [i % 5 ? 9 : 19, 3, 4]);
      for (const e of [-1, 1]) {
        box(q, m.satin, [119, e * 263, 46], [38, 51, 45], 8);
        box(q, m.liner, [118, e * 251, 72], [33, 42, 27], 7);
      }
      box(q, m.red, [119, 0, 77], [19, 485, 18], 8);
      box(q, m.liner, [0, 339, 20], [257, 58, 35], 9);
      for (let i = -2; i <= 2; i++) box(q, m.rubber, [i * 44, 339, 39], [28, 23, 6], 3);
      encoder(q, m, [0, -261, 28], 43, 0.38);
    } else {
      decal(q, sheet, [0, 67, 39], 226, 178, [0, 0, 448, 352]);
      decal(q, sheet, [0, -84, 39], 210, 59, [0, 352, 448, 96]);
      decal(q, sheet, [0, 241, 31], 176, 35, [1088, 408, 224, 40]);
      for (const e of [-1, 1]) encoder(q, m, [e * 69, -220, 32], 31, 0.12 + e * 0.19);
    }
    box(q, m.fascia, [0, height / 2, 26], [292, 21, 105], 8);
    for (const t of [-1, 1]) {
      screw(q, m, t * 105, 273, 31);
      screw(q, m, t * 105, -271, 31);
    }
  }
}

export function director(body: T.Group, m: Finishes, sheet: Panel, legends: Panel, id: ShipId) {
  const p = frame(body, [0, -615, -1350], -0.8);
  pfd(p, m, sheet, legends, id);
  if (id === 'sky-gate') carrier(p, m, sheet, legends);
  else if (id === 'corona') annulus(p, m, sheet);
  else survey(p, m, sheet);
}
