import { BufferGeometry, Group, Matrix4, Mesh } from 'three/webgpu';
import type { Point, ShipContext } from './spec';
import type { Coatings } from './sky-gate-finish';
import { proximity } from './proximity';
import { plantRows } from './sky-gate-botany';
import { treeForks } from './sky-gate-beds';
import { Works, ivory, slate, span, turn } from './sky-gate-works';
import { ground, parapet, type Route } from './sky-gate-walks';
import { type Address, manor, brass, bronze, limestone } from './sky-gate-manor';
import { station } from './sky-gate-halls';
import { house, vaultedHall } from './sky-gate-orangerie';
import { quay, seatBays, seatBed, seatingAreas, squares } from './sky-gate-quays';
import { tower } from './sky-gate-clock';
import { spanX } from './sky-gate-span';

export const arcades = [
  [157, -1047, 288],
  [111, 2023, 90],
  [1515, 3016, 72],
  [1581, 3016, 72],
] as const;
export const pierCount = (r: number) => Math.ceil(r / 7.4);
export const arcadeSection = { halfSpan: spanX(8), crown: 6.09, rise: 0.98, beamTop: 5.075 };

const chamfer = [
  [-0.84, -1],
  [0.84, -1],
  [1, -0.84],
  [1, 0.84],
  [0.84, 1],
  [-0.84, 1],
  [-1, 0.84],
  [-1, -0.84],
  [-0.84, -1],
] as const;
const cheek = chamfer.map((_, i) => i);
const champagne = 0xd2ad74;
const paleGold = 0xeed6aa;
const brushed = () => [0, -41 * 912] as const;
const enamel = () => [0, -42 * 912] as const;
const shaft = span(0, turn, 16);
const column = [
  [0.292, 0.146, 0xcab89f],
  [0.391, 0.146, ivory],
  [4.541, 0.143, 0xede4d6],
  [4.61, 0.143, 0xe5cfa9],
  [4.615, 0.143, bronze],
  [4.629, 0.151, ivory],
  [4.783, 0.232, 0xffedce],
  [4.805, 0.226, brass],
] as const;

function bolt(w: Works, seat: Route, r: number) {
  w.skin(
    'copper',
    (_, i) => (i === 0 ? 0x8d7552 : i === 1 ? paleGold : champagne),
    span(0, turn, 6),
    [0, 1, 2],
    (a, i) => {
      const d = i === 2 ? 0 : r;
      return seat(Math.cos(a) * d, Math.sin(a) * d, i ? r * 0.72 : 0);
    },
    brushed,
  );
}

function pier(w: Works, x: number) {
  const stone = (a: number, h: number, r: number): Point => [
    x + r * Math.sin(a),
    h,
    r * Math.cos(a),
  ];
  w.skin(
    'copper',
    (_, i) => column[i]![2],
    shaft,
    column.map((_, i) => i),
    (a, i) => stone(a, column[i]![0], column[i]![1]),
    enamel,
  );
  w.skin('copper', 0xcdac7b, shaft, [0.226, 0.123], (a, r) => stone(a, 4.805, r), brushed);
  w.skin(
    'copper',
    (_, i) => [0x927653, paleGold, champagne, 0x8b6b40][i]!,
    cheek,
    [0, 1, 2, 3],
    (j, i) => {
      const [u, v] = chamfer[j]!;
      const d = i === 3 ? 0.114 : i === 2 ? 0.206 : 0.21;
      return [x + u * d, i === 0 ? 0.068 : i === 1 ? 0.079 : 0.084, v * d];
    },
    brushed,
  );
  w.skin(
    'copper',
    (_, h) => (h === 0.084 ? 0x896b42 : champagne),
    shaft,
    [0.084, 0.292],
    (a, h) => stone(a, h, h === 0.084 ? 0.178 : 0.169),
    brushed,
  );
  w.skin(
    'copper',
    paleGold,
    shaft,
    [0, 1],
    (a, k) => stone(a, 0.292 + k * 0.004, k ? 0.145 : 0.169),
    brushed,
  );
  for (const s of [-1, 1])
    for (const t of [-1, 1]) {
      bolt(w, (p, q, d) => [x + s * 0.173 + p, 0.084 + d, t * 0.173 + q], 0.019);
    }
}

