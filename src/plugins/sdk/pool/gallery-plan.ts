import { MathUtils } from 'three/webgpu';

const { clamp, smoothstep } = MathUtils;
export const crown = 6.824;
export const hallEnd = -12.55;
export const hallWidth = 10.14;
export const arcade = 7.42;
export const archTop = 5.54;
export const clubFloor = 2.89;
export const plinth = 0.24;
export const loungeOffset = 3.02;
export const planterRadius = 0.261;
export const deckPlanters = [
  [-6.16, 4.24],
  [2.47, -11.5],
  [-5.991, -3.51],
] as const;
export const benchTop = {
  x: loungeOffset + 6.103,
  y: plinth + 0.4325,
  pitch: 0.114,
  width: 0.108,
  count: 9,
} as const;
export const chartTable = { x: -6.469, z: 6.587, y: 0.466, width: 0.812, depth: 1.233 } as const;
export const run = {
  z: -1.52,
  tread: 0.315,
  rise: (clubFloor - plinth) / 16,
  count: 16,
  half: 0.788,
};
export const landing = run.z - run.tread * run.count;

export function stairCentre(z: number) {
  const t = clamp((run.z - z) / (run.z - landing), 0, 1);
  return 5.996 - 1.177 * Math.sin(Math.PI * t) + 0.174 * t;
}

export function galleryEdge(z: number) {
  return (
    5.718 +
    1.366 * (1 - smoothstep(z, -3.3, -0.358)) -
    (z <= landing ? 1.913 + 1.079 * smoothstep(landing - z, 0, 3.1) : 0) -
    0.303 * (1 - smoothstep(Math.abs(z - 5.96), 0.676, 2.86))
  );
}

export function daisEdge(z: number) {
  return (
    5.948 -
    1.542 * (1 - smoothstep(Math.abs(z + 3.53), 1.96, 4.36)) -
    0.46 * (1 - smoothstep(Math.abs(z - 3.124), 0.838, 3.92))
  );
}

export function deckLevel(x: number, z: number) {
  return plinth * smoothstep(x - daisEdge(z), -0.346, 0.246);
}
export function stairLevel(z: number) {
  return (
    plinth + (clubFloor - plinth) * clamp((run.z - z + run.tread * 0.5) / (run.z - landing), 0, 1)
  );
}
