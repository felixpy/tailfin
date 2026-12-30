import { Vector3 } from 'three/webgpu';
import type { Surfaces } from './corona-finishes';
import { liftBanks } from './corona-lift';
import { frame, loft, rail, slab } from './corona-loft';
import { tone, type Section, type Skin } from './corona-geometry';

const halfWidth = 256;
function edge(x: number) {
  const fraction = x / halfWidth;
  return 1662 - 102 * fraction * fraction;
}

function promenade(skin: Skin, colour: number, section: Section[], floor?: number) {
  const samples = 64;
  const glazing = floor !== undefined;
  const band = glazing ? floor / 32 : 0;
  const width = glazing ? 64 / 6 : 128;
  for (let k = 1; k < section.length; k++) {
    const [a, h0, l0 = 1] = section[k - 1]!;
    const [b, h1, l1 = 1] = section[k]!;
    const tint0 = tone(colour, l0),
      tint1 = tone(colour, l1);
    for (let j = 0; j <= samples; j++) {
      const t = j / samples;
      const x = halfWidth * (1 - 2 * t);
      const z = edge(x);
      const slope = (204 * x) / halfWidth ** 2;
      const n = new Vector3(slope * (h0 - h1), b - a, h0 - h1).normalize();
      const id = skin.vertex(
        new Vector3(x, h0, z + a),
        n,
        tint0,
        t * width,
        glazing ? band + 1 / 32 : 0,
      );
      skin.vertex(new Vector3(x, h1, z + b), n, tint1, t * width, glazing ? band : 1);
      if (j) skin.strip(id - 2);
    }
  }
}

function transom(s: Surfaces) {
  promenade(s.ceramic, 0xdbdcd7, [
    [-92, 12, 0.67],
    [-57, 16.6],
    [-35, 17.4],
    [-22, 16.8],
    [-10, 14.1],
    [-4, 11.8],
    [1.2, 9],
    [2.5, 7.75],
    [2.6, 7.1],
    [2.2, 6.4, 0.75],
    [-6, 5.8, 0.38],
  ]);
  promenade(s.alloy, 0x8b7760, [
    [2.6, 7.15],
    [2.7, 6.92],
    [2.62, 6.37],
    [1.76, 6.25],
  ]);
  promenade(s.ceramic, 0xc1c2bf, [
    [-3.6, -12.48, 0.62],
    [1, -12.9],
    [1.07, -13.82],
    [0.12, -15],
    [-12, -18.6],
    [-26, -20.86],
    [-42, -22.66],
    [-70, -22.12],
    [-123, -17.2, 0.48],
  ]);
  for (let i = 0; i < 4; i++) {
    const h = 5.93 - 4.55 * i;
    const d = -3.65 + i * 0.31;
    promenade(
      s.suites,
      i === 0 ? 0xcdb999 : 0xb5b9b0,
      [
        [d, h + 0.1],
        [d, h - 4.17],
      ],
      i * 7 + 2,
    );
    promenade(s.paint, 0xe1ded3, [
      [d - 0.2, h - 4.12, 0.67],
      [d + 2.93, h - 4.12],
      [d + 3.79, h - 4.25],
      [d + 3.85, h - 4.58],
      [d + 3.51, h - 4.73, 0.87],
      [d - 0.09, h - 4.81, 0.51],
    ]);
    if (i > 0) {
      promenade(s.windscreen, 0xaabcbe, [
        [d + 3.06, h - 3.05],
        [d + 3.06, h - 4.23],
      ]);
      promenade(s.alloy, 0xcfa97e, [
        [d + 2.92, h - 2.97],
        [d + 3.18, h - 2.97],
        [d + 3.17, h - 3.09],
        [d + 2.96, h - 3.09],
      ]);
      promenade(s.alloy, 0x445058, [
        [d + 2.96, h - 4.102],
        [d + 3.14, h - 4.102],
        [d + 3.14, h - 4.17],
      ]);
      promenade(s.lit, i === 2 ? 0xb59a72 : 0xc4a176, [
        [d + 2.976, h - 3.098],
        [d + 3.055, h - 3.098],
        [d + 3.055, h - 3.126],
      ]);
    }
  }
  for (let i = -30; i <= 30; i += 2) {
    const x = i * 8;
    const base = frame(x, 0, edge(x), Math.atan((204 * x) / halfWidth ** 2));
    const joint = (i + 4) % 8 === 0;
    if (joint) {
      loft(
        s.paint,
        0xd2d0c8,
        [
          [-18, 0, 3.81, 10.2, -17.8],
          [-2, 0, 2.75, 8, -14.86],
          [2, 0, 2.52, 6.69, -14.03],
          [3, 0, 1.36, 5.91, -13.1],
        ],
        base,
        slab,
      );
      rail(s.alloy, 0x73634b, base, 0, -3.66, 2.93, 1.52, 17.55, 0.64);
      rail(s.lit, 0xffd0a4, base, 0, -12.01, 3.26, 0.94, 0.42, 0.4);
    } else rail(s.alloy, 0x877e6f, base, 0, -3.64, -1.2, 0.34, 18.98, 4.88);
  }
  for (const side of [-1, 1]) {
    const end = frame();
    loft(
      s.ceramic,
      0xd4d4cd,
      [
        [1541, side * 231, 56, 8, -15],
        [1572, side * 227, 52, 14.6, -18],
        [1598, side * 199, 42, 14, -20],
        [1613, side * 184, 24, 11.96, -18.1],
        [1626, side * 162, 7, 8.73, -14.51],
      ],
      end,
    );
    loft(
      s.alloy,
      0x94856a,
      [
        [1559, side * 239, 4, 13, 9],
        [1572, side * 227, 6, 15, 11],
        [1597, side * 199, 6, 14.7, 9],
        [1613, side * 184, 4, 12.6, 8],
        [1625, side * 163, 2, 9, 6],
      ],
      end,
      slab,
    );
  }
}

export function spine(s: Surfaces) {
  transom(s);
  return liftBanks(s);
}
