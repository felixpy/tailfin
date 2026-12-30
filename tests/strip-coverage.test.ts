import { MathNode, MathUtils, type Node, OperatorNode } from 'three/webgpu';
import { float, uniform } from 'three/tsl';
import { expect, it } from 'vitest';
import { bandCoverage, stripCoverage } from '@/plugins/builtin/skypark/strip-coverage';

const arithmetic: Record<string, (a: number, b: number, c: number) => number> = {
  '+': (a, b) => a + b,
  '-': (a, b) => a - b,
  '*': (a, b) => a * b,
  negate: (a) => -a,
  abs: Math.abs,
  round: Math.round,
  max: (a, b) => Math.max(a, b),
  mix: MathUtils.lerp,
  smoothstep: (lo, hi, x) => MathUtils.smoothstep(x, lo, hi),
};
function scalar(node: Node): () => number {
  if ('value' in node && typeof node.value === 'number') return () => Number(node.value);
  const name =
    node instanceof OperatorNode ? node.op : node instanceof MathNode ? node.method : node.type;
  const apply = arithmetic[name];
  if (!apply) throw new Error('Unsupported scalar operation ' + name);
  const [a, b, c] = Array.from(node.getChildren(), scalar);
  return () => apply(a!(), b?.() ?? 0, c?.() ?? 0);
}

it('preserves the area of each repeating strip across seams, zoom and the Nyquist limit', () => {
  const phase = uniform(0);
  const width = uniform(0);
  const footprint = uniform(0);
  const sample = scalar(stripCoverage(phase, width, footprint));
  const count = 2048;
  for (width.value of [0.006, 0.096, 0.225, 0.75]) {
    let resolved = 0;
    let alias = 0;
    for (footprint.value of [0.012, 0.18, 0.34, 0.47, 0.5, 0.92, 2.13]) {
      let total = 0,
        lo = 1,
        hi = 0;
      for (let i = 0; i < count; i++) {
        phase.value = (i + 0.5) / count - 1.31;
        const value = sample();
        total += value;
        lo = Math.min(lo, value);
        hi = Math.max(hi, value);
      }
      expect(total / count).toBeCloseTo(width.value, 6);
      expect(lo).toBeGreaterThanOrEqual(-1e-7);
      expect(hi).toBeLessThanOrEqual(1 + 1e-7);
      if (footprint.value >= 0.5) alias = Math.max(alias, hi - lo);
      if (footprint.value === 0.012) resolved = hi - lo;
    }
    expect(alias).toBeLessThan(1e-7);
    expect(resolved).toBeGreaterThan(0.3);
  }
});

it('keeps a resolved rail solid and lets a vanishing one release the full pixel', () => {
  const width = uniform(0);
  const sample = scalar(bandCoverage(float(0), width, float(0.1)));
  expect(sample()).toBe(0);
  width.value = 0.0005;
  expect(sample()).toBeGreaterThan(0);
  expect(sample()).toBeLessThan(0.01);
  width.value = 0.25;
  expect(sample()).toBe(1);
});
