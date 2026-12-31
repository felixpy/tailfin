import { MathUtils, type Node } from 'three/webgpu';
import { float, positionGeometry, uniform, uv, varying, vec2, vec3 } from 'three/tsl';
import type { Model } from '../index';

const glances = new WeakMap<Model, { value: number }>();

export function lookAhead(model: Model, offset: number) {
  const lead = glances.get(model);
  if (lead) lead.value = offset;
}

export function turnGaze(previous: number, angle: number, dt: number) {
  return MathUtils.damp(previous, -Math.sin(angle) * 1.05, 22, dt);
}

export function swimmerEyes(model: Model, frame?: Node<'mat3'>) {
  const lead = uniform(0);
  glances.set(model, lead);
  const rest = uv();
  const mask = float(
    rest.x.greaterThan(0.58).and(rest.x.lessThan(0.65)).and(rest.y.lessThan(0.16)),
  );
  const sight = frame ? vec3(0, 0, -1).mul(frame) : vec3(0, 0, -1);
  const focus = vec2(
    sight.x.mul(8.6).add(lead).clamp(-1.75, 1.75).sub(positionGeometry.x.sign().mul(0.19)),
    sight.y.mul(5.6).clamp(-1, 1).sub(0.42),
  );
  const gaze = rest.add(focus.mul(vec2(7.4 / 3584, 7.1 / 2048)).mul(mask));
  return varying(vec3(gaze, mask)).setInterpolation('perspective', 'centroid');
}

export function lidShade(p: Node<'vec3'>) {
  const x = p.x.abs().mul(1000).sub(32.4);
  const y = p.y.mul(1000).sub(1685);
  const upper = x.mul(0.066).add(4.1).sub(x.pow2().mul(0.018)).sub(y);
  const lower = y.add(4.26).sub(x.pow2().mul(0.022));
  const rim = upper
    .smoothstep(-0.18, 3.6)
    .oneMinus()
    .mul(0.63)
    .add(lower.smoothstep(-0.44, 1.67).oneMinus().mul(0.28));
  return rim.add(x.abs().smoothstep(7.4, 11.8).mul(0.22)).min(0.82);
}
