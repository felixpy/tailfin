import type { Node } from 'three/webgpu';
import { float, mix, positionLocal, vec2, vec3 } from 'three/tsl';
import { clubStrips, poolLanterns } from './club-lanterns';
import { bayCentre } from './club-light';

type F = Node<'float'>;
type V = Node<'vec3'>;

function strip(delta: F, run: F, width: number) {
  const sigma = run
    .mul(0.0038)
    .pow2()
    .add(delta.fwidth().mul(0.28).pow2())
    .add(width ** 2 / 12)
    .sqrt();
  const energy = float(width / Math.sqrt(2 * Math.PI))
    .div(sigma)
    .min(1);
  return delta.div(sigma).pow2().mul(-0.5).exp().mul(energy);
}

function lanterns(ray: V) {
  const vertical = ray.z.div(ray.xy.dot(ray.xy).max(0.00001));
  let nearest: F = float(100);
  for (const point of poolLanterns) {
    const offset = vec2(point.x, -point.z - 1.5).sub(positionLocal.xy);
    const center = float(point.y + 0.072).sub(positionLocal.z);
    const forward = offset.dot(ray.xy);
    const y = forward.mul(vertical).clamp(center.sub(point.half), center.add(point.half));
    const range = forward.add(y.mul(ray.z)).max(0);
    const miss = offset.dot(offset).add(y.pow2()).sub(range.pow2());
    const inward = point.side ? ray.x : ray.y;
    nearest = nearest.min(miss.add(inward.min(0).pow2()));
  }
  const range = float(poolLanterns[0]!.y + 0.072)
    .sub(positionLocal.z)
    .div(ray.z.max(0.05));
  const radius = 0.071;
  const spread = ray
    .fwidth()
    .length()
    .mul(0.26)
    .pow2()
    .add(0.0043 ** 2);
  const variance = range
    .pow2()
    .mul(spread)
    .add((radius * 0.59) ** 2);
  const footprint = float(0.8 * radius)
    .div(variance.sqrt())
    .min(1);
  const lobe = nearest.max(0).div(variance).mul(-0.5).exp();
  return lobe.mul(footprint).mul(ray.z.smoothstep(0.046, 0.11));
}

function pavilion(ray: V) {
  const p = positionLocal;
  const up = ray.z.max(0.04);
  const bay = clubStrips.gallery;
  const side = float(bay.y + 0.072)
    .sub(p.z)
    .div(up);
  const under = p.add(ray.mul(side));
  const reach = under.y.negate().sub(1.5);
  const gap = reach
    .sub(bayCentre(reach))
    .abs()
    .sub(bay.length / 2);
  const canopy = strip(under.x.sub(bay.x), side, bay.width).mul(
    gap.smoothstep(-0.022, 0.023).oneMinus(),
  );
  return canopy.mul(8.1).mul(ray.z.smoothstep(0.08, 0.21));
}

export function practicalReturn(mirror: V, direction: V, window: F, orbital: boolean) {
  const amber = mirror.r
    .sub(mirror.b)
    .smoothstep(0.025, 0.21)
    .mul(mirror.g.sub(mirror.b).smoothstep(0.009, 0.076));
  const diffuse = amber.mul(mirror.r.smoothstep(0.155, 1.18));
  const source = orbital ? float(0) : pavilion(direction).max(lanterns(direction).mul(8));
  const glow = source
    .sub(mirror.r)
    .max(0)
    .mul(amber)
    .max(diffuse.mul(1.45).mul(mirror.r.smoothstep(2.4, 6.8).oneMinus()));
  return mirror.add(
    mix(vec3(1, 0.624, 0.283), vec3(1, 0.696, 0.42), diffuse)
      .mul(glow)
      .mul(window.oneMinus()),
  );
}

export function sunGlitter(distance: F) {
  const square = distance
    .fwidth()
    .mul(0.32)
    .pow2()
    .add(0.0096 ** 2);
  return distance.pow2().div(square).mul(-0.5).exp().mul(float(0.00248).div(square));
}

export function windowReturn(room: V, clear: F, distance: F, day: F, orbital: boolean) {
  if (orbital) return room;
  const level = room.dot(vec3(0.2126, 0.7152, 0.0722));
  const open = clear.mul(day).mul(level.smoothstep(0.046, 0.21));
  const veil = distance.pow2().mul(-1.92).exp();
  const sky = mix(room, vec3(level), float(0.32));
  return room.add(sky.mul(open).mul(veil.mul(3.45).add(2.39)));
}
