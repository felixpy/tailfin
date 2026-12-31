import { MeshStandardNodeMaterial } from 'three/webgpu';
import { expect, it } from 'vitest';
import { jamb } from '@/plugins/builtin/skypark/nadir-coatings';
import { cabinLamp, pairedLamps } from '@/plugins/builtin/skypark/nadir-suite-light';

it('keeps the baked ceramic tint inside the covered part of each MSAA pixel', () => {
  const ceramic = new MeshStandardNodeMaterial({ vertexColors: true });
  jamb(ceramic);
  const samples: unknown[] = [];
  ceramic.colorNode?.traverse((node) => {
    if ('interpolationSampling' in node) samples.push(node.interpolationSampling);
  });
  expect(samples).toContain('centroid');
  expect(ceramic.vertexColors).toBe(false);
  ceramic.dispose();
});

it('retains both actual cove settings and the double-height flag on each clear pane', () => {
  for (const lounge of [false, true]) {
    for (let id = 0; id < 4 * 5 * 7; id++) {
      const left = cabinLamp(id + 5, lounge);
      const right = cabinLamp(id + 13, lounge);
      const packed = Math.fround(pairedLamps(left, right, lounge));
      expect(packed).toBeLessThan(0);
      const code = -packed - 1;
      expect(code >= 100).toBe(lounge);
      for (const [side, lamp] of [left, right].entries()) {
        const light = id + 9 + (side ? 4 : -4);
        const digit = Math.floor(code / (side ? 1 : 10)) % 10;
        const power = !lounge && light % 5 < 2 ? 0.168 : 0.456 + 0.121 * (light % 4);
        expect(lamp.power).toBeCloseTo(power, 6);
        expect([0.168, 0.456, 0.577, 0.698, 0.819][digit % 5]).toBeCloseTo(power, 6);
        expect(digit >= 5).toBe(light % 7 === 5);
      }
    }
  }
});
