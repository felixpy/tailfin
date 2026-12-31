import { Color } from 'three/webgpu';
import { type Yard, type V, pt, steel, iron } from './ship-fabrication';
import { point as arcPoint, chalk, graphite, seam, limestone, titanium } from './ship-crescent';

type Rib = readonly [
  station: number,
  offset: number,
  depth: number,
  width: number,
  thickness: number,
  shade: number,
];

const path: readonly Rib[] = [
  [1064, 259, 475, 96, 131, 0.42],
  [1159, 251, 481, 91, 128, 0.83],
  [1386, 209, 436, 78, 111, 1],
  [1770, 168, 383, 65, 97, 1],
  [2320, 137, 338, 58, 87, 0.95],
  [2740, 131, 322, 51, 85, 0.9],
  [2850, 145, 328, 61, 90, 0.58],
  [3030, 147, 331, 64, 95, 0.57],
  [3180, 144, 342, 60, 94, 0.95],
  [3675, 151, 377, 61, 95, 1],
  [4270, 180, 421, 70, 107, 1],
  [4560, 211, 452, 88, 118, 1],
  [4740, 260, 478, 103, 139, 0.99],
  [4870, 345, 502, 132, 157, 0.94],
  [4966, 503, 527, 176, 166, 0.78],
  [5042, 768, 530, 254, 148, 0.4],
];

function pin(rib: Rib, side: number, layer: number) {
  return pt(rib[0], side * rib[1], layer * rib[2]);
}

function rail(y: Yard, side: number, layer: number) {
  const section = (rib: Rib) => {
    const origin = pin(rib, side, layer);
    const point = (u: number, v: number) => origin.clone().add(pt(0, u * rib[3], v * rib[4]));
    return [
      point(-0.72, -1),
      point(0.72, -1),
      point(1, -0.72),
      point(1, 0.72),
      point(0.72, 1),
      point(-0.72, 1),
      point(-1, 0.72),
      point(-1, -0.72),
    ];
  };
  let last = section(path[0]!);
  for (let j = 1; j < path.length; j++) {
    const a = path[j - 1]!,
      b = path[j]!;
    const next = section(b);
    const joint = a[5] < 0.7 && b[5] < 0.7;
    for (let k = 0; k < 8; k++) {
      const i = (k + 1) % 8;
      const channel = (k === 2 && side < 0) || (k === 6 && side > 0);
      const hue = joint ? iron : channel ? titanium : k % 2 === 0 ? chalk : limestone;
      const surface = joint || channel ? y.alloy : k % 2 ? y.enamel : y.shield;
      const p = last[k]!,
        q = last[i]!,
        r = next[i]!,
        s = next[k]!;
      const n = r.clone().sub(p).cross(s.clone().sub(q)).normalize();
      const start = new Color(hue).multiplyScalar(a[5]);
      const end = new Color(hue).multiplyScalar(b[5]);
      surface.quad(
        surface.vertex(p, n, start, 0, a[0] / 496),
        surface.vertex(q, n, start, 1, a[0] / 496),
        surface.vertex(r, n, end, 1, b[0] / 496),
        surface.vertex(s, n, end, 0, b[0] / 496),
      );
    }
    if (j === 1 || j === path.length - 1) {
      const cap = j === 1 ? last : next;
      for (let i = 1; i < 7; i += 2) {
        if (j === 1) y.oxide.face(graphite, cap[0]!, cap[i + 2]!, cap[i + 1]!, cap[i]!);
        else y.oxide.face(graphite, cap[0]!, cap[i]!, cap[i + 1]!, cap[i + 2]!);
      }
    }
    last = next;
  }
}

