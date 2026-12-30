import { type V, type Yard, pt } from './ship-fabrication';

const graphite = 0x242d34;
const satin = 0x808b90;

export function forwardClevis(y: Yard, origin: V) {
  const point = (x: number, h: number, z: number) => pt(x, h, z).add(origin);
  y.oxide.block(graphite, point(0, 80, 0), 221, 21, 271);
  y.alloy.block(satin, point(0, 65, 0), 204, 14, 255);
  y.alloy.block(0x555d62, point(0, 46, 0), 127, 32, 181);
  const profile = [
    [-96, 61],
    [-81, -19],
    [-48, -55],
    [-27, -62],
    [27, -62],
    [48, -55],
    [81, -19],
    [96, 61],
  ] as const;
  const plate = (z: number) => profile.map(([x, h]) => point(x, h, z));
  for (const sign of [-1, 1]) {
    const a = plate(sign * 87 - 31);
    const b = plate(sign * 87 + 31);
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      y.alloy.face(i === 0 || i === 6 ? 0x515f68 : satin, a[i]!, a[j]!, b[j]!, b[i]!);
    }
    for (let i = 1; i < 7; i += 2) {
      y.alloy.face(0x818c90, a[0]!, a[i + 2]!, a[i + 1]!, a[i]!);
      y.alloy.face(0x696f74, b[0]!, b[i]!, b[i + 1]!, b[i + 2]!);
    }
  }
  y.oxide.revolve(
    graphite,
    [
      [-136, 0],
      [-136, 28],
      [-133, 39],
      [-123, 43],
      [-115, 46],
      [115, 46],
      [123, 43],
      [133, 39],
      [136, 28],
      [136, 0],
    ],
    32,
    { origin },
  );
  y.alloy.revolve(
    0x9fa7a9,
    [
      [-138, 18],
      [-138, 29],
      [-134, 35],
      [-124, 35],
    ],
    24,
    { origin },
  );
  y.alloy.revolve(
    0x535e62,
    [
      [-142, 0],
      [-142, 13],
      [-138, 16],
      [-132, 16],
    ],
    8,
    { origin },
  );
  for (const side of [-1, 1]) {
    y.alloy.revolve(
      0x62686a,
      [
        [-8, 0],
        [-8, 10],
        [0, 13],
        [4, 13],
      ],
      8,
      { origin: point(62 * side, 36, -118) },
    );
  }
}
