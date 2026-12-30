import { hallEnd, hallWidth, crown } from './gallery-plan';
import { shellDimensions } from './shell-dimensions';

export const POOL_GI_VERSION = 3;

export function poolGrid(id: string) {
  const { height: baseHeight, bottom } = shellDimensions({ id });
  const orbital = id === 'selene';
  const height = orbital ? baseHeight : crown;
  const right = orbital ? 7.2 : hallWidth;
  const front = orbital ? -10 : hallEnd;
  const lower = orbital ? 8 : 4;
  const upper = orbital ? 18 : 11;
  const ny = lower + upper + 1;
  const depth = 256;
  const contactRows = (depth * 5) / 2;
  const extra = orbital ? 8 : 0;
  const left = extra ? -13.21 : -7.2;
  return {
    nx: 23 + extra,
    planes: orbital ? 5 : 6,
    left,
    span: right - left,
    right,
    front,
    centreX: orbital ? 0 : (right + left) / 2,
    centreZ: (10 + front) / 2,
    extra,
    ny,
    nz: 33,
    lower,
    upper,
    width: 192,
    depth,
    height,
    contactRows,
    atlasRows: contactRows + (orbital ? depth / 2 : 768),
    halfX: orbital ? 7.06 : (right - left) / 2 - 0.14,
    halfZ: (10 - front) / 2 - 0.21,
    floor: 0.068,
    roof: height - 0.09,
    bed: bottom + 0.078,
  };
}

type Grid = ReturnType<typeof poolGrid>;

export function probeColumns(g: Grid) {
  return Array.from({ length: g.nx }, (_, i) => {
    if (i < g.extra) return -g.halfX + (g.left + 0.14 + g.halfX) * (1 - i / g.extra);
    const u = (2 * (i - g.extra)) / (g.nx - g.extra - 1) - 1;
    return g.centreX + g.halfX * u * (1.6 - 0.6 * Math.abs(u));
  });
}

function predictProbe(bytes: Uint8Array, i: number, slice: number) {
  const a = bytes[i - 4]!;
  if (i < slice + 4) return a;
  const b = bytes[i - slice]!,
    c = bytes[i - slice - 4]!;
  return a + b - Math.min(Math.max(a, b), Math.max(Math.min(a, b), c));
}

function chroma(bytes: Uint8Array, g: Grid, sign: number) {
  if (!g.extra) return;
  const stride = g.nx * g.ny * g.nz * 4;
  for (const layer of [0, 1, 4]) {
    for (let i = layer * stride; i < (layer + 1) * stride; i += 4) {
      const offset = sign * (bytes[i + 1]! - 128);
      bytes[i] = bytes[i]! + offset;
      bytes[i + 2] = bytes[i + 2]! + offset;
    }
  }
}

export function packProbes(bytes: Uint8Array, g: Grid) {
  chroma(bytes, g, -1);
  const slice = g.extra ? g.nx * g.ny * 4 : bytes.length;
  for (let i = bytes.length - 1; i >= 4; i--) bytes[i] = bytes[i]! - predictProbe(bytes, i, slice);
  return bytes;
}

export function restoreProbes(bytes: Uint8Array, g: Grid) {
  const slice = g.extra ? g.nx * g.ny * 4 : bytes.length;
  for (let i = 4; i < bytes.length; i++) bytes[i] = bytes[i]! + predictProbe(bytes, i, slice);
  chroma(bytes, g, 1);
  return bytes;
}

export function probeLevels(grid: ReturnType<typeof poolGrid>) {
  const { lower, upper, ny, floor, roof, bed } = grid;
  return Array.from({ length: ny }, (_, i) => {
    const t = i < lower ? i / lower : (i - lower) / upper;
    const f = 0.5 - 0.5 * Math.cos(Math.PI * t);
    return i < lower ? bed + (floor - bed) * f : floor + (roof - floor) * f;
  });
}
