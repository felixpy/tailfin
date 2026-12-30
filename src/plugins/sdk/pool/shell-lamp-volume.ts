import { vec3, vec4 } from 'three/tsl';
import type { Node } from 'three/webgpu';

type V = Node<'vec3'>;
type F = Node<'float'>;

export const wallLamp = {
  y: -0.636,
  pitch: 4.8,
  end: 1.8,
  bezel: 0.097,
  lens: 0.06,
  proud: 0.027,
  color: 0xb4fff0,
  gain: 6.8,
} as const;

export function lampVolume(eye: V, dir: V, range: F) {
  const x = 3.8 - wallLamp.proud,
    z = 7.5 - wallLamp.proud;
  const walls = vec4(-x, x, -z, z);
  const target = eye.add(dir.mul(range));
  function endpoint(p: V) {
    const gap = walls.sub(p.xxzz);
    const height = p.y.sub(wallLamp.y + 0.072);
    const base = gap
      .pow2()
      .add(height.pow2())
      .add(wallLamp.bezel ** 2);
    return {
      forward: gap.mul(walls.sign()).max(0),
      length(offset: Node<'vec4'>) {
        return base.add(p.zzxx.sub(offset).pow2()).sqrt();
      },
    };
  }
  const start = endpoint(eye),
    end = endpoint(target);
  let light: V = vec3(0);
  for (const row of [-1, 0, 1]) {
    const offset = vec4(wallLamp.pitch, wallLamp.pitch, wallLamp.end, wallLamp.end).mul(row);
    const a = start.length(offset),
      b = end.length(offset);
    const sum = a.add(b);
    const excess = sum.sub(range).max(0);
    const denominator = excess.mul(sum.add(range)).max(0.001);
    const projected = start.forward.div(a).add(end.forward.div(b));
    const phase = excess.mul(1.2).add(1).pow2();
    const incident = projected.mul(range.mul(2)).div(denominator.mul(phase));
    const energy = row === 0 ? incident.mul(vec4(1, 1, 0, 0)) : incident;
    const band = (sigma: number) => energy.dot(a.mul(-sigma).exp());
    light = light.add(vec3(band(0.254), band(0.082), band(0.051)));
  }
  return light.mul(vec3(0.011, 0.047, 0.032));
}
