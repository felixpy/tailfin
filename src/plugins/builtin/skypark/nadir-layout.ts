import type { Layout } from './spec';

export const layout: Layout = {
  eye: [0, 835, -914],
  exits: [
    { origin: [94, 200, 0], yawRad: -Math.PI / 2, label: 'Upper gallery', zh: '上层回廊' },
    { origin: [-72, 70, 0], yawRad: Math.PI / 2, label: 'Lower gallery', zh: '下层回廊' },
  ],
  wing: { eyeM: [373, 811, 1361], targetM: [-31, 760, 806], fov: 30 },
};
