import { poolEntry } from './pool-entry';
import { bearing, plateThickness, seating, skirting } from './shell-laminate';
import { hallEnd, hallWidth } from './gallery-plan';
import { expansionJoints, gallery, seal } from './glass-walk';
import { easedEdge, groutWidth, pavingPlan } from './paving';
import { wallLamp } from './shell-lamp-volume';
import { wingPost } from './shell-dimensions';
import {
  type Shell,
  type Point,
  type Stock,
  bronze,
  edge,
  gasket,
  joint,
  reveal,
  satin,
  slab,
} from './shell-parts';

const liner: Stock = ['tile', 0xaabeb9, 0.214, 0.02];
const grout: Stock = ['stone', 0x817969, 0.76, 0];
const lipLight: Stock = ['light', 0xffe6bd, 0, 0, 1.18];

function paving(
  b: Shell,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  cols: number,
  rows: number,
  stone: Stock = slab,
) {
  const w = (x1 - x0) / cols;
  const d = (z1 - z0) / rows;
  b.block(grout, [(x0 + x1) / 2, -0.066, (z0 + z1) / 2], [x1 - x0, 0.117, z1 - z0]);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const x = x0 + (i + 0.5) * w,
        z = z0 + (j + 0.5) * d;
      const variation = Math.sin(181.51 * x + 324.267 * z);
      b.block(
        stone,
        [x, -0.023, z],
        [w - groutWidth, 0.046, d - groutWidth],
        easedEdge,
        0.965 + variation * 0.048,
      );
    }
}

function galleryFrame(b: Shell) {
  const { outside, inside, front, rear, rib, apron, outerShoe, thickness, join } = gallery;
  const left = outside + outerShoe,
    right = inside - apron;
  const width = right - left,
    x = (left + right) / 2;
  const span = rear - front,
    z = (front + rear) / 2;

  function shoe(side: boolean, line: number, sense: number, shoulder: number) {
    function seat(stock: Stock, out: number, y: number, w: number, h: number, fillet = 0) {
      const at = line + out * sense;
      b.block(stock, side ? [at, y, z] : [x, y, at], side ? [w, h, span] : [width, h, w], fillet);
    }
    seat(reveal, shoulder / 2, -0.127, shoulder, 0.246, 0.003);
    seat(bronze, shoulder / 2, -0.003, shoulder, 0.005, 0.001);
    seat(gasket, 0.0033, -0.001, 0.0066, 0.002);
    seat(satin, 0.0105, -0.0008, 0.005, 0.0018, 0.0007);
    seat(gasket, -0.0175, -thickness - 0.004, 0.035, 0.008, 0.001);
    seat(reveal, -0.016, -thickness - 0.028, 0.042, 0.04, 0.004);
    seat(bronze, -0.035, -thickness - 0.013, 0.004, 0.009, 0.001);
  }
  shoe(true, left, -1, left + 7.2);
  shoe(true, right, 1, apron);
  shoe(false, front + apron, -1, apron);
  shoe(false, rear - apron, 1, apron);
  for (const at of expansionJoints) {
    b.block(gasket, [x, -thickness / 2, at], [width, thickness, seal * 2]);
    b.block(satin, [x, -thickness - 0.007, at], [width, 0.014, 0.044], 0.002);
    b.block(reveal, [x, -thickness - 0.032, at], [width, 0.036, 0.019], 0.002);
    b.block(satin, [x, 0.0001, at], [width, 0.0006, 0.006]);
  }
  const heel = wingPost.anchor + wingPost.depth;
  for (const station of [-rib, rib]) {
    b.block(reveal, [x, -thickness - 0.109, station], [width, 0.178, 0.036], 0.004);
    b.block(bronze, [x, -thickness - 0.203, station], [width, 0.017, 0.072], 0.003);
    b.block(satin, [x, -thickness - 0.022, station], [width, 0.027, 0.084], 0.003);
    b.block(gasket, [x, -thickness - 0.004, station], [width, 0.009, 0.082], 0.001);
    b.block(gasket, [x, -thickness / 2, station], [width, thickness, join * 2]);
    b.block(bronze, [x, -0.0018, station], [width, 0.004, 0.021], 0.001);
    b.block(reveal, [heel - 0.036, 0.004, station], [0.192, 0.008, 0.289], 0.003);
    b.block(satin, [heel + 0.03, 0.0085, station], [0.052, 0.004, 0.267], 0.001);
    for (const sign of [-1, 1]) {
      b.block(satin, [x, -0.0002, station + sign * 0.0117], [width, 0.0011, 0.0024]);
      const pin = station + sign * 0.09,
        u = heel + 0.029;
      b.rod(bronze, [u, 0.0103, pin], [u, 0.0115, pin], 0.011, 24);
      b.rod(joint, [u, 0.0114, pin], [u, 0.0119, pin], 0.0043, 6);
    }
  }
}

