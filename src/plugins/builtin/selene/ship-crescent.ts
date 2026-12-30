import { Color } from 'three/webgpu';
import { type Paint, type V, polar } from './ship-fabrication';
import { type Shell, orbit } from './ship-district-kit';

export const length = 5450;
export const reveal = 820;
export const chalk = 0xe7e5dc,
  limestone = 0xb3b6b3,
  titanium = 0x81888a,
  graphite = 0x303940,
  seam = 0x141a20;
export const rise = (s: number) => 1010 - 155 * (s / length) ** 2 - 303 * (s / length) ** 6;
export const crown = (s: number) => 6030 - 65 * (s / length) ** 2 + 65 * (s / length) ** 6;
export const beam = (s: number) => 890 - 96 * (s / length) ** 2 - 162 * (s / length) ** 6;
export const mouth = (s: number) => beam(s) * 0.382;
export const face = (s: number, h: number) => beam(s) + 36 * (1 - (h / reveal) ** 2);

export function point(s: number, h: number, z: number, offset = 0) {
  const t = s / length;
  const theta = (s + 0.157 * h * t ** 5) / orbit;
  return polar(theta, crown(s) + h * rise(s) * 0.001 + offset, z);
}
export function sidePoint(s: number, h: number, side: number, relief = 0) {
  return point(s, h, side * (face(s, h) + relief));
}

export function patch(surface: Shell, paint: Paint, a: V, b: V, c: V, d: V, flip: boolean) {
  if (flip) surface.face(paint, d, c, b, a);
  else surface.face(paint, a, b, c, d);
}

export function strip(
  skin: Shell,
  paint: Paint,
  first: number,
  last: number,
  steps: number,
  edge: (s: number) => V,
  returnEdge: (s: number) => V,
  flip: boolean,
  tiles = 1,
  shadow = 1,
) {
  const pigment = new Color(paint);
  const edgeTint = pigment.clone().multiplyScalar(shadow);
  const bands = Array.from({ length: steps + 1 }, (_, i) => {
    const s = first + ((last - first) * i) / steps;
    return [edge(s), returnEdge(s)] as const;
  });
  let previous = 0;
  for (let i = 0; i <= steps; i++) {
    const [p, q] = bands[i]!,
      [a, b] = bands[Math.max(0, i - 1)]!,
      [c, d] = bands[Math.min(steps, i + 1)]!;
    const normal = c.clone().add(d).sub(a).sub(b).cross(q.clone().sub(p)).normalize();
    if (flip) normal.negate();
    const u = (tiles * i) / steps;
    const k = skin.vertex(p, normal, pigment, u, 0);
    skin.vertex(q, normal, edgeTint, u, 1);
    if (i) {
      if (flip) skin.quad(previous + 1, k + 1, k, previous);
      else skin.quad(previous, k, k + 1, previous + 1);
    }
    previous = k;
  }
}
