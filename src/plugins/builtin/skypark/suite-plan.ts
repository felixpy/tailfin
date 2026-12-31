import { spanX } from './sky-gate-span';
import type { Point, ShipId } from './spec';
import type { Stock } from './promenade-furniture-kit';

export interface Suite {
  id: ShipId;
  room: string;
  origin: Point;
  yaw: number;
  walls: Stock;
  wood: Stock;
  trim: Stock;
  upholstery: Stock;
  accent: Stock;
  rug: Stock;
}

function radial(yaw: number, radius: number, floor: number): Point {
  return [radius * Math.sin(yaw), floor, radius * Math.cos(yaw)];
}

const garden = Math.PI - (12 * Math.PI) / 128;
const lookout = (Math.PI * 7) / 32;
export const suites: Record<ShipId, Suite> = {
  'sky-gate': {
    id: 'sky-gate',
    room: 'A  /  11',
    origin: [spanX(3597), -521, -1271],
    yaw: -Math.PI / 2,
    walls: [0xaa8050, 0.48, 0.02, 4],
    wood: [0x623b28, 0.304, 0.04, 1],
    trim: [0xe6b675, 0.258, 0.72],
    upholstery: [0x1d453f, 0.377, 0.018, 3],
    accent: [0xc8793e, 0.74, 0.02, 2],
    rug: [0x20514d, 0.87, 0.005, 2],
  },
  corona: {
    id: 'corona',
    room: 'S  /  06',
    origin: radial(garden, 1095.5, 0.42),
    yaw: garden,
    walls: [0xf2e3c7, 0.49, 0.04, 4],
    wood: [0xad8059, 0.37, 0.018, 1],
    trim: [0xe3b780, 0.236, 0.794],
    upholstery: [0xd0aa65, 0.782, 0.01, 2],
    accent: [0x42796b, 0.63, 0.04, 2],
    rug: [0xcbaf86, 0.85, 0.014, 2],
  },
  nadir: {
    id: 'nadir',
    room: 'P  /  09',
    origin: radial(lookout, 86.92, -1046.6),
    yaw: lookout + Math.PI,
    walls: [0x687d85, 0.41, 0.29],
    wood: [0x68453d, 0.378, 0.024, 1],
    trim: [0xc5bcb1, 0.24, 0.75],
    upholstery: [0x3f5867, 0.42, 0.058, 3],
    accent: [0xc15432, 0.62, 0.03, 2],
    rug: [0x2c3e48, 0.84, 0.016, 2],
  },
};

export const hull = { width: 6.8, length: 6.2, height: 3.36 };
export const windowZ = -3.1;
export const wrist = [2.849, 1.3, -0.445] as const;
export const downlights = [-2.846, -1.201, 0.442, 2.086, 2.961] as const;
export const readingLamps = [
  [-2.958, 1.144, 1.201],
  [-1.941, 1.144, 1.201],
] as const;
export const floorLamp = [2.842, 1.619, -2.402] as const;
export const breakfastTable = { x: -1.111, z: -1.747, radius: 0.539, top: 0.7645 };
export const writingHeight = 0.796;
export const chairBase = { x: 1.95, z: 0.24 };
export const sideTable = { x: 2.538, z: -1.829, radius: 0.304 };
export const readingChair = { x: 1.742, z: -1.937, yaw: -0.545, feetX: 0.333, feetZ: 0.3265 };
export const nursery = { x: 1.742, z: -1.733, yaw: -0.089, feetX: 0.39, feetZ: 0.199 };
export const fieldCase = { x: -1.881, y: 0.574, z: -2.466, yaw: 0.098, width: 0.648, depth: 0.338 };
export const scopeBase = { x: 1.788, z: -2.009, radius: 0.441, yaw: 0.317 };
export const chartStack = { front: -2.8385, offset: 0.318, first: 0.19, pitch: 0.12 };
export const windowCase = { centre: -1.534, span: 1.02, blind: -2.355 };
export const seatPlinth = { x: -2.138, z: -2.568, width: 1.334, depth: 0.638, radius: 0.026 };
export const rugZ = 0.595;
export function floorMaterial(id: ShipId, x: number, z: number) {
  if (id === 'nadir' && Math.abs(x) < 1.17 && z < -1.27) return 'glass';
  const r = Math.hypot(x, z - rugZ);
  if (id === 'corona' ? r < 1.42 : Math.abs(x) < 1.22 && Math.abs(z - rugZ) < 1.8) return 'carpet';
  return id === 'nadir' ? 'rubber' : 'stone';
}

export interface Footprint {
  x: number;
  z: number;
  w: number;
  d: number;
  r: number;
}
export function furniture(id: ShipId) {
  const obstacles: Footprint[] = [];
  function box(x: number, z: number, w: number, d: number, r = 0.045) {
    obstacles.push({ x, z, w, d, r });
  }
  box(-2.526, 0.443, 1.748, 2.406);
  if (id === 'sky-gate') box(-3.116, -1.831, 0.536, 1.769);
  else if (id === 'nadir') box(-3.076, -1.799, 0.565, 1.76);
  else box(-3.192, -1.81, 0.49, 1.78);
  box(-2.82, 2.4, 1.11, 1.3);
  box(2.91, 0.23, 1.01, 2.42);
  box(1.947, 0.24, 0.8, 0.81, 0.29);
  box(2.917, 2.214, 0.968, 1.542);
  box(-2.138, -2.543, 1.367, 0.708, 0.078);
  if (id === 'sky-gate') {
    box(floorLamp[0], floorLamp[2], 0.45, 0.45, 0.225);
    box(sideTable.x, sideTable.z, sideTable.radius * 2, sideTable.radius * 2, sideTable.radius);
    box(readingChair.x, readingChair.z, 1.026, 1.038, 0.284);
  } else if (id === 'corona') {
    const { x, z, radius } = breakfastTable;
    box(x, z, radius * 2, radius * 2, radius);
    box(2.848, -2.475, 0.852, 0.856);
    box(nursery.x + 0.024, nursery.z, 1.003, 0.592, 0.098);
  } else {
    box(1.76, -2.06, 1.04, 1.06, 0.46);
    box(3.11, -2.06, 0.61, 1.72);
  }
  return obstacles;
}
