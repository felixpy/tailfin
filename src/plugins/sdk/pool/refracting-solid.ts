import type { Node, NodeMaterial } from 'three/webgpu';
import {
  Fn,
  If,
  cameraProjectionMatrix,
  float,
  uniform,
  modelViewMatrix,
  output,
  positionView,
  vec3,
  vec4,
} from 'three/tsl';
import { waterDatum } from './shell-dimensions';
import { waterIndex } from './shell-laminate';

type WaveHeight = (p: Node<'vec2'>) => Node<'float'>;

function project(room: Node<'vec3'>, basis?: Node<'mat3'>, level?: WaveHeight) {
  const regular = uniform(1).onRenderUpdate(({ camera }) => {
    const elements = camera?.projectionMatrix.elements;
    return elements && elements[11] === -1 && !elements[2] && !elements[6] ? 1 : 0;
  });
  return Fn(() => {
    const localUp = basis ? vec3(0, 1, 0).mul(basis) : vec3(0, 1, 0);
    const up = modelViewMatrix.mul(vec4(localUp, 0)).xyz.normalize();
    const p = positionView;
    const depth = float(waterDatum).sub(room.y).toVar();
    if (level)
      If(regular.greaterThan(0).and(depth.abs().lessThan(0.23)), () => {
        const f = depth.abs().smoothstep(0.067, 0.23).oneMinus();
        depth.addAssign(level(room.xz).mul(f));
      });
    const h = p.dot(up).negate().sub(depth);
    const rise = float(0).toVar();
    If(
      regular
        .greaterThan(0)
        .and(h.greaterThan(0))
        .and(depth.greaterThan(0))
        .and(room.x.abs().lessThan(3.8))
        .and(room.z.add(1.5).abs().lessThan(7.5)),
      () => {
        const n2 = waterIndex * waterIndex;
        const lateral = p.sub(up.mul(p.dot(up)));
        const r2 = lateral.dot(lateral).mul(n2 - 1);
        const height = h.add(depth.div(waterIndex)).toVar();
        for (let i = 0; i < 4; i++) {
          const D = height.pow2().mul(n2).add(r2).max(1e-7).toConst();
          const step = depth.div(D.sqrt()).toConst();
          const error = height.mul(step.oneMinus()).sub(h);
          const rate = step.mul(r2).div(D).oneMinus().max(0.00001);
          height.assign(height.sub(error.div(rate)).max(h));
        }
        rise.assign(h.add(depth).sub(height).mul(h.smoothstep(0.002, 0.083)));
      },
    );
    return cameraProjectionMatrix.mul(vec4(p.add(up.mul(rise)), 1));
  })();
}

export function refractingSolid(
  material: NodeMaterial,
  room: Node<'vec3'>,
  basis?: Node<'mat3'>,
  level?: WaveHeight,
) {
  material.vertexNode = project(room, basis, level);
  const depth = room.y.negate().add(waterDatum);
  const wet = depth
    .greaterThan(-1.95)
    .and(room.x.abs().lessThan(3.8))
    .and(room.z.add(1.5).abs().lessThan(7.5));
  const wetDepth = depth.greaterThan(-0.04).select(float(-4).sub(depth.max(0)), float(-1));
  material.outputNode = vec4(output.rgb, wet.select(wetDepth, output.a));
}
