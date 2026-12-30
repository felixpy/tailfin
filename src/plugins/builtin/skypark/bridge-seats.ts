import * as THREE from 'three/webgpu';
import { chair, desk } from './bridge-footings';
import { handled } from './bridge-handling';
import { mount } from './bridge-seat-track';
import { box, decal, disc, frame, rail, screw, type Finishes } from './cockpit-hardware';
import { shell } from './bridge-seat-skin';

type Group = THREE.Group;
const half = Math.PI / 2;

function pan(p: Group, m: Finishes) {
  const g = frame(p, [0, 0, 0], -half);
  shell(g, m.carbon, [
    [-222, 169, 407, 484, 0],
    [-190, 240, 374, 510, 0],
    [-119, 269, 353, 504, 0],
    [118, 269, 358, 478, 0],
    [245, 252, 381, 458, 0],
    [310, 205, 407, 441, 0],
  ]);
  shell(g, m.fascia, [
    [-220, 168, 452, 483, 0],
    [-184, 245, 385, 491, 0],
    [-113, 272, 382, 485, 0],
    [127, 273, 386, 474, 0],
    [245, 260, 401, 463, 0],
    [311, 211, 417, 444, 0],
  ]);
  shell(g, m.rubber, [
    [-175, 228, 463, 495, 0],
    [-118, 273, 453, 492, -5],
    [154, 274, 441, 483, -4],
    [274, 250, 438, 484, -4],
    [328, 210, 452, 476, 0],
  ]);
  shell(g, m.fabric, [
    [-155, 189, 481, 511, -4],
    [-107, 255, 461, 535, -16],
    [29, 265, 451, 524, -31],
    [144, 268, 451, 539, -29],
    [262, 255, 453, 553, -17],
    [314, 235, 456, 526, -7],
    [340, 217, 467, 511, -3],
    [352, 171, 481, 493, 0],
  ]);
  for (const s of [-1, 1]) {
    const cheek = frame(g, [s * 228, 0, 0]);
    shell(
      cheek,
      m.fabric,
      [
        [-132, 22, 468, 542, 0],
        [-61, 45, 460, 561, 0],
        [86, 51, 463, 589, 0],
        [188, 39, 469, 577, 0],
        [257, 22, 485, 556, 0],
      ],
      16,
    );
    box(p, m.rubber, [s * 270, 423, -61], [15, 31, 224], 6);
    box(p, m.satin, [s * 278, 426, -66], [8, 13, 161], 4);
    box(p, m.liner, [s * 279, 426, -3], [10, 24, 42], 6);
  }
}

function arms(p: Group, m: Finishes, s: number) {
  const joint = frame(p, [s * 269, 476, 124], 0, s * half);
  disc(joint, m.carbon, [0, 0, 6], 62, 52, 28);
  disc(joint, m.edge, [0, 0, 32], 51, 16, 28, 44);
  disc(joint, m.rubber, [0, 0, 42], 35, 9, 24);
  disc(joint, m.satin, [0, 0, 49], 17, 9, 12, 14);
  const x = s * 309;
  rail(p, m.fascia, [x, 474, 123], [x, 612, 29], 42, 58, 9);
  rail(p, m.satin, [x, 608, 33], [x, 705, 33], 24, 42, 6);
  rail(p, m.carbon, [x, 481, 95], [x, 656, -129], 33, 29, 6);
  box(p, m.fascia, [x, 678, -78], [64, 41, 298], 9);
  box(p, m.carbon, [x, 713, -93], [102, 44, 417], 18);
  handled(
    box(p, m.fabric, [x, 740, -83], [104, 38, 371], 17),
    [s * 4, 19, 39],
    [58, 25, 137],
    0.82,
  );
  box(p, m.accent, [x, 728, -284], [88, 15, 23], 6);
  box(p, m.rubber, [x, 717, 112], [68, 21, 9], 4);
  box(p, m.satin, [x, 717, 117], [41, 7, 5], 2);
  const adjust = frame(p, [x + s * 32, 669, -64], 0, s * half);
  disc(adjust, m.rubber, [0, 0, 1], 22, 12, 16);
  disc(adjust, m.satin, [0, 0, 8], 16, 9, 16, 13);
  disc(adjust, m.carbon, [0, 0, 13], 9, 7, 8);
}

function pocket(b: Group, m: Finishes, card?: THREE.MeshStandardMaterial) {
  const slot = frame(b, [0, 370, 172], -0.099);
  box(slot, m.rubber, [0, -19, -1], [254, 180, 13], 6);
  if (card) {
    const sheet = frame(slot, [3, 41, 9], 0, 0, -0.026);
    box(sheet, m.ivory, [0, 0, 0], [202, 108, 4], 1);
    decal(sheet, card, [0, 0, 2.4], 197, 103, [17, 100, 356, 184]);
  }
  box(slot, m.fabric, [0, -38, 16], [251, 139, 12], 6);
  box(slot, m.carbon, [0, 29, 16], [246, 16, 16], 7);
  for (const s of [-1, 1]) {
    box(slot, m.liner, [s * 121, -36, 8], [13, 139, 25], 6);
    disc(slot, m.satin, [s * 107, 27, 24], 5, 3, 12);
  }
}

