import { DisposableBag } from '@engine/core/disposable';
import { DoubleSide, Group, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three/webgpu';
import { beforeAll, expect, it } from 'vitest';
import type { Coatings } from '@/plugins/builtin/skypark/sky-gate-finish';
import { dorsal } from '@/plugins/builtin/skypark/sky-gate-longeron';
import {
  downlight,
  hatchField,
  hatchPlate,
  sightLine,
} from '@/plugins/builtin/skypark/sky-gate-longeron-field';
import {
  bays,
  cap,
  length,
  origin,
  spring,
} from '@/plugins/builtin/skypark/sky-gate-longeron-frame';
import { spanX } from '@/plugins/builtin/skypark/sky-gate-span';
import { Works, lerp } from '@/plugins/builtin/skypark/sky-gate-works';
import type { ShipContext } from '@/plugins/builtin/skypark/spec';

let spar: Group;
const centre = spanX(origin);
const station = (t: number) => -4070 + length * t;
const hit = (x: number, y: number, z: number, dx: number, dy: number, limit: number) =>
  new Raycaster(new Vector3(centre + x, y, z), new Vector3(dx, dy, 0), 0, limit).intersectObject(
    spar,
  )[0];

beforeAll(() => {
  const bag = new DisposableBag();
  const rig = new Works('hull');
  dorsal(rig);
  const material = bag.track(new MeshBasicMaterial({ side: DoubleSide }));
  spar = rig.finish({ bag } as ShipContext, new Proxy({} as Coatings, { get: () => material }));
  spar.updateMatrixWorld();
  return () => bag.dispose();
});

it('keeps the flared sockets on both chords and seats a single central pin in each lower casting', () => {
  for (const side of [-1, 1]) {
    for (const n of [2, 3, 16, 17, 35, 36]) {
      const t = n / bays;
      const y = n % 2 ? cap(t) - 67 : spring(t) + 12.8;
      const boss = hit(side * 132, y, station(t) + 0.29, -side, 0, 24);
      expect(boss?.object.name).toMatch(/alloy$/);
      expect(boss!.distance).toBeCloseTo(n % 2 ? 11 : 7.5, 1);
      const skirt = hit(
        side * 132,
        n % 2 ? cap(t) - 60.5 : spring(t) + 0.48,
        station(t) + 0.29,
        -side,
        0,
        15,
      );
      expect(skirt?.object.name).toMatch(/alloy$/);
      expect(skirt!.distance).toBeLessThan(11.1);
    }
  }
});

it('recesses the enamel web between rolled edges on both rising and falling diagonals', () => {
  for (const side of [-1, 1]) {
    for (const n of [4, 17, 31]) {
      const direction = n % 2 ? -1 : 1;
      const t =
        (direction < 0 ? n + 1 : n) / bays +
        (direction * lerp(16, length / bays - 17, 0.56)) / length;
      const level = (s: number) => lerp(spring(s), cap(s) - 60, 0.56);
      const web = hit(side * 127, level(t), station(t), -side, 0, 22);
      expect(web?.object.name).toMatch(/plate$/);
      expect(web!.distance).toBeCloseTo(14.4, 1);
      for (const edge of [-14.5, 14.5]) {
        const u = t + edge / length;
        const rail = hit(side * 127, level(u), station(u), -side, 0, 22);
        expect(rail?.object.name).toMatch(/alloy$/);
        expect(web!.distance - rail!.distance).toBeGreaterThan(4.3);
      }
    }
  }
});

it('maintains a clear inspection passage and a hand-height parapet along the actual cambered floor', () => {
  for (const side of [-1, 1]) {
    for (const n of [1.31, 8.5, 16.046, 23.5, 36.8]) {
      const t = n / bays;
      const at = station(t);
      const floor = hit(side * 62, spring(t) + 2.4, at, 0, -1, 2);
      expect(floor?.object.name).toMatch(/plate$/);
      expect(floor!.distance).toBeCloseTo(1.58, 3);
      const rail = hit(side * 65.35, spring(t) + 2.4, at, 0, -1, 2);
      expect(rail?.object.name).toMatch(/alloy$/);
      expect(rail!.point.y - floor!.point.y).toBeCloseTo(1.166, 2);
      const glass = hit(side * 62, spring(t) + 1.4, at, side, 0, 4);
      expect(glass?.object.name).toMatch(/crystal$/);
      expect(glass!.distance).toBeCloseTo(3.35, 2);
      expect(hit(side * 62, spring(t) + 1, at, 0, 1, 2.2)).toBeUndefined();
    }
  }
});

it('leaves the inspection door windows unobstructed', () => {
  for (const side of [-1, 1])
    for (const n of [8.5, 23.5]) {
      const t = n / bays;
      const door = hit(side * 62, spring(t) + 2.38, station(t), -side, 0, 7);
      expect(door?.object.name).toMatch(/hatch$/);
      expect(door!.uv!.x * 1248).toBeCloseTo(hatchPlate.pane);
      expect(door!.distance).toBeCloseTo(6.154, 2);
      const jamb = hit(side * 62, spring(t) + 2.38, station(t) + 0.814, -side, 0, 7);
      expect(jamb?.object.name).toMatch(/hatch$/);
      expect(jamb!.uv!.x * 1248).toBeCloseTo(hatchPlate.frame);
      expect(door!.distance - jamb!.distance).toBeGreaterThan(0.21);
      const wall = hit(side * 62, spring(t) + 2.38, station(t) + 1.2, -side, 0, 7);
      expect(wall?.object.name).toMatch(/hatch$/);
      expect(wall!.uv!.x * 1248).toBeCloseTo(hatchPlate.wall);
      expect(door!.distance - wall!.distance).toBeGreaterThan(0.14);
    }
});

it('returns the inspection seal and glazing onto their own raised metal frame', () => {
  for (const n of [1.5, 16.5, 36.5])
    for (const side of [-1, 1]) {
      const sample = (offset: number) => {
        const t = n / bays + offset / length;
        return hit(side * 58, spring(t) + 2.39, station(t), -side, 0, 2.3)!;
      };
      const seal = sample(0.635),
        leaf = sample(0.54),
        rim = sample(0.322),
        glass = sample(0.18);
      expect([seal, leaf, rim, glass].map((h) => h.object.name.split(' ').at(-1))).toEqual([
        'hatch',
        'hatch',
        'hatch',
        'hatch',
      ]);
      expect([seal, leaf, rim, glass].map((h) => Math.round(h.uv!.x * 1248))).toEqual([
        hatchPlate.leaf,
        hatchPlate.leaf,
        hatchPlate.frame,
        hatchPlate.pane,
      ]);
      expect(seal.distance - leaf.distance).toBeCloseTo(0.034, 3);
      expect(leaf.distance - rim.distance).toBeCloseTo(0.058, 3);
      expect(glass.distance - rim.distance).toBeCloseTo(0.036, 3);
    }
});

it('lands the inspection lights over their receivers on both cambered shoulders', () => {
  for (const side of [-1, 1])
    for (const n of [1.5, 16.5, 36.5]) {
      const t = n / bays;
      const y = spring(t);
      const z = station(t);
      const source = hit(side * (56 + downlight.x), y + 2.9, z, 0, 1, 0.65);
      expect(source?.object.name).toMatch(/light$/);
      expect(source!.point.y - y).toBeCloseTo(downlight.y, 3);
      const step = hit(side * 56.015, y + 1.3, z, 0, -1, 0.7)!;
      const floor = hit(side * 57.4, y + 1.3, z, 0, -1, 0.7)!;
      const hand = t + 0.467 / length;
      const grip = hit(side * 57, spring(hand) + 1.83, station(hand), -side, 0, 1.2)!;
      for (const [h, zone, local] of [
        [step, hatchPlate.sill, 0.936],
        [floor, hatchPlate.pavement, downlight.floor],
        [grip, hatchPlate.grip, 1.83],
      ] as const) {
        expect(h.object.name).toMatch(/hatch$/);
        expect(h.uv!.x * 1248).toBeCloseTo(zone, 3);
        expect(h.uv!.y * 912).toBeCloseTo(local, 3);
      }
      expect(floor.point.y - y).toBeCloseTo(downlight.floor, 3);
      const sillDatum = (spring(t - 0.765 / length) + spring(t + 0.765 / length)) / 2;
      expect(step.point.y - sillDatum).toBeCloseTo(0.936, 3);
      expect(Math.abs(step.point.y - floor.point.y - 0.116)).toBeLessThan(0.001);
    }
});

it('keeps a clear reflection path to the real light and outer rail from either viewing port', () => {
  for (const side of [-1, 1])
    for (const n of [1.5, 16.5, 36.5]) {
      const t = n / bays + 0.11 / length;
      const y = spring(t);
      const z = station(t);
      const { pane, centre: h, guard, crown } = sightLine;
      const port = hit(side * 58, y + h, z, -side, 0, 2.3)!;
      expect(port.uv!.x * 1248).toBeCloseTo(hatchPlate.pane);
      expect(Math.abs(port.point.x - centre)).toBeCloseTo(pane, 3);
      const trace = (x: number, height: number) => {
        const from = pane + 0.001;
        const dx = x - from;
        const dy = height - h;
        const distance = Math.hypot(dx, dy);
        return hit(side * from, y + h, z, (side * dx) / distance, dy / distance, distance + 0.03)!;
      };
      const lamp = trace(56 + downlight.x, downlight.y);
      expect(lamp.object.name).toMatch(/light$/);
      expect(lamp.point.y - spring(n / bays)).toBeCloseTo(downlight.y, 3);
      const rail = trace(guard, crown);
      expect(rail.object.name).toMatch(/alloy$/);
      expect(Math.abs(rail.point.x - centre)).toBeCloseTo(guard - 0.05, 3);
    }
});

it('integrates one local spill field with occlusion behind the raised bezel', () => {
  const map = hatchField();
  const { width, height, range } = downlight;
  expect(hatchField()).toBe(map);
  expect(map.length).toBe(width * height * 4);
  const read = (z: number, distance: number, channel: number) => {
    const u = Math.floor(width * (0.5 + z / (2 * range)));
    const v = Math.floor((height * distance) / range);
    return map[4 * (v * width + u) + channel]!;
  };
  const under = read(0, 2.01 - downlight.floor, 1);
  expect(under).toBeLessThan(0.74 * read(0.47, 2.01 - downlight.floor, 1));
  expect(under).toBeLessThan(0.74 * read(0, 2.01 - downlight.floor, 3));
  const latch = 1.56 - downlight.floor;
  expect(read(0.47, latch, 1)).toBeLessThan(0.76 * read(-0.47, latch, 1));
  expect(read(1.1, downlight.y - downlight.floor + 0.1, 0)).toBe(0);
  expect(read(1.1, downlight.y - downlight.floor - 0.4, 0)).toBeGreaterThan(90);
  const pool = read(0, downlight.x, 2);
  expect(pool).toBeGreaterThan(3 * read(3.8, downlight.x, 2));
  expect(pool).toBeGreaterThan(3 * read(0, 3.8, 2));
  expect(read(1.33, 0.88, 2)).toBe(read(-1.33, 0.88, 2));
});

it('mates each end shoe to both inclined faces of its roof casting', () => {
  const counts = new Set<string>();
  const alloy = spar.children.find(
    (o): o is Mesh => o instanceof Mesh && o.name.endsWith('alloy'),
  )!;
  const vertices = alloy.geometry.getAttribute('position');
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i) - centre;
    if (Math.abs(Math.abs(x) - 118.146) > 0.001) continue;
    const t = (vertices.getZ(i) + 4070) / length;
    const head = 2 * Math.round((t * bays - 1) / 2) + 1;
    const d = (t - head / bays) * length;
    expect(Math.abs(d)).toBeLessThan(68);
    const separation = cap(t) - 80 + 0.15 * Math.abs(d) - vertices.getY(i);
    expect(Math.min(Math.abs(separation), Math.abs(separation - 0.61))).toBeLessThan(0.001);
    if (separation < 0.001) counts.add([Math.sign(x), head, Math.sign(d)].join('/'));
  }
  expect(counts.size).toBe(bays * 2);
});

