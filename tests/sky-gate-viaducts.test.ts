import { DisposableBag } from '@engine/core/disposable';
import { DoubleSide, Group, MeshBasicMaterial, Raycaster, Vector3 } from 'three/webgpu';
import { beforeAll, expect, it } from 'vitest';
import { buildCrown } from '@/plugins/builtin/skypark/sky-gate-crown';
import { layout } from '@/plugins/builtin/skypark/sky-gate-layout';
import { spanX } from '@/plugins/builtin/skypark/sky-gate-span';
import { terraces } from '@/plugins/builtin/skypark/sky-gate-terraces';
import { viaducts } from '@/plugins/builtin/skypark/sky-gate-viaducts';
import { Works } from '@/plugins/builtin/skypark/sky-gate-works';
import type { Coatings } from '@/plugins/builtin/skypark/sky-gate-finish';
import type { ShipContext } from '@/plugins/builtin/skypark/spec';
import { indexStaticRaycasts } from './static-raycasts';

let crossings: Group;
let pressureBand: Group;
let paving: Group['children'];

beforeAll(() => {
  const bag = new DisposableBag();
  const works = new Works('hull');
  viaducts(works);
  const material = bag.track(new MeshBasicMaterial({ side: DoubleSide }));
  const paint = new Proxy({} as Coatings, { get: () => material });
  crossings = works.finish({ bag } as ShipContext, paint);
  crossings.updateMatrixWorld();
  const decks = new Works('hull');
  terraces(decks);
  const quays = decks.finish({ bag } as ShipContext, paint);
  quays.updateMatrixWorld();
  paving = quays.children.filter((mesh) => mesh.name.endsWith('paving'));
  const flank = new Works('hull');
  flank.stern(buildCrown);
  pressureBand = flank.finish({ bag } as ShipContext, paint);
  pressureBand.updateMatrixWorld();
  for (const part of [crossings, quays, pressureBand]) indexStaticRaycasts(part);
  return () => bag.dispose();
});

it('keeps the forward view clear beneath the bridge brow when looking up, down or across', () => {
  for (const x of [-1, 0, 1])
    for (const y of [-0.7, 0, 0.7]) {
      const ray = new Raycaster(new Vector3(...layout.eye), new Vector3(x, y, -1).normalize());
      expect(ray.intersectObject(crossings)).toHaveLength(0);
    }
});

