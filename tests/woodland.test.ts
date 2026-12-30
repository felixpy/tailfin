import { PbfWriter } from 'pbf';
import { describe, expect, it } from 'vitest';
import { cityProjection, cityWindow } from '@/world/city/city-tiles';
import { createGlobalGeoTransform, createWorldReprojection } from '@/world/geo-math';
import { plantWoodland } from '@/world/approach/woodland';
import { bakeCanopies, CELL, PLANES, STYLES } from '@/world/approach/canopy-atlas';

type Shape = { layer: string; tag: string; rings: number[][]; line?: boolean; detail?: string };
const key = '14/8580/5730';

function rectangle(x: number, z: number, w: number, h: number) {
  return [x, z, x + w, z, x + w, z + h, x, z + h];
}

function tile(shapes: Shape[]) {
  const writer = new PbfWriter();
  for (const shape of shapes)
    writer.writeMessage(
      3,
      ({ layer, tag, rings, line, detail }, body) => {
        body.writeStringField(1, layer);
        body.writeVarintField(15, 2);
        body.writeStringField(3, 'class');
        body.writeMessage(4, (s, value) => value.writeStringField(1, s), tag);
        if (detail) {
          body.writeStringField(3, 'subclass');
          body.writeMessage(4, (s, value) => value.writeStringField(1, s), detail);
        }
        body.writeMessage(
          2,
          (_, feature) => {
            feature.writeVarintField(3, line ? 2 : 3);
            feature.writePackedVarint(2, detail ? [0, 0, 1, 1] : [0, 0]);
            const points: number[] = [];
            const last = [0, 0];
            for (const ring of rings) {
              points.push(9);
              for (let i = 0; i < ring.length; i++) {
                if (i === 2) points.push((ring.length / 2 - 1) * 8 + 2);
                const delta = ring[i]! - last[i % 2]!;
                points.push((delta << 1) ^ (delta >> 31));
                last[i % 2] = ring[i]!;
              }
              if (!line) points.push(15);
            }
            feature.writePackedVarint(4, points);
          },
          0,
        );
      },
      shape,
    );
  return writer.finish().slice().buffer;
}

const wood: Shape = {
  layer: 'landcover',
  tag: 'wood',
  rings: [rectangle(-40, -40, 4200, 4200), rectangle(100, 100, 400, 400)],
};

describe('Approach foliage', () => {
  it('requires mapped woody land cover, even when the imagery alone looks green', () => {
    expect(plantWoodland(tile([]), key)).toHaveLength(0);
    const lawn = { ...wood, tag: 'grass' };
    expect(plantWoodland(tile([lawn]), key)).toHaveLength(0);
    const scrub = plantWoodland(tile([{ ...lawn, tag: 'shrub', detail: 'scrub' }]), key);
    expect(scrub.length).toBeGreaterThan(600);
    expect(scrub.every((v, i) => (i % 3 === 2 ? v < 0 : v > 0 && v < 1))).toBe(true);
  });

  it.each([
    ['grass', 'meadow', 3],
    ['wetland', 'reedbed', 4],
    ['grass', 'grass', 5],
  ] as const)('allows %s/%s only outside water, taxiways and clearings', (tag, detail, code) => {
    let mask: Uint8Array = new Uint8Array();
    const stems = plantWoodland(
      tile([
        { ...wood, tag, detail },
        { layer: 'aeroway', tag: 'taxiway', line: true, rings: [[2048, -120, 2048, 4300]] },
        { layer: 'water', tag: 'pond', rings: [rectangle(2500, 2600, 1000, 1100)] },
      ]),
      key,
      (grass) => {
        mask = grass;
      },
    );
    expect(stems).toHaveLength(0);
    expect(mask.length).toBeGreaterThan(40_000);
    const cells = Math.sqrt(mask.length);
    const at = (x: number, z: number) =>
      mask[Math.floor((z * cells) / 4096) * cells + Math.floor((x * cells) / 4096)];
    expect(at(1250, 1700)).toBe(code);
    expect(at(2048, 1700)).toBe(0);
    expect(at(3000, 3100)).toBe(0);
    expect(at(300, 300)).toBe(0);
  });

  it('excludes internal clearings, urban lots, buildings, water, roads and active airside corridors', () => {
    const stems = plantWoodland(
      tile([
        wood,
        { layer: 'aeroway', tag: 'runway', line: true, rings: [[2048, -120, 2048, 4300]] },
        { layer: 'transportation', tag: 'primary', line: true, rings: [[0, 2010, 4096, 2010]] },
        { layer: 'landuse', tag: 'residential', rings: [rectangle(3100, 3150, 1000, 950)] },
        { layer: 'building', tag: 'yes', rings: [rectangle(600, 640, 700, 660)] },
        { layer: 'water', tag: 'lake', rings: [rectangle(20, 3000, 780, 1100)] },
      ]),
      key,
    );
    expect(stems.length).toBeGreaterThan(15_000);
    let invalid = 0;
    for (let i = 0; i < stems.length; i += 3) {
      const x = 4096 * stems[i]!,
        z = 4096 * stems[i + 1]!;
      if (
        (x > 100 && x < 500 && z > 100 && z < 500) ||
        (x > 3100 && z > 3150) ||
        (x > 600 && x < 1300 && z > 640 && z < 1300) ||
        (x > 20 && x < 800 && z > 3000) ||
        Math.abs(x - 2048) < 200 ||
        Math.abs(z - 2010) < 27
      )
        invalid++;
    }
    expect(invalid).toBe(0);
  });

  it('keeps a mapped stand fixed across a floating origin change', () => {
    const data = tile([{ ...wood, rings: [rectangle(210, 220, 310, 350)] }]);
    const stems = plantWoodland(data, key);
    expect(stems.length).toBeGreaterThan(90);
    expect(plantWoodland(data, key)).toEqual(stems);
    const from = createGlobalGeoTransform(47.488, 8.54);
    const to = createGlobalGeoTransform(47.68, 8.87);
    const reproject = createWorldReprojection(from, to);
    const focus = reproject(0, 0);
    const patch = (lat: number, lon: number, x: number, z: number) =>
      cityWindow(cityProjection(lat, lon)!, x, z).find((p) => p.key === key)!;
    const a = patch(from.latDeg, from.lonDeg, 0, 0);
    const b = patch(to.latDeg, to.lonDeg, focus.x, focus.z);
    let error = 0;
    for (let i = 0; i < stems.length; i += 3) {
      const u = stems[i]!,
        v = stems[i + 1]!;
      const point = reproject(a.x + a.meters * u, a.z + a.meters * v);
      error = Math.max(
        error,
        Math.hypot(point.x - b.x - b.meters * u, point.z - b.z - b.meters * v),
      );
    }
    expect(error).toBeLessThan(0.001);
  });

  it('keeps every species visible through both cross sections and the overhead sheet', () => {
    const pixels = bakeCanopies();
    const stride = CELL * STYLES;
    expect(pixels.length).toBe(4 * stride * CELL * PLANES);
    for (let species = 0; species < STYLES; species++)
      for (const sheet of [1, 4, 7]) {
        let opaque = 0;
        for (let x = 0; x < CELL; x++)
          for (let y = 0; y < CELL; y++) {
            const i = 4 * ((sheet * CELL + y) * stride + species * CELL + x);
            if (pixels[i + 3]! > 90) opaque++;
          }
        expect(opaque).toBeGreaterThan(CELL * CELL * 0.11);
        expect(opaque).toBeLessThan(CELL * CELL * 0.7);
      }
  });
});
