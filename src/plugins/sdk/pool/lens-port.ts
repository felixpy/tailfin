import type { Node } from 'three/webgpu';
import { Fn, float, vec2 } from 'three/tsl';

type F = Node<'float'>;
type V = Node<'vec3'>;
export const portRadius = 0.154;
export const crossingRange = portRadius + 0.014;

export function portDistance(eye: V, ray: V, clock: F) {
  return Fn(() => {
    const p = eye.add(ray.mul(portRadius));
    const a = p.xz.dot(vec2(3.15, 4.26)).sub(clock.mul(6.62));
    const b = p.xz.dot(vec2(11.3, -5.2)).sub(clock.mul(9.32));
    const c = p.xz.dot(vec2(-17.2, -19.8)).add(clock.mul(13.31));
    const wave = a.sin().mul(0.0033).add(b.sin().mul(0.0018)).add(c.sin().mul(0.00075));
    return float(p.y).sub(wave);
  })().toConst();
}
