import { Group, Raycaster } from 'three/webgpu';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DisposableBag, type Model } from '@/plugins/sdk';
import { Frame, polar, turn } from '@/plugins/builtin/skypark/nadir-frame';
import { layout } from '@/plugins/builtin/skypark/nadir-layout';
import { spine } from '@/plugins/builtin/skypark/nadir-spine';

describe('Nadir instrument shaft', () => {
  const bag = new DisposableBag();
  let frame: Frame;
  let body: Group;

  beforeAll(() => {
    frame = new Frame({
      id: 'nadir',
      layout,
      bag,
      model: {
        scene: new Group(),
        animations: [],
        gltf: {} as Model['gltf'],
        getNode: () => undefined,
        byName: new Map(),
      },
      lighting: { sunAzimuth: 33, sunElevation: 43 },
      sampleElevation: () => 0,
      reduceFlashes: () => true,
    });
    spine(frame);
    body = frame.assemble();
    body.updateMatrixWorld();
  });
  afterAll(() => bag.dispose());

  function sample(angle: number, y: number) {
    const origin = polar(angle, [95, y]);
    return new Raycaster(origin, polar(angle, [-1, 0]), 0, 43).intersectObject(body);
  }

  it('keeps both pairs of guides behind the laminated panes down all four lift tracks', () => {
    const p = frame.paint;
    for (let i = 0; i < 4; i++) {
      const axis = (i * turn) / 4;
      for (const side of [-1, 1]) {
        for (const bearing of [0.021, 0.057]) {
          const [pane, guide, back] = sample(axis + side * bearing, -942);
          expect(pane?.object.name).toBe(p.pressureGlass.name);
          expect(guide?.object.name).toBe(p.iron.name);
          expect(back?.object.name).toBe(p.dark.name);
          expect(guide!.distance - pane!.distance).toBeCloseTo(0.64, 2);
          expect(back!.distance - guide!.distance).toBeGreaterThan(1.16);
        }
        const [seam, skin] = sample(axis + side * 0.095, -930);
        expect(seam?.object.name).toBe(p.silver.name);
        expect(skin?.object.name).toBe(p.white.name);
        expect(skin!.distance - seam!.distance).toBeLessThan(0.14);
      }
    }
  });

  it('seats each cast foot under the collar clip and leaves a recessed opening between vanes', () => {
    const p = frame.paint;
    for (let i = 0; i < 4; i++) {
      const axis = (i * turn) / 4;
      for (const side of [-1, 1]) {
        const [clip, shoe, skin] = sample(axis + side * 0.365, -955.51);
        expect(clip?.object.name).toBe(p.iron.name);
        expect(shoe?.object.name).toBe(p.slate.name);
        expect(skin?.object.name).toBe(p.white.name);
        expect(shoe!.distance - clip!.distance).toBeGreaterThan(0.3);
        const [vane, bed] = sample(axis + side * 0.224, -954.41);
        expect(vane?.object.name).toBe(p.iron.name);
        expect(bed?.object.name).toBe(p.dark.name);
        expect(bed!.distance - vane!.distance).toBeGreaterThan(0.27);
        expect(sample(axis + side * 0.23, -954)[0]?.object.name).toBe(p.dark.name);
      }
    }
  });

  it('reserves the service bays at the transfer floor for all four lift wells', () => {
    for (let i = 0; i < 4; i++) {
      const axis = (i * turn) / 4;
      expect(sample(axis + 0.041, -366.81)[0]?.object.name).toBe(frame.paint.glass.name);
      expect(sample(axis + 0.183, -366.81)[0]?.object.name).toBe(frame.paint.cabin.name);
    }
  });
});
