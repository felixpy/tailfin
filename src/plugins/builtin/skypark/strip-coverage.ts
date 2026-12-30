import type { Node } from 'three/webgpu';
import { mix } from 'three/tsl';

type F = Node<'float'>;

const support = (footprint: F) => footprint.max(0.00001).mul(0.83);

export function bandCoverage(offset: F, halfWidth: F, footprint: F) {
  const radius = support(footprint);
  const edge = (x: F) => x.smoothstep(radius.negate(), radius);
  return edge(offset.add(halfWidth)).sub(edge(offset.sub(halfWidth)));
}

export function stripCoverage(phase: F, width: F, footprint: F) {
  const offset = phase.sub(phase.round()).abs();
  const half = width.mul(0.5);
  const radius = support(footprint);
  const next = offset.add(half).sub(1).smoothstep(radius.negate(), radius);
  const coverage = bandCoverage(offset, half, footprint).add(next);
  return mix(coverage, width, footprint.smoothstep(0.25, 0.5));
}
