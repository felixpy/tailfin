import { radial, tone } from './corona-geometry';
import { loft, slab } from './corona-loft';
import type { Surfaces } from './corona-finishes';

type Station = readonly [z: number, halfWidth: number, height: number];
const nose: Station[] = [
  [-13.2, 0.8, 0.39],
  [-12, 2.79, 0.87],
  [-10, 3.88, 1.53],
  [-7.7, 4.46, 1.9],
];
const tail: Station[] = [
  [7.8, 4.4, 1.82],
  [10, 3.67, 1.32],
  [12.3, 2.33, 0.81],
  [14.1, 0.65, 0.4],
];
const top = 2.03;
const radius = 4.76;
const half = radius * 0.46;
const start = -5.2,
  end = 2.1,
  outlet = 5.7;

export function collectorFairing(
  s: Surfaces,
  angle: number,
  height: (r: number) => number,
  large: boolean,
) {
  const center = radial(angle, 1347, 0);
  const beam = large ? 1.42 : 1;
  const length = large ? 1.32 : 1;
  const rise = large ? 1.24 : 1;
  const at = (x: number, y: number, z: number) => {
    const p = center.clone();
    p.x += beam * x;
    p.z += length * z;
    p.y = y * rise + height(Math.hypot(p.x, p.z));
    return p;
  };

  const slats = large ? 7 : 5;
  const depth = (outlet - end) / slats;
  const vents: Station[] = Array.from({ length: slats + 1 }, (_, i) => [
    end + i * depth,
    radius,
    top,
  ]);
  const stations: Station[] = [...nose, [start, radius, top], ...vents, ...tail];
  const rings = stations.map(([z, r, h]) => {
    const arc = h - 0.27;
    const left = [
      [-r, -0.36],
      [-r, 0.09],
      [-r * 0.952, 0.27],
      [-r * 0.9, 0.27],
      [-r * 0.852, 0.27 + arc * 0.48],
      [-r * 0.721, 0.27 + arc * 0.83],
      [-r * 0.587, 0.27 + arc * 0.96],
      [-r * 0.46, h],
    ] as const;
    return [
      ...left.map(([x, y]) => at(x, y, z)),
      ...left.toReversed().map(([x, y]) => at(-x, y, z)),
    ];
  });
  const shell = tone(large ? 0xbcc7cb : 0xa4b1ba);
  const middle = rings[0]!.length / 2 - 1;
  for (const [i, row] of rings.entries()) {
    const front = rings[Math.max(0, i - 1)]!;
    const rear = rings[Math.min(rings.length - 1, i + 1)]!;

    for (let k = 3; k < row.length - 3; k++) {
      const normal = rear[k]!.clone()
        .sub(front[k]!)
        .cross(row[k + 1]!.clone().sub(row[k - 1]!))
        .normalize();
      const id = s.ceramic.vertex(
        row[k]!,
        normal,
        shell,
        0.09 + (stations[i]![0] + 13.2) / 34,
        0.06 + 0.072 * (k - 3),
      );
      const opening = k === middle + 1 && i > nose.length && i <= nose.length + slats + 1;
      if (i && k > 3 && !opening) {
        const stride = row.length - 6;
        s.ceramic.quad(id - 1 - stride, id - 1, id - stride, id);
      }
    }
    if (!i) continue;
    for (const k of [0, 1, 2, row.length - 4, row.length - 3, row.length - 2]) {
      const face = [front[k]!, row[k]!, row[k + 1]!, front[k + 1]!];
      const stage = Math.min(k, row.length - 2 - k);
      if (stage === 1) s.paint.face(0x8596a0, face);
      else if (stage === 2) s.carbon.face(0x35404c, face);
      else s.alloy.face(0x73838c, face);
    }
  }
  s.alloy.face(0x75848c, rings[0]!);
  s.alloy.face(0x394654, rings.at(-1)!.toReversed());

  const rectangle = (inset: number, h: number) => {
    const x = half - inset;
    return [
      at(-x, h, start + inset),
      at(-x, h, end - inset),
      at(x, h, end - inset),
      at(x, h, start + inset),
    ];
  };
  const frame = rectangle(0, top);
  const seat = rectangle(0.16, top - 0.125);
  const cover = rectangle(0.28, top - 0.055);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    s.alloy.face(0x788891, [frame[i]!, frame[j]!, seat[j]!, seat[i]!]);
    s.carbon.face(0x35414c, [seat[i]!, seat[j]!, cover[j]!, cover[i]!]);
  }
  s.ceramic.face(0x8298a4, cover);
  for (const sign of [-1, 1])
    for (const z of [start + 1.24, end - 1.24]) {
      const x = sign * (half - 0.2);
      loft(
        s.paint,
        0xb9c0bf,
        [
          [z - 0.155, x, 0.409, top + 0.083, top - 0.128],
          [z + 0.155, x, 0.434, top + 0.105, top - 0.128],
        ],
        at,
        slab,
      );
    }

  for (let i = 0; i < slats; i++) {
    const z = end + i * depth;
    const pair = (h: number, d: number) => [at(-half, h, d), at(half, h, d)] as const;
    const a = pair(top, z),
      b = pair(top - 0.04, z + depth * 0.22);
    const c = pair(top - 0.24, z + depth * 0.59),
      d = pair(top, z + depth);
    s.paint.face(0x9babb2, [a[0], b[0], b[1], a[1]]);
    s.carbon.face(0x1f2d39, [b[0], c[0], c[1], b[1]]);
    s.alloy.face(0x667b86, [c[0], d[0], d[1], c[1]]);
    s.alloy.face(0x42515c, [d[0], c[0], b[0], a[0]]);
    s.alloy.face(0x42515c, [d[1], a[1], b[1], c[1]]);
  }
}
