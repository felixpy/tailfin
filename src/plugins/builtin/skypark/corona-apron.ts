import type { Surfaces } from './corona-finishes';
import { frame, loft, rail, slab } from './corona-loft';
import { type Skin, tone } from './corona-geometry';

const deck = frame(-938, -63.5, 971, 0.803);
const lamp = tone(0xdbe8ef, 1.26);

function coaming(s: Surfaces) {
  function perimeter(width: number, length: number, y: number, corner: number) {
    return Array.from({ length: 24 }, (_, i) => {
      const quadrant = Math.floor(i / 6);
      const a = ((quadrant - 1 + (i % 6) / 5) * Math.PI) / 2;
      const x = (quadrant === 0 || quadrant === 1 ? 1 : -1) * (width - corner);
      const z = (quadrant === 1 || quadrant === 2 ? 1 : -1) * (length - corner);
      return deck(x + corner * Math.cos(a), y, z + corner * Math.sin(a));
    });
  }
  let prev = perimeter(151, 222, 48, 61);
  function rim(skin: Skin, tint: number, w: number, l: number, y: number, r: number) {
    const row = perimeter(w, l, y, r);
    for (let i = 0; i < row.length; i++) {
      const j = (i + 1) % row.length;
      skin.face(tint, [prev[i]!, prev[j]!, row[j]!, row[i]!]);
    }
    prev = row;
  }
  rim(s.carbon, 0x454953, 150, 222, 35, 61);
  rim(s.alloy, 0x797d80, 144, 217, 33, 58);
  rim(s.paint, 0xb5b5b2, 141, 214, 25, 56);
  rim(s.ceramic, 0xdbd9d2, 131, 206, 12, 51);
  rim(s.paint, 0xe6e3dc, 124, 199, 7.5, 44);
  rim(s.ceramic, 0xd1d1c9, 96, 177, 6.4, 29);
  rim(s.alloy, 0x787873, 94, 175, 7.3, 27);
  rim(s.carbon, 0x343d43, 93, 174, 9.3, 26);
  rim(s.carbon, 0x343d43, 89, 170, 9.3, 22);
  rim(s.alloy, 0xa1a5a2, 88, 169, 6.4, 21);
  rim(s.paint, 0xc8c3ac, 82, 163, 5.9, 16);
  rim(s.alloy, 0x9a865d, 79, 160, 7, 15);
  rim(s.alloy, 0x777771, 77, 158, 10.1, 14);
  rim(s.carbon, 0x2a333b, 77, 158, 20, 14);
  rim(s.alloy, 0x686b72, 74, 155, 22.6, 13);
  rim(s.paint, 0x82909b, 73, 154, 29, 12);
  rim(s.alloy, 0x515c69, 67, 148, 34, 8);
  rim(s.carbon, 0x1b242d, 66, 147, 36, 7);
  s.carbon.face(0x1f2b35, prev);
}

function channel(s: Surfaces, x: number) {
  rail(s.carbon, 0x15212a, deck, x, 35, 0, 10.6, 3.5, 282);
  rail(s.alloy, 0x8a8d88, deck, x, 32.8, 0, 7.9, 2.4, 280);
  rail(s.carbon, 0x25303a, deck, x, 31.2, 0, 4.7, 2.1, 278);
  for (const sign of [-1, 1]) {
    rail(s.alloy, 0xc2c8c7, deck, x + sign * 2.75, 30.3, 0, 1.75, 1.4, 278);
    rail(s.alloy, 0x8b7961, deck, x + sign * 1.35, 31.1, 0, 0.64, 1.8, 278);
    rail(s.paint, 0x9a865b, deck, x, 29, sign * 136.5, 8.8, 4.3, 3.5);
  }
}