const slate: Stock = ['stone', 0x897465, 0.46, 0];
export function apronExtension(b: Shell) {
  paving(b, -7.2, hallWidth, hallEnd, -10, 21, 3, slate);
  b.block(grout, [8.67, -0.062, 0], [2.94, 0.117, 20]);
}
function deck(b: Shell, walkway: boolean) {
  const [port, starboard, forward, rear] = pavingPlan(walkway);
  const stone = walkway ? slate : slab;
  for (const cut of port) paving(b, ...cut, stone);
  if (walkway) {
    galleryFrame(b);
    apronExtension(b);
  }
  for (const cut of starboard) paving(b, ...cut, stone);
  if (walkway) b.block(grout, [6.66, -0.062, 0], [1.08, 0.117, 20]);
  for (const cut of rear) paving(b, ...cut, stone);
  for (const cut of forward) paving(b, ...cut, stone);
}

const crossSection: readonly [number, number, number][] = [
  [0, -0.06, 0.58],
  [0, -0.014, 0.75],
  [0.0015, -0.007, 0.89],
  [0.005, -0.003, 0.96],
  [0.012, 0, 1],
  [0.058, 0, 1],
  [0.061, -0.0024, 0.53],
  [0.064, 0, 1],
  [0.074, 0, 1],
  [0.077, -0.0024, 0.53],
  [0.08, 0, 1],
  [0.09, 0, 1],
  [0.093, -0.0024, 0.53],
  [0.096, 0, 1],
  [0.315, 0, 1],
  [0.32, -0.003, 0.86],
  [0.32, -0.06, 0.52],
];

function border(b: Shell, side: boolean, s: number) {
  const at = (along: number, y: number, out: number): Point =>
    side ? [s * (3.8 + out), y, along] : [along, y, (s < 0 ? -9 : 6) + out * s];
  const size = (length: number, h: number, w: number): Point =>
    side ? [w, h, length] : [length, h, w];
  const start = side ? -9 : -4.12;
  const length = side ? 15 : 8.24;
  const steps = side ? 15 : 8;
  const span = length / steps;
  const mid = start + length / 2;
  b.block(grout, at(mid, -0.05, 0.162), size(length, 0.092, 0.312));
  for (let i = 0; i < steps; i++) {
    const u = start + i * span + 0.0019,
      v = u + span - 0.0038;
    const value = 0.973 + 0.029 * Math.cos(i * 57.76 + s * length);
    const grain = 3.12 * Math.sin(u * 36.33 + length * s);
    let run = -grain;
    for (let k = 1; k < crossSection.length; k++) {
      const [x0, y0, a] = crossSection[k - 1]!;
      const [x1, y1, c] = crossSection[k]!;
      const p = at(u, y0, x0),
        q = at(v, y0, x0),
        r = at(v, y1, x1),
        t = at(u, y1, x1);
      b.face(
        edge,
        (side ? s : -s) > 0 ? [p, q, r, t] : [q, p, t, r],
        (value * (a + c)) / 2,
        grain,
        run,
      );
      run += Math.hypot(x1 - x0, y1 - y0);
    }
  }

  const drain = side ? 15.64 : 8.4;
  b.block(joint, at(mid, -0.057, 0.36), size(drain, 0.081, 0.08));
  for (const offset of [0.324, 0.396]) {
    b.block(bronze, at(mid, -0.011, offset), size(drain, 0.021, 0.008), 0.001);
  }
  b.block(reveal, at(mid, -0.01, 0.36), size(drain, 0.015, 0.037), 0.0018);
  b.block(satin, at(mid, -0.002, 0.36), size(drain, 0.003, 0.026), 0.001);
  const bridges = Math.round(drain / 0.32);
  for (let n = 0; n < bridges; n++) {
    const u = mid + drain * ((n + 0.5) / bridges - 0.5);
    b.block(bronze, at(u, -0.012, 0.36), size(0.018, 0.012, 0.077));
  }
}