it.each([
  { z: -2060, roof: 1130, crown: -2275, port: 210, starboard: 98 },
  { z: 1500, roof: 972, crown: 1857, port: 322, starboard: 210 },
])(
  'seats the paired ribs and the lift footings on both sides of the $z crossing',
  ({ z, roof, crown, port, starboard }) => {
    for (const s of [-1, 1]) {
      const grade = s < 0 ? port : starboard;
      const shoe = new Raycaster(
        new Vector3(480 * s, grade + 0.1, z + 42),
        new Vector3(s, 0, 0),
        0,
        100,
      );
      expect(shoe.intersectObject(crossings)[0]?.object.name).toContain('ashlar');
      shoe.ray.origin.y -= 1;
      expect(shoe.intersectObject(crossings)).toHaveLength(0);

      for (const [dx, dz] of [
        [-52, 0],
        [52, 0],
        [0, 253],
        [0, -253],
      ] as const) {
        const probe = new Raycaster(
          new Vector3(592 * s + dx, grade + 1, z + dz),
          new Vector3(0, -1, 0),
        );
        const floor = probe.intersectObjects(paving)[0];
        expect(floor?.point.y).toBeCloseTo(grade, 2);
      }

      const entrance = new Raycaster(
        new Vector3(500 * s, grade + 2.78, z + 2),
        new Vector3(s, 0, 0),
        0,
        50,
      );
      const vestibule = entrance.intersectObject(crossings);
      expect(vestibule[0]?.object.name).toBe('Sky Gate • crystalDoors');
      expect(vestibule[1]?.object.name).toBe('Sky Gate • alloyDoors');
      expect(vestibule[1]!.distance - vestibule[0]!.distance).toBeGreaterThan(4.9);
      entrance.ray.origin.y = grade + 4.02;
      expect(entrance.intersectObject(crossings)[0]?.object.name).toBe('Sky Gate • crystalDoors');
      entrance.ray.origin.y = grade + 8.38;
      expect(entrance.intersectObject(crossings)[0]?.object.name).toContain('plate');
      const pull = new Raycaster(
        new Vector3(536.2 * s, grade + 0.8, z + 0.21),
        new Vector3(s, 0, 0),
        0,
        0.4,
      );
      const hardware = pull.intersectObject(crossings);
      expect(
        hardware.find((hit) => hit.object.name.endsWith('crystalDoors'))?.distance,
      ).toBeCloseTo(0.3, 3);
      expect(hardware.map((hit) => hit.object.name.split(' • ')[1])).toEqual([
        'alloyDoors',
        'alloyDoors',
        'alloyDoors',
        'crystalDoors',
        'alloyDoors',
      ]);
      expect(hardware[2]!.distance - hardware[0]!.distance).toBeCloseTo(0.06, 3);
      expect(hardware[4]!.distance).toBeCloseTo(0.326, 3);
      pull.ray.origin.y = grade + 1.23;
      const grip = pull.intersectObject(crossings);
      expect(grip.map((hit) => hit.object.name.split(' • ')[1])).toEqual([
        'alloyDoors',
        'alloyDoors',
        'crystalDoors',
      ]);
      expect(grip[2]!.distance - grip[1]!.distance).toBeGreaterThan(0.12);
      for (const offset of [-108, 27, 102]) {
        const seat = new Raycaster(
          new Vector3(529 * s, 382, z + offset),
          new Vector3(0, 1, 0),
          0,
          32,
        );
        const joint = seat.intersectObject(crossings);
        expect(joint).toHaveLength(1);
        expect(joint[0]!.object.name).toContain('plate');
      }

      const up = new Raycaster(new Vector3(4, roof - 180, crown + s * 85), new Vector3(0, 1, 0));
      const underside = up.intersectObject(crossings)[0]!;
      expect(underside.point.y).toBeGreaterThan(roof - 145);
      expect(underside.point.y).toBeLessThan(roof - 130);
      up.ray.origin.y = roof - 103;
      up.far = 45;
      const layers = up.intersectObject(crossings);
      expect(layers.map((hit) => hit.object.name.split(' • ')[1])).toEqual([
        'alloy',
        'plate',
        'plate',
        'alloy',
      ]);
      expect(layers[1]!.point.y - layers[0]!.point.y).toBeGreaterThan(0.5);
      expect(layers[3]!.point.y - layers[2]!.point.y).toBeGreaterThan(0.5);
      for (const flank of [-1, 1]) {
        const station = z + (crown - z) * 0.25 + 103 * flank;
        const pin = new Raycaster(
          new Vector3(170 * s, 632.1, station + 2.1),
          new Vector3(s, 0, 0),
          0,
          160,
        );
        const bearing = pin.intersectObject(crossings);
        const seat = bearing.find((hit) => hit.object.name.endsWith('plate'));
        expect(seat?.distance).toBeCloseTo(132, 2);
        expect(bearing[0]!.distance).toBeLessThan(50);
        expect(bearing.at(-1)!.object.name).toContain('alloy');
        expect(bearing.at(-1)!.distance).toBeGreaterThan(seat!.distance);
      }
    }
  },
);

it('keeps the lobby paving continuous from the glass doors to the lifts and under the seat feet', () => {
  const down = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 1.3);
  for (const [z, side, grade] of [
    [-2060, -1, 210],
    [-2060, 1, 98],
    [1500, -1, 322],
    [1500, 1, 210],
  ] as const) {
    const floor = grade + 0.046;
    for (const setback of [0.243, 0.92, 1.73, 3.62, 4.504]) {
      down.ray.origin.set(side * (536.5 + setback), grade + 1.22, z + 1.49);
      const hit = down.intersectObject(crossings)[0]!;
      expect(hit.object.name).toContain('paving');
      expect(hit.point.y).toBeCloseTo(floor, 3);
    }
    down.ray.origin.set(side * (536.5 + 3.843), grade + 1.34, z + 10.11);
    const chair = down.intersectObject(crossings);
    expect(chair[0]!.point.y - floor).toBeCloseTo(0.463, 2);
    expect(chair.at(-2)!.object.name).toContain('paving');
    expect(chair.at(-2)!.point.y).toBeCloseTo(floor, 3);
    const shoe = chair.at(-1)!;
    expect(shoe.object.name).toContain('alloy');
    expect(floor - shoe.point.y).toBeGreaterThan(0);
    expect(floor - shoe.point.y).toBeLessThan(0.005);
  }
});

