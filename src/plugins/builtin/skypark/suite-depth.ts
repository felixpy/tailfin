import type { Node, TextureNode } from 'three/webgpu';
import {
  dFdx,
  dFdy,
  dot,
  fwidth,
  mix,
  positionView,
  positionViewDirection,
  vec2,
  vec3,
} from 'three/tsl';

function measuredSlope(cells: Node<'vec2'>, depthRatio: Node<'vec2'>) {
  const sx = dFdx(cells),
    sy = dFdy(cells);
  const x = dFdx(positionView),
    y = dFdy(positionView);
  const sign = sx.x.mul(sy.y).sub(sy.x.mul(sx.y)).sign();
  const unit = (v: Node<'vec3'>) => v.div(dot(v, v).max(1e-24).sqrt());
  const tangent = unit(x.mul(sy.y).sub(y.mul(sx.y))).mul(sign);
  const up = unit(y.mul(sx.x).sub(x.mul(sy.x))).mul(sign);
  const view = positionViewDirection.negate();
  const incidence = dot(view, unit(x.cross(y)))
    .abs()
    .max(0.05);
  return vec2(dot(view, tangent), dot(view, up)).mul(depthRatio).div(incidence);
}

export function suiteDepth(
  cells: Node<'vec2'>,
  depthRatio: Node<'vec2'>,
  grid = cells,
  overrideSlope?: Node<'vec2'>,
) {
  const slope = overrideSlope?.mul(depthRatio) ?? measuredSlope(cells, depthRatio);
  const ray = grid.fract();
  const exit = ray.oneMinus().sub(0.5).mul(slope.sign()).add(0.5).div(slope.abs().max(0.001));
  const depth = exit.x.min(exit.y).min(1);
  const near = fwidth(cells).length().smoothstep(0.16, 0.79).oneMinus();
  const hit = ray.add(slope.mul(depth));
  const margin = hit.min(hit.oneMinus());
  const joint = margin.x.min(margin.y).smoothstep(0, 0.095);
  const reveal = mix(0.81, depth.mul(0.53).add(0.39).mul(joint.mul(0.19).add(0.81)), near);
  const side = exit.y.min(1).sub(exit.x).smoothstep(0, 0.06).mul(near);
  const slab = exit.x.min(1).sub(exit.y).smoothstep(0, 0.06).mul(near);
  const horizontal = mix(
    vec3(0.036, 0.03, 0.021),
    vec3(0.076, 0.061, 0.046),
    slope.y.smoothstep(-0.05, 0.05),
  );
  const wall = vec3(0.061, 0.068, 0.069).mul(side).add(horizontal.mul(slab));
  function behind(
    facade: TextureNode,
    front: Node<'vec2'>,
    repeats: Node<'vec2'>,
    inset: Node<'vec2'>,
    transposed = false,
    far = inset.oneMinus(),
  ) {
    const delta = hit.clamp(inset, far).sub(ray).mul(near);
    const offset = transposed ? delta.yx : delta;
    return facade.sample(front.add(offset.div(repeats))).grad(dFdx(front), dFdy(front));
  }
  return { reveal, wall, near, behind, slope, depth, hit, back: slab.add(side).oneMinus() };
}
