import { DisposableBag } from '@engine/core/disposable';
import {
  Box3,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  Raycaster,
  Vector3,
  type Object3D,
} from 'three/webgpu';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildShip } from '@/plugins/builtin/skypark/corona';
import { nacelleAngle, radial } from '@/plugins/builtin/skypark/corona-geometry';
import { layout } from '@/plugins/builtin/skypark/corona-layout';
import { depthBerths, poolBerths } from '@/plugins/builtin/skypark/pool-berths';
import {
  apertures,
  sill,
  windowTop,
  wingPost,
  wingRake,
} from '@/plugins/sdk/pool/shell-dimensions';
import { axis, pitch, shoulder } from '@/plugins/sdk/pool/shaft-parts';
import type { Model } from '@/plugins/sdk';
import { checkChaseFraming } from './skypark-chase';
import { indexStaticRaycasts } from './static-raycasts';

function mesh(node: Object3D): node is Mesh {
  return node instanceof Mesh;
}

function clip(points: Vector3[], distance: (p: Vector3) => number) {
  const output: Vector3[] = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i]!,
      q = points[(i + 1) % points.length]!;
    const a = distance(p),
      b = distance(q);
    if (a > 0) output.push(p);
    if (a * b < 0) output.push(p.clone().lerp(q, a / (a - b)));
  }
  return output;
}

const corridors = [
  [-Math.tan(Math.PI / 16), Math.tan(Math.PI / 16)],
  [Math.tan((Math.PI * 5) / 32), 1],
] as const;

function clearPath(a: Vector3, b: Vector3, c: Vector3) {
  if (Math.min(a.y, b.y, c.y) >= -25.001 || Math.max(a.z, b.z, c.z) <= 0) return;
  for (const [left, right] of corridors) {
    if (
      Math.min(a.x - a.z * right, b.x - b.z * right, c.x - c.z * right) > 0 ||
      Math.max(a.x - a.z * left, b.x - b.z * left, c.x - c.z * left) < 0
    )
      continue;
    const below = clip([a, b, c], (p) => -25.001 - p.y);
    const inside = clip(
      clip(below, (p) => p.x - p.z * left),
      (p) => p.z * right - p.x,
    );
    if (inside.length)
      throw new Error('Canopy clearance lost at ' + inside[0]!.toArray().join(', '));
  }
}

function verifyEnvelope(root: Group) {
  const p = new Vector3(),
    m = new Matrix4(),
    a = new Vector3(),
    b = new Vector3(),
    c = new Vector3();
  let min = Infinity,
    max = 0,
    low = Infinity;
  const well = depthBerths.corona.origin;
  let clearance = Infinity;
  root.traverse((node) => {
    if (!mesh(node)) return;
    const geom = node.geometry;
    const v = geom.getAttribute('position');
    const idx = geom.index!.array;
    const batch = node instanceof InstancedMesh ? node : undefined;
    for (let i = 0; i < (batch?.count ?? 1); i++) {
      m.identity();
      batch?.getMatrixAt(i, m);
      m.premultiply(node.matrixWorld);
      for (let j = 0; j < v.count; j++) {
        p.fromBufferAttribute(v, j).applyMatrix4(m);
        const r = Math.hypot(p.x, p.z);
        min = Math.min(min, r);
        max = Math.max(max, r);
        low = Math.min(low, p.y);
        if (p.y < well[1] - 8 && p.y > well[1] - 33)
          clearance = Math.min(clearance, Math.hypot(p.x - well[0] + axis, p.z - well[2]));
      }
      for (let j = 0; j < idx.length; j += 3) {
        a.fromBufferAttribute(v, idx[j]!).applyMatrix4(m);
        b.fromBufferAttribute(v, idx[j + 1]!).applyMatrix4(m);
        c.fromBufferAttribute(v, idx[j + 2]!).applyMatrix4(m);
        clearPath(a, b, c);
      }
    }
  });
  return { min, max, low, clearance };
}