it('keeps the folded piers close to the elliptical curtain wall at each occupied level', () => {
  for (const [z, heights] of [
    [-2060, [716, 795, 877, 961, 1080]],
    [1500, [718, 797, 922]],
  ] as const) {
    for (const side of [-1, 1])
      for (const h of heights)
        for (const [dx, dz] of [
          [side, 0],
          [0, -1.61],
          [0, 1.61],
        ] as const) {
          const outward = new Vector3(dx, 0, dz);
          const start = new Vector3(side * spanX(1830), h, z).addScaledVector(outward, 340);
          const inward = outward.normalize().negate();
          const at = new Raycaster(start, inward, 0, 200);
          const hits = at.intersectObject(crossings);
          const pane = hits.find((hit) => hit.object.name.endsWith('rooms'));
          expect(pane).toBeDefined();
          expect(hits[0]!.object.name).toContain('alloy');
          const reveal = pane!.distance - hits[0]!.distance;
          expect(reveal).toBeGreaterThan(1);
          expect(reveal).toBeLessThan(12);
        }
  }
});

it.each([
  { z: -2060, roof: 1130, bow: -215 },
  { z: 1500, roof: 972, bow: 357 },
])(
  'lands the train shed below both terminal roofs at $z and leaves the glazed ridge open',
  ({ z, roof, bow }) => {
    const roofAt = (u: number) => {
      const ray = new Raycaster(
        new Vector3(u * 540, roof + 90, z + bow * (1 - u * u) + 9),
        new Vector3(0, -1, 0),
        0,
        120,
      );
      return ray.intersectObject(crossings)[0]!;
    };
    const ridge = roofAt(0.01);
    expect(ridge.object.name).toContain('glass');
    expect(ridge.point.y).toBeGreaterThan(roof + 35);
    for (const side of [-1, 1]) {
      expect(roofAt(side * 0.45).object.name).toContain('alloy');
      const tongue = roofAt(side * 0.6);
      expect(tongue.object.name).toContain('plate');
      expect(tongue.point.y).toBeCloseTo(roof - 15, 2);
    }
    for (const u of [-0.9, 0.9]) {
      const end = roofAt(u);
      expect(end.object.name).toContain('plate');
      expect(end.point.y).toBeLessThan(roof + 11);
    }
  },
);

it.each([
  {
    name: 'forward',
    foot: [409.416, -1156.503],
    heads: [
      [393.575, -1154.39],
      [425.385, -1157.456],
    ],
  },
  {
    name: 'aft',
    foot: [410.44, 2337.53],
    heads: [
      [394.45, 2336.79],
      [426.42, 2337.86],
    ],
  },
] as const)(
  'anchors both rakers at the $name arrival bay to the deck and eave',
  ({ foot, heads }) => {
    for (const side of [-1, 1]) {
      const shoe = new Raycaster(
        new Vector3(side * foot[0], 481, foot[1]),
        new Vector3(0, -1, 0),
        0,
        12,
      );
      const base = shoe.intersectObject(crossings);
      expect(base.map((h) => h.object.name.split(' • ')[1])).toEqual(['alloy', 'teak', 'alloy']);
      expect(base[0]!.point.y - base[1]!.point.y).toBeGreaterThan(1.4);
      expect(base[1]!.point.y - base[2]!.point.y).toBeGreaterThan(0.2);
      for (const [x, z] of heads) {
        const up = new Raycaster(new Vector3(side * x, 499, z), new Vector3(0, 1, 0), 0, 12);
        const hits = up.intersectObject(crossings);
        expect(hits).toHaveLength(4);
        expect(hits.every((h) => h.object.name.endsWith('alloy'))).toBe(true);
        const [leg, collar, girder, cap] = hits;
        expect(leg!.face!.normal.y).toBeCloseTo(-0.43, 1);
        expect(collar!.face!.normal.y).toBeLessThan(-0.99);
        expect(girder!.face!.normal.y).toBeLessThan(-0.99);
        expect(cap!.face!.normal.y).toBeGreaterThan(0.99);
        expect(cap!.point.y - girder!.point.y).toBeGreaterThan(0.4);
      }
    }
  },
);

