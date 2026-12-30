import { fountains, seatingAreas } from '@/plugins/builtin/skypark/sky-gate-quays';
import { parcels } from '@/plugins/builtin/skypark/sky-gate-districts';
import { crossing } from '@/plugins/builtin/skypark/sky-gate-terraces';
import { aftCourt, ground } from '@/plugins/builtin/skypark/sky-gate-walks';
import { DisposableBag } from '@engine/core/disposable';
import {
  Box3,
  Group,
  Mesh,
  Raycaster,
  Vector3,
  type BufferGeometry,
  type Object3D,
} from 'three/webgpu';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Model } from '@/plugins/sdk';
import type { ShipContext } from '@/plugins/builtin/skypark/spec';
import { attachShaftHull } from '@/plugins/builtin/skypark/shaft-hull';
import { buildShip } from '@/plugins/builtin/skypark/sky-gate';
import { layout } from '@/plugins/builtin/skypark/sky-gate-layout';
import { hullShift, spanX } from '@/plugins/builtin/skypark/sky-gate-span';
import { fans, intakeY } from '@/plugins/builtin/skypark/sky-gate-inlet';
import { auxiliaries } from '@/plugins/builtin/skypark/sky-gate-outriggers';
import { drives, shaftY } from '@/plugins/builtin/skypark/sky-gate-turbines';
import { depthBerths, poolBerths } from '@/plugins/builtin/skypark/pool-berths';
import {
  apertures,
  sill,
  windowTop,
  wingPost,
  wingRake,
} from '@/plugins/sdk/pool/shell-dimensions';
import { indexStaticRaycasts } from './static-raycasts';
import { checkChaseFraming } from './skypark-chase';