function lattice(y: Yard) {
  for (const sign of [-1, 1]) {
    for (let j = 1; j < path.length; j++) {
      const a = path[j - 1]!,
        b = path[j]!;
      const flip = j % 2 ? 1 : -1;
      const front = (rib: Rib, t: number) => pin(rib, t, sign).add(pt(0, 0, sign * rib[4] * 0.46));
      const side = (rib: Rib, t: number) => pin(rib, sign, t).add(pt(0, sign * rib[3] * 0.31, 0));
      y.alloy.bar(0x8a9190, side(a, flip), side(b, -flip), 23, 8);
      y.alloy.bar(0x979896, front(a, flip), front(b, -flip), 18, 8);
      y.alloy.bar(0x545c60, side(a, -1), side(a, 1), 22, 8);
      y.alloy.bar(steel, front(a, -1), front(a, 1), 16);
      if (j < 14) {
        y.oxide.bar(seam, pin(a, 0, sign * 0.84), pin(b, 0, sign * 0.84), 50, 12);
        y.alloy.bar(j % 3 === 1 ? 0xbc874e : 0x969692, front(a, 0), front(b, 0), 11);
      }
    }
  }
  y.oxide.bar(graphite, pt(1010, 0, 0), pt(5190, 0, 0), 122, 16);
  for (const x of [1360, 2730, 3140, 4730]) {
    y.alloy.bar(titanium, pt(x - 37, 0, 0), pt(x + 37, 0, 0), 152, 16);
    y.alloy.bar(steel, pt(x - 12, 0, 0), pt(x + 12, 0, 0), 163, 16);
  }
}

function stay(y: Yard, a: V, b: V, r: number) {
  const length = a.distanceTo(b);
  const axis = b.clone().sub(a).normalize();
  y.alloy.bar(0x939796, a, b, r, 10);
  for (const end of [0, length]) {
    const sign = end ? -1 : 1;
    const p = (x: number) => a.clone().addScaledVector(axis, end + sign * x);
    y.alloy.bar(iron, p(-4), p(136), r * 1.68, 10);
    y.alloy.bar(steel, p(27), p(108), r * 1.78, 10);
    y.alloy.bar(titanium, p(108), p(214), r * 1.19, 10);
  }
}

function cables(y: Yard, side: number, layer: number) {
  const knee = pin(path[7]!, side, layer);
  const root = pin(path[1]!, side, layer);
  const bracket = pt(2930, side * 195, layer * 342);
  y.alloy.bar(
    graphite,
    pt(2821, side * 155, layer * 333),
    pt(3046, side * 167, layer * 333),
    125,
    8,
  );
  y.alloy.bar(
    titanium,
    pt(2907, side * 139, layer * 352),
    pt(2950, side * 139, layer * 352),
    136,
    8,
  );
  y.alloy.revolve(
    steel,
    [
      [-56, 0],
      [-56, 43],
      [-46, 54],
      [46, 54],
      [56, 43],
      [56, 0],
    ],
    10,
    { origin: pt(2930, side * 166, layer * 417) },
  );
  stay(y, bracket, pt(1034, side * 494, layer * 578), 26);
  stay(y, root, knee.clone().add(pt(0, side * 55, -layer * 74)), 17);
  for (const [j, s] of [1430, 2230, 3180].entries()) {
    const start = pt(2946 + 75 * (2 - j), side * 191, layer * (335 + j * 28));
    const z = layer * (498 + j * 10);
    const anchor = arcPoint(side * s, -999, z);
    const foot = arcPoint(side * s, -940, z);
    const clevis = arcPoint(side * s, -1051, z);
    y.alloy.bar(0x757d7d, foot, clevis, 84, 12);
    y.enamel.bar(limestone, anchor, arcPoint(side * s, -1021, z), 94, 12);
    y.alloy.revolve(
      steel,
      [
        [-89, 0],
        [-89, 32],
        [-82, 43],
        [82, 43],
        [89, 32],
        [89, 0],
      ],
      10,
      { origin: clevis },
    );
    stay(y, start, clevis, j === 2 ? 22 : 18);
  }
}

export function suspension(y: Yard) {
  for (const s of [-1, 1])
    for (const z of [-1, 1]) {
      rail(y, s, z);
      cables(y, s, z);
    }
  lattice(y);
}