function gallery(s: Surfaces, sign: number) {
  const x = sign * 65;
  rail(s.alloy, 0x63707b, deck, x, 19, 0, 17, 2.3, 280);
  rail(s.alloy, 0xafb6b5, deck, x - 7.2 * sign, 17.2, 0, 1.3, 2.1, 282);
  rail(s.alloy, 0x989382, deck, x - 7.2 * sign, 23, 0, 0.55, 0.4, 282);
  for (let i = -14; i <= 14; i++) {
    const z = i * 10;
    rail(s.alloy, 0x7a8184, deck, x - 7.2 * sign, 21.5, z, 0.5, 3.3, 0.55);
    rail(s.alloy, 0x626c71, deck, x + sign, 17.3, z, 15.3, 1.8, 0.6);
  }
  for (let i = -4; i <= 4; i++) {
    const z = i * 30;
    rail(s.carbon, 0x202b32, deck, x, 18, z, 10, 2.0, 27);
    for (let j = -4; j <= 4; j++)
      rail(s.alloy, 0x747e84, deck, x, 16.95, z + j * 2.95, 9.7, 1.1, 1.15);
    rail(s.paint, 0xb2b8ba, deck, sign * 74, 16.9, z, 5.4, 4.5, 3.9);
    rail(s.alloy, 0x555c62, deck, sign * 74, 14.6, z, 4.2, 1.2, 3.3);
  }
  for (let i = -3; i <= 3; i++) {
    const z = i * 38;
    rail(s.alloy, 0x4a565c, deck, sign * 55.5, 17.8, z, 5.1, 4.5, 31);
    rail(s.carbon, 0x1a242c, deck, sign * 54.7, 16.4, z, 4.3, 2.1, 27);
    rail(s.lit, lamp, deck, sign * 53.5, 15.45, z, 1.65, 0.9, 22);
  }
}

function panels(s: Surfaces) {
  for (let i = -5; i <= 5; i++) {
    const z = i * 25.4;
    for (const side of [-1, 1]) {
      const tint = i % 4 === 0 ? 0x728087 : 0x657480;
      rail(s.alloy, tint, deck, side * 12.7, 35.7, z, 24.5, 2.3, 24.6);
      rail(s.paint, 0x4e5f6a, deck, side * 49, 35.8, z, 25.7, 2.8, 24.3);
      rail(s.alloy, 0x8e9597, deck, side * 55, 34.2, z, 1.3, 0.9, 17.9);
    }
  }
  for (const side of [-1, 1]) {
    channel(s, side * 30.3);
    gallery(s, side);
    const end = side * 148;
    rail(s.paint, 0xa39e8f, deck, 0, 25.3, end, 131, 16.9, 8);
    rail(s.alloy, 0x515962, deck, 0, 18, end, 115, 4, 8.7);
    for (const x of [-36, 0, 36]) {
      rail(s.carbon, 0x26333f, deck, x, 23.7, end - side * 3.9, 29, 12.6, 1.7);
      for (let j = -2; j <= 2; j++)
        rail(s.alloy, 0x737c85, deck, x, 23.7 + j * 2.1, end - side * 4.8, 27, 0.8, 1.6);
    }
  }
}

function exchangers(s: Surfaces, side: number) {
  const x = side * 110;
  loft(
    s.alloy,
    0x868b8a,
    [
      [-133, x, 4, 10, 6],
      [-113, x, 11, 10, 4.9],
      [113, x, 11, 10, 4.9],
      [133, x, 4, 10, 6],
    ],
    deck,
    slab,
  );
  rail(s.carbon, 0x1e2833, deck, x, 5, 0, 17, 2.5, 221);
  for (let i = -14; i <= 14; i++) {
    const z = i * 7.3;
    loft(
      s.alloy,
      i % 6 === 0 ? 0xa8a699 : 0x788183,
      [
        [z - 1.5, x, 7.5, 6.5, 3.6],
        [z + 1.5, x, 7.5, 5.7, 2.8],
      ],
      deck,
      slab,
    );
  }
  rail(s.alloy, 0xadaca4, deck, x, 3.3, 0, 1.4, 2.2, 218);
}

export function apron(s: Surfaces) {
  const lamps = [];
  for (const side of [-1, 1]) for (let i = -3; i <= 3; i++) lamps.push(deck(side * 52, 15, i * 38));
  for (const part of Object.values(s)) part.lamps = lamps;
  coaming(s);
  panels(s);
  exchangers(s, -1);
  exchangers(s, 1);
  for (const part of Object.values(s)) part.lamps = [];
}
