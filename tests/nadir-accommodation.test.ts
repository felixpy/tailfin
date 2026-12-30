import { type BufferGeometry, Group, InstancedMesh, Mesh, Raycaster, Vector3 } from 'three/webgpu';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DisposableBag, type Model } from '@/plugins/sdk';
import { buildShip } from '@/plugins/builtin/skypark/nadir';
import { polar } from '@/plugins/builtin/skypark/nadir-frame';
import { harbourWidth } from '@/plugins/builtin/skypark/nadir-hangars';
import { layout } from '@/plugins/builtin/skypark/nadir-layout';
import { sector } from '@/plugins/builtin/skypark/nadir-lift';
import { indexStaticRaycasts } from './static-raycasts';

const bay = (sector - harbourWidth * 2) / 96;
const glass = 'Nadir · laminated gallery glazing';

describe('Nadir accommodation and public decks', () => {
  const bag = new DisposableBag();
  let ship: Group;
  beforeAll(() => {
    const { exterior } = buildShip({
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
      lighting: { sunElevation: 32, sunAzimuth: 119 },
      sampleElevation: () => 0,
      reduceFlashes: () => true,
    });
    exterior.updateMatrixWorld(true);
    indexStaticRaycasts(exterior);
    ship = exterior;
  });
  afterAll(() => bag.dispose());

  function hits(point: Vector3, direction: Vector3, range = 28) {
    return new Raycaster(point, direction, 0, range).intersectObject(ship);
  }

  it('keeps the ship free of canopy instances and batches the extra storeys', () => {
    let meshes = 0,
      triangles = 0;
    ship.traverse((part) => {
      if (!(part instanceof Mesh)) return;
      const geometry = part.geometry as BufferGeometry;
      expect(geometry.hasAttribute('aCrown')).toBe(false);
      const indices = geometry.index?.count ?? geometry.getAttribute('position').count;
      triangles += (indices / 3) * (part instanceof InstancedMesh ? part.count : 1);
      meshes++;
    });
    expect(ship.getObjectByName('Terraces · planted canopy')).toBeUndefined();
    expect(meshes).toBeLessThan(48);
    expect(triangles).toBeLessThan(1_300_000);
  });

  it('provides a clear balcony, a solid screen on each side and an eye-level view above the rail', () => {
    for (const [index, base] of [787.63, 805.06, 846.12].entries()) {
      const a = index * sector + 5.375 * bay;
      const inward = polar(a, [-1, 0]);
      const [rail, door] = hits(polar(a, [908, base + 0.72]), inward);
      expect(rail?.object.name).toBe(glass);
      expect(door?.object.name).toBe('Nadir · pressure windows');
      expect(door!.distance - rail!.distance).toBeCloseTo(1.6, 2);
      expect(hits(polar(a, [908, base + 1.61]), inward)[0]?.object.name).toBe(door!.object.name);
      const eye = rail!.point
        .clone()
        .lerp(door!.point, 0.5)
        .setY(base + 1.61);
      const partitions = [-1, 1].map((side) => hits(eye, polar(a, [0, 0, side]), 2)[0]!);
      expect(partitions.map((hit) => hit.object.name)).toEqual(['White ceramic', 'White ceramic']);
      const width = partitions[0]!.distance + partitions[1]!.distance;
      expect(width).toBeGreaterThan(3.55);
      expect(width).toBeLessThan(3.75);
      expect(hits(eye, new Vector3(0, -1, 0), 2)[0]?.point.y).toBeCloseTo(base, 3);
      expect(hits(eye, new Vector3(0, 1, 0), 3)[0]?.point.y).toBeCloseTo(base + 3.52, 3);
    }
  });

  it('carries a three-bay terrace under a radiused ceiling return on each hull band', () => {
    for (const [i, base] of [787.63, 805.06, 846.12].entries()) {
      const angle = i * sector + 3.625 * bay;
      const point = (rise: number) => polar(angle, [896.4 - (i === 1 ? 0.69 : 0), base + rise]);
      const width = (h: number) =>
        [-1, 1].reduce((total, side) => {
          const wall = hits(point(h), polar(angle, [0, 0, side]), 6)[0]!;
          expect(wall.object.name).toBe('White ceramic');
          return total + wall.distance;
        }, 0);
      const clear = width(1.57);
      expect(clear).toBeGreaterThan(10.65);
      expect(clear).toBeLessThan(11.06);
      expect(width(3.49)).toBeLessThan(clear - 0.28);
    }
  });

  it('separates occupied rooms right up to the glass and starts both doors on the landing', () => {
    const a = sector + 38.5 * bay;
    const base = 822.97 + 2 * 3.8;
    for (const side of [-1, 1]) {
      const wall = hits(
        polar(a, [894.282, base + 1.19, 0.31 * side]),
        polar(a, [0, 0, -side]),
        0.442,
      )[0];
      expect(wall?.distance).toBeGreaterThan(0.185);
      expect(wall?.distance).toBeLessThan(0.25);
      const at = polar(a, [895.68, base + 1.19, 2.303 * side]);
      const pane = hits(at, polar(a, [-1, 0]), 1.234)[0]!;
      expect(pane.object.name).toBe(glass);
      expect(pane.uv?.x).toBeCloseTo(2.303 * side, 2);
      expect(pane.uv?.y).toBeCloseTo(-8 - 1.19, 2);
    }
  });

  it('closes the sleeping alcove under an upper deck and leaves a clear aisle at the foot', () => {
    const a = sector + 38.5 * bay;
    const top = 833.8;
    const origin = (r: number) => polar(a, [r, top, 3.786]);
    const down = new Vector3(0, -1, 0);
    const layers = hits(origin(891.128), down, 3.34);
    const floor = 822.97 + 2 * 3.8;
    expect(layers[0]!.point.y - floor).toBeGreaterThan(0.53);
    expect(layers[0]!.point.y - floor).toBeLessThan(0.73);
    expect(layers.at(-1)!.point.y).toBeCloseTo(floor, 3);
    const up = new Vector3(0, 1, 0);
    for (const d of [892.3, 893.57]) {
      const aisle = hits(origin(d), down, 3.34);
      expect(aisle[0]!.point.y).toBeCloseTo(floor, 2);
      const ceiling = hits(origin(d), up, 1.19);
      expect(ceiling[0]!.point.y - floor).toBeCloseTo(3.8 - 0.381, 3);
    }
  });

  it('supports the upper reading room right up to its full-height window', () => {
    const angle = sector + 38.5 * bay;
    const floor = 822.97 + 3 * 3.8;
    for (const x of [-3.29, 3.29]) {
      const edge = hits(polar(angle, [894.569, floor + 0.53, x]), new Vector3(0, -1, 0), 0.6);
      expect(edge[0]?.point.y).toBeCloseTo(floor + 0.005, 2);
      const spandrel = hits(polar(angle, [895.97, floor - 0.14, x]), polar(angle, [-1, 0]), 1.413);
      expect(spandrel.map((hit) => hit.object.name)).toEqual(['White ceramic']);
    }
  });

  it('lands both shoulders of the forward cabin on a full service bay', () => {
    const inward = polar(0, [-1, 0]);
    for (const side of [-1, 1]) {
      const contact = hits(polar(0, [906, 833.61, 22.571 * side]), inward, 17);
      expect(contact[0]!.distance).toBeLessThan(8.732);
      expect(contact.map((hit) => hit.object.name)).not.toContain(glass);
      const neighbour = hits(polar(0, [906, 833.61, 34.582 * side]), inward, 17);
      expect(neighbour.map((hit) => hit.object.name)).toContain(glass);
    }
  });

  it('rests the lounge seats on a single deck with the glass door behind them', () => {
    const angle = 43.5 * bay;
    const x = -894.73 * bay * 0.24 + 0.77;
    const layers = hits(polar(angle, [895.35, 824.2, x]), new Vector3(0, -1, 0), 1.4);
    expect(layers.map((hit) => hit.object.name)).toEqual([
      'White ceramic',
      'Recesses',
      'Weathered nickel',
    ]);
    expect(layers[0]?.point.y).toBeCloseTo(822.97 + 0.47, 3);
    expect(layers[2]?.point.y).toBeCloseTo(822.97, 3);
    const view = hits(polar(angle, [908, 823.6, x]), polar(angle, [-1, 0]), 14);
    expect(view.map((hit) => hit.object.name)).toEqual([glass, 'Blue iron', glass]);
    expect(view[2]!.distance - view[0]!.distance).toBeCloseTo(1.72, 2);
  });

  it('lands the promenade double doors on a common post around a tapered bow', () => {
    const centre = new Vector3(213.973, 1031.2, -459.831);
    const tangent = new Vector3(6.537, 0, 14.565).normalize();
    const inward = new Vector3(-tangent.z, 0, tangent.x);
    for (const offset of [-0.56, 0, 0.56]) {
      const aim = centre.clone().addScaledVector(tangent, offset).addScaledVector(inward, -1);
      const through = hits(aim, inward, 1.1);
      expect(through.map((hit) => hit.object.name)).toEqual(
        offset ? [glass] : ['Blue iron', glass],
      );
      expect(through.at(-1)?.uv?.x).toBeCloseTo(offset, 2);
      expect(through.at(-1)?.uv?.y).toBeCloseTo(-25.2, 2);
      expect(through[0]!.distance).toBeCloseTo(offset ? 1 : 0.963, 2);
    }
  });

  it('keeps the oval promenade between the guard and a full-depth observation room', () => {
    const direction = new Vector3(-1, 0, 0);
    const [rail, pane] = hits(new Vector3(312, 1030.7, -4), direction, 45);
    expect([rail?.object.name, pane?.object.name]).toEqual([glass, glass]);
    expect(pane!.distance - rail!.distance).toBeGreaterThan(8);
    const [window, wall] = hits(new Vector3(312, 1031.61, -4), direction, 45);
    expect(window?.distance).toBeCloseTo(pane!.distance, 3);
    expect(wall!.distance - window!.distance).toBeGreaterThan(7);
  });
});