describe('Sky Gate pressure hull and propulsion clearance', () => {
  let hull: Group;
  let ctx: ShipContext;
  beforeAll(() => {
    const bag = new DisposableBag();
    ctx = {
      id: 'sky-gate',
      layout,
      bag,
      model: {
        scene: new Group(),
        byName: new Map(),
        getNode: () => undefined,
        gltf: {} as Model['gltf'],
        animations: [],
      },
      lighting: { sunAzimuth: 30, sunElevation: 21 },
      sampleElevation: () => 0,
      reduceFlashes: () => false,
    };
    hull = buildShip(ctx).exterior;
    hull.updateMatrixWorld(true);
    indexStaticRaycasts(hull);
    return () => bag.dispose();
  });

  checkChaseFraming('sky-gate', () => hull);

  function first(origin: Vector3, direction: Vector3, objects: Object3D[] = hull.children) {
    return new Raycaster(origin, direction).intersectObjects(objects, true)[0];
  }

  it('keeps the navigation lights on the compact tips, beyond every nacelle', () => {
    const bounds = new Box3().setFromObject(hull, true);
    expect(bounds.min.x).toBe(-2500);
    expect(bounds.max.x).toBe(2500);
    for (const side of [-1, 1]) {
      const hits = new Raycaster(
        new Vector3(side * 2700, 538, 3366),
        new Vector3(-side, 0, 0),
      ).intersectObjects(hull.children, true);
      expect(hits[0]?.object.name).toContain('light');
      expect(hits[1]?.object.name).toContain('alloy');
      expect(hits.some((hit) => Math.abs(hit.point.x) === 2496)).toBe(true);
    }
  });

  it('seats both ends of the transfer concourse on the aft terrace', () => {
    const deck = hull.children[0]!.children.filter((obj) => obj.name.endsWith('paving'));
    const radius = aftCourt.rx - aftCourt.tierCount * 63;
    const run = aftCourt.rz - aftCourt.tierCount * 63;
    const y = ground + aftCourt.tierCount * 66;
    for (const x of [-1, 0, 1])
      for (const t of [-1, 1]) {
        const foot = new Vector3(
          spanX(x * radius * 0.73 * 0.77 * 0.928),
          y + 1,
          aftCourt.z + t * run * 0.64,
        );
        const bearing = first(foot, new Vector3(0, -1, 0), deck);
        expect(bearing?.point.y).toBeCloseTo(y, 2);
        const post = first(foot.clone().add(new Vector3(0, 0, t * 10)), new Vector3(0, 0, -t), [
          hull.children[0]!,
        ]);
        expect(post?.distance).toBeLessThan(8);
        expect(post?.object.name).toContain('plate');
      }
  });

  it('lands the load-bearing corners of each hotel, station and hall on the paving', () => {
    const deck = hull.children[0]!.children.filter((x) =>
      /• (paving|ceramic|ashlar|teak)$/.test(x.name),
    );
    const failures: string[] = [];
    const testLoad = (x: number, y: number, z: number) => {
      const hits = new Raycaster(
        new Vector3(spanX(x), y + 0.51, z),
        new Vector3(0, -1, 0),
        0.48,
        0.54,
      ).intersectObjects(deck, false);
      if (!hits.length) failures.push([spanX(x), y, z].map(Math.round).join('/'));
    };

    for (const lot of parcels) {
      const overhang = lot.use === 'station' ? 15.5 : lot.use === 'hall' ? 6.6 : -0.1;
      const inset = lot.use === 'hotel' ? Math.min(lot.run * 0.7, lot.half * 0.76, 47) : 0;
      const footprint = (
        lot.use === 'tower'
          ? [
              [-1, 0],
              [1, 0],
              [0, 1],
              [0, -1],
            ]
          : [
              [-1, -1],
              [-1, 1],
              [1, -1],
              [1, 1],
            ]
      ) as [number, number][];
      for (const [a, b] of footprint) {
        const x = lot.x + a * (lot.half + overhang - inset * 0.32);
        const z = lot.z + b * (lot.run + overhang - inset * 0.32);
        testLoad(x, lot.y, z);
      }
    }
    for (const [x, y, z, r] of fountains)
      for (let i = 0; i < 8; i++) {
        const theta = (Math.PI * i) / 4;
        testLoad(x + r * Math.cos(theta), y, z + r * Math.sin(theta));
      }
    for (const [x, y, z, d, gap] of seatingAreas)
      for (const sign of [-1, 1]) {
        testLoad(x + sign * (gap + 7), y, z - d + 7);
        testLoad(x + sign * (gap + 7), y, z + d - 7);
      }
    expect(failures).toEqual([]);
  }, 15000);

  it('connects the crossing to the terraces and clears the glass roof below', () => {
    for (const u of [0, 0.5, 1]) {
      const [x, y, z] = crossing(u, 0, 0);
      const hits = first(new Vector3(spanX(x), y + 2, z), new Vector3(0, -1, 0), [
        hull.children[0]!,
      ]);
      expect(hits?.point.y).toBeCloseTo(u === 0.5 ? y : 33, 1);
    }
    const overhead = first(new Vector3(0, -28, -2240), new Vector3(0, 1, 0));
    expect(overhead?.point.y).toBeGreaterThan(28);
  });

  it('opens the terrace guards only over the clear width of the crossing', () => {
    const deck = hull.children[0]!;
    const classify = (d: number, side: number) => {
      const [x, y, z] = crossing(side < 0 ? 0 : 1, 0, d);
      const eye = new Vector3(spanX(x) - side * 3, y + 1.54, z);
      const ray = new Raycaster(eye, new Vector3(side, 0, 0), 0, 12);
      return ray.intersectObject(deck)[0]?.object.name;
    };
    for (const side of [-1, 1]) {
      for (const edge of [-1, 1]) {
        expect(classify(edge * 50, side)).toBe('Sky Gate • crystal');
        expect(classify(edge * 43, side)).toBeUndefined();
      }
      expect(classify(0, side)).toBeUndefined();
    }
  });

  it('keeps the curved gallery endpoints and culling bounds finite', () => {
    const buffers = new Set<BufferGeometry>();
    hull.traverse((object) => {
      if (object instanceof Mesh) buffers.add(object.geometry as BufferGeometry);
    });
    expect(buffers.size).toBeGreaterThan(0);
    for (const geometry of buffers) {
      const position = geometry.getAttribute('position');
      expect(position.array.every(Number.isFinite)).toBe(true);
      geometry.computeBoundingSphere();
      expect(geometry.boundingSphere?.radius).toBeGreaterThan(0);
      expect(Number.isFinite(geometry.boundingSphere?.radius)).toBe(true);
    }
  });

  it.each([-1, 1])(
    'encloses the promenade between the keel and its setback balconies on side %i',
    (side) => {
      const sweep = (y: number) =>
        new Raycaster(
          new Vector3(side * (1460 - hullShift), y, 2780),
          new Vector3(side, 0, 0),
        ).intersectObject(hull);
      const upper = sweep(-399);
      const lower = sweep(-446);
      expect(upper[0]?.object.name).toContain('canopy');
      expect(lower[0]?.object.name).toContain('canopy');
      const rear = (hits: typeof upper) =>
        hits.find((hit) => hit.object.name.endsWith('rooms'))!.distance;
      expect(rear(upper) - rear(lower)).toBeGreaterThan(40);
      expect(sweep(-371)[0]?.object.name).toContain('ceramic');
      expect(sweep(-507)[0]?.object.name).toContain('plate');
    },
  );

  it('leaves the bridge sightline and the full span between the launch platforms clear', () => {
    expect(first(new Vector3(...layout.eye), new Vector3(0, 0, -1))).toBeUndefined();
    for (const exit of layout.exits) {
      const p = new Vector3(...exit.origin);
      const inward = new Vector3(-Math.sign(p.x), 0, 0);
      const span = Math.abs(p.x) * 2;
      expect(span).toBe(1300);
      p.addScaledVector(inward, 1).y += 1.7;
      expect(first(p, inward)?.distance).toBeCloseTo(span - 1, 1);
      expect(first(p, new Vector3(0, -1, 0))).toBeUndefined();
    }
  });

  it.each([-1, 1])('keeps each auxiliary rotor inside its circular shroud on side %i', (side) => {
    const lining = hull.getObjectsByProperty('name', 'Sky Gate • alloy');
    for (const [x, y, z, r] of auxiliaries) {
      const hub = new Vector3(side * spanX(x), y, z + r * 0.91);
      const assembly = hull.children.find((child) => child.position.distanceTo(hub) < 0.001);
      const rotor = assembly?.getObjectByName('Sky Gate • rotor');
      if (!(rotor instanceof Mesh))
        throw new Error('Missing auxiliary rotor at ' + hub.toArray().join('/'));
      const position = (rotor.geometry as BufferGeometry).getAttribute('position');
      const point = new Vector3();
      let swept = 0;
      for (let i = 0; i < position.count; i++) {
        point.fromBufferAttribute(position, i).applyMatrix4(rotor.matrixWorld).sub(hub);
        swept = Math.max(swept, Math.hypot(point.x, point.y));
      }
      const distances = Array.from({ length: 8 }, (_, i) => {
        const a = (i * Math.PI) / 4;
        const ray = new Raycaster(hub, new Vector3(Math.cos(a), Math.sin(a), 0), 0, r);
        const wall = ray.intersectObjects(lining, false)[0];
        if (!wall) throw new Error('Missing shroud at ' + hub.toArray().join('/'));
        return wall.distance;
      });
      const closest = Math.min(...distances);
      expect(closest - swept).toBeGreaterThan(2);
      expect(Math.max(...distances) - closest).toBeLessThan(0.5);
    }
  });

  it.each([-1, 1])('leaves each fan face and recessed exhaust open on side %i', (side) => {
    for (const x of fans) {
      const inlet = first(new Vector3(x * side + 88, intakeY + 9, -6250), new Vector3(0, 0, 1));
      expect(inlet?.object.name).toBe('Compressor blades');
      expect(inlet?.point.z).toBeGreaterThan(-4400);
      expect(inlet?.point.z).toBeLessThan(-4219);
    }
    for (const x of drives) {
      const exhaust = first(new Vector3(x * side + 96, shaftY + 8, 5800), new Vector3(0, 0, -1));
      expect(exhaust?.object.name).toContain('rotor');
      expect(exhaust?.point.z).toBeGreaterThan(5000);
      expect(exhaust?.point.z).toBeLessThan(5200);
    }
  });

  it.each([
    { name: 'Panorama pool shell', berth: poolBerths['sky-gate'], floorMm: 1150 },
    { name: 'Dive shaft shell', berth: depthBerths['sky-gate'], floorMm: undefined },
  ])(
    'connects $name to the keel with three outboard windows and a clear basin',
    ({ name, berth, floorMm }) => {
      const room = hull.getObjectByName(name);
      if (!room) throw new Error('Missing ' + name);
      expect(room.position.toArray()).toEqual(berth.origin);
      expect(room.rotation.y).toBeCloseTo(berth.yaw);
      const structure = hull.children.filter((child) => child !== room);
      const centre = room.localToWorld(new Vector3(0, -0.3, -1.5));
      const out = new Vector3(-1, 0, 0).transformDirection(room.matrixWorld);
      const down = new Vector3(0, -1, 0);
      const aft = new Vector3(0, 0, 1).transformDirection(room.matrixWorld);
      expect(out.x).toBeCloseTo(Math.sign(room.position.x), 5);
      const high = windowTop(5.3);
      for (const [a, b] of apertures) {
        const z = (a + b) / 2;
        const eye = room.localToWorld(new Vector3(0, 1.6, z));
        const pane = first(eye, out, [room]);
        expect(pane?.object.name).toContain('crystal');
        expect(pane?.distance).toBeCloseTo(7.16, 3);
        expect(first(eye, out, structure)).toBeUndefined();
        for (const y of [sill - 0.06, high + 0.06]) {
          const frame = room.localToWorld(new Vector3(0, y, z));
          expect(first(frame, out, [room])?.object.name).toContain('ceramic');
        }
      }
      const mid = (apertures[1][1] + apertures[2][0]) / 2;
      for (const z of [-mid, mid]) {
        for (const y of [0.5, 3.5]) {
          const rib = room.localToWorld(new Vector3(0, y, z));
          const hit = first(rib, out, [room])!;
          expect(hit.object.name).toContain('ceramic');
          expect(room.worldToLocal(hit.point).x).toBeCloseTo(
            wingPost.anchor + wingPost.depth + (y * wingRake(ctx.id)) / wingPost.height,
            3,
          );
        }
      }
      const origin = room.localToWorld(new Vector3(0, 1.6, 0));
      for (const wall of [aft, aft.clone().negate(), out.clone().negate()]) {
        expect(first(origin, wall, [room])?.object.name).toMatch(/ceramic|alloy/);
      }
      expect(first(centre, down, structure)).toBeUndefined();
      for (const side of [-1, 1]) {
        const deck = room.localToWorld(new Vector3(side * 5.7, 1.68, -3));
        const farCorner = room.localToWorld(new Vector3(-side * 3.71, -1.45, 5.91));
        expect(first(deck, farCorner.sub(deck).normalize(), structure)).toBeUndefined();
      }
      const back = first(centre, aft, structure);
      expect(back?.distance).toBeGreaterThanOrEqual(11.5);
      expect(back?.distance).toBeLessThan(12);
      const lift = room.localToWorld(new Vector3(0, 8, 14));
      const keel = first(lift, new Vector3(0, 1, 0), structure);
      expect(keel?.distance).toBeGreaterThan(40);
      expect(keel?.distance).toBeLessThan(51);
      const bottom = first(centre, down, [room]);
      expect(bottom && Math.round(bottom.distance * 1000)).toBe(floorMm);
    },
  );

  it('keeps the 7 m bore clear to the load-bearing ring of the dive shaft', () => {
    const room = hull.getObjectByName('Dive shaft shell');
    if (!room) throw new Error('Missing dive shaft');
    const centre = room.localToWorld(new Vector3(0, -0.3, -1.5));
    const base = room.localToWorld(new Vector3(0, -8, -1.5));
    const down = new Vector3(0, -1, 0);
    for (let i = 0; i < 16; i++) {
      const azimuth = ((i + 0.125) * Math.PI) / 8;
      const radius = new Vector3(Math.cos(azimuth), 0, Math.sin(azimuth));
      const edge = centre.clone().addScaledVector(radius, 3.5);
      const outer = base.clone().addScaledVector(radius, 9.3);
      const seat = centre.clone().addScaledVector(radius, 3.83).addScaledVector(down, 1.26);
      expect(first(seat, down, [room])).toBeUndefined();
      const neck = centre.clone().addScaledVector(radius, 3.83).addScaledVector(down, 1.7);
      expect(first(outer, down)).toBeUndefined();
      expect(first(neck, outer.sub(neck).normalize())).toBeUndefined();
      expect(first(edge, down, [room])).toBeUndefined();
      expect(first(edge.addScaledVector(radius, 0.03), down, [room])?.distance).toBeCloseTo(
        1.23,
        3,
      );
    }
  });
  it('seals the load ring to the shared pressure hull around the full shaft', () => {
    const upper = hull.getObjectByName('Dive shaft shell');
    if (!upper) throw new Error('Missing dive shaft');
    const assembly = new Group();
    const room = upper.clone();
    assembly.add(room);
    attachShaftHull(ctx, assembly);
    assembly.updateMatrixWorld(true);
    indexStaticRaycasts(assembly);
    const down = new Vector3(0, -1, 0);
    for (let i = 0; i < 24; i++) {
      const theta = (i * Math.PI) / 12;
      const seat = (r: number) =>
        room.localToWorld(new Vector3(r * Math.sin(theta), -0.3, -1.5 + r * Math.cos(theta)));
      expect(first(seat(3.5), down, [assembly])?.distance).toBeCloseTo(1.25, 3);
      for (const r of [3.54, 3.78]) {
        expect(first(seat(r), down, [assembly])?.distance).toBeCloseTo(1.23, 3);
      }
      const skirt = seat(3.86).addScaledVector(down, 1.66);
      expect(first(skirt, new Vector3(0, 1, 0), [assembly])?.distance).toBeCloseTo(0.1, 3);
    }
  });
});
