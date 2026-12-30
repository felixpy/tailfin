import type { Node } from 'three/webgpu';
import {
  abs,
  clamp,
  dot,
  float,
  floor,
  fract,
  fwidth,
  If,
  max,
  mix,
  round,
  smoothstep,
  vec2,
} from 'three/tsl';
import { hash21TSL } from '../terrain/terrain-geometry';
import { MANSARD } from './roof-profiles';

type Scalar = Node<'float'>;
type Pair = Node<'vec2'>;
type Direction = Node<'vec3'>;

export function windowReveals(
  wall: Node<'bool'>,
  attic: Scalar,
  coord: Pair,
  normal: Direction,
  view: Direction,
  sun: Direction,
  height: Scalar,
  seed: Scalar,
  glazing: Scalar,
) {
  const width = mix(float(2.38), float(3.57), fract(seed.mul(11.31))).mul(
    glazing.mul(-0.39).add(1),
  );
  const nominal = mix(float(3.07), float(3.62), fract(seed.mul(5.72))).add(glazing.mul(0.44));
  const usable = max(float(1), height.sub(0.44));
  const floors = max(float(1), round(usable.div(nominal)));
  const slope = Math.hypot(MANSARD.rise, MANSARD.setback) / MANSARD.rise;
  const stretch = mix(float(1), float(slope), attic);
  const pitch = vec2(width, mix(usable.div(floors), float(MANSARD.rise), attic)).toConst();
  const room = vec2(coord.x.mul(stretch), coord.y.sub(height.sub(MANSARD.rise).mul(attic)))
    .div(pitch)
    .toConst();
  const footprint = fwidth(room).toConst();
  const visible = smoothstep(float(0.18), float(0.88), max(footprint.x, footprint.y))
    .oneMinus()
    .toConst();
  const half = mix(
    mix(vec2(0.226, 0.296), vec2(0.496, 0.434), glazing),
    vec2(0.162, 0.223),
    attic,
  ).toConst();
  const average = half.x.mul(half.y).mul(3.58).toConst();
  const glass = average.toVar();
  const illumination = float(0.49).toVar();
  const seal = float(1).toVar();
  const lamps = float(0.09).toVar();
  const active = room.y.greaterThan(0).and(room.y.lessThan(floors));
  If(wall.and(visible.greaterThan(0.001)).and(active), () => {
    const uv = fract(room).sub(vec2(0.5, 0.532)).toConst();
    const blur = max(vec2(0.003), footprint.mul(0.62)).toConst();
    const tangent = vec2(normal.z, normal.x.negate()).mul(stretch);
    const depth = mix(mix(float(0.236), float(0.063), glazing), float(0.095), attic);
    const slide = (d: Direction) => {
      const incidence = dot(d, normal);
      return vec2(dot(d.xz, tangent), d.y.sub(incidence.mul(normal.y)))
        .div(pitch)
        .mul(depth.div(max(float(0.118), incidence)));
    };
    const projected = uv.sub(slide(view)).toConst();
    const edge = (point: Pair) => {
      const inside = smoothstep(blur.negate(), blur, half.sub(abs(point)));
      return inside.x.mul(inside.y);
    };
    const opening = edge(uv).toConst();
    const pane = edge(projected).mul(opening).toConst();
    const mullion = smoothstep(
      float(0.018).sub(blur.x),
      float(0.018).add(blur.x),
      abs(projected.x),
    );
    const clear = pane.mul(mullion.mul(0.72).add(0.28)).toConst();
    const seedRoom = hash21TSL(floor(room).add(seed.mul(87))).toConst();
    const curtain = uv.sub(slide(view).mul(2.21)).toConst();
    const shade = smoothstep(
      float(-0.046),
      float(0.046),
      curtain.y.add(seedRoom.mul(1.34)).sub(0.89),
    );
    const light = edge(uv.add(slide(sun)));
    illumination.assign(
      mix(
        illumination,
        shade.mul(0.52).add(0.21).add(seedRoom.mul(0.23)).mul(light.mul(0.26).add(0.74)),
        visible,
      ),
    );
    const recess = max(float(0), opening.sub(clear));
    const sill = smoothstep(
      float(0.015).sub(blur.y),
      float(0.015).add(blur.y),
      abs(uv.y.add(half.y).add(0.02)),
    )
      .oneMinus()
      .mul(smoothstep(float(0.0), float(0.04), half.x.sub(abs(uv.x)).add(0.044)));
    seal.assign(
      mix(
        float(1),
        clamp(sill.mul(0.22).add(1).sub(recess.mul(0.64)), float(0.31), float(1.18)),
        visible,
      ),
    );
    glass.assign(mix(average, clear, visible));
    lamps.assign(
      mix(
        lamps,
        smoothstep(float(0.59), float(0.94), seedRoom).mul(shade.mul(-0.62).add(1)).mul(0.51),
        visible,
      ),
    );
  });
  const openings = active.select(glass, float(0));
  const floorEdge = abs(fract(room.y).sub(0.5));
  const slab = smoothstep(float(0.419), float(0.489), floorEdge).mul(visible);
  const band = fract(room.y.div(8)).sub(0.5).abs();
  const transfer = smoothstep(float(0.407), float(0.492), band)
    .mul(smoothstep(float(52), float(155), height))
    .mul(smoothstep(float(0.83), float(2.1), footprint.y).oneMinus());
  return {
    glass: openings,
    illumination,
    seal: seal.mul(slab.mul(-0.19).add(1)),
    transfer,
    lamps: lamps.mul(openings),
  };
}
