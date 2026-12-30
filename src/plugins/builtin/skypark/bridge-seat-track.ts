import type * as THREE from 'three/webgpu';
import { chair } from './bridge-footings';
import { box, disc, frame, rail, type Finishes } from './cockpit-hardware';

function slide(deck: THREE.Group, m: Finishes, s: number) {
  const x = chair.trackX * s;
  const length = chair.length - 53;
  box(deck, m.liner, [x, 0, 21], [105, length, 19], 6);
  box(deck, m.rubber, [x, 0, 33], [78, length - 12, 10], 3);
  for (const sign of [-1, 1]) {
    box(deck, m.satin, [x + sign * 34, 0, 39], [18, length - 47, 19], 4);
    box(deck, m.fascia, [x, sign * (length / 2 - 18), 36], [104, 44, 27], 7);
    disc(deck, m.rubber, [x, sign * (length / 2 - 18), 50], 12, 3, 12);
    disc(deck, m.satin, [x, sign * (length / 2 - 18), 53], 7, 6, 6);
    for (let i = 0; i < 5; i++) disc(deck, m.carbon, [x, sign * (276 + i * 32), 38], 8, 3, 10);
  }
  box(deck, m.liner, [x, 0, 47], [104, 495, 22], 6);
  box(deck, m.edge, [x, 0, 57], [113, 469, 19], 7);
  box(deck, m.carbon, [x, 0, 65], [89, 454, 15], 6);
  box(deck, m.accent, [x, -224, 70], [58, 18, 8], 3);
}

export function mount(p: THREE.Group, m: Finishes) {
  const deck = frame(p, [0, 0, chair.pivotZ], -Math.PI / 2);
  box(deck, m.rubber, [0, 0, 6], [chair.width, chair.length, 12], 6);
  box(deck, m.carbon, [0, 0, 14], [chair.width - 8, chair.length - 8, 12], 5);
  box(deck, m.liner, [0, 0, 20], [355, chair.length - 24, 5], 2);
  for (const s of [-1, 1]) {
    slide(deck, m, s);
    box(deck, m.satin, [0, 465 * s, 20], [324, 13, 6], 2);
    box(deck, m.satin, [s * 272, 0, 15], [6, chair.length - 20, 11], 3);
    for (const z of [-405, 0, 405]) {
      disc(deck, m.rubber, [s * 149, z, 23], 13, 4, 12);
      disc(deck, m.satin, [s * 149, z, 26], 9, 6, 6);
    }
  }
  box(deck, m.fascia, [0, 0, 74], [461, 425, 28], 12);
  box(deck, m.rubber, [0, 0, 87], [442, 409, 11], 5);
  disc(deck, m.edge, [0, 0, 98], chair.radius, 16, 36, 183);
  disc(deck, m.satin, [0, 0, 110], 134, 15, 36, 124);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const x = 158 * Math.sin(a),
      y = 158 * Math.cos(a);
    disc(deck, m.liner, [x, y, 107], 16, 4, 16);
    disc(deck, m.satin, [x, y, 114], 11.5, 12, 6);
    disc(deck, m.carbon, [x, y, 120], 5, 2, 6);
  }
  disc(deck, m.carbon, [0, 0, 133], 123, 39, 36, 96);
  disc(deck, m.rubber, [0, 0, 155], 99, 16, 32);
  disc(deck, m.satin, [0, 0, 204], 75, 100, 32);
  for (let i = 0; i < 4; i++) disc(deck, m.rubber, [0, 0, 169 + 12 * i], 87, 9, 32, 83);
  disc(deck, m.carbon, [0, 0, 250], 96, 50, 32, 109);
  disc(deck, m.accent, [0, 0, 248], 104, 8, 32);
  disc(deck, m.satin, [0, 0, 278], 112, 9, 32);
  disc(deck, m.fascia, [0, 0, 295], 112, 30, 32, 146);
  box(p, m.carbon, [0, 319, -34], [406, 47, 333], 14);
  for (const s of [-1, 1]) {
    const x = s * 158;
    box(p, m.liner, [x, 351, -51], [59, 31, 345], 6);
    box(p, m.satin, [x, 370, -50], [53, 16, 376], 5);
    box(p, m.fascia, [x, 387, -53], [66, 33, 402], 8);
    rail(p, m.satin, [s * 65, 129, -91], [s * 124, 146, -311], 26, 26, 5);
    rail(p, m.carbon, [s * 65, 136, -93], [s * 108, 133, -257], 39, 39, 6);
  }
  box(p, m.carbon, [0, 141, -335], [436, 28, 120], 9);
  for (let i = -4; i <= 4; i++) box(p, m.rubber, [0, 157, -335 + i * 11], [397, 6, 6], 2);
}
