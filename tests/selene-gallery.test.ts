import { Vector3 } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { Yard } from '@/plugins/builtin/selene/ship-fabrication';
import { framework } from '@/plugins/builtin/selene/ship-crescent-frame';
import { suiteAtlas } from '@/plugins/builtin/selene/ship-crescent-glass';

describe('Selene pressure galleries', () => {
  it('turns the aluminium rebates without a folded face or a normal seam at a corner', () => {
    const frame = new Yard();
    framework(frame);
    const a = new Vector3(),
      b = new Vector3(),
      c = new Vector3(),
      n = new Vector3();
    let turn = 1,
      agreement = 1;
    for (const skin of [frame.shield, frame.oxide, frame.enamel, frame.alloy]) {
      const { p, i, n: normals } = skin;
      expect(i.length).toBeGreaterThan(0);
      for (let j = 0; j < i.length; j += 3) {
        a.fromArray(p, 3 * i[j]!);
        b.fromArray(p, 3 * i[j + 1]!).sub(a);
        c.fromArray(p, 3 * i[j + 2]!).sub(a);
        const plane = b.cross(c).normalize();
        for (let k = 0; k < 3; k++) {
          n.fromArray(normals, 3 * i[j + k]!);
          agreement = Math.min(agreement, n.dot(plane));
          c.fromArray(normals, 3 * i[j + ((k + 1) % 3)]!);
          turn = Math.min(turn, n.dot(c));
        }
      }
    }
    expect(agreement).toBeGreaterThan(0.9);
    expect(turn).toBeGreaterThan(Math.cos(Math.PI / 10));
  });

  it('preserves hall lighting and room choice when packing four decks into a single texel', () => {
    const suites = new Uint32Array(suiteAtlas().buffer);
    const halls = new Uint32Array(suiteAtlas(4).buffer);
    expect(halls.length * 16).toBe(suites.length);
    let mismatches = 0;
    const plans = new Set<number>();
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x < 1024; x++) {
        const hall = halls[(y >> 2) * 256 + (x >> 2)]!;
        if (suites[y * 1024 + x] !== hall) mismatches++;
        plans.add(hall >>> 28);
      }
    }
    expect(mismatches).toBe(0);
    expect(plans.size).toBe(16);
  });
});
