import * as T from 'three/webgpu';
import type { VehicleContext } from '../index';
import {
  Joinery,
  ink,
  iron,
  steel,
  brass,
  walnut,
  leather,
  ivory,
  opal,
  warm,
  tint,
  carbon,
  type Stock,
} from './joinery';
import { starChart, signShop } from './signage';
import { archStations, doorLeaf, seats, station, type Screen } from './plan';
import { galleryMaterial } from './coating';
import { galleryTransfer } from './gallery-transfer';
import { fitStock } from './gallery-stock';
import { glaze } from './gallery-glazing';
import { escutcheon, inlay } from './gallery-inlay';
import { pendant } from './gallery-light';
import { cabinet, coves } from './gallery-craft';
import { cabinLeaf, handrail, readingBay, wallLight } from './gallery-metal';

const cyan: Stock = [0x7fd4eb, 0.32, 0, 0, 1.29];
const navy: Stock = [0x2f4344, 0.335, 0.23];
const stone: Stock = [0x91887a, 0.271, 0.036, 4];
const velvet: Stock = [0x244644, 0.713, 0.018, 2];
const bolster: Stock = [0x365f59, 0.73, 0.028, 2];
const light: Stock = [0xffd99f, 0.42, 0, 0, 2.4];

function deck(k: Joinery, x: number, z: number, w: number, d: number, h: number, floor: Stock) {
  k.block(ink, [x, -0.128, z], [w, 0.177, d]);
  const a = Math.ceil(w / 0.94),
    b = Math.ceil(d / 0.91),
    u = w / a,
    v = d / b;
  for (let i = 0; i < a; i++)
    for (let j = 0; j < b; j++) {
      k.block(
        tint(floor, 0.958 + 0.098 * Math.sin(i * 71 + j * 33.49)),
        [x - w / 2 + u * (i + 0.5), -0.024, z - d / 2 + v * (j + 0.5)],
        [u - 0.004, 0.048, v - 0.004],
        0.003,
      );
    }
  k.block(ink, [x, h + 0.1, z], [w, 0.2, d]);
  const n = Math.round(w / 0.324);
  for (let i = 0; i < n; i++) {
    const panel = w / n;
    k.block(
      i % 5 === 1 ? navy : carbon,
      [x - w / 2 + panel * (i + 0.5), h - 0.018, z],
      [panel - 0.013, 0.044, d],
      0.008,
    );
  }
}
function recess(k: Joinery, x: number, z: number, w: number, h: number, paint: Stock, trim: Stock) {
  k.block(ink, [x, h / 2, z], [w, h, 0.24]);
  const n = Math.max(1, Math.round(w / 0.91));
  for (let i = 0; i < n; i++) {
    const u = w / n;
    k.block(
      tint(paint, 0.968 + 0.065 * Math.sin(i * 1.27)),
      [x - w / 2 + u * (i + 0.5), h / 2, z],
      [u - 0.007, h, 0.302],
      0.005,
    );
  }
  for (const side of [-1, 1]) {
    k.block(iron, [x, 0.141, z + 0.16 * side], [w, 0.28, 0.104], 0.013);
    k.block(trim, [x, 0.234, z + 0.218 * side], [w, 0.031, 0.033], 0.008);
    k.block(iron, [x, 1.008, z + 0.158 * side], [w, 0.064, 0.029], 0.006);
    k.block(trim, [x, 1.015, z + 0.173 * side], [w, 0.009, 0.008], 0.002);
    k.block(iron, [x, h - 0.21, z + 0.156 * side], [w, 0.42, 0.073], 0.008);
  }
}
function portal(
  k: Joinery,
  x: number,
  z: number,
  half: number,
  h: number,
  color: Stock,
  width: number,
) {
  const w = half * 2;
  k.block(ink, [x, (h + width) / 2, z], [w + 0.42, width - h, 0.29]);
  for (const side of [-1, 1]) {
    k.block(iron, [x + side * (half + 0.105), h / 2, z], [0.31, h, 0.49], 0.042);
    k.block(steel, [x + side * (half + 0.061), h / 2, z], [0.185, h, 0.551], 0.028);
    k.block(ink, [x + side * (half + 0.032), h / 2, z], [0.061, h, 0.575], 0.011);
    k.block(color, [x + side * (half + 0.031), h / 2, z], [0.017, h - 0.465, 0.581], 0.006);
    for (const y of [0.2, 0.42, h - 0.29]) {
      k.block(brass, [x + side * (half + 0.079), y, z], [0.17, 0.016, 0.588], 0.005);
    }
    k.block(color, [x, h + 0.046, z + side * 0.218], [w - 0.138, 0.022, 0.055], 0.006);
  }
  k.block(iron, [x, h + 0.08, z], [w + 0.5, 0.201, 0.401], 0.036);
  k.block(steel, [x, 0.003, z], [w, 0.012, 0.488], 0.005);
  for (const a of [-1, 1]) k.block(ink, [x, 0.009, z + a * 0.105], [w, 0.009, 0.036]);
}

