import { windowTables } from './lounge-plan';

export const bore = 0.035;
export const level = 0.096;
export const bottom = 0.011;
export const tableTop = 0.494;
export const flaskOffset = [0.053, -0.064] as const;
export const capOffset = [-0.081, 0.004] as const;
const [x, z] = windowTables[0];
export const flaskCentre = [
  x + flaskOffset[0],
  tableTop + level,
  z + 0.042 + flaskOffset[1],
] as const;
export const capCentre = [x + capOffset[0], z + 0.042 + capOffset[1]] as const;
