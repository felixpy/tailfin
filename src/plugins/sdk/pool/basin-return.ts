import type { Node } from 'three/webgpu';
import { float, mix, vec2, vec3 } from 'three/tsl';
import type { VehicleContext } from '../index';
import { reflectWall } from './shell-bed-rays';
import { perimeter } from './shell-bed-transmission';
import { seating } from './shell-laminate';
import { waterDatum } from './pool-entry';

type V = Node<'vec3'>;
type Pair = Node<'vec2'>;
type F = Node<'float'>;

export function basinReturn(
  ctx: VehicleContext,
  camera: V,
  straight: V,
  hit: V,
  front: Pair,
  depth: number,
  day: F,
  floor: F,
) {
  const distance = camera.z.add(waterDatum).div(straight.z.negate().max(0.001));
  const entry = camera.xy.add(straight.xy.mul(distance));
  const clearance = vec2(3.8, 7.5).sub(entry.abs());
  const blocked = clearance.x.min(clearance.y).smoothstep(0.002, 0.092).oneMinus();
  const gap = perimeter(front);
  const side = float(3.8)
    .sub(front.x.abs())
    .lessThan(float(7.5).sub(front.y.add(1.5).abs()));
  const normal = side.select(
    vec3(front.x.sign().negate(), 0, 0),
    vec3(0, 0, front.y.add(1.5).sign().negate()),
  );
  const at = vec3(front.x, hit.z.add(waterDatum), front.y);
  const wall = reflectWall(ctx, at, normal, waterDatum - depth, day, float(1));
  const width = gap.fwidth().clamp(0.001, 0.062);
  const line = (u: number, r: number) =>
    gap
      .sub(u)
      .abs()
      .sub(r)
      .div(width)
      .smoothstep(-0.52, 0.52)
      .oneMinus()
      .mul(
        float(2 * r)
          .div(width)
          .min(1),
      );
  const frame = mix(vec3(0.008, 0.029, 0.031), vec3(0.102, 0.123, 0.083), line(0.087, 0.054))
    .add(vec3(0.281, 0.332, 0.291).mul(line(0.141, 0.0045)))
    .mul(day.mul(0.75).add(0.25));
  const bead = gap.sub(seating).div(width).smoothstep(-0.55, 0.55).oneMinus();
  const end = gap.smoothstep(0.001, 0.009).oneMinus().mul(floor.oneMinus());
  return {
    color: mix(wall, frame, floor),
    opacity: end.mul(blocked).max(bead.mul(floor)),
  };
}