function knuckle(w: Works, [x, y, z]: Point) {
  const at = (a: number, r: number, d: number): Point => [
    x + r * Math.cos(a),
    y + r * Math.sin(a),
    z + d,
  ];
  w.skin('copper', 0xc9a264, shaft, [-0.095, 0.095], (a, d) => at(a, 0.102, d), brushed);
  for (const s of [-1, 1]) {
    w.skin(
      'copper',
      (_, r) => (r > 0.072 ? 0xe3c492 : 0xac874f),
      shaft,
      [0.102, 0.067],
      (a, r) => at(a, r, s * 0.095),
      brushed,
      s < 0,
    );
    w.skin(
      'copper',
      (_, i) => (i === 0 ? 0x584939 : 0x998978),
      shaft,
      [0, 1],
      (a, i) => at(a, i ? 0 : 0.067, s * (0.095 + i * 0.005)),
      brushed,
      s < 0,
    );
    bolt(w, (p, q, d) => [x + p, y + q, z + s * (0.095 + d)], 0.04);
  }
}

function tie(w: Works, foot: Route, apex: Point) {
  const pin = foot(3.635, 0.249, 0);
  const dx = apex[0] - pin[0],
    dy = apex[1] - pin[1];
  const len = Math.hypot(dx, dy);
  const at = (i: number, d: number): Point => {
    const [u, v] = chamfer[i]!;
    return [
      pin[0] + (dx * d - dy * u * 0.076) / len,
      pin[1] + (dy * d + dx * u * 0.076) / len,
      pin[2] + 0.066 * v,
    ];
  };
  w.skin(
    'copper',
    (i) => (i % 4 === 1 || i % 4 === 2 ? 0x435e74 : 0x2c4051),
    cheek,
    [0, len],
    at,
    enamel,
  );
  const gusset = (j: number, k: number) => {
    const [u, v] = chamfer[j]!;
    const r = k === 0 ? 1 : k === 1 ? 0.938 : 0;
    return foot(3.635 + 0.2 * u * r, k ? 0.174 : 0.078, 0.093 * v * r);
  };
  w.skin('copper', (_, k) => (k ? champagne : 0x938066), cheek, [0, 1], gusset, brushed);
  w.skin('copper', paleGold, cheek, [1, 2], gusset, brushed);
  for (const s of [-1, 1]) bolt(w, (p, q, d) => foot(3.635 + 0.149 * s + p, 0.174 + d, q), 0.019);
  w.beam('copper', champagne, apex, [apex[0], apex[1] + 0.143, apex[2]], 0.156, 0.151);
  for (const p of [pin, apex]) knuckle(w, p);
}

function luminaire(w: Works, x: number, y: number, from: number, to: number) {
  const z0 = from + 0.303,
    z1 = to - 0.303;
  for (const s of [-1, 1]) {
    w.skin(
      'ceramic',
      (_, i) => [0xb08f61, 0xffedc9, 0xbdaa8a, 0x77604b][i]!,
      [z0, z1],
      [0, 1, 2, 3],
      (z, i) => [x + s * [0.045, 0.058, 0.147, 0.161][i]!, y + [0, -0.016, -0.016, 0.021][i]!, z],
      undefined,
      s < 0,
    );
  }
  for (let i = 0; i < 4; i++) {
    const left = z0 + ((z1 - z0) * i) / 4 + 0.053;
    const right = z0 + ((z1 - z0) * (i + 1)) / 4 - 0.053;
    w.skin(
      'light',
      (_, d) => (d === 0 ? 0xffdfa4 : 0xbc8756),
      [left, right],
      [-0.048, 0, 0.048],
      (z, d) => [x + d, y - 0.004, z],
    );
  }
}

function endPlate(w: Works, x: number) {
  const y = arcadeSection.beamTop - 0.135;
  const lip = [
    [0.151, 1, bronze],
    [0.181, 0.94, champagne],
    [0.181, 0.86, paleGold],
    [0.163, 0.8, 0x907755],
    [0.163, 0, 0xb59871],
  ] as const;
  w.skin(
    'copper',
    (_, i) => lip[i]![2],
    cheek,
    [0, 1, 2, 3, 4],
    (j, i) => {
      const [a, b] = chamfer[j]!;
      const [d, k] = lip[i]!;
      return [x + 0.17 * a * k, y + 0.135 * b * k, d];
    },
    brushed,
  );
  for (const s of [-1, 1])
    for (const h of [-1, 1])
      bolt(w, (p, q, d) => [x + s * 0.096 + p, y + h * 0.068 + q, 0.163 + d], 0.022);
}

