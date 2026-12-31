import { DisposableBag } from '@engine/core/disposable';
import {
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  Vector3,
  type Group,
  type BufferGeometry,
} from 'three/webgpu';
import { beforeAll, expect, it } from 'vitest';
import type { Coatings } from '@/plugins/builtin/skypark/sky-gate-finish';
import { spanX } from '@/plugins/builtin/skypark/sky-gate-span';
import { summit } from '@/plugins/builtin/skypark/sky-gate-summit';
import { rotunda } from '@/plugins/builtin/skypark/sky-gate-summit-ring';
import { Works } from '@/plugins/builtin/skypark/sky-gate-works';
import type { ShipContext } from '@/plugins/builtin/skypark/spec';

let group: Group;
const x = spanX(1830);
const bow = -2060;
const aft = 1500;

beforeAll(() => {
  const w = new Works();
  const bag = new DisposableBag();
  const material = bag.track(new MeshBasicMaterial({ side: DoubleSide }));
  for (const [z, h] of [
    [bow, 1130],
    [aft, 972],
  ] as const)
    summit(w, rotunda(w, x, z, 1.61, 56), h);
  group = w.finish({ bag } as ShipContext, new Proxy({} as Coatings, { get: () => material }));
  group.updateMatrixWorld();
  return () => bag.dispose();
});

it('lofts finite glass, roof and seam stations through the tightest edge of each dome', () => {
  for (const child of group.children) {
    if (!(child instanceof Mesh)) continue;
    for (const channel of ['position', 'normal', 'uv']) {
      const values = (child.geometry as BufferGeometry).getAttribute(channel);
      expect(values.array.every(Number.isFinite), child.name + ' ' + channel).toBe(true);
    }
  }
});

it('sets the first three living decks back and keeps a pressure cavity ahead of every room', () => {
  const section = (h: number) => {
    const hits = new Raycaster(
      new Vector3(x + 360, h, bow + 24),
      new Vector3(-1, 0, 0),
      0,
      197,
    ).intersectObject(group);
    expect(hits.map((hit) => hit.object.name)).toEqual([
      'Sky Gate • summitGlass',
      'Sky Gate • rooms',
    ]);
    expect(hits[1]!.distance - hits[0]!.distance).toBeCloseTo(1.21, 2);
    return hits[0]!.distance;
  };
  const ground = section(699);
  const middle = section(786);
  const upper = section(880);
  expect(middle - ground).toBeGreaterThan(13);
  expect(upper - middle).toBeGreaterThan(13);
  expect(ground - section(1080)).toBeGreaterThan(20);
});

it('separates the swept upper terminal from the low glazed garden at the aft crossing', () => {
  const top = (z: number) =>
    new Raycaster(
      new Vector3(x + 145, 1650, z + 25.7),
      new Vector3(0, -1, 0),
      0,
      800,
    ).intersectObject(group)[0]!;
  const vane = top(bow),
    lantern = top(aft);
  expect(vane.object.name).toContain('plate');
  expect(vane.point.y).toBeGreaterThan(1260);
  expect(lantern.point.y).toBeLessThan(1110);
  expect(vane.point.y - lantern.point.y).toBeGreaterThan(150);
});

it('fits the mast flashing to the sloping fairing along the full circumference', () => {
  const heights = [];
  for (let i = 0; i < 20; i++) {
    const a = ((i + 0.41) * Math.PI) / 10;
    const origin = new Vector3(x + 43 + 26.11 * Math.sin(a), 1308, bow + 29 + 26.11 * Math.cos(a));
    const [seal, shell] = new Raycaster(origin, new Vector3(0, -1, 0), 0, 65).intersectObject(
      group,
    );
    expect(seal?.object.name).toContain('alloy');
    expect(shell?.object.name).toContain('plate');
    const depth = shell!.distance - seal!.distance;
    expect(depth).toBeGreaterThan(0.76);
    expect(depth).toBeLessThan(2.61);
    heights.push(seal!.point.y);
  }
  expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(24);
});

