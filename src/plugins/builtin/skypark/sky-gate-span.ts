const wall = 1900;
export const halfChannel = 650;
export const channelScale = halfChannel / wall;
export const hullShift = wall - halfChannel;
export const apronShift = hullShift - 232;

export function spanX(x: number): number {
  return Math.abs(x) <= wall ? x * channelScale : x - Math.sign(x) * hullShift;
}

export function draftX(x: number): number {
  return Math.abs(x) <= halfChannel ? x / channelScale : x + Math.sign(x) * hullShift;
}
