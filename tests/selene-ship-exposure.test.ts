import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Group, InterleavedBufferAttribute } from 'three/webgpu';
import { it, expect } from 'vitest';
import { DisposableBag } from '@engine/core/disposable';
import { createShip } from '@/plugins/builtin/selene/ship';
import { exposePanels, partitions } from '@/plugins/builtin/selene/ship-exposure';
import type { Model, VehicleContext } from '@/plugins/sdk';

it('matches the orbital shadow bake to each moving assembly and falls back as a whole on truncated data', () => {
  const bag = new DisposableBag();
  try {
    const ctx: VehicleContext = {
      id: 'selene',
      bag,
      lighting: { sunElevation: 26, sunAzimuth: 82 },
      reduceFlashes: () => false,
      sampleElevation: () => 0,
      model: {
        scene: new Group(),
        animations: [],
        gltf: {} as Model['gltf'],
        getNode: () => undefined,
        byName: new Map(),
      },
    };
    const { exterior } = createShip(ctx);
    const parts = partitions(exterior);
    const archive = readFileSync('src/plugins/builtin/selene/ship-exposure.bin');
    const packed = gunzipSync(archive);
    const areas = [...parts.keys()].map((g) => g.getAttribute('uv1'));
    const first = [...parts.keys()][0]!.getAttribute('color');
    const second = [...parts.keys()][0]!.getAttribute('uv2');
    if (!(second instanceof InterleavedBufferAttribute))
      throw new Error('Expected an interleaved sky transfer');
    const bytes = second.array.BYTES_PER_ELEMENT;
    expect((second.offset * bytes) % 4).toBe(0);
    expect((second.data.stride - second.offset) * bytes).toBeGreaterThanOrEqual(4);
    const tint = [first.getX(0), first.getY(0), first.getZ(0)];
    expect(exposePanels(parts, packed.subarray(0, packed.length - 1))).toBe(false);
    expect(exposePanels(new Map([...parts.entries()].toReversed()), packed)).toBe(false);
    expect(areas.every((c) => c.getX(0) === 1 && c.getY(0) === 0)).toBe(true);
    expect(exposePanels(parts, packed)).toBe(true);
    expect([first.getX(0), first.getY(0), first.getZ(0)]).toEqual(tint);
    let count = 0,
      shadow = 0,
      light = 0,
      reflected = 0;
    for (const c of areas) {
      count += c.count;
      for (let i = 0; i < c.count; i++) {
        const value = c.getX(i);
        if (c.getY(i) > 0.1) reflected++;
        if (value < 0.4) shadow++;
        if (value > 0.92) light++;
      }
    }
    expect(reflected / count).toBeGreaterThan(0.04);
    expect(shadow / count).toBeGreaterThan(0.03);
    expect(light / count).toBeGreaterThan(0.03);
  } finally {
    bag.dispose();
  }
});
