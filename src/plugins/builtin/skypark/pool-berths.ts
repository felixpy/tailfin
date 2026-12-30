import { spanX } from './sky-gate-span';
import type { ShipId, Point } from './spec';

export const poolBerths = {
  'sky-gate': { origin: [spanX(3255), -1058, 3860], yaw: -Math.PI },
  corona: { origin: [0, -4.8, -1630], yaw: -Math.PI / 2 },
  nadir: { origin: [12, 142, -94], yaw: -Math.PI / 2 },
} as const satisfies Record<ShipId, { origin: Point; yaw: number }>;

export const depthBerths = {
  'sky-gate': { origin: [spanX(-3255), -1058, 3860], yaw: 0 },
  corona: { origin: [120, -4.8, -1612], yaw: -Math.PI / 2 },
  nadir: { origin: [-12, 142, -94], yaw: -Math.PI / 2 },
} as const satisfies Record<ShipId, { origin: Point; yaw: number }>;
