import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Group, Mesh, MeshStandardMaterial, PlaneGeometry } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { buildShip as corona } from '@/plugins/builtin/skypark/corona';
import { layout as rim } from '@/plugins/builtin/skypark/corona-layout';
import { exposeHull, hullOccluder, hullSections } from '@/plugins/builtin/skypark/hull-exposure';
import { buildShip as nadir } from '@/plugins/builtin/skypark/nadir';
import { layout as tower } from '@/plugins/builtin/skypark/nadir-layout';
import { buildShip as skyGate } from '@/plugins/builtin/skypark/sky-gate';
import { layout as gate } from '@/plugins/builtin/skypark/sky-gate-layout';
import { useStaticShip } from './skypark-chase';

const decks = [
  { id: 'sky-gate', layout: gate, build: skyGate },
  { id: 'corona', layout: rim, build: corona },
  { id: 'nadir', layout: tower, build: nadir },
] as const;

it('keeps cutout foliage out of both contact-light rays and receivers', () => {
  const plane = new PlaneGeometry(1, 1, 35, 35);
  plane.setAttribute('color', plane.getAttribute('normal').clone());
  const leaf = new MeshStandardMaterial({ alphaTest: 0.24 });
  const solid = new MeshStandardMaterial();
  try {
    const card = new Mesh(plane, leaf);
    const panel = new Mesh(plane, solid);
    const mixed = new Mesh(plane, [solid, leaf]);
    const group = new Group().add(card, mixed, panel);
    card.castShadow = mixed.castShadow = true;
    expect(hullOccluder(card)).toBe(false);
    expect(hullOccluder(mixed)).toBe(false);
    expect(hullOccluder(panel)).toBe(false);
    expect(hullSections(group).size).toBe(0);
    panel.castShadow = true;
    expect(hullOccluder(panel)).toBe(true);
    expect([...hullSections(group).keys()]).toEqual([plane]);
  } finally {
    solid.dispose();
    leaf.dispose();
    plane.dispose();
  }
});

describe.each(decks)('$id exterior lighting', (source) => {
  const { id } = source;
  const fixture = useStaticShip(source, { sunElevation: 17, sunAzimuth: 33 });
  it('matches the contact-light bake to the actual exterior before tinting any panel', () => {
    const { exterior } = fixture();
    const parts = [...hullSections(exterior).keys()];
    expect(parts.length).toBeGreaterThan(1);
    const colors = parts.map((g) => g.getAttribute('color'));
    const first = colors[0]!;
    const sample = Array.from({ length: first.count }, (_, i) => first.getX(i));
    const bytes = gunzipSync(readFileSync('src/plugins/builtin/skypark/' + id + '-exposure.bin'));
    const copy = Buffer.from(bytes);
    const last = parts.at(-1)!.getAttribute('position');
    const end = copy.length - Math.ceil(last.count / 2) - 8;
    copy[end] = copy[end]! ^ 1;
    expect(exposeHull(exterior, copy)).toBe(false);
    expect(exposeHull(exterior, bytes.subarray(0, -1))).toBe(false);
    expect(sample.every((v, i) => first.getX(i) === v)).toBe(true);
    expect(exposeHull(exterior, bytes)).toBe(true);
    expect(sample.some((v, i) => first.getX(i) < v * 0.94)).toBe(true);
    expect(sample.every((v, i) => first.getX(i) <= v)).toBe(true);
  });
});
