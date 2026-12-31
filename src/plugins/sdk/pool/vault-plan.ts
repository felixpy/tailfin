import { arcade, archTop, crown } from './gallery-plan';

export const toe = 0.218;
export const left = -7.16;
export const eave = -2.2;
export const jamb = 3.77;
export const frames = 9;
export const barrelWidth = eave - left;
export const barrelHeight = crown - toe;

export function roofAt(x: number) {
  if (x <= eave)
    return toe + barrelHeight * Math.sqrt(Math.max(0, 1 - ((x - eave) / barrelWidth) ** 2));
  return crown - (crown - archTop) * ((x - eave) / (arcade - eave)) ** 2;
}

const shoulder = (phase: number) => eave - barrelWidth * Math.cos((phase * Math.PI) / 2);
export const glassPosts = [shoulder(0.245), shoulder(0.5), shoulder(0.75)] as const;
export const transoms = [glassPosts[0], glassPosts[1]].map(roofAt);
export const timberPitch = (jamb - eave) / 3;
export const headRail = [...glassPosts, eave, eave + timberPitch, eave + 2 * timberPitch, jamb];

function panes() {
  const stops = [left, ...headRail, (jamb + arcade) * 0.5, arcade];
  return stops.slice(1).flatMap((end, index) => {
    const start = stops[index]!;
    const clear = end <= eave;
    const count = clear ? 5 : end <= jamb ? 12 : 11;
    const station = (i: number) => {
      if (i === 0) return start;
      if (i === count) return end;
      return clear ? shoulder((index * count + i) / 20) : start + (end - start) * (i / count);
    };
    return Array.from({ length: count }, (_, i) => ({
      start: station(i),
      end: station(i + 1),
      clear,
      band: i === 0 && index > 0,
    }));
  });
}

export const roofPanes = panes();