const { halfSpan, crown, rise, beamTop } = arcadeSection;
const vault = [-1, -0.945, ...span(-0.75, 0.75, 12), 0.945, 1];
const spring = (a: number) => crown - rise * a * a;
const soffit = (a: number) => Math.max(-0.28, beamTop - spring(a));

function brace(x: number, y: number, z: number, s: number) {
  const end = (top: boolean, d: number): Point => [
    x + s * (top ? halfSpan * 0.5 : halfSpan - 0.249),
    y + (top ? spring(0.5) - 0.365 : 3.635) + d,
    z,
  ];
  return [end(false, -0.061), end(false, 0.061), end(true, 0.061), end(true, -0.061)] as const;
}

function portal(w: Works) {
  const tile = (a: number, d: number, h: number): Point => [halfSpan * a, spring(a) + h, d];
  for (const d of [-1, 1]) {
    w.skin(
      'copper',
      (_, t) => (t === 0 ? 0x967c5d : t === 1 ? 0xd6ba87 : t < 0.5 ? 0xe4ddcf : ivory),
      vault,
      [0, 0.09, 0.91, 1],
      (a, t) => tile(a, d * (t === 0 || t === 1 ? 0.107 : 0.12), (1 - t) * soffit(a) + t * 0.067),
      enamel,
      d < 0,
    );
    for (const c of [-0.75, 0, 0.75]) {
      w.skin(
        'copper',
        (a) => (a === c ? 0x524939 : 0xb9a686),
        [c - 0.004, c, c + 0.004],
        [0, 1],
        (a, t) => tile(a, d * (a === c ? 0.124 : 0.119), (1 - t) * soffit(a) + t * 0.067),
        brushed,
        d < 0,
      );
    }
  }
  for (const s of [-1, 1]) {
    const col = halfSpan * s;
    pier(w, col);
    tie(w, (h, inset, d) => [col - s * inset, h, d], tile(s * 0.5, 0, -0.365));
  }
}

function arcade(w: Works, x: number, y: number, z: number, r: number) {
  const posts = span(-r, r, pierCount(r));
  const tile = (a: number, b: number, raise = 0): Point => [
    x + halfSpan * a,
    y + spring(a) + raise,
    z + b,
  ];
  w.skin(
    'pavilion',
    0x93c2c1,
    vault,
    posts,
    tile,
    (a, b) => [((a + 1) * 1.5 * 1248) / 112, ((((b + r) * pierCount(r) * 3) / r) * 912) / 84],
    true,
  );
  const pad = halfSpan + 0.294;
  const path = r + 0.294;
  w.skin(
    'paving',
    0xdac9aa,
    [-path - 0.552, -path, ...posts, path, path + 0.552],
    [-pad - 0.552, -pad, pad, pad + 0.552],
    (u, d) => [x + d, y + (Math.abs(d) > pad || Math.abs(u) > path ? 0 : 0.046), z + u],
  );
  for (const u of posts) {
    w.skin(
      'ceramic',
      ivory,
      vault,
      [-0.107, 0.107],
      (a, d) => tile(a, u + d, 0.067),
      undefined,
      true,
    );
    w.skin('ceramic', ivory, vault, [0, 1], (a, t) => tile(a, u, t ? 0.067 : soffit(a)));
    w.skin('alloy', champagne, vault, [-0.107, 0.107], (a, d) => tile(a, u + d, soffit(a)));
  }
  for (const s of [-1, 1]) {
    const a = x + halfSpan * s;
    w.block('alloy', 0xb19b7d, a, y + beamTop - 0.135, z, 0.34, 0.27, 2 * r + 0.31);
    w.block('alloy', slate, a + s * 0.036, y + beamTop + 0.03, z, 0.15, 0.06, 2 * r + 0.252);
    w.block('alloy', champagne, a + s * 0.046, y + beamTop + 0.086, z, 0.238, 0.052, 2 * r + 0.276);
    w.skin(
      'teak',
      ivory,
      posts,
      [4.9, 7.27],
      (u, d) => [x + spanX(s * d), y + 0.065, z + u],
      undefined,
      s < 0,
    );
    w.skin('trim', champagne, posts, [7.27, 7.312], (u, d) => [
      x + spanX(s * d),
      y + (d === 7.27 ? 0.065 : 0.046),
      z + u,
    ]);
    for (const [i, b] of posts.entries()) {
      w.block('trim', 0x967554, a, y + 0.029, z + b, 0.432, 0.078, 0.432);
      w.barrel('ceramic', ivory, a, z + b, y + 0.068, 0.137, y + 4.805, 0.137, 6);
      w.quad('ceramic', slate, ...brace(x, y, z + b, s));
      if (i > 0) luminaire(w, a, y + 4.796, z + posts[i - 1]!, z + b);
    }
  }
}

