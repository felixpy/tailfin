import { DisposableBag } from '@engine/core/disposable';
import { Group, Mesh, Raycaster, Vector3 } from 'three/webgpu';
import { it, expect, beforeAll } from 'vitest';
import { buildShip } from '@/plugins/builtin/skypark/sky-gate';
import { bow, section } from '@/plugins/builtin/skypark/sky-gate-hull';
import { layout } from '@/plugins/builtin/skypark/sky-gate-layout';
import { hullShift, spanX } from '@/plugins/builtin/skypark/sky-gate-span';
import type { Model } from '@/plugins/sdk';
import { indexStaticRaycasts } from './static-raycasts';

let exterior: Group;
beforeAll(() => {
  const bag = new DisposableBag();
  exterior = buildShip({
    id: 'sky-gate',
    layout,
    bag,
    model: {
      scene: new Group(),
      animations: [],
      gltf: {} as Model['gltf'],
      getNode: () => undefined,
      byName: new Map(),
    },
    lighting: { sunAzimuth: 60, sunElevation: 16 },
    sampleElevation: () => 0,
    reduceFlashes: () => true,
  }).exterior;
  exterior.updateMatrixWorld();
  indexStaticRaycasts(exterior);
  return () => bag.dispose();
});

it.each([
  { height: 1057, radius: 282, midRadius: 285.5, closed: true },
  { height: 640, radius: 308, midRadius: 308, closed: false },
])(
  'keeps whole 8.2 m bays between the transfer tower joints at $height',
  ({ height, radius, midRadius, closed }) => {
    const sill: { point: Vector3; u: number }[] = [];
    const rooms = exterior
      .getObjectsByProperty('name', 'Sky Gate • rooms')
      .filter((object): object is Mesh => object instanceof Mesh);
    for (const frame of rooms) {
      const position = frame.geometry.getAttribute('position');
      const uv = frame.geometry.getAttribute('uv');
      for (let i = 0; i < position.count; i++) {
        if (position.getY(i) !== height) continue;
        const point = new Vector3().fromBufferAttribute(position, i);
        const r = Math.hypot(point.x - spanX(1830), (point.z + 2060) / 1.61);
        if (Math.abs(radius - r) < 0.01) sill.push({ point, u: uv.getX(i) * 1248 });
      }
    }
    sill.sort((a, b) => a.u - b.u);
    expect(sill.length).toBeGreaterThan(2);
    const first = sill[0]!,
      last = sill.at(-1)!;
    const span = closed ? 0 : 2 * 1.61 * radius * Math.sin((12 * Math.PI) / 56);
    expect(first.point.distanceTo(last.point)).toBeCloseTo(span, 3);
    const edges = closed ? [] : [first.point, last.point];
    const plate = exterior
      .getObjectsByProperty('name', 'Sky Gate • plate')
      .filter((object): object is Mesh => object instanceof Mesh);
    for (const object of plate) {
      const pos = object.geometry.getAttribute('position');
      for (let i = 0; i < pos.count && edges.length; i++) {
        if (pos.getY(i) !== height) continue;
        const node = new Vector3().fromBufferAttribute(pos, i);
        const index = edges.findIndex((p) => node.distanceTo(p) < 0.001);
        if (index !== -1) edges.splice(index, 1);
      }
    }
    expect(edges).toEqual([]);
    const bays = (last.u - first.u) / 8.2;
    expect(bays).toBeCloseTo(Math.round(bays), 4);
    for (let i = 1; i < sill.length; i++) {
      const a = sill[i - 1]!,
        b = sill[i]!;
      const pitch = (b.point.distanceTo(a.point) * midRadius) / radius;
      expect((b.u - a.u) / pitch).toBeCloseTo(1, 2);
    }
  },
);

it('lofts each forward keel collar flush between its root and pressure skin', () => {
  const centre = spanX(2770);
  for (const side of [-1, 1]) {
    for (const [y, z, finish] of [
      [-890, -4070, 'plate'],
      [-890, -3950, 'alloy'],
      [-900, -3660, 'alloy'],
      [-925, -4070, 'plate'],
    ] as const) {
      const ray = new Raycaster(
        new Vector3(side * (centre + 500), y, z),
        new Vector3(-side, 0, 0),
        0,
        400,
      );
      const hits = ray.intersectObject(exterior);
      expect(hits.map((hit) => hit.object.name)).toEqual(['Sky Gate • ' + finish]);
    }
  }
});

