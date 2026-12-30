import { halfChannel, spanX } from './sky-gate-span';
import type { Layout } from './spec';

export const layout: Layout = {
  eye: [spanX(-1830), 1081, -2548],
  exits: [
    {
      origin: [-halfChannel, -666, -2860],
      yawRad: -Math.PI / 2,
      label: 'Port gallery',
      zh: '左舷前廊',
    },
    {
      origin: [halfChannel, -666, 2860],
      yawRad: Math.PI / 2,
      label: 'Starboard gallery',
      zh: '右舷后廊',
    },
  ],
  wing: { eyeM: [spanX(-796), 215, -4030], targetM: [spanX(620), 129, 1120], fov: 63 },
};