function waterCourt(w: Works, z: number, r: number) {
  const y = ground;
  const run = span(z - r, z + r, 32);
  const width = 48;
  quay(w, z, r);
  w.block('ceramic', ivory, 0, y + 0.63, z, 2 * width + 5, 1.42, 2 * r + 3);
  w.skin('basin', 0x93bdb7, [-width, width], run, (x, u) => [x, y + 1.42, u], undefined, true);
  for (const s of [-1, 1]) {
    w.block('ceramic', limestone, s * (width + 1.1), y + 1.42, z, 2.35, 0.4, r * 2 + 3);
    w.block('alloy', brass, 0, y + 1.42, z + s * (r + 0.62), 2 * width, 0.39, 1.23);
  }
  const bridge: Route = (t, h, d) => [t * 64, y + h + 5.14 * (1 - t * t), z + d];
  const side = span(-1, 1, 24);
  for (const sign of [-1, 1]) {
    const edge: Route = (t, h, d) => bridge(t, h, sign * (7.3 + d));
    parapet(w, edge, side, true);
    w.skin('ceramic', ivory, side, [-2, 0.04], (t, h) => edge(t, h, 0));
    w.skin('alloy', bronze, side, [-1.55, -1.1], (t, h) => edge(t, h, 0.041));
  }
  w.skin('paving', 0xccb18c, side, [-7.3, 7.3], (t, d) => bridge(t, 0, d), undefined, true);
  w.skin('ceramic', slate, side, [-7.3, 7.3], (t, d) => bridge(t, -2, d));
}

type Lot = Address &
  (
    | { use: 'station' }
    | { use: 'hall'; lobes: number }
    | { use: 'hotel'; levels: number; plaster?: number }
    | { use: 'tower'; scale: number }
  );

const lots: Lot[] = [];
function hotel(
  x: number,
  y: number,
  z: number,
  half: number,
  run: number,
  levels: number,
  plaster = limestone,
) {
  lots.push({ use: 'hotel', x, y, z, half, run, levels, plaster });
}
function hall(x: number, y: number, z: number, half: number, run: number, lobes: number) {
  lots.push({ use: 'hall', x, y, z, half, run, lobes });
}
function depot(x: number, y: number, z: number, half: number, run: number) {
  lots.push({ use: 'station', x, y, z, half, run });
}
function clock(x: number, y: number, z: number, scale: number) {
  lots.push({ use: 'tower', x, y, z, scale, half: 66 * scale, run: 66 * scale });
}

depot(0, ground, -1047, 106, 319);
hotel(121, ground, -390, 44, 189, 3);
depot(-124, ground, -398, 32, 132);
clock(-128, ground, -127, 0.65);
hall(127, ground, 113, 49, 168, 2);
hotel(-119, ground, 211, 45, 176, 2, 0xb8866c);
hotel(124, ground, 586, 48, 154, 2, 0xd9c3a0);
hall(-123, ground, 609, 46, 136, 1);
hall(0, ground, 1608, 145, 245, 3);

for (const s of [-1, 1]) {
  hotel(1150 * s, ground, -3353, 127, 73, 4, s < 0 ? 0xc6a586 : 0xe2d3b2);
  hall(1480 * s, ground, -3330, 106, 64, 3);
  if (s === 1) clock(853, ground, -3358, 0.73);
  else depot(-815, ground, -3355, 62, 56);
  depot(s * 918, ground, 2893, 105, 55);
  hall(s * 1244, ground, 2937, 91, 53, 2);
}

