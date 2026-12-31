import { plinth } from './gallery-plan';

export const slats = {
  halfWidth: 0.41,
  halfLength: 1.017,
  top: 0.404,
  hinge: 0.2,
  rail: 0.373,
  back: 0.031,
};
export const cushions = {
  halfWidth: 0.458,
  halfLength: 1.12,
  top: 0.448,
  hinge: 0.22,
  rail: 0.31,
  back: 0.168,
};
export const pillow = { along: 0.748, length: 0.156 };

function chair(
  x: number,
  z: number,
  yaw: number,
  slope: number,
  surface: 'teak' | 'headrest' | 'linen' = 'teak',
  floor = 0,
) {
  const profile = surface === 'linen' ? cushions : slats;
  const { top, hinge, rail, back } = profile;
  const hipHeight = top + 0.107;
  const hipBack = hinge - (back + 0.133 - (hipHeight - rail) * Math.cos(slope)) / Math.sin(slope);
  const along = surface === 'teak' ? 0.71 : 0.66;
  const normal = surface === 'teak' ? 0.056 : 0.124;
  return {
    x,
    z,
    yaw,
    slope,
    surface,
    floor,
    sin: Math.sin(yaw),
    cos: Math.cos(yaw),
    ...profile,
    hipHeight,
    hipBack,
    eyeHeight: hipHeight + along * Math.sin(slope) + normal * Math.cos(slope),
    eyeBack: hipBack + along * Math.cos(slope) - normal * Math.sin(slope),
  };
}
export type Lounger = ReturnType<typeof chair>;
export const frontChaise = chair(1.555, 7.519, 1.48, 0.724);
export const rearChaise = chair(-5.48, 7.24, -0.051, 0.438, 'headrest');
export const windowChaises = [
  chair(-4.515, -10.996, 3.002, 0.638),
  chair(-3.16, -10.929, 3.08, 0.638),
  chair(-0.365, -11.038, 3.28, 0.638),
  chair(1.12, -11.009, 3.38, 0.638),
];
export const alcoveChaises = [
  chair(8.78, 3.514, Math.PI / 2, 0.596, 'linen', plinth),
  chair(8.78, 4.926, Math.PI / 2, 0.416, 'linen', plinth),
];
export const diveChaise = chair(6.147, -6.089, 0, 0.457, 'linen');
export const poolChaises = [frontChaise, rearChaise, ...windowChaises, ...alcoveChaises];
export const windowTables = [
  [-3.796, -10.715],
  [0.358, -10.715],
] as const;
export const alcoveTable = [8.23, 4.22] as const;
export const sideTables = [...windowTables, alcoveTable];

export function distanceSq(c: Lounger, x: number, z: number) {
  const dx = x - c.x,
    dz = z - c.z;
  const across = Math.abs(dx * c.cos - dz * c.sin) - c.halfWidth;
  const along = Math.abs(dx * c.sin + dz * c.cos) - c.halfLength;
  return Math.max(0, across) ** 2 + Math.max(0, along) ** 2;
}

export function nearestLounger(x: number, z: number, space: boolean) {
  let closest: Lounger | undefined;
  let reach = 0.7 ** 2;
  if (space) return distanceSq(diveChaise, x, z) < reach ? diveChaise : undefined;
  for (const candidate of poolChaises) {
    const d = distanceSq(candidate, x, z);
    if (d < reach) {
      closest = candidate;
      reach = d;
    }
  }
  return closest;
}
