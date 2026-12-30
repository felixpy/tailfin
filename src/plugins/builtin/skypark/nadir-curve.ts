import { polar, turn } from './nadir-frame';
import type { Vector3 } from 'three/webgpu';

export function hull(y: number) {
  const t = Math.max(0, Math.min(1, (y - 312) / 422));
  return 77 + 16 * (1 - t) ** 14 + 29 * t + 152 * t ** 3.74 + 105 * t ** 14;
}

export const course = (from: number, to: number, u: number) => from + (to - from) * u;
export const shellPoint = (a: number, y: number, inset = 0) => polar(a, [hull(y) - inset, y]);

export function visibility(y: number) {
  const d = Math.min(Math.abs(y - 496), Math.abs(y - 365), Math.abs(y - 312));
  return (1 - 0.31 / (1 + (d / 7.6) ** 2)) * (1 - 0.36 / (1 + ((734 - y) / 64) ** 2));
}

export function coating(center: number) {
  return (p: Vector3, n: Vector3): readonly [number, number, number] => {
    const radius = Math.hypot(p.x, p.z);
    n.set(p.x / radius, (hull(p.y - 0.05) - hull(p.y + 0.05)) * 10, p.z / radius).normalize();
    const delta = Math.atan2(p.x, -p.z) - center;
    return [
      ((center + Math.atan2(Math.sin(delta), Math.cos(delta))) * 32) / turn,
      p.y / 52,
      visibility(p.y),
    ];
  };
}
