import { DisposableBag } from '@engine/core/disposable';
import { Group, Raycaster, Vector2, Vector3 } from 'three/webgpu';
import { expect, it, onTestFinished } from 'vitest';
import type { Model } from '@/plugins/sdk';
import { layout } from '@/plugins/builtin/skypark/nadir-layout';
import type { ShipContext, ShipId } from '@/plugins/builtin/skypark/spec';
import { furnishings } from '@/plugins/builtin/skypark/suite-furnishings';
import { suiteWalk } from '@/plugins/builtin/skypark/suite-walk';
import { galleryMaterial } from '@/plugins/sdk/deck/coating';
import { gallery } from '@/plugins/sdk/deck/gallery';
import { Navigation } from '@/plugins/sdk/deck/navigation';
import { doorLeaf, slidingWalls, station } from '@/plugins/sdk/deck/plan';
import { indexStaticRaycasts } from './static-raycasts';

it('stops a body radius from the actual gallery fittings, door leaves and telescope', () => {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  const ctx: ShipContext = {
    bag,
    id: 'nadir',
    layout,
    lighting: { sunAzimuth: 43, sunElevation: 24 },
    sampleElevation: () => 0,
    reduceFlashes: () => false,
    model: {
      scene: new Group(),
      animations: [],
      gltf: {} as Model['gltf'],
      byName: new Map(),
      getNode: () => undefined,
    },
  };
  const scene = new Group();
  const moveDoors = gallery(ctx, scene);
  scene.add(furnishings(ctx, galleryMaterial(ctx)));
  indexStaticRaycasts(scene);
  const board = suiteWalk(ctx.id);
  const doors = { card: 0, lift: 0 };
  function open(fraction: number) {
    doors.card = doors.lift = fraction;
    moveDoors(doors);
    scene.updateMatrixWorld(true);
  }

  function contact(x: number, z: number, height: number, dx: number, dz: number) {
    const ray = new Raycaster(new Vector3(x, height, z), new Vector3(dx, 0, dz));
    const surface = ray.intersectObject(scene)[0];
    const probe = [x, z, height, dx, dz].join(', ');
    expect(surface, probe).toBeDefined();
    board.place(x, z);
    const walls = slidingWalls(doors, station.hatch);
    board.advance(1, new Vector2(dx * 3.27, -dz * 3.27), 0, walls);
    const travel = board.foot.clone().sub(new Vector2(x, z));
    expect(travel.cross(new Vector2(dx, dz)), probe).toBeCloseTo(0, 4);
    const clearance = surface!.distance - travel.length();
    expect(clearance, probe).toBeGreaterThanOrEqual(0.237);
    expect(clearance, probe).toBeLessThan(0.262);
  }

  open(0);
  contact(0.432, 2.22, 1.21, 0, 1);
  contact(4.842, 12, 1.21, 0, 1);
  for (const fraction of [0.36, 0.67, 1]) {
    open(fraction);
    for (const x of [-6.6, -5.5, -4.4]) contact(x, 11.5, 0.237, 0, 1);
    for (const side of [-1, 1]) {
      contact(0, 3.16, 1, side, 0);
      contact(5.5, 13, 1, side, 0);
    }
  }
  for (const side of [-1, 1]) {
    contact(0, 3.86, 1, side, 0);
    for (const z of [4.34, 5.803, 7.246]) contact(side * 1.19, z, 1.23, side, 0);
    contact(0, 5.12, 0.746, side, 0);
    contact(side * 2.6, 9, 0.24, 0, -1);
    contact(side * 8.46, 8.296, 1.733, side, 0);
  }
  contact(1.15, 11.5, 0.92, 0, 1);
  contact(5.5, 14.92, 0.746, 1, 0);
  contact(5.5, 14.92, 0.246, -1, 0);
  contact(5.5, 15, 0.24, 0, 1);
  contact(2.065, -0.76, 1.567, 0, -1);
});

it('stops against both sliding panels until the opening admits the full body', () => {
  const board = suiteWalk('sky-gate');
  for (const [x, z, width] of [
    [0, station.hatch, doorLeaf.card],
    [station.liftX, station.gallery, doorLeaf.lift],
  ] as const) {
    const opening = (gap: number) =>
      slidingWalls({ card: gap / width, lift: gap / width }, station.hatch);
    for (const direction of [-1, 1]) {
      const motion = new Vector2(0, -3.27 * direction);
      board.place(x + 0.012, z - 0.84 * direction);
      board.advance(1, motion, 0, opening(0.2375));
      expect(board.foot.x).toBeCloseTo(x, 6);
      expect((z - board.foot.y) * direction).toBeGreaterThan(0.1);
      board.advance(0.4, motion, 0, opening(0.2385));
      expect((board.foot.y - z) * direction).toBeGreaterThan(0.7);
    }
  }
});

const parks: ShipId[] = ['sky-gate', 'corona', 'nadir'];

it.each(parks)(
  'allows a round trip from the %s berth through the desk and window aisles to the lift',
  (id) => {
    for (const hz of [10, 30, 120]) {
      const nav = new Navigation(false, suiteWalk(id), ['club'], () => {});
      nav.placeAt(-1.13, 0.17, 0, 0, 66);
      nav.sprint = true;

      function walk(x: number, z: number) {
        for (let frame = 0; frame < hz * 5; frame++) {
          const distance = Math.hypot(x - nav.x, z - nav.z);
          if (distance < 0.07) break;
          nav.input
            .set(x - nav.x, nav.z - z)
            .normalize()
            .multiplyScalar(Math.min(1, distance * 1.7));
          nav.advance(1 / hz);
        }
        nav.input.set(0, 0);
        nav.advance(0.25);
        expect(Math.hypot(x - nav.x, z - nav.z), [hz, x, z].join(', ')).toBeLessThan(0.12);
      }

      walk(1.04, 0.1);
      nav.yaw = -Math.PI / 2;
      expect(nav.status.interaction).toBeUndefined();
      nav.use();
      expect(nav.halted).toBe(false);
      nav.yaw = 0;
      walk(0.5, -1.74);
      walk(0.947, -1.88);
      expect(nav.status.interaction).toBe('scope');
      nav.use();
      expect(nav.status.scope).toBeCloseTo(3);
      nav.button('back', true);
      expect(nav.halted).toBe(false);
      walk(0.38, -0.15);
      walk(0.393, 5.12);
      expect(nav.doors.card).toBe(1);
      walk(1.204, 9.44);
      walk(5.886, 9.68);
      expect(nav.doors.card).toBe(0);
      walk(5.886, 15.41);
      expect(nav.place).toBe('lift');
      expect(nav.doors.lift).toBe(1);
      nav.use();
      expect(nav.level).toBe(0);
      nav.button('back', true);
      walk(5.62, 9.64);
      walk(0, 9.61);
      expect(nav.doors.lift).toBe(0);
      walk(0, 0.1);
      expect(nav.place).toBe('room');
      expect(nav.doors.card).toBe(0);
    }
  },
);