it('seats the short end diagonals on flat pads before the curved tower wall', () => {
  for (const side of [-1, 1])
    for (const dir of [-1, 1]) {
      const t = (dir === 1 ? 0 : 1) + (dir * 134.6) / length;
      const y = lerp(spring(t), cap(t) - 60, 118.6 / (length / bays - 33));
      const socket = new Raycaster(
        new Vector3(centre + side * 118.4, y, station(t) + dir * 4),
        new Vector3(0, 0, -dir),
        0,
        5,
      ).intersectObject(spar)[0]!;
      expect(socket.object.name).toMatch(/alloy$/);
      expect(socket.distance).toBeCloseTo(4, 3);
      const web = hit(side * 124, y, station(t) + dir * 0.08, -side, 0, 13);
      expect(web?.object.name).toMatch(/plate$/);
      expect(web!.distance).toBeCloseTo(11.4, 2);
    }
});

it('keeps the whole width of the bearing against the underside of the top chord', () => {
  for (const n of [1, 15, 33])
    for (const side of [-1, 1]) {
      const t = n / bays + 38.5 / length;
      for (const offset of [78.7, 100.8, 122.18]) {
        const roof = hit(side * offset, cap(t) - 58, station(t), 0, -1, 3);
        expect(roof?.object.name).toMatch(/plate$/);
        expect(roof!.point.y).toBeCloseTo(cap(t) - 60, 2);
      }
    }
});

it('batches the full 8 km span by finish and keeps all lofts finite', () => {
  let triangles = 0;
  const surfaces = spar.children.filter((o): o is Mesh => o instanceof Mesh);
  expect(surfaces).toHaveLength(spar.children.length);
  for (const mesh of surfaces) {
    const geometry = mesh.geometry;
    expect(geometry.index!.count).toBeGreaterThan(0);
    triangles += geometry.index!.count / 3;
    for (const attribute of ['position', 'normal', 'uv'])
      expect(geometry.getAttribute(attribute).array.every(Number.isFinite)).toBe(true);
  }
  expect(spar.children.length).toBeLessThanOrEqual(9);
  expect(triangles).toBeLessThan(200000);
});