it('seats the two curved promenades on their pressure frames and leaves the suites behind the glass', () => {
  const screens = exterior
    .getObjectsByProperty('name', 'Sky Gate • canopy')
    .filter((object): object is Mesh => object instanceof Mesh);
  expect(screens).toHaveLength(2);
  for (const screen of screens) {
    if (!screen.parent) throw new Error('Missing pressure screen');
    const frame = screen.parent.getObjectByName('Sky Gate • alloy')!;
    const rooms = screen.parent.getObjectByName('Sky Gate • rooms')!;
    const side = Math.sign(screen.parent.scale.x);
    const sight = (y: number, z: number) =>
      new Raycaster(new Vector3(side * (1300 - hullShift), y, z), new Vector3(side, 0, 0), 0, 940);

    const pressure = screen.parent.getObjectByName('Sky Gate • glass')!;
    const port = (y: number, z: number) =>
      new Raycaster(
        new Vector3(side * (spanX(section(-64)[2]) + 15), y, -4010 + z),
        new Vector3(-side, 0, 0),
        0,
        30,
      );
    const bead = port(-64, 9.76).intersectObject(frame)[0]!;
    const oval = port(-64, 3).intersectObject(pressure)[0]!;
    const next = port(-60.1, 3).intersectObject(pressure)[0]!;
    expect(port(-64, 3).intersectObject(rooms)).toHaveLength(0);
    expect(oval.distance - bead.distance).toBeCloseTo(1.26, 1);
    expect((next.uv!.y - oval.uv!.y) * 912).toBeCloseTo(3.9, 3);
    const wall = screen.parent.getObjectByName('Sky Gate • plate')!;
    const edge = port(-64, 9.21).intersectObject(pressure)[0]!;
    expect(edge.distance - oval.distance).toBeGreaterThan(0.17);
    expect(edge.distance - oval.distance).toBeLessThan(0.29);
    for (const direction of [-1, 1]) {
      for (const r of [9.35, 9.44, 9.52, 9.57, 9.61, 9.8, 10.2, 10.8]) {
        const seam = port(-63.84, direction * r);
        const surface = seam.intersectObjects([pressure, frame])[0]!;
        const shell = seam.intersectObject(wall)[0]!;
        expect(surface.distance).toBeLessThan(shell.distance - 0.2);
        const valid =
          r < 9.44 ? [pressure.name] : r > 9.61 ? [frame.name] : [pressure.name, frame.name];
        expect(valid).toContain(surface.object.name);
      }
    }

    const position = screen.geometry.getAttribute('position');
    const uv = screen.geometry.getAttribute('uv');
    const sill: number[] = [];
    for (let i = 0; i < position.count; i++) {
      if (position.getY(i) === -464) sill.push(i);
    }
    const last = uv.getX(sill.at(-1)!);
    expect(last).toBeGreaterThan(12);
    for (const target of [6, Math.round(last / 12) * 6, last - 6]) {
      const right = sill.findIndex((i) => uv.getX(i) >= target);
      const a = sill[right - 1]!,
        b = sill[right]!;
      const p = new Vector3().fromBufferAttribute(position, a);
      const q = new Vector3().fromBufferAttribute(position, b);
      const normal = new Vector3(side * (q.z - p.z), 0, p.x - q.x).normalize();
      const origin = p.lerp(q, (target - uv.getX(a)) / (uv.getX(b) - uv.getX(a)));
      origin.y += 36;
      origin.x = side * (origin.x + 0.173 * 36);
      const ray = new Raycaster(origin.addScaledVector(normal, -1), normal, 0, 2);
      const glass = ray.intersectObject(screen)[0]!;
      const cap = ray.intersectObject(frame)[0]!;
      expect(glass.distance - cap.distance).toBeCloseTo(0.29, 2);
    }

    for (const z of [1528, 2320, 2947, 3573]) {
      const ray = sight(-427.95, z);
      const pane = ray.intersectObject(screen)[0]!;
      const inner = ray.intersectObject(rooms)[0]!;
      expect(inner.distance - pane.distance).toBeCloseTo(99 - (1.8 + 36.05 * 0.173), 2);
      for (const height of [-437.5, -408.5, -348.2]) {
        const cross = sight(height, z);
        const seat = cross.intersectObject(frame)[0]!;
        const glass = cross.intersectObject(screen)[0]!;
        const overlap = glass.distance - seat.distance;
        expect(overlap).toBeGreaterThan(0.12);
        expect(overlap).toBeLessThan(0.32);
      }
    }
  }
});

it.each([-1, 1])(
  'puts a usable balcony between the pressure screen and the suite on side %i',
  (side) => {
    const across = (h: number) =>
      new Raycaster(
        new Vector3(2220 * side, h, -3500),
        new Vector3(-side, 0, 0),
        0,
        13,
      ).intersectObject(exterior);
    const foot = across(165.68);
    expect(foot.map((hit) => hit.object.name)).toEqual([
      'Sky Gate • canopy',
      'Sky Gate • crystal',
      'Sky Gate • rooms',
    ]);
    const rail = foot[1]!,
      pane = foot[2]!;
    expect(pane.distance - rail.distance).toBeCloseTo(1.78, 2);
    expect(across(166.14)[1]?.object.name).toBe('Sky Gate • alloy');
    expect(across(166.8).map((hit) => hit.object.name)).toEqual([
      'Sky Gate • canopy',
      'Sky Gate • rooms',
    ]);
    const eye = new Vector3(2210.7 * side, 166.8, -3500);
    const wall = (y: number, z: number) => {
      const ray = new Raycaster(eye, new Vector3(0, y, z), 0, 9);
      return ray.intersectObjects(exterior.getObjectsByProperty('name', 'Sky Gate • ceramic'))[0]!;
    };
    expect(wall(-1, 0).point.y).toBeCloseTo(165, 2);
    expect(wall(1, 0).point.y).toBeCloseTo(168.66, 2);
    expect(wall(0, -1).distance + wall(0, 1).distance).toBeCloseTo(8.1, 1);
  },
);

it('holds both bow screens in their raked frames from sill to head', () => {
  for (const level of [-142, 3]) {
    const sill = new Vector3(...bow(0, level + 21));
    const head = new Vector3(...bow(0, level + 100));
    for (const t of [0.024, 0.5, 0.976]) {
      const { x, y } = sill.clone().lerp(head, t);
      const ray = new Raycaster(
        new Vector3(spanX(x) + 0.1, y, -6000),
        new Vector3(0, 0, 1),
        0,
        600,
      );
      const hits = ray.intersectObject(exterior).slice(0, 3);
      expect(hits.map((hit) => hit.object.name)).toEqual([
        'Sky Gate • alloy',
        'Sky Gate • canopy',
        'Sky Gate • alloy',
      ]);
      expect(hits[1]!.distance).toBeCloseTo((hits[0]!.distance + hits[2]!.distance) / 2, 2);
    }
  }
});
