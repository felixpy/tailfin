import type { Node } from 'three/webgpu';
import { float, Fn, If, vec3 } from 'three/tsl';
import { cardLamp, galleyStrip, shelfStrip } from './orbit-terrace-light';

type V = Node<'vec3'>;
type F = Node<'float'>;

export const upperOpal = [3.237, 9.058, 9.678] as const;

export function band(delta: F, radius: number, blur: F) {
  const width = blur.add(0.003);
  const fringe = delta.abs().sub(radius).div(width).smoothstep(-0.84, 0.84);
  return fringe.oneMinus().mul(float(radius).div(width.mul(0.75)).min(1));
}

export function orbitLampImage(p: V, ray: V, blur: F) {
  return Fn(() => {
    const image = float(0).toVar();
    If(p.y.greaterThan(4.57).and(ray.z.greaterThan(0.016)), () => {
      const [x, y, z] = upperOpal;
      const distance = float(z - 0.0705)
        .sub(p.z)
        .div(ray.z.max(0.016));
      const hit = p.add(ray.mul(distance));
      const width = blur.mul(distance.max(0)).add(0.013);
      const horizontal = band(hit.x.abs().sub(x), 0.09, width);
      const vertical = band(hit.y.sub(y), 1.3135, width);
      const falloff = p.y.smoothstep(4.57, 6).mul(distance.smoothstep(0, 0.08));
      image.assign(horizontal.mul(vertical).mul(falloff).mul(3.087));
    }).ElseIf(p.x.lessThan(-7.5).and(p.y.lessThan(3.58)).and(ray.y.greaterThan(0.032)), () => {
      const lamp = (x: number, y: number, z: number, radius: number, length: number) => {
        const d = float(y).sub(p.y).div(ray.y.max(0.032));
        const hit = p.add(ray.mul(d));
        const size = blur.mul(d.max(0)).add(0.003);
        const dx = hit.x.sub(x),
          dz = hit.z.sub(z);
        const glow =
          length === 0
            ? band(dx.pow2().add(dz.pow2()).sqrt(), radius, size)
            : band(dx, radius, size).mul(band(dz, length / 2, size));
        return glow.mul(d.smoothstep(0.03, 0.14));
      };
      const card = lamp(...cardLamp, 0.299, 0).mul(2.75);
      const [gx, gy, gz, gl] = galleyStrip;
      const [sx, sy, sz, sl] = shelfStrip;
      const slots = lamp(gx, gy, gz, 0.028, gl).add(lamp(sx, sy, sz, 0.028, sl));
      image.assign(card.add(slots.mul(2.5)).mul(p.x.smoothstep(-8.1, -7.5).oneMinus()));
    });
    return vec3(1, 0.736, 0.451).mul(image);
  })();
}