function backrest(p: Group, m: Finishes, card?: THREE.MeshStandardMaterial) {
  const b = frame(p, [0, 428, 120], 0.149);
  shell(
    b,
    m.fabric,
    [
      [43, 197, -56, 105, 0],
      [76, 244, -92, 119, 28],
      [143, 258, -118, 132, 45],
      [213, 251, -124, 144, 53],
      [293, 228, -102, 141, 38],
      [372, 228, -91, 135, 36],
      [468, 253, -81, 135, 52],
      [557, 282, -87, 126, 65],
      [629, 277, -81, 117, 57],
      [691, 249, -76, 109, 36],
      [731, 207, -62, 102, 24],
      [748, 161, -42, 88, 5],
      [757, 111, -18, 67, 0],
    ],
    40,
    m.fascia,
  );
  shell(b, m.rubber, [
    [40, 183, 34, 103, 8],
    [82, 241, 33, 141, 23],
    [167, 253, 43, 159, 41],
    [274, 215, 55, 162, 38],
    [361, 203, 59, 155, 31],
    [483, 226, 44, 147, 48],
    [563, 247, 39, 140, 53],
    [634, 239, 42, 129, 41],
    [689, 199, 48, 117, 25],
    [706, 139, 65, 106, 6],
  ]);
  shell(b, m.carbon, [
    [34, 178, 74, 109, 8],
    [82, 239, 74, 151, 24],
    [167, 246, 83, 170, 44],
    [274, 209, 94, 169, 37],
    [363, 199, 86, 164, 33],
    [478, 219, 78, 154, 39],
    [565, 236, 67, 146, 50],
    [634, 225, 66, 135, 37],
    [681, 188, 74, 122, 23],
    [696, 133, 78, 112, 11],
  ]);
  shell(b, m.fabric, [
    [191, 121, 134, 169, 13],
    [215, 145, 135, 178, 14],
    [313, 138, 136, 177, 15],
    [417, 149, 126, 167, 21],
    [511, 169, 121, 158, 22],
    [545, 147, 116, 151, 16],
    [555, 92, 116, 142, 0],
  ]);
  for (const s of [-1, 1]) {
    const lug = frame(b, [s * 244, 77, 37], 0, s * half);
    disc(lug, m.fascia, [0, 0, 0], 63, 43, 24);
    disc(lug, m.satin, [0, 0, 22], 51, 9, 24, 47);
    disc(lug, m.carbon, [0, 0, 28], 33, 10, 18);
    disc(lug, m.satin, [0, 0, 34], 15, 8, 6);
    rail(b, m.fascia, [s * 243, 66, 52], [s * 219, 149, 121], 41, 42, 10);
    rail(b, m.fascia, [s * 219, 148, 122], [s * 166, 323, 139], 41, 41, 9);
    rail(b, m.fascia, [s * 166, 321, 140], [s * 211, 548, 110], 41, 41, 9);
    rail(b, m.edge, [s * 218, 145, 141], [s * 166, 322, 158], 17, 16, 4);
    rail(b, m.edge, [s * 166, 323, 159], [s * 210, 549, 129], 17, 16, 4);
    disc(b, m.liner, [s * 166, 322, 154], 28, 21, 20);
    disc(b, m.satin, [s * 166, 322, 166], 18, 12, 18, 15);
    disc(b, m.rubber, [s * 166, 322, 174], 9, 7, 8);
    const gripPlate = frame(b, [s * 164, 580, 119], 0, s * 0.25);
    box(gripPlate, m.liner, [0, 0, 8], [79, 87, 27], 11);
    box(gripPlate, m.edge, [0, 0, 28], [55, 68, 26], 8);
    rail(b, m.satin, [s * 165, 575, 141], [s * 166, 603, 213], 29, 29, 9);
    screw(gripPlate, m, 0, -21, 41);
  }
  pocket(b, m, card);
  const bar = frame(b, [0, 603, 212], 0, half);
  disc(bar, m.satin, [0, 0, 0], 16, 352, 20);
  disc(bar, m.rubber, [0, 0, 0], 19, 272, 24);
  for (const s of [-1, 1]) disc(bar, m.accent, [0, 0, s * 131], 20, 12, 20);
}

function headrest(p: Group, m: Finishes) {
  for (const s of [-1, 1]) {
    const x = s * 85;
    box(p, m.liner, [x, 1150, 263], [51, 41, 56], 10);
    rail(p, m.satin, [x, 1154, 264], [x, 1241, 265], 20, 19, 6);
    box(p, m.carbon, [x, 1197, 265], [37, 26, 41], 6);
  }
  shell(
    p,
    m.fabric,
    [
      [1197, 82, 201, 267, 0],
      [1199, 116, 184, 280, 6],
      [1204, 141, 167, 290, 11],
      [1227, 165, 148, 306, 18],
      [1263, 173, 141, 311, 22],
      [1289, 172, 146, 310, 21],
      [1316, 164, 160, 295, 16],
      [1336, 141, 189, 275, 10],
      [1345, 105, 210, 261, 2],
      [1349, 57, 224, 246, 0],
    ],
    64,
    m.grip,
    true,
  );
}

export function seats(body: THREE.Group, m: Finishes, card: THREE.MeshStandardMaterial): void {
  for (const s of [-1, 1]) {
    const p = frame(body, [chair.x * s, -1650, chair.z], 0, s * desk.yaw);
    mount(p, m);
    pan(p, m);
    backrest(p, m, s > 0 ? card : undefined);
    headrest(p, m);
    for (const side of [-1, 1]) arms(p, m, side);
  }
}
