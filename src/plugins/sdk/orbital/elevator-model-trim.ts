import type { Paint } from './room-parts';

export const satin: Paint = [0xbab6ae, 0.306, 0.742];
export const scuffPlate: Paint = [0x999994, 0.386, 0.687];
export const pull = { x: 0.224, y: 1.128, depth: 1.843 };
export const doorSkin = { center: 0.393, front: 1.872, width: 0.719, height: 2.223 };
export const observationPort = {
  y: 1.152,
  z: -0.2365,
  pane: 2.222,
  halfWidth: 1.244,
  halfHeight: 1.032,
  radius: 0.153,
  stroke: 1.274,
};
export const silk: Paint = [0xb5aa98, 0.43, 0.37];
export const pearl: Paint = [0xd8d2c4, 0.51, 0.11];
export const leather = [0x563c2f, 0.62, 0.04] as const satisfies Paint;
export const bronze: Paint = [0x926d4c, 0.35, 0.62];
export const umber: Paint = [0x302b26, 0.47, 0.27];
export const champagne: Paint = [0xe0bc85, 0.32, 0.71];
export const shellLight: Paint = [0xffedcd, -2.38, 0];
export const cove: Paint = [0xffcc86, -2.14, 0];

export const backPanel = { width: 1.88, height: 0.94, y: 1.514, z: -2.055 };
export const frontPanel = { width: 1.88, height: 0.272, y: 2.598, z: 1.62 };
export const gauge = { x: 1.433, y: 1.361, z: 1.675, height: 1.546, segments: 44 };