it('seats both flared beacon housings above the spar and lands the stays on cast shoes', () => {
  for (const [centre, y, z, h] of [
    [x + 43, 1230, bow + 29, 222],
    [x + 59, 1087, aft, 126],
  ] as const) {
    const arm = y + h * 0.47;
    const bed = arm + 1.8;
    for (const side of [-1, 1]) {
      const ray = (r: number, height: number, d: number, dir: Vector3) =>
        new Raycaster(new Vector3(centre + side * r, height, z + d), dir, 0, 13).intersectObject(
          group,
        );
      const up = new Vector3(0, 1, 0);
      const gap = ray(44.5, bed + 0.1, 2.29, up);
      const seat = ray(44.5, bed + 0.1, 2.29, new Vector3(0, -1, 0));
      expect(seat[0]!.point.y).toBeCloseTo(bed, 3);
      expect(gap[0]!.point.y - bed).toBeGreaterThan(0.83);
      expect(gap[0]!.point.y - bed).toBeLessThan(1.16);
      const shoe = ray(42.5, arm - 5.5, 1.58, up);
      expect(shoe[0]!.point.y).toBeCloseTo(arm - 2.98, 3);
      const [saddle, mast] = ray(22, y + h * 0.355 + 0.1, 1.63, new Vector3(-side, 0, 0));
      expect(saddle?.object.name).toContain('alloy');
      expect(mast?.object.name).toContain('plate');
      expect(mast!.distance - saddle!.distance).toBeGreaterThan(2.1);
      expect(mast!.distance - saddle!.distance).toBeLessThan(2.4);
    }
  }
});

it('keeps a seated eye line through the windbreak and every bracket behind the glass', () => {
  const station = bow - 292 * 1.61;
  const down = new Vector3(0, -1, 0);
  const profile = new Raycaster(
    new Vector3(x + 0.74, 689, station + 3.65),
    down,
    0,
    8,
  ).intersectObject(group);
  expect(profile.map((hit) => hit.object.name.slice('Sky Gate • '.length))).toEqual([
    'plate',
    'teak',
    'teak',
    'summitDeck',
  ]);
  const grade = profile[3]!.point.y;
  expect(profile[2]!.point.y - grade).toBeCloseTo(0.46, 2);
  expect(profile[1]!.point.y - grade).toBeCloseTo(4.08, 2);
  const inward = new Vector3(0, 0, 1);
  const sight = new Raycaster(
    new Vector3(x + 0.74, grade + 1.18, station - 1),
    inward,
    0,
    4.55,
  ).intersectObject(group);
  expect(sight.map((hit) => hit.object.name)).toEqual(['Sky Gate • pavilion']);
  for (const y of [0.5, 2.1, 3.61]) {
    const line = new Raycaster(new Vector3(x + 6.35, grade + y, station - 1), inward, 0, 9);
    const [inner, glazing, outer, brace] = line.intersectObject(group);
    expect(glazing?.object.name).toContain('pavilion');
    expect(outer!.distance - inner!.distance).toBeCloseTo(0.16, 2);
    expect(brace!.distance - outer!.distance).toBeGreaterThan(0.85);
  }
});

it('separates the garden glass, pressure skin and occupied rooms at walking height', () => {
  const ray = new Raycaster(
    new Vector3(x + 114.4, 1144.2, bow - 310),
    new Vector3(0, 0, 1),
    0,
    120,
  );
  const layers = ray.intersectObject(group);
  const gallery = layers.find((hit) => hit.object.name.endsWith('pavilion'));
  const shell = layers.find((hit) => hit.object.name.endsWith('summitGlass'));
  const room = layers.find((hit) => hit.object.name.endsWith('rooms'));
  expect(gallery).toBeDefined();
  expect(shell!.distance - gallery!.distance).toBeGreaterThan(12);
  expect(room!.distance - shell!.distance).toBeGreaterThan(1.2);
  expect(room!.distance - shell!.distance).toBeLessThan(2.2);
});