hotel(-1460, 210, -1551, 130, 186, 5);
hall(-1567, 210, -997, 127, 187, 3);
clock(-1660, 210, -1412, 0.749);
clock(1351, 98, -1520, 0.99);
hotel(1590, 98, -1501, 123, 200, 4, 0xb79577);
depot(1585, 98, -897, 111, 170);
hall(-1645, 322, 645, 103, 244, 2);
hotel(1393, 210, 703, 166, 227, 5, 0xb9896a);
clock(1698, 210, 632, 0.816);
depot(1582, 210, 2172, 108, 117);

depot(-1299, 210, -2080, 99, 224);
hall(-1523, 210, -2502, 113, 100, 2);
hall(1442, 98, -2141, 85, 238, 2);
depot(-1429, 322, 1164, 48, 109);
hall(-1490, 322, 1990, 60, 122, 2);
hall(1282, 210, 1263, 39, 134, 1);

export const parcels: readonly Lot[] = lots;
export const conservatories = parcels.filter((p) => p.use === 'hall');
export const enclosures = conservatories.map((p) => house(p, p.lobes));

export function arcadeDetails(ctx: ShipContext, paint: Coatings) {
  const group = new Group();
  const template = (build: (w: Works) => void) => {
    const w = new Works();
    build(w);
    const { children } = w.finish(ctx, paint);
    const mesh = children.find(
      (n): n is Mesh<BufferGeometry> => n instanceof Mesh && n.geometry instanceof BufferGeometry,
    );
    if (!mesh || children.length !== 1) throw new Error('Expected a single arcade finish');
    return mesh.geometry;
  };
  const frame = template(portal);
  const ends = template((w) => {
    endPlate(w, -halfSpan);
    endPlate(w, halfSpan);
  });
  const caps: Matrix4[] = [];
  for (const s of [-1, 1])
    for (const [draft, z, r] of arcades) {
      const x = s * spanX(draft);
      const poses = span(-r, r, pierCount(r)).map((u) =>
        new Matrix4().makeTranslation(x, ground, z + u),
      );
      group.add(proximity(ctx, 'Sky Gate • arcade frame', frame, paint.copper, poses, 188, 7));
      caps.push(
        new Matrix4().makeRotationY(Math.PI).setPosition(x, ground, z - r),
        new Matrix4().makeTranslation(x, ground, z + r),
      );
    }
  group.add(proximity(ctx, 'Sky Gate • arcade closure', ends, paint.copper, caps, 136, 1));
  group.add(plantRows(ctx, paint, plantingRuns()));
  const groves = enclosures.flatMap(({ banks }) => banks.map(({ trees }) => trees));
  group.add(treeForks(ctx, paint, groves));
  return group;
}

function* plantingRuns() {
  for (const { banks, bank } of enclosures) {
    for (const { front } of banks) yield [bank.map(front)];
  }
  for (const [x, y, z, r, gap] of seatingAreas)
    for (const s of [-1, 1]) {
      const n = seatBays(r),
        pitch = (2 * r) / n;
      yield Array.from({ length: n }, (_, i) => {
        const [half, radius] = seatBed(x, z, i, s, pitch);
        const length = half - 0.6 * radius - 0.38;
        return [-length, length].map((u): Point => [
          spanX(x + s * gap) + s * (1.37 - 0.51),
          y + 0.64,
          z - r + (i + 0.5) * pitch + u,
        ]);
      });
    }
}

export function coveredMarkets(w: Works) {
  w.cantilever(0, () => {
    for (const s of [-1, 1]) for (const [x, z, r] of arcades) arcade(w, s * spanX(x), ground, z, r);
  });
}

export function neighbourhoods(w: Works) {
  for (const p of parcels) {
    switch (p.use) {
      case 'station':
        station(w, p);
        break;
      case 'hotel':
        manor(w, p, p.levels, p.plaster);
        break;
      case 'tower':
        tower(w, p.x, p.y, p.z, p.scale);
        break;
      case 'hall':
        vaultedHall(w, p, p.lobes, conservatories.indexOf(p));
        break;
    }
  }
  squares(w);
  coveredMarkets(w);
  waterCourt(w, -303, 295);
  waterCourt(w, 433, 338);
}