function poolLights(
  b: Shell,
  side: boolean,
  s: number,
  at: (u: number, h: number, inset: number) => Point,
) {
  const { pitch, end, y, bezel, lens, proud, color, gain } = wallLamp;
  const rim: Stock = ['light', 0x65ded4, 0, 0, 1.1];
  const core: Stock = ['light', color, 0, 0, gain];
  const steps: readonly [Stock, number, number][] = [
    [gasket, bezel, 0.005],
    [bronze, 0.091, 0.015],
    [satin, 0.076, 0.018],
    [reveal, 0.069, 0.013],
    [rim, 0.067, 0.022],
    [rim, lens, proud],
  ];
  for (const u of side ? [-1.5 - pitch, -1.5, -1.5 + pitch] : [-end, end]) {
    const ring = (i: number, r: number, z: number) => {
      const a = ((i * Math.PI) / 16) * (side ? s : -s);
      return at(u + r * Math.cos(a), y + r * Math.sin(a), z);
    };
    let r: number = bezel,
      z = -0.001;
    for (const [material, r1, z1] of steps) {
      for (let i = 0; i < 32; i++) {
        b.face(material, [ring(i, r, z), ring(i + 1, r, z), ring(i + 1, r1, z1), ring(i, r1, z1)]);
      }
      r = r1;
      z = z1;
    }
    b.rod(core, at(u, y, 0.017), at(u, y, proud), lens, 32);
    for (let i = 0; i < 3; i++) {
      const angle = (i * Math.PI * 2) / 3;
      const x = u + 0.083 * Math.sin(angle);
      const h = y + 0.083 * Math.cos(angle);
      b.rod(bronze, at(x, h, 0.015), at(x, h, 0.0177), 0.0044, 12);
      b.rod(gasket, at(x, h, 0.0176), at(x, h, 0.018), 0.0019, 6);
    }
  }
}