function rails(
  k: Joinery,
  x: number,
  start: number,
  end: number,
  h: number,
  stock: Stock,
  trim: Stock,
) {
  const length = end - start,
    z = (end + start) / 2;
  k.block(ink, [x, h / 2, z], [0.24, h, length]);
  const n = Math.max(2, Math.ceil(length / 0.62));
  for (let i = 0; i < n; i++) {
    const u = length / n;
    k.block(
      tint(stock, 0.98 + 0.055 * Math.cos(i * 3.45)),
      [x, h / 2, start + u * (i + 0.5)],
      [0.281, h, u - 0.007],
      0.006,
    );
  }
  for (const sign of [-1, 1]) {
    for (const y of [0.14, h - 0.18])
      k.block(iron, [x + sign * 0.15, y, z], [0.131, 0.29, length], 0.017);
    for (const y of [0.244, 0.915, h - 0.326])
      k.block(trim, [x + sign * 0.16, y, z], [0.09, 0.013, length], 0.004);
    k.block(warm, [x + sign * 0.197, h - 0.345, z], [0.041, 0.038, length - 0.05], 0.008);
  }
  handrail(k, x, start, end, trim);
}
function arches(k: Joinery, trim: Stock) {
  for (const z of archStations) {
    for (const side of [-1, 1]) {
      const x = side * 1.641;
      k.block(iron, [x, 1.404, z], [0.206, 2.817, 0.16], 0.031);
      k.block(trim, [x - side * 0.092, 1.37, z], [0.043, 2.614, 0.052], 0.011);
      const c = side * 0.987;
      k.hoop(iron, [c, 2.37, z], 0.638, 0.106, false, Math.PI / 2, side > 0 ? 0 : Math.PI / 2);
      k.hoop(trim, [c, 2.37, z], 0.533, 0.021, false, Math.PI / 2, side > 0 ? 0 : Math.PI / 2);
      wallLight(k, side, z, trim);
    }
    k.block(iron, [0, 3.008, z], [2, 0.211, 0.16], 0.041);
    k.block(trim, [0, 2.903, z], [1.986, 0.04, 0.05], 0.011);
  }
}
const shadeButton: Stock = [0x283f3b, 0.584, 0.044, 3];
function lounge(k: Joinery, wood: Stock, trim: Stock) {
  for (const b of seats) {
    const { x, z } = b,
      s = Math.sign(x);
    k.block(iron, [x, 0.094, z], [1.104, 0.188, 2.96], 0.037);
    k.block(trim, [x, 0.188, z], [1.133, 0.018, 3.006], 0.005);
    k.block(wood, [x, 0.251, z], [1.229, 0.115, 3.085], 0.019);
    for (let j = -1; j <= 1; j++) {
      const tz = z + j * 1.005;
      const face = (-s * Math.PI) / 2;
      k.block(velvet, [x - s * 0.161, 0.375, tz], [0.994, 0.153, 0.934], 0.057, 0, face);
      k.block(bolster, [x + s * 0.371, 0.746, tz], [0.997, 0.863, 0.247], 0.069, -0.136, face);
      k.block(velvet, [x + s * 0.182, 0.569, tz], [0.946, 0.216, 0.167], 0.064, -0.09, face);
      for (const d of [-1, 1]) {
        const button = tz + 0.248 * d;
        k.pin(
          shadeButton,
          [x + s * 0.284, 0.849, button],
          [x + s * 0.236, 0.849, button],
          0.018,
          12,
          0.013,
        );
        k.pin(trim, [x + s * 0.237, 0.849, button], [x + s * 0.232, 0.849, button], 0.009, 12);
        k.pin(
          velvet,
          [x + s * 0.221, 0.509, button + d * 0.204],
          [x + s * 0.304, 1.119, button + d * 0.204],
          0.0056,
          8,
        );
      }
      k.pin(
        bolster,
        [x - s * 0.627, 0.389, tz - 0.434],
        [x - s * 0.627, 0.389, tz + 0.434],
        0.004,
        8,
      );
      k.pin(
        velvet,
        [x + s * 0.299, 1.119, tz - 0.452],
        [x + s * 0.299, 1.119, tz + 0.452],
        0.0056,
        8,
      );
    }
    for (const side of [-1, 1]) {
      k.block(tint(leather, 0.62), [x, 0.497, z + side * 1.53], [1.201, 0.411, 0.137], 0.046);
      k.block(trim, [x, 0.705, z + side * 1.53], [1.104, 0.012, 0.11], 0.005);
      k.block(wood, [x, 0.719, z + side * 1.53], [1.076, 0.024, 0.112], 0.009);
      k.block(shadeButton, [x, 0.726, z + side * 1.53], [0.859, 0.035, 0.119], 0.014);
    }
    readingBay(k, s, trim);
  }
}