it.each([-1216.36, 2279.48])(
  'continues the lower deck through the collar to the lift bank at %f',
  (z) => {
    const down = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 18);
    for (const side of [-1, 1]) {
      for (const x of [438, 461.5, 484.19]) {
        down.ray.origin.set(side * x, 489.14, z + 10.927);
        const floor = down.intersectObject(crossings)[0]!;
        expect(floor.object.name).toContain(x < 459 ? 'ceramic' : 'pavingLobby');
        expect(floor.point.y).toBeCloseTo(472.864, 3);
      }
      const ahead = new Raycaster(
        new Vector3(side * 438, 474.3, z + 10.72),
        new Vector3(side, 0, 0),
        0,
        64,
      );
      const stop = ahead.intersectObject(crossings)[0]!;
      expect(stop.object.name).toContain('alloy');
      expect(stop.distance).toBeGreaterThan(50);
      ahead.ray.origin.x = 438;
      ahead.ray.direction.x = 1;
      expect(stop.distance).toBeLessThan(ahead.intersectObject(pressureBand)[0]!.distance);
      ahead.ray.origin.set(side * 475, 492.1, z + 9.6);
      ahead.ray.direction.x = side;
      const grille = ahead.intersectObject(crossings);
      expect(grille.map((h) => h.object.name.split(' • ')[1])).toEqual(['alloy', 'light', 'teak']);
      expect(grille[1]!.distance - grille[0]!.distance).toBeGreaterThan(0.3);
      expect(grille[2]!.distance - grille[1]!.distance).toBeGreaterThan(0.2);
    }
  },
);

it.each([-1216.36, 2279.48])('seats the lower link at %f below the pressure windows', (z) => {
  for (const s of [-1, 1]) {
    const through = new Raycaster(
      new Vector3(442.157 * s, 492.42, z - 140),
      new Vector3(0, 0, 1),
      0,
      280,
    );
    const clear = through.intersectObject(crossings);
    expect(clear.map((hit) => hit.object.name.split(' • ')[1])).toEqual(['pavilion', 'pavilion']);
    expect(clear[1]!.distance - clear[0]!.distance).toBeCloseTo(128.928, 2);
    for (const flank of [-1, 1])
      for (const [h, d] of [
        [-42, 28],
        [-41.5, 62],
        [-40, 69],
        [-37, 74.5],
        [-32, 78.2],
        [-23.5, 79.7],
        [2, 80],
      ] as const) {
        const seam = new Raycaster(
          new Vector3(s * 435, 493 + h * 0.976, z + flank * d * 0.976),
          new Vector3(s, 0, 0),
          0,
          30,
        );
        const front = seam.intersectObject(crossings)[0]!;
        expect(front.object.name).toContain('alloy');
        expect(front.distance).toBeCloseTo(17.6, 2);
      }
  }
  for (const offset of [-42, 19, 48]) {
    const ray = new Raycaster(new Vector3(350, 552, z + offset), new Vector3(1, 0, 0), 0, 290);
    const window = ray.intersectObject(pressureBand)[0]!;
    expect(window.object.name).toContain('rooms');
    expect(ray.intersectObject(crossings)).toHaveLength(0);
    for (const y of [448.48, 535.4]) {
      ray.ray.origin.y = y;
      const hull = ray.intersectObject(pressureBand)[0]!;
      expect(hull.object.name).toContain('plate');
      const tie = new Raycaster(
        hull.point.clone().add(new Vector3(2, 1, 0)),
        new Vector3(0, -1, 0),
        0,
        2,
      );
      expect(tie.intersectObject(crossings)[0]?.distance).toBeCloseTo(1, 2);
    }
  }
});
