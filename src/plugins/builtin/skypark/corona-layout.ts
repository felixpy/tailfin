import type { Layout } from './spec';

const forwardStarboard = 1100 * Math.SQRT1_2;

export const layout: Layout = {
  eye: [0, 15, -1615],
  exits: [
    { origin: [0, -5, -1100], yawRad: Math.PI, label: 'Forward rim', zh: '前部内环' },
    {
      origin: [forwardStarboard, -5, -forwardStarboard],
      yawRad: (3 * Math.PI) / 4,
      label: 'Starboard rim',
      zh: '右舷内环',
    },
  ],
  wing: { eyeM: [-783, 224, -661], targetM: [84, 81, -1248], fov: 64 },
};
