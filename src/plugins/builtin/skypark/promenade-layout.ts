import { Vector3 } from 'three/webgpu';

export const promenade = { floor: 360, ceiling: 365.1, inside: 86.4, outside: 92.9 } as const;

export const galleryArc = {
  first: 54,
  lift: 57,
  cabin: 61.5,
  lounge: 67.5,
  pantry: 73.5,
  last: 78,
  clearance: 1.1,
} as const;

export const liftBank = {
  center: (galleryArc.lift * Math.PI) / 180,
  doorOffset: 1.311,
  doorWidth: 1.568,
  callHeight: 1.246,
} as const;

export function promenadePoint(r: number, y: number, angle: number) {
  return new Vector3(r * Math.sin(angle), y, -r * Math.cos(angle));
}
