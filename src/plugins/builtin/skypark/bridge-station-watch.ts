import * as T from 'three/webgpu';
import { box, decal, disc, frame, knob, rail, screw, type Finishes } from './cockpit-hardware';
import type { ShipId } from './spec';

function finder(q: T.Group, m: Finishes, side: number) {
  const stalk = frame(q, [0, 86, -95]);
  box(stalk, m.carbon, [0, 129, -21], [151, 351, 143], 26);
  box(stalk, m.satin, [0, 145, 49], [117, 297, 31], 8);
  for (const s of [-1, 1]) {
    rail(stalk, m.carbon, [s * 51, 217, 72], [s * 110, 291, 214], 42, 52, 10);
    const axis = frame(stalk, [s * 112, 286, 203], 0, Math.PI / 2);
    disc(axis, m.satin, [0, 0, 0], 43, 38, 26);
    disc(axis, m.accent, [0, 0, s * 21], 31, 8, 22);
    disc(axis, m.rubber, [0, 0, s * 26], 16, 7, 6);
  }
  const sight = frame(stalk, [0, 285, 206], -0.11, side * 0.16);
  box(sight, m.liner, [0, 2, -39], [202, 138, 199], 29);
  box(sight, m.fascia, [0, 26, -65], [213, 117, 167], 24);
  box(sight, m.carbon, [0, -36, -67], [221, 37, 126], 8);
  for (const s of [-1, 1]) {
    disc(sight, m.carbon, [s * 56, 0, -137], 51, 91, 28);
    disc(sight, m.satin, [s * 56, 0, -158], 54, 14, 28);
    disc(sight, m.satin, [s * 36, 16, 57], 37, 51, 24, 31);
    disc(sight, m.rubber, [s * 36, 16, 95], 32, 44, 28, 36);
    disc(sight, m.liner, [s * 36, 16, 115], 21, 6, 24);
    const cup = new T.TorusGeometry(27, 10, 8, 24).translate(s * 36, 16, 118);
    sight.add(new T.Mesh(cup, m.rubber));
  }
  box(sight, m.rubber, [0, 91, 73], [218, 43, 66], 20);
  box(sight, m.fabric, [0, 91, 102], [201, 40, 31], 15);
  box(stalk, m.accent, [0, 135, 66], [33, 114, 9], 4);
}

function switchboard(q: T.Group, m: Finishes) {
  box(q, m.fascia, [0, 136, -96], [212, 315, 143], 34);
  const plate = frame(q, [0, 285, 0], -0.22);
  disc(plate, m.edge, [0, 0, -34], 183, 106, 56, 193);
  disc(plate, m.liner, [0, 0, 29], 183, 27, 56);
  disc(plate, m.satin, [0, 0, 38], 170, 21, 52);
  disc(plate, m.carbon, [0, 0, 52], 146, 18, 48);
  for (let i = 0; i < 8; i++) {
    const segment = frame(plate, [0, 0, 0], 0, 0, (i * Math.PI) / 4);
    box(segment, m.liner, [0, 159, 53], [9, 25, 9], 2);
    box(segment, m.rubber, [0, 106, 62], [63, 72, 18], 9);
    box(segment, m.fascia, [0, 115, 71], [46, 57, 23], 7).rotation.x = 0.22;
    box(segment, m.ivory, [0, 130, 84], [26, 6, 5], 2);
  }
  knob(plate, m, [0, 0, 65], 64, 0, true);
}

function verticalRepeater(q: T.Group, m: Finishes, side: number, atlas: T.MeshStandardMaterial) {
  box(q, m.liner, [0, 246, -43], [297, 656, 136], 19);
  box(q, m.satin, [0, 277, 13], [278, 551, 41], 14);
  const gauge = frame(q, [0, 319, 33]);
  box(gauge, m.rubber, [0, 0, 0], [260, 424, 25], 8);
  box(gauge, m.liner, [0, 0, 12], [234, 408, 16], 6);
  for (const s of [-1, 1]) {
    const ledge = s * 95;
    box(gauge, m.satin, [ledge, 0, 18], [15, 374, 16], 6);
    for (let k = -8; k <= 8; k++)
      box(
        gauge,
        k % 4 ? m.edge : m.ivory,
        [s * 73, k * 21, 24],
        [k % 4 ? 12 : 31, k % 4 ? 3 : 5, 3],
      );
  }
  decal(gauge, atlas, [0, 0, 26], 146, 281, [961, side < 0 ? 1 : 321, 190, 318]);
  box(q, m.fascia, [0, 593, 0], [314, 55, 297], 12);
  for (const y of [169, 503]) box(q, m.satin, [-side * 136, y, 44], [29, 39, 71], 8);
  box(q, m.red, [-side * 136, 336, 83], [21, 350, 23], 9);
}

export function instrumentPod(
  p: T.Group,
  m: Finishes,
  id: ShipId,
  side: number,
  sheet: T.MeshStandardMaterial,
  atlas: T.MeshStandardMaterial,
) {
  const ring = id === 'corona';
  const q = frame(p, [-side * (ring ? 843 : 876), -757, -253], 0, side * 0.19);
  box(q, m.carbon, [0, 38, -76], [297, 275, 215], 23);
  if (ring) switchboard(q, m);
  else if (id === 'nadir') verticalRepeater(q, m, side, atlas);
  else finder(q, m, side);
  const label = frame(q, [0, 37, 74], -0.36);
  box(label, m.fascia, [0, 0, -22], [295, 111, 60], 11);
  box(label, m.liner, [0, 0, 10], [274, 98, 14], 5);
  decal(label, sheet, [0, 0, 18], 238, 76, [side < 0 ? 1 : 513, 1, 510, 163]);
  for (const s of [-1, 1]) screw(label, m, s * 127, 0, 17);
}
