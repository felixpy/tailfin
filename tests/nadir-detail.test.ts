import { DisposableBag, type Model } from '@/plugins/sdk';
import {
  axis,
  bed,
  sector,
  wetFace,
  thickness,
  ledge,
  shoulder,
  pitch,
} from '@/plugins/sdk/pool/shaft-parts';
import { Group, Mesh, Raycaster, Vector3, type Object3D } from 'three/webgpu';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { attachShaftHull } from '@/plugins/builtin/skypark/shaft-hull';
import { Frame, polar, turn } from '@/plugins/builtin/skypark/nadir-frame';
import { layout } from '@/plugins/builtin/skypark/nadir-layout';
import { cap } from '@/plugins/builtin/skypark/nadir-cap';
import { pavilions } from '@/plugins/builtin/skypark/nadir-pavilion';
import { spine } from '@/plugins/builtin/skypark/nadir-spine';
import { joinery } from '@/plugins/builtin/skypark/nadir-salon';
import { veranda } from '@/plugins/builtin/skypark/nadir-veranda';
import type { ShipContext } from '@/plugins/builtin/skypark/spec';
import { indexStaticRaycasts } from './static-raycasts';

describe('Deepneedle survey and pressure housings', () => {
  const bag = new DisposableBag();
  const ctx: ShipContext = {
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
    lighting: { sunAzimuth: 94, sunElevation: 29 },
    sampleElevation: () => 0,
    reduceFlashes: () => true,
  };
  let base: Frame, body: Group, shaft: Object3D;
  beforeAll(() => {
    base = new Frame(ctx);
    spine(base);
    body = base.assemble();
    const pools = new Group();
    pools.add(...pavilions(ctx, new Frame(ctx, base.paint)));
    attachShaftHull(ctx, pools);
    const well = pools.getObjectByName('Dive shaft shell');
    if (!(well instanceof Group)) throw Error('Missing pool');
    shaft = well;
    pools.updateMatrixWorld(true);
    body.updateMatrixWorld(true);
    indexStaticRaycasts(body);
  });
  afterAll(() => bag.dispose());

  it('keeps the survey deck collar proud of the skin between adjacent facets', () => {
    for (let i = 0; i < 384; i++) {
      const angle = (turn * (i + 0.31)) / 384;
      const eye = polar(angle, [94, -1053.705]);
      const sight = new Raycaster(eye, polar(angle, [-1, 0]), 0, 11);
      const hit = sight.intersectObject(body)[0];
      expect(hit?.object instanceof Mesh && hit.object.material === base.paint.iron).toBe(true);
    }
  });

  it('returns the standing seams into the rim trim without exposing the lacquer below a clip', () => {
    const frame = new Frame(ctx, base.paint);
    cap(frame);
    const crown = frame.assemble();
    crown.updateMatrixWorld();
    const seams = crown.children.filter((m) => m instanceof Mesh && m.material === base.paint.iron);
    const reach = (x: number, y: number) =>
      new Raycaster(polar(0, [914, y, x]), polar(0, [-1, 0]), 0, 7).intersectObject(crown)[0]!
        .distance;
    expect(reach(0.013, 871)).toBeLessThan(reach(3.655, 871) - 0.2);
    for (const side of [-1, 1]) {
      const groove = reach(side * 2.54, 884.47);
      expect(groove).toBeGreaterThan(reach(side * 2.91, 884.47) + 0.115);
      expect(groove).toBeGreaterThan(reach(side * 0.24, 884.47) + 0.115);
      const socket = reach(side * 1.63, 883.47);
      expect(socket).toBeGreaterThan(reach(side * 1.774, 883.47) + 0.027);
    }
    for (let i = 0; i < 48; i++) {
      const a = (i * turn) / 48;
      const rows = i < 4 ? [872.08, 873.2, 874, 874.89, 875.7, 879] : [874];
      for (const y of rows) {
        const skin = y < 874 ? 909 + ((y - 868) * 0.44) / 6 : 909.44 - ((y - 874) * 0.44) / 9;
        const sight = new Raycaster(polar(a, [914, y]), polar(a, [-1, 0]), 0, 6);
        const seam = sight.intersectObjects(seams)[0];
        expect(seam).toBeDefined();
        expect(914 - seam!.distance).toBeGreaterThan(skin + 0.29);
      }
    }
  });

  it.each([2, 4])('closes both sides of bedroom %i behind the pressure panes', (id) => {
    const frame = new Frame(ctx, base.paint);
    joinery(
      frame,
      (depth, y, half) => [new Vector3(-half, y, -depth), new Vector3(half, y, -depth)],
      id,
      3.8,
      1,
      2.193,
    );
    const room = frame.assemble();
    room.updateMatrixWorld();
    const height = (x: number, depth: number) => {
      const sight = new Raycaster(new Vector3(x, 2, -depth), new Vector3(0, -1, 0), 0, 3);
      return sight.intersectObject(room)[0]?.point.y;
    };
    for (const s of [-1, 1]) {
      for (const depth of [0.18, 0.43, 0.73]) expect(height(s * 1.779, depth)).toBeCloseTo(0.827);
      for (const depth of [0.22, 0.77, 1.81, 2.115])
        expect(height(s * 1.021, depth)).toBeCloseTo(0.723);
      expect(height(s * 2.231, 2.341)).toBeCloseTo(0.012);
      const side = new Raycaster(new Vector3(s * 2.42, 0.546, -1.525), new Vector3(-s, 0, 0), 0, 2);
      const hit = side.intersectObject(room)[0]!;
      expect(Math.abs(hit.point.x)).toBeGreaterThan(1.25);
    }
  });

  it.each([
    ['nadir', -1.55],
    ['corona', -1.56],
    ['sky-gate', -1.86],
  ] as const)('fits the dry bearing to the %s slab', (id, seat) => {
    const room = new Group();
    room.name = 'Dive shaft shell';
    attachShaftHull({ ...ctx, id }, room);
    room.updateMatrixWorld();
    for (let i = 0; i < 12; i++) {
      const a = (i + 0.5) * sector;
      const at = new Vector3(4.975 * Math.sin(a), 0, axis - 4.975 * Math.cos(a));
      const surface = new Raycaster(at, new Vector3(0, -1, 0), 0, 3).intersectObject(room)[0];
      const contact = id === 'corona' && Math.abs(at.x) > 3.827 ? -1.665 : seat;
      expect(surface?.point.y).toBeCloseTo(contact, 4);
    }
  });

  it('gives the pool seats a sprung pad, a taller back and a continuous landing under both', () => {
    const frame = new Frame(ctx, base.paint);
    veranda(frame, 5.3);
    const room = frame.assemble();
    room.updateMatrixWorld();
    const levels = (x: number, r: number) =>
      new Raycaster(new Vector3(r, 2, -x), new Vector3(0, -1, 0), 0, 2.04)
        .intersectObject(room)
        .map((hit) => hit.point.y);
    const crowns = [1.8, 2.4, 2.96].map((x) => {
      const pad = levels(x, 6.132),
        back = levels(x, 6.687);
      expect(pad[0]).toBeGreaterThan(0.43);
      expect(pad[0]).toBeLessThan(0.49);
      expect(back[0]).toBeGreaterThan(0.94);
      expect(back[0]).toBeLessThan(1.08);
      expect(pad[1]).toBeCloseTo(0.334, 3);
      expect(pad.at(-1)).toBeCloseTo(0.008, 3);
      expect(back.at(-1)).toBeCloseTo(pad.at(-1)!, 3);
      return back[0]!;
    });
    expect(Math.max(...crowns) - Math.min(...crowns)).toBeGreaterThan(0.016);
  });

  it('carries the Corona seal below both longitudinal beams', () => {
    const room = new Group();
    room.name = 'Dive shaft shell';
    attachShaftHull({ ...ctx, id: 'corona' }, room);
    room.updateMatrixWorld();
    for (const side of [-1, 1]) {
      for (const x of [3.83, 3.94, 4.051]) {
        for (const offset of [-3.46, -2.91, 0.08, 2.91, 3.46]) {
          const ray = new Raycaster(
            new Vector3(side * x, 0, axis + offset),
            new Vector3(0, -1, 0),
            0,
            3,
          );
          const top = ray.intersectObject(room)[0];
          expect(top?.point.y).toBeCloseTo(-1.665, 4);
        }
      }
    }
    for (let i = 0; i < 48; i++) {
      const a = ((i + 0.5) * sector) / 4;
      const radial = new Raycaster(
        new Vector3(7 * Math.sin(a), -1.686, axis - 7 * Math.cos(a)),
        new Vector3(-Math.sin(a), 0, Math.cos(a)),
        0,
        3,
      ).intersectObject(room)[0];
      expect(7 - radial!.distance).toBeGreaterThan(5.4);
    }
  });

  it('seats the pressure vessel against the room and clears the flared inner bore', () => {
    const assembly = shaft.getObjectByName('Dive · pressure hull');
    if (!assembly) throw Error('Missing pressure hull');
    const sample = (angle: number, r: number, y: number) =>
      shaft.localToWorld(new Vector3(Math.sin(angle) * r, y, axis - Math.cos(angle) * r));
    for (let i = 0; i < 48; i++) {
      const a = (turn * (i + 0.5)) / 48;
      const ring = new Raycaster(
        sample(a, 3.627, -0.8),
        new Vector3(0, -1, 0),
        0,
        2,
      ).intersectObject(assembly)[0]!;
      expect(shaft.worldToLocal(ring.point).y).toBeCloseTo(ledge, 4);
      for (const y of [-2.001, -3.011, -5, -6.4, -7.9, shoulder]) {
        const eye = sample(a, 12, y);
        const dir = sample(a, 0, y).sub(eye).normalize();
        const hit = new Raycaster(eye, dir, 0, 10).intersectObject(assembly)[0]!;
        expect(12 - hit.distance).toBeGreaterThan(3.5 + ((-2 - y) * 5.5) / 6 + 0.125);
      }
    }
  });

  it('carries the neck on twelve keys and seats the grab bars below the drain hatch', () => {
    const assembly = shaft.getObjectByName('Dive · pressure hull')!;
    const radius = (angle: number, y = ledge - 1.51) => {
      const eye = shaft.localToWorld(
        new Vector3(10 * Math.sin(angle), y, axis - 10 * Math.cos(angle)),
      );
      const dir = shaft
        .localToWorld(new Vector3(0, y, axis))
        .sub(eye)
        .normalize();
      return 10 - new Raycaster(eye, dir, 0, 9).intersectObject(assembly)[0]!.distance;
    };
    for (let k = 0; k < 12; k++) {
      expect(radius(k * sector)).toBeGreaterThan(radius((k + 0.5) * sector) + 0.22);
      expect(radius(k * sector, -3.966)).toBeGreaterThan(6.29);
      expect(radius(k * sector, -4.048)).toBeGreaterThan(6.41);
    }
    const bottom = (offset: number) => {
      const origin = shaft.localToWorld(new Vector3(offset, bed - 4, axis + 0.09));
      return new Raycaster(origin, new Vector3(0, 1, 0), 0, 6).intersectObject(assembly)[0]!
        .distance;
    };
    for (const hand of [-0.73, 0.73]) expect(bottom(hand)).toBeLessThan(bottom(0.1) - 0.08);
  });

  it('keeps the pressure-window reflection cylindrical across the tessellation fan', () => {
    const housing = shaft.getObjectByName('Pressure shell');
    const isMesh = (node?: Object3D): node is Mesh => node instanceof Mesh;
    if (!isMesh(housing)) throw Error('Missing shell');
    const g = housing.geometry;
    const vertices = g.getAttribute('position'),
      normals = g.getAttribute('normal');
    const stock = g.getAttribute('finish');
    const point = new Vector3(),
      normal = new Vector3();
    const seen = new Set<number>();
    for (let k = 0; k < vertices.count; k++) {
      if (stock.getX(k) > 0.15) continue;
      point.fromBufferAttribute(vertices, k);
      normal.fromBufferAttribute(normals, k);
      seen.add(Math.floor((shoulder - point.y) / pitch));
      point.y = 0;
      point.z -= axis;
      expect(point.length()).toBeCloseTo(wetFace + thickness, 4);
      expect(point.normalize().dot(normal)).toBeCloseTo(1, 5);
    }
    expect(seen.size).toBe(5);
  });
});
