import { DisposableBag } from '@engine/core/disposable';
import {
  Box3,
  Group,
  LOD,
  type Object3D,
  PerspectiveCamera,
  Raycaster,
  Vector3,
} from 'three/webgpu';
import { isMesh } from '@/aircraft/mesh';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildShip } from '@/plugins/builtin/skypark/corona';
import { bridgeCameras } from '@/plugins/builtin/skypark/bridge-cameras';
import { pitch, radial } from '@/plugins/builtin/skypark/corona-geometry';
import { layout } from '@/plugins/builtin/skypark/corona-layout';
import { poolBerths, depthBerths } from '@/plugins/builtin/skypark/pool-berths';
import { roomPlans, roomBounds } from '@/plugins/builtin/skypark/corona-room-plans';
import type { ShipContext } from '@/plugins/builtin/skypark/spec';
import type { Model } from '@/plugins/sdk';
import { indexStaticRaycasts } from './static-raycasts';

describe('Corona exterior glazing', () => {
  const bag = new DisposableBag();
  const ctx: ShipContext = {
    id: 'corona',
    layout,
    bag,
    lighting: { sunElevation: 18, sunAzimuth: 73 },
    sampleElevation: () => 0,
    reduceFlashes: () => true,
    model: {
      scene: new Group(),
      animations: [],
      gltf: {} as Model['gltf'],
      getNode: () => undefined,
      byName: new Map(),
    },
  };
  const step = pitch / 4;
  const center = 64;
  let water: Object3D;
  let metal: Object3D;
  let fairing: Object3D;
  let paint: Object3D;
  let suites: Object3D;
  let ship: Group;
  beforeAll(() => {
    const { exterior } = buildShip(ctx);
    ship = exterior;
    exterior.updateMatrixWorld(true);
    indexStaticRaycasts(exterior);
    const surface = (name: string) => {
      const skin = exterior.children.find((x) => x.name === 'Corona · ' + name);
      if (!skin) throw new Error('Missing ' + name);
      return skin;
    };
    water = surface('horizon pools');
    metal = surface('titanium');
    fairing = surface('porcelain fairings');
    paint = surface('enamel');
    suites = surface('suites');
  });
  afterAll(() => bag.dispose());

  it('continues the watch-house rivet datum through both folded edges of each pressure plate', () => {
    if (!isMesh(fairing)) throw new Error('Missing fairing');
    const positions = fairing.geometry.getAttribute('position');
    const chart = fairing.geometry.getAttribute('uv');
    for (const [a, t] of [
      [74.5, 0.45],
      [92.5, 6],
    ] as const) {
      for (const side of [-1, 1]) {
        const seams: number[] = [];
        for (let i = 0; i < positions.count; i++) {
          if (Math.abs(positions.getZ(i) + 1607) > 0.001) continue;
          const x = positions.getX(i) * side;
          if (Math.abs(x - a) < 0.001 || Math.abs(x - (a - t)) < 0.001) seams.push(chart.getX(i));
        }
        expect(seams.length).toBeGreaterThanOrEqual(16);
        expect(Math.max(...seams) - Math.min(...seams)).toBeLessThan(0.00001);
      }
    }
  });
  it('holds the stepped watch gallery clear of the chine on both wings', () => {
    const section = ship.children.filter(
      (o) => o.name === 'Corona · glazing' || o.name === 'Corona · thermal lining' || o === fairing,
    );
    for (const side of [-1, 1]) {
      for (const span of [0, 6, 24, 39.853]) {
        const base = span === 0 ? 19 : 31;
        const x = side * (base + Math.cos(0.144) * span);
        const z = -1612.63 + Math.sin(0.144) * span;
        for (const height of [13.912, 16.475]) {
          const ray = new Raycaster(new Vector3(x, height, z - 3), new Vector3(0, 0, 1), 0, 4);
          const hit = ray.intersectObjects(section)[0];
          expect(hit?.object.name).toBe('Corona · glazing');
          expect(hit!.point.z).toBeCloseTo(z, 3);
        }
      }
    }
  });

  it('closes the taper behind both end posts and recesses the intake between its blades', () => {
    const section = ship.children.filter(
      (o) => o.name === 'Corona · thermal lining' || o === metal || o === paint || o === fairing,
    );
    for (const sign of [-1, 1]) {
      const from = new Vector3(sign * 31, layout.eye[1] + 0.219, -1612.63);
      const inward = new Vector3(-sign * Math.sin(0.144), 0, Math.cos(0.144));
      const across = new Vector3(sign * Math.cos(0.144), 0, Math.sin(0.144));
      const sample = (offset: number, height = 0) => {
        const eye = from
          .clone()
          .addScaledVector(inward, -2)
          .addScaledVector(across, 42.15 + offset);
        eye.y += height;
        return new Raycaster(eye, inward, 0, 2.6).intersectObjects(section)[0]!;
      };
      for (const side of [-1, 1]) {
        const cheek = sample(side * 1.29);
        expect(cheek.object).toBe(paint);
        expect(cheek.distance).toBeCloseTo(2.016, 3);
      }
      const louver = sample(0);
      const slot = sample(0, 0.06);
      expect(louver.object).toBe(metal);
      expect(slot.object.name).toBe('Corona · thermal lining');
      expect(slot.distance - louver.distance).toBeGreaterThan(0.06);
    }
  });
  it('joins the pool transom to the rolled roof above the two basins', () => {
    for (const [name, seat] of [
      ['Panorama pool shell', poolBerths.corona],
      ['Dive shaft shell', depthBerths.corona],
    ] as const) {
      const shell = ship.getObjectByName(name)!;
      const glass = shell.children.find((o) => o.name === 'Corona · glazing')!;
      const transom = new Vector3(...seat.origin).add(new Vector3(1.42, 3.707, -2.2));
      for (const degrees of [5, 41, 79]) {
        const a = (degrees * Math.PI) / 180;
        const axis = new Vector3(0, 3.117 * Math.sin(a), -4.96 * Math.cos(a));
        const ray = new Raycaster(
          transom.clone().addScaledVector(axis, 2),
          axis.clone().normalize().negate(),
          0,
          6,
        );
        const pane = ray.intersectObject(glass)[0];
        expect(pane?.distance).toBeCloseTo(axis.length(), 1);
      }
      const eye = new Vector3(...seat.origin).add(new Vector3(5.521, 3.12, 0));
      const floor = new Raycaster(eye, new Vector3(0, -1, 0), 0, 4).intersectObject(shell)[0];
      expect(floor?.object.name).toBe('Corona · horizon pools');
      expect(floor!.distance).toBeCloseTo(3.145, 3);
    }
  });

  it('sets the lift doors behind the transfer glazing and inside their landings', () => {
    const angle = 7 * step;
    const skin = ship.children.filter(
      (o) =>
        o.name === 'Corona · pressure glazing' ||
        o === metal ||
        o === paint ||
        o.name === 'Corona · cabin lights',
    );
    for (const side of [-1, 1]) {
      const r = side === 1 ? 1580 : 1130;
      for (const floor of [28, 35, 42, 49]) {
        const eye = radial(angle, r + side * 27, floor + 2.175, 0.815);
        const cuts = new Raycaster(eye, radial(angle, -side, 0), 0, 9).intersectObjects(skin);
        expect(cuts[0]?.object.name).toBe('Corona · pressure glazing');
        expect(cuts[0]?.distance).toBeCloseTo(3, 2);
        expect(
          cuts.some(
            (hit) =>
              hit.object.name === 'Corona · cabin lights' && Math.abs(hit.distance - 7.247) < 0.01,
          ),
        ).toBe(true);
      }
    }
  });

  it('keeps the expansion seal directly behind each turn of the pool fairing', () => {
    const bends = [
      [0, -10],
      [1.35, -12.7],
      [5.5, -16.1],
      [15, -19.4],
      [25, -20.57],
    ] as const;
    for (let k = 1; k < bends.length; k++) {
      const [u, v] = bends[k - 1]!;
      const [r, y] = bends[k]!;
      for (const offset of [-0.61, 0, 0.61]) {
        const a = (center + 0.5) * step + offset / 1100;
        const aim = radial(a, v - y, r - u).normalize();
        const from = radial(a, 1100 + (u + r) / 2, (v + y) / 2).sub(aim);
        const ray = new Raycaster(from, aim, 0, 1.275);
        const face = ray.intersectObjects([fairing, metal])[0];
        expect(face?.object).toBe(offset ? fairing : metal);
        expect(face!.distance).toBeGreaterThan(offset ? 0.99 : 1.1);
      }
    }
  });

  it('seats the raked bridge posts in both edges of the windscreen', () => {
    for (const sign of [-1, 1]) {
      for (const [height, x] of [
        [-1.31, 3.3],
        [1.67, 2.62],
      ] as const) {
        const start = new Vector3(sign * x, layout.eye[1] + height, layout.eye[2] - 6.54);
        const ray = new Raycaster(start, new Vector3(0, 0, 1), 0, 1);
        expect(ray.intersectObject(metal)[0]?.distance).toBeCloseTo(0.863, 2);
      }
    }
  });

  it('leaves the bridge corner lining in front of the external sill', () => {
    for (const x of [-5.77, -4.11, 4.11, 5.77]) {
      const start = new Vector3(x, layout.eye[1] - 1.55, layout.eye[2] - 5);
      const ray = new Raycaster(start, new Vector3(0, 0, -1), 0, 0.7);
      expect(ray.intersectObject(paint)[0]?.distance).toBeCloseTo(0.495, 3);
    }
  });

  it('projects one complete stateroom between each pair of balcony partitions', () => {
    for (const floor of [0, 1, 2]) {
      for (const bay of [0, 4, 5, 6, 11]) {
        for (const offset of [0.042, 0.958]) {
          const a = (7 + (bay + offset) / 12 - 0.5) * step;
          const eye = radial(a, 1095, -3.02 + 4.46 * floor);
          const hit = new Raycaster(eye, radial(a, 1, 0)).intersectObject(suites)[0];
          expect(hit!.uv!.x * 6).toBeCloseTo(bay + offset, 3);
          expect((hit!.uv!.y * 32) % 1).toBeCloseTo(0.5, 3);
        }
      }
    }
  });

  it.each([0, 1])('meets the waterline of tier %i from both sides of the glass', (tier) => {
    const angle = (center + tier) * step;
    const level = -5.13 + tier * 4.46;
    for (const offset of [-0.36, -0.121, 0.19, 0.389]) {
      const a = angle + offset * step;
      const top = new Raycaster(
        radial(a, 1101.09, level + 2),
        new Vector3(0, -1, 0),
      ).intersectObject(water)[0];
      const side = new Raycaster(radial(a, 1096, level - 1.7), radial(a, 1, 0)).intersectObject(
        water,
      )[0];
      expect(top?.distance).toBeCloseTo(2, 3);
      expect(top?.uv?.y).toBeCloseTo(0.15, 2);
      expect(side?.uv?.y).toBeCloseTo(-1.7, 1);
      expect(side?.uv?.x).toBeCloseTo(54 * (offset + 0.5), 3);
      expect(top?.uv?.x).toBeCloseTo(side!.uv!.x, 3);
    }
  });
  it('shows balcony fittings at the window and retires every batch in the wide flight feed', () => {
    const { eye, fov } = bridgeCameras.corona[0]!;
    const wide = new PerspectiveCamera(fov, 16 / 9);
    wide.position.fromArray(eye);
    wide.updateMatrixWorld();
    const near = new PerspectiveCamera(38, 16 / 9);
    near.position.set(12, 31.5, -1577.7);
    near.updateMatrixWorld();
    for (const set of [
      'terrace seats',
      'terrace contact',
      'pressure haunches',
      'ceramic planters',
    ]) {
      const groups = ship.children.filter((g) => g.name === 'Corona · ' + set);
      const banks = groups.flatMap((g) => g.children).filter((b): b is LOD => b instanceof LOD);
      const active = (camera: PerspectiveCamera) =>
        banks.reduce((n, bank) => {
          bank.update(camera);
          return n + Number(bank.children[0]!.visible);
        }, 0);
      expect(active(near)).toBeGreaterThan(0);
      expect(active(wide)).toBe(0);
    }
  });

  it('shares one structural opening across three separate balconies', () => {
    for (const [dir, r] of [
      [1, 1566.82],
      [-1, 1127.18],
    ] as const) {
      const angle = (16.5 * pitch) / 2 + 1.9 / r;
      const standing = (h: number) => radial(angle, r - dir * 0.92, 31.71 + h);
      const width = (h: number) =>
        [-1, 1].reduce((w, sign) => {
          const ray = new Raycaster(standing(h), radial(angle, 0, 0, sign), 0, 15);
          return w + ray.intersectObject(paint)[0]!.distance;
        }, 0);
      expect(width(1.31)).toBeGreaterThan(3.5);
      expect(width(1.31)).toBeLessThan(4);
      expect(width(1.84)).toBeGreaterThan(10.8);
      expect(width(1.84)).toBeLessThan(11.6);
      const awning = new Raycaster(standing(2.844), radial(angle, -dir, 0), 0, 1.5);
      const cap = awning.intersectObject(metal)[0]!;
      const pane = awning.intersectObject(suites)[0]!;
      expect(pane.distance - cap.distance).toBeGreaterThan(0.16);
      expect(pane.distance - cap.distance).toBeLessThan(0.28);
    }
  });
  it('closes both cheeks of alternating mullions in front of the pressure wall', () => {
    for (const i of [0, 1]) {
      const a = (center + i / 12) * step;
      for (const sign of [-1, 1]) {
        const rail = new Raycaster(
          radial(a, 1100.08, 1.2, 0.3 * sign),
          radial(a, 0, 0, -sign),
          0,
          0.3,
        );
        const face = rail.intersectObject(metal)[0];
        expect(face?.distance).toBeCloseTo(0.3 - (i ? 0.046 : 0.079), 3);
      }
    }
  });
});

describe('Corona near-window furniture', () => {
  for (const [name, parts] of Object.entries(roomPlans)) {
    it('keeps the ' + name + ' assembly connected to the floor and inside the glazing', () => {
      const { width, height, depth } = roomBounds;
      const volume = new Box3(
        new Vector3(-width / 2, 0, 0),
        new Vector3(width / 2, height, depth),
      ).expandByScalar(1e-6);
      const boxes = parts.map(([x, y, z, w, h, d]) =>
        new Box3().setFromCenterAndSize(new Vector3(x, y, z), new Vector3(w, h, d)),
      );
      const attached = new Set<Box3>();
      for (const box of boxes) {
        expect(volume.containsBox(box)).toBe(true);
        if (box.min.y < 1e-6) attached.add(box);
      }
      for (const box of attached) {
        const touching = box.clone().expandByScalar(1e-6);
        for (const item of boxes) if (touching.intersectsBox(item)) attached.add(item);
      }
      expect(attached.size).toBe(parts.length);
    });
  }
});