export function gallery(ctx: VehicleContext, parent: T.Group) {
  const room = new T.Group();
  parent.add(room);
  room.name = 'Transfer gallery';
  const k = new Joinery();
  const id = ctx.id,
    trim = id === 'nadir' || id === 'selene' ? steel : brass;
  const wood: Stock =
    id === 'corona'
      ? walnut
      : id === 'selene'
        ? [0x976542, 0.4, 0.023, 1]
        : id === 'sky-gate'
          ? [0x774c36, 0.387, 0.025, 1]
          : [0x5e4434, 0.42, 0.04, 1];
  const skin: Stock =
    id === 'sky-gate'
      ? [0x929999, 0.425, 0.474]
      : id === 'nadir'
        ? [0x657278, 0.46, 0.094]
        : id === 'corona'
          ? ivory
          : [0xcac0aa, 0.47, 0.065];
  const home = id === 'selene' ? 3.54 : 3.16;
  const labels = signShop(ctx.bag, room);
  const floorZ = id === 'selene' ? 3.52 : 3.102;
  deck(k, 0, (floorZ + 7.503) / 2, 3.82, 7.503 - floorZ, 3.21, stone);
  deck(k, 0, 10.286, 20.24, 5.565, 4.32, stone);
  for (const side of [-1, 1]) {
    rails(k, side * 1.916, 3.82, 7.62, 3.23, wood, trim);
    rails(k, side * 10.087, 7.44, 13.1, 4.32, skin, trim);
    recess(k, side * 5.973, 7.482, 8.284, 4.32, skin, trim);
    recess(k, side * 1.338, 3.822, 1.164, 3.26, wood, trim);
    k.block(iron, [side * 0.824, 1.222, (home + 3.94) / 2], [0.14, 2.445, 3.94 - home], 0.02);
    k.block(ink, [side * 0.909, 0.004, 5.758], [0.118, 0.009, 3.45]);
    k.block(trim, [side * 0.909, 0.009, 5.758], [0.036, 0.006, 3.45]);
  }
  k.block(ink, [0, 3.658, 7.51], [3.78, 1.376, 0.21]);
  k.block(wood, [0, 2.821, (home + 3.88) / 2], [1.66, 0.932, 3.88 - home]);
  portal(k, 0, 3.86, 0.76, 2.391, opal, 3.22);
  arches(k, trim);
  lounge(k, wood, trim);
  recess(k, -2.9205, 13.036, 14.351, 4.351, wood, trim);
  k.block(ink, [0, 1.959, 12.802], [4.143, 1.771, 0.194], 0.041);
  k.block(trim, [0, 1.96, 12.682], [4.021, 1.655, 0.055], 0.026);
  const chart = starChart(ctx.bag, room, 12.623, id);
  cabinet(k, trim);
  coves(k, trim);
  k.block(iron, [0, 0.431, 12.53], [4.584, 0.86, 0.845], 0.069);
  for (let i = 0; i < 39; i++)
    k.block(
      tint(wood, 0.86 + 0.082 * Math.sin(i * 4.11)),
      [(i - 19) * 0.114, 0.469, 12.082],
      [0.104, 0.769, 0.097],
      0.019,
    );
  k.block(trim, [0, 0.908, 12.47], [4.712, 0.107, 0.958], 0.041);
  k.block([0x756855, 0.235, 0.124, 4], [0, 0.967, 12.47], [4.711, 0.061, 0.948], 0.021);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    k.pin(
      trim,
      [1.807 * Math.sin(a), 4.283, pendant.z + 1.807 * Math.cos(a)],
      [pendant.radius * Math.sin(a), 3.533, pendant.z + pendant.radius * Math.cos(a)],
      0.019,
    );
  }
  for (const [y, r, stock] of [
    [pendant.y + 0.089, pendant.radius, trim],
    [pendant.y, pendant.radius, light],
    [pendant.y - 0.089, pendant.radius, trim],
    [pendant.lower, pendant.inner, warm],
    [pendant.lower + 0.063, pendant.inner, trim],
  ] as const)
    k.hoop(stock, [0, y, pendant.z], r, 0.048, true);
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12;
    k.pin(
      trim,
      [1.156 * Math.sin(a), 3.363, pendant.z + 1.156 * Math.cos(a)],
      [pendant.radius * Math.sin(a), 3.403, pendant.z + pendant.radius * Math.cos(a)],
      0.011,
    );
  }
  const liftX = station.liftX,
    end = station.liftEnd,
    liftHeight = 3.07;
  recess(k, 8.398, 13.036, 3.396, 4.351, wood, trim);
  portal(k, liftX, 13.055, 1.22, 2.713, cyan, 4.32);
  k.block(iron, [liftX, 3.285, 12.825], [3.331, 0.791, 0.165], 0.045);
  const overhead = labels.sign(
    [liftX, 3.285, 12.731],
    3.18,
    0.644,
    Math.PI,
    'TRANSFER',
    '01    /    DECK LIFT',
    '#83e3f3',
  );
  deck(k, liftX, (end + 13.074) / 2, 3.92, end - 13.074, liftHeight, carbon);
  for (const hand of [-1, 1]) {
    rails(k, liftX + hand * 1.922, 13, end, liftHeight, skin, steel);
    k.block(
      cyan,
      [liftX + hand * 1.406, liftHeight - 0.066, (13 + end) / 2],
      [0.043, 0.06, end - 13.17],
      0.009,
    );
    k.block(ink, [liftX + hand * 0.973, 0.006, 14.55], [0.108, 0.013, 2.86]);
    k.block(cyan, [liftX + hand * 0.973, 0.013, 14.55], [0.025, 0.004, 2.86]);
  }
  for (const [px, pz, width, depth] of [
    [2.8, 8.973, 5.49, 0.08],
    [liftX, 10.95, 0.08, 3.859],
  ] as const) {
    k.block(iron, [px, 0.003, pz], [width + 0.009, 0.006, depth + 0.009]);
    k.block(cyan, [px, 0.007, pz], [width - 0.052, 0.003, depth - 0.052]);
  }
  for (let i = 0; i < 3; i++)
    for (const side of [-1, 1]) {
      k.block(
        cyan,
        [1.568 + i * 0.448, 0.012, 8.967 + 0.156 * side],
        [0.326, 0.007, 0.025],
        0,
        0,
        side * 0.865,
      );
    }
  recess(k, liftX, end, 3.875, liftHeight, wood, trim);
  const cabin = labels.sign(
    [liftX, 1.694, end - 0.163],
    2.544,
    0.587,
    Math.PI,
    'DECK LIFT',
    'BOARD    /    SELECT A FLOOR',
    '#8fe6ec',
  );
  const entry = labels.sign(
    [0, 3.629, 7.62],
    2.92,
    0.599,
    0,
    'RESIDENCE',
    '03    /    PRIVATE SUITE',
  );
  const salon = id === 'corona' || id === 'sky-gate';
  const portalState = { card: 0, lift: 0, salon, passage: id === 'selene' ? undefined : id };
  const hall = galleryMaterial(ctx, portalState);
  const mesh = k.bake(ctx, room, hall, 'Exchange · oak, fluted copper and terrazzo');
  if (salon && mesh) {
    fitStock(mesh, id === 'sky-gate');
    inlay(ctx, room, hall, id);
    glaze(ctx, chart, true);
    for (const plate of [overhead, cabin, entry]) glaze(ctx, plate);
  }
  if (mesh) mesh.castShadow = mesh.receiveShadow = false;
  function sliding(
    key: keyof Screen,
    x: number,
    z: number,
    w: number,
    h: number,
    stock: Stock,
    line: Stock,
  ) {
    const doors = [-1, 1].map((s) => {
      const parts = new Joinery(),
        leaf = new T.Group();
      room.add(leaf);
      const u = w / 2;
      parts.block(iron, [0, h / 2, 0], [w, h, 0.096], 0.031);
      cabinLeaf(parts, s, w, h, trim, stock, line);
      if (salon) escutcheon(parts, s);
      const group = parts.bake(ctx, leaf, hall, key + ' · ' + s);
      if (salon && group) fitStock(group, id === 'sky-gate');
      if (group) group.castShadow = group.receiveShadow = false;
      return (distance: number) => {
        leaf.position.set(x + s * (u + w * distance), 0, z);
        leaf.visible = distance < doorLeaf.retracted;
      };
    });
    return (state: Screen) => doors.forEach((door) => door(state[key]));
  }
  const entries = [
    sliding('card', 0, home, doorLeaf.card, 2.44, wood, opal),
    sliding('lift', station.liftX, station.gallery, doorLeaf.lift, 2.709, navy, cyan),
  ];
  galleryTransfer(ctx, room, 'concourse');
  return (state: Screen) => {
    portalState.card = state.card;
    portalState.lift = state.lift;
    for (const update of entries) update(state);
  };
}