function create(bag: DisposableBag) {
  return buildShip({
    id: 'corona',
    bag,
    layout,
    lighting: { sunAzimuth: 215, sunElevation: 42 },
    reduceFlashes: () => false,
    sampleElevation: () => 0,
    model: {
      scene: new Group(),
      animations: [],
      gltf: {} as Model['gltf'],
      getNode: () => undefined,
      byName: new Map(),
    },
  });
}

describe('Corona physical installation', () => {
  const bag = new DisposableBag();
  let ship: ReturnType<typeof create>;
  let root: Group;
  beforeAll(() => {
    ship = create(bag);
    root = ship.exterior;
    root.updateMatrixWorld();
    indexStaticRaycasts(root);
  });
  afterAll(() => bag.dispose());

  checkChaseFraming('corona', () => root);

  it('keeps the inner opening and both early-deployment routes clear of lift hardware', () => {
    const { min, max, low, clearance } = verifyEnvelope(root);
    expect(min).toBeGreaterThanOrEqual(1100);
    expect(max).toBeGreaterThan(1632);
    expect(max).toBeLessThanOrEqual(1680);
    expect(low).toBeGreaterThanOrEqual(-65);
    expect(clearance).toBeGreaterThanOrEqual(9.25);
  });

  it('seats both launch portals flush and recesses the adjacent inspection covers', () => {
    for (const { origin, yawRad } of layout.exits) {
      const a = Math.PI - yawRad;
      const radius = Math.hypot(origin[0], origin[2]);
      const depth = (x: number, height: number) => {
        const p = radial(a, radius - 1, origin[1] + height, x);
        const hit = new Raycaster(p, radial(a, 1, 0), 0, 1.2).intersectObject(root)[0];
        if (!hit) throw new Error('Open seam next to launch portal');
        return hit.distance - 1;
      };
      for (const x of [-4.31, 4.31]) expect(depth(x, 0)).toBeCloseTo(0, 3);
      for (const y of [-2.99, 3.91]) expect(depth(0, y)).toBeCloseTo(0, 3);

      for (const x of [13.2, 13.79]) {
        const skin = depth(x, 2.25);
        const cover = depth(x, 1.28) - skin;
        expect(cover).toBeGreaterThan(0.03);
        expect(cover).toBeLessThan(0.09);
        expect(depth(x, -0.16) - skin).toBeGreaterThan(cover);
      }

      for (const side of [-1, 1]) {
        const joint = a + (side * Math.PI) / 128;
        const direction = radial(joint, 1, 0, side * 0.62).normalize();
        const entry = radial(joint, radius, origin[1] + 1.28, -0.05 * side);
        const view = new Raycaster(entry.addScaledVector(direction, -0.7), direction, 0, 1.1);
        expect(view.intersectObject(root).length).toBeGreaterThan(0);
      }
    }
  });

  it('keeps the whole roof low and the living decks below its continuous solar skin', () => {
    const panels = root.getObjectByName('Corona · foil collectors');
    const suites = root.getObjectByName('Corona · suites');
    if (!(panels instanceof Mesh && suites instanceof Mesh)) throw new Error('Missing upper level');
    const top = new Box3().setFromObject(panels);
    expect(top.min.y).toBeGreaterThan(87);
    expect(top.max.y).toBeGreaterThan(92.9);
    expect(top.max.y).toBeLessThan(95);
    expect(new Box3().setFromObject(suites).max.y).toBeLessThan(top.min.y - 14);
    expect(new Box3().setFromObject(root).max.y).toBeLessThan(100);
  });

  it('carries the roof on slim bearings while leaving the intervening balconies open', () => {
    for (const [radius, direction] of [
      [1100, 1],
      [1602, -1],
    ] as const) {
      const fromRim = (a: number) =>
        new Raycaster(radial(a, radius, 53), radial(a, direction, 0), 0, 26).intersectObject(root);
      for (const angle of [0, Math.PI / 2, Math.PI, 1.5 * Math.PI]) {
        expect(fromRim(angle).length).toBeGreaterThan(0);
        expect(fromRim(angle + Math.PI / 32)).toHaveLength(0);
      }
    }
  });

  it('leaves actual forward and side windows clear from the control-room seat', () => {
    const origin = new Vector3(...layout.eye);
    const probe = (x: number, y: number, z: number) =>
      new Raycaster(origin, new Vector3(x, y, z).normalize(), 0, 80).intersectObject(root);
    for (const x of [-4.9, -1.2, 0, 1.2, 4.9]) expect(probe(x, 0.14, -5.54)).toHaveLength(0);
    for (const sign of [-1, 1]) {
      expect(probe(sign * 5.95, 1.4, -2.15)).toHaveLength(0);
      expect(probe(sign * 5.95, -0.8, -0.81)).toHaveLength(0);
    }
    const outer = new Raycaster(
      origin.clone().add(new Vector3(0, 0, -50)),
      new Vector3(0, 0, 1),
      0,
      51,
    );
    const front = outer.intersectObject(root)[0]!;
    expect(front.object.name).toBe('Corona · glazing');
    expect(front.point.z).toBeCloseTo(origin.z - 5.54, 3);
  });

  it('keeps both occupied pavilions attached to the same sockets as their exterior shells', () => {
    const rooms = [
      ['Panorama pool shell', poolBerths.corona],
      ['Dive shaft shell', depthBerths.corona],
    ] as const;
    for (const [name, berth] of rooms) {
      const room = root.getObjectByName(name)!;
      expect(room.position.toArray()).toEqual(berth.origin);
      expect(room.rotation.y).toBe(berth.yaw);
      const adjacent = root.children.filter((other) => other !== room);
      const forward = new Vector3(-1, 0, 0).applyQuaternion(room.quaternion);
      expect(forward.z).toBeCloseTo(-1);
      const top = windowTop(5.3);
      for (const [z, y] of [
        [-9.1, top - 0.065],
        [-3.52, 1.55],
        [0, 1.55],
        [3.52, 1.55],
        [9.1, sill + 0.065],
      ] as const) {
        const eye = room.localToWorld(new Vector3(0, y, z));
        const view = new Raycaster(eye, forward, 0, 150);
        expect(view.intersectObjects(adjacent)).toHaveLength(0);
        const glazed = new Raycaster(
          eye.clone().addScaledVector(forward, 20),
          forward.clone().negate(),
          0,
          16,
        );
        const outer = glazed.intersectObject(room)[0]!;
        expect(outer.object.name).toBe('Corona · glazing');
        expect(room.worldToLocal(outer.point).x).toBeCloseTo(-7.16, 3);
      }
      const near = room.localToWorld(new Vector3(-5.79, 1.55, 0));
      const post = (apertures[1][1] + apertures[2][0]) / 2;
      for (const side of [-1, 1]) {
        for (const y of [sill + 0.065, top - 0.065]) {
          const edge = room.localToWorld(new Vector3(-7.16, y, side * 9.15));
          const view = new Raycaster(near, edge.sub(near).normalize(), 0, 20);
          expect(view.intersectObjects(adjacent)).toHaveLength(0);
          const probe = room.localToWorld(new Vector3(0, y, side * post));
          const rib = new Raycaster(probe, forward).intersectObject(room)[0]!;
          expect(room.worldToLocal(rib.point).x).toBeCloseTo(
            wingPost.anchor + wingPost.depth + (y * wingRake('corona')) / wingPost.height,
            3,
          );
        }
      }
      for (const x of [-1, 0, 1]) {
        const doorway = room.localToWorld(new Vector3(x, 1.25, 9.9));
        const passage = new Raycaster(doorway, new Vector3(-1, 0, 0), 0, 3.9);
        expect(passage.intersectObjects(adjacent)).toHaveLength(0);
      }
      const rays =
        name === 'Panorama pool shell'
          ? [-8.85, axis, 5.85].map((z) => {
              const mid = room.localToWorld(new Vector3(0, -0.24, z));
              return new Raycaster(mid, new Vector3(0, -1, 0), 0, 700);
            })
          : Array.from({ length: 5 }, (_, i) => {
              const mid = room.localToWorld(new Vector3(0, shoulder - (i + 0.5) * pitch, axis));
              return new Raycaster(mid, forward, 0, 150);
            });
      for (const ray of rays) expect(ray.intersectObjects(adjacent)).toHaveLength(0);
    }
  });

  it('opens each perimeter duct through the keel to the back of its rotor', () => {
    for (let i = 0; i < 8; i++) {
      const a = nacelleAngle(i);
      for (const offset of [-48, 0, 48]) {
        const lip = radial(a, 1614, -41, offset);
        const hub = radial(a, 1632.6, -17, offset);
        const probe = new Raycaster(lip, hub.clone().sub(lip).normalize(), 0, lip.distanceTo(hub));
        expect(probe.intersectObject(root)).toHaveLength(0);
      }
    }
  });

  it('matches four balanced lift stations and steers the discharge behind the rotors', () => {
    const fans = root.getObjectByName('Corona · rim and lift rotors');
    const vanes = root.getObjectByName('Corona · vectoring vanes');
    if (!(fans instanceof InstancedMesh) || !(vanes instanceof InstancedMesh))
      throw new Error('Missing lift motors');
    expect(fans.count).toBe(8 * 3 + 4);
    const rest = new Matrix4(),
      after = new Matrix4(),
      centre = new Vector3();
    for (let i = 24; i < 28; i++) {
      fans.getMatrixAt(i, rest);
      centre.add(new Vector3().setFromMatrixPosition(rest));
    }
    expect(Math.hypot(centre.x, centre.z)).toBeLessThan(0.001);
    vanes.getMatrixAt(0, rest);
    ship.animate?.({
      dt: 1,
      elapsed: 1,
      weather: 'sky-clear',
      cameraMode: 'chase',
      speedMps: 135,
      verticalSpeedMps: 0,
      pitchRad: 0,
      bankRightRad: 0,
      throttle: 0.7,
      roll: 0,
      pitch: 0,
      yaw: 0,
      cycle: undefined,
    });
    vanes.getMatrixAt(0, after);
    expect(new Vector3().setFromMatrixPosition(after)).toEqual(
      new Vector3().setFromMatrixPosition(rest),
    );
    expect(new Vector3(0, -1, 0).transformDirection(after).z).toBeGreaterThan(0.1);
    expect(verifyEnvelope(root).low).toBeGreaterThanOrEqual(-65);
  });

  it('keeps photovoltaic blankets near the same dimensions along both arcs', () => {
    const wings = root.getObjectByName('Corona · foil collectors');
    if (!wings || !mesh(wings)) throw new Error('No active collectors');
    const geometry = wings.geometry;
    const v = geometry.getAttribute('position'),
      uv = geometry.getAttribute('uv');
    let narrow = Infinity,
      wide = 0,
      length = 0;
    const triangles = geometry.index!.array;
    let projectedArea = 0;
    for (let i = 0; i < triangles.length; i += 3) {
      const a = triangles[i]!,
        b = triangles[i + 1]!,
        c = triangles[i + 2]!;
      projectedArea +=
        Math.abs(
          (v.getX(b) - v.getX(a)) * (v.getZ(c) - v.getZ(a)) -
            (v.getZ(b) - v.getZ(a)) * (v.getX(c) - v.getX(a)),
        ) / 2;
    }
    const coverage = projectedArea / (Math.PI * (1600 ** 2 - 1100 ** 2));
    expect(coverage).toBeGreaterThan(0.96);
    expect(coverage).toBeLessThan(1);
    const p = new Vector3(),
      q = new Vector3();
    for (let k = 0; k < v.count; k += 4) {
      p.fromBufferAttribute(v, k);
      const w = p.distanceTo(q.fromBufferAttribute(v, k + 2)) / (4 * (uv.getX(k + 2) - uv.getX(k)));
      length = Math.max(
        length,
        p.distanceTo(q.fromBufferAttribute(v, k + 1)) / (2 * (uv.getY(k + 1) - uv.getY(k))),
      );
      narrow = Math.min(narrow, w);
      wide = Math.max(wide, w);
    }
    expect(length).toBeCloseTo(18.2, 1);
    expect(narrow).toBeGreaterThan(5.5);
    expect(wide).toBeLessThan(6.5);
  });
});