function facing(b: Shell, side: boolean, s: number, bottom: number) {
  const at = (u: number, h: number, inset: number): Point =>
    side ? [s * (3.8 - inset), h, u] : [u, h, (s < 0 ? -9 : 6) - s * inset];
  const size = (length: number, h: number, w: number): Point =>
    side ? [w, h, length] : [length, h, w];
  const mid = side ? -1.5 : 0;
  const span = side ? 15 : 7.6;
  const half = (span * (side ? -s : s)) / 2;
  const low = bottom + skirting;
  const high = -0.06;
  b.face(
    liner,
    [
      at(mid + half, low, 0),
      at(mid - half, low, 0),
      at(mid - half, high, 0),
      at(mid + half, high, 0),
    ],
    side ? (s < 0 ? 0.78 : 1) : 0.85,
  );
  const panel = (inset: number) =>
    [
      at(mid + half, bottom, inset),
      at(mid - half, bottom, inset),
      at(mid - half, high, inset),
      at(mid + half, high, inset),
    ] as const;
  const inner = panel(-0.002),
    outer = panel(-0.204);
  b.face(gasket, [outer[3], outer[2], outer[1], outer[0]]);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    b.face(gasket, [inner[i]!, outer[i]!, outer[j]!, inner[j]!]);
  }
  b.face(gasket, [inner[0], inner[1], at(mid - half, low, -0.002), at(mid + half, low, -0.002)]);
  b.block(reveal, at(mid, -0.058, -0.005), size(span, 0.011, 0.022), 0.002);
  b.block(bronze, at(mid, -0.0645, 0.001), size(span, 0.004, 0.011));
  poolLights(b, side, s, at);
  for (const u of side ? [-7.55, -3.08, 1.86] : [-2.48, 2.48]) {
    b.block(bronze, at(u, -0.285, 0.003), size(0.186, 0.048, 0.009), 0.004);
    b.block(gasket, at(u, -0.285, 0.008), size(0.152, 0.019, 0.004), 0.0016);
  }

  const rim = side ? 15 : 7.6 - seating * 2;
  const seat = bottom - plateThickness;
  const spanBelow = side ? 15 : 7.6 - bearing * 2;
  b.block(reveal, at(mid, seat - 0.084, bearing / 2), size(spanBelow, 0.132, bearing), 0.009);
  b.block(
    gasket,
    at(mid, seat - 0.009, (bearing - 0.008) / 2),
    size(spanBelow, 0.018, bearing - 0.008),
    0.003,
  );
  b.block(bronze, at(mid, seat - 0.034, bearing - 0.007), size(spanBelow, 0.018, 0.018), 0.002);
  b.block(joint, at(mid, seat + 0.052, 0.012), size(span, 0.112, 0.049), 0.004);
  b.block(gasket, at(mid, bottom + 0.004, seating / 2), size(rim, 0.012, seating), 0.003);
  b.block(bronze, at(mid, bottom + 0.016, 0.087), size(rim, 0.019, 0.108), 0.005);
  b.block(satin, at(mid, bottom + 0.013, 0.141), size(rim, 0.013, 0.009), 0.002);
  const seats = side ? 12 : 6;
  for (let j = 0; j < seats; j++) {
    const u = mid + rim * ((j + 0.5) / seats - 0.5);
    b.rod(reveal, at(u, bottom + 0.024, 0.091), at(u, bottom + 0.0265, 0.091), 0.014, 16);
    b.rod(satin, at(u, bottom + 0.026, 0.091), at(u, bottom + 0.029, 0.091), 0.009, 6);
    b.rod(joint, at(u, bottom + 0.028, 0.091), at(u, bottom + 0.0296, 0.091), 0.0048, 6);
  }
  b.block(reveal, at(mid, bottom + 0.046, 0.022), size(span, 0.076, 0.063), 0.008);
  b.block(gasket, at(mid, bottom + 0.111, 0.008), size(span, 0.063, 0.044), 0.003);
  b.block(bronze, at(mid, bottom + 0.148, 0.019), size(span, 0.047, 0.074), 0.008);
  b.block(satin, at(mid, bottom + 0.126, 0.048), size(span, 0.008, 0.014), 0.002);
  if (side)
    b.block(lipLight, at(mid, bottom + 0.105, 0.032), size(span - 0.18, 0.013, 0.005), 0.002);
  b.block(gasket, at(mid, bottom + 0.173, 0.001), size(span, 0.008, 0.019), 0.002);
}

export function poolDeck(b: Shell, walkway = false) {
  deck(b, walkway);
  for (const s of [-1, 1]) {
    border(b, true, s);
    border(b, false, s);
  }
}

export function basin(b: Shell, bottom: number, walkway = false) {
  poolDeck(b, walkway);
  if (walkway) poolEntry(b, bottom);
  for (const s of [-1, 1]) {
    facing(b, true, s, bottom);
    facing(b, false, s, bottom);
  }
  b.face(
    ['bottom', 0xffffff, 0, 0],
    [
      [-3.8, bottom, -9],
      [-3.8, bottom, 6],
      [3.8, bottom, 6],
      [3.8, bottom, -9],
    ],
  );
}
