import { DisposableBag } from '@engine/core/disposable';
import {
  Box3,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Raycaster,
  Vector3,
} from 'three/webgpu';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { capturePitch, launchOrigin, launchSleeve } from '@/plugins/builtin/selene/capsule-berth';
import { createCapsuleDock } from '@/plugins/builtin/selene/capsule-dock';
import { CapsuleFlight } from '@/plugins/builtin/selene/capsule-flight';
import { exterior as buildCapsule } from '@/plugins/builtin/selene/capsule-model-body';
import { Parts } from '@/plugins/sdk/orbital/room-parts';
import { createShip } from '@/plugins/builtin/selene/ship';
import { orbit, poolBerths } from '@/plugins/builtin/selene/ship-drum';
import type { Model, VehicleContext } from '@/plugins/sdk';

function isMesh(node: Object3D): node is Mesh {
  return node instanceof Mesh;
}

function opaque(mesh: Mesh) {
  return [mesh.material].flat().every((m) => !m.transparent);
}

const meridians = Array.from({ length: 12 }, (_, i) => {
  const angle = (i * Math.PI) / 6 + 0.01;
  return new Vector3(Math.cos(angle), Math.sin(angle), 0);
});

function bearingClearance(fixed: Mesh[], rotating: Mesh[]) {
  return [-312, 0, 312].flatMap((z) =>
    meridians.map((dir) => {
      const axis = new Vector3(0, 0, z);
      const bore = new Raycaster(axis, dir).intersectObjects(rotating, false)[0];
      const outer = axis.clone().addScaledVector(dir, orbit / 4);
      const axle = new Raycaster(outer, dir.clone().negate()).intersectObjects(fixed, false)[0];
      return bore && axle ? bore.distance - axis.distanceTo(axle.point) : NaN;
    }),
  );
}

function driveProfile(parts: Mesh[], stator: Mesh[]) {
  const sectors = Array.from({ length: 6 }, (_, i) => (i * Math.PI) / 3);
  const aim = new Vector3(0, 0, -1);
  const hit = (angle: number, r: number, z: number, distance: number, targets = parts) => {
    const start = new Vector3(r * Math.cos(angle), r * Math.sin(angle), z);
    return new Raycaster(start, aim, 0, distance).intersectObjects(targets, false)[0]?.point.z;
  };
  const bells = sectors.map((a) => {
    const depth = (offset: number) => hit(a, 811 + offset, 10000, 1300) ?? NaN;
    return {
      center: depth(0),
      edge: depth(126),
      lining: depth(202),
      lip: depth(258),
      gap: hit(a + Math.PI / 6, 811, 10000, 2940),
    };
  });
  const radiators = sectors.flatMap((a) =>
    Array.from({ length: 5 }, (_, i) => {
      const r = 1150 + i * 318;
      return {
        face: hit(a + Math.PI / 6, r, 7300, 1150, stator) ?? NaN,
        gap: hit(a, r, 7300, 1150, stator),
      };
    }),
  );
  const transverse = new Vector3(-1, 0, 0);
  const open = Array.from({ length: 20 }, (_, i) => {
    const start = new Vector3(980, 350, 4005 + i * 116);
    return new Raycaster(start, transverse, 0, 1960).intersectObjects(stator, false).length === 0;
  });
  const tube = new Raycaster(new Vector3(381, 0, 4850), transverse, 0, 381).intersectObjects(
    stator,
    false,
  )[0]?.point.x;
  return { bells, radiators, open, tube };
}

function cabinDepths(exterior: Group, station: Object3D) {
  const direction = new Vector3(0, 0, 1).transformDirection(station.matrixWorld);
  return [-34.305, -27.105, -19.905, 13.3, 20.5, 27.7, 34.9].flatMap((x) =>
    [3.18, 6.98].map((y) => {
      const eye = station.localToWorld(new Vector3(x, y, -61));
      const hits = new Raycaster(eye, direction, 0, 56).intersectObject(exterior);
      const [bumper, window, room] = hits;
      if (!bumper || !window || !room) return NaN;
      if (![bumper, window].every(({ object }) => isMesh(object) && !opaque(object))) return NaN;
      if (!isMesh(room.object) || !opaque(room.object)) return NaN;
      return room.distance - window.distance;
    }),
  );
}

function collectorFaces(array: Object3D) {
  return [-1, 1].flatMap((side) =>
    [-681, 681].flatMap((z) =>
      [-1, 1].map((sign) => {
        const origin = array.localToWorld(new Vector3(side * 3750, sign * 90, z + 370));
        const axis = new Vector3(0, -sign, 0).transformDirection(array.matrixWorld);
        const hits = new Raycaster(origin, axis, 0, 90).intersectObject(array);
        return hits.length === 1 ? hits[0]!.distance : NaN;
      }),
    ),
  );
}

function poolViews(exterior: Group) {
  return poolBerths.map((berth) => {
    const node = exterior.getObjectByName(berth.name);
    if (!node) throw new Error('Missing pool berth ' + berth.id);
    const center = node.getWorldPosition(new Vector3());
    const down = new Vector3(0, -1, 0).transformDirection(node.matrixWorld);
    const forward = new Vector3(0, 0, -1).transformDirection(node.matrixWorld);
    const pane = (dir: Vector3) => {
      const hits = new Raycaster(center, dir).intersectObject(exterior);
      return hits.some(({ object }) => isMesh(object) && opaque(object)) ? NaN : hits[0]?.distance;
    };
    const radial = center.clone().setZ(0);
    return {
      radius: radial.length(),
      tilt: radial.normalize().angleTo(down),
      forward,
      floor: pane(down),
      window: pane(forward),
      cabins: cabinDepths(exterior, node),
    };
  });
}

function checkLaunchSeat(ctx: VehicleContext, exterior: Group) {
  const seat = new Vector3(...launchOrigin);
  const up = new Vector3(0, 1, 0);
  const support = new Raycaster(seat, up).intersectObject(exterior)[0]?.distance;
  const dock = createCapsuleDock(ctx, ctx.bag.track(new MeshStandardMaterial()));
  const shell = new Parts();
  buildCapsule(shell, new Parts(), new Parts());
  const nose = shell.meshes(ctx)[0]!;
  const body = new Group();
  body.rotation.x = capturePitch;
  body.add(nose);
  const station = new Group();
  const flight = new CapsuleFlight();
  flight.launch(station);
  const gaps = [0, 0.25, 0.45].map((dt) => {
    flight.advance(dt);
    station.position.copy(flight.station);
    dock.animate(station, body);
    body.updateMatrixWorld();
    dock.root.updateMatrixWorld();
    const axis = up.clone().applyQuaternion(body.quaternion);
    return [0.2, 0.635, 0.65, 0.68].map((radius) => {
      const start = new Vector3(radius, 0, 0);
      const top = start.clone().addScaledVector(axis, 2);
      const face = new Raycaster(start, axis).intersectObject(dock.root)[0];
      const cover = new Raycaster(top, axis.clone().negate()).intersectObject(nose)[0];
      return face && cover ? face.distance + cover.distance - 2 : NaN;
    });
  });
  return { support, gaps };
}

function inspectShip() {
  const bag = new DisposableBag();
  try {
    const ctx: VehicleContext = {
      id: 'selene',
      model: {
        scene: new Group(),
        animations: [],
        gltf: {} as Model['gltf'],
        getNode: () => undefined,
        byName: new Map(),
      },
      bag,
      sampleElevation: () => 0,
      lighting: { sunElevation: 45, sunAzimuth: 0 },
      reduceFlashes: () => false,
    };
    const { exterior, animate } = createShip(ctx);
    const array = exterior.getObjectByName('Selene · photovoltaic wings');
    if (!array) throw new Error('Missing solar arrays');
    const bounds = new Box3().setFromObject(array);
    const aft = new Box3();
    const initial = new Map<Mesh, Matrix4>();
    exterior.updateMatrixWorld(true);
    exterior.traverse((part) => {
      if (isMesh(part)) initial.set(part, part.matrixWorld.clone());
    });
    const quarter = Math.PI / 2;
    const pose: Parameters<typeof animate>[0] = {
      dt: 1 / 60,
      elapsed: quarter * Math.sqrt(orbit / 9.81),
      weather: 'sky-clear',
      cameraMode: 'chase',
      speedMps: 7680,
      verticalSpeedMps: 0,
      pitchRad: 0,
      bankRightRad: 0,
      throttle: 0.5,
      roll: 0,
      pitch: 0,
      yaw: 0,
      cycle: undefined,
    };
    const grid = exterior.getObjectByName('Selene · ion optics');
    const light = exterior.getObjectByName('Selene · xenon afterglow');
    if (!(grid instanceof InstancedMesh) || !(light instanceof InstancedMesh))
      throw new Error('Missing ion drive');
    const fired = [0, 0.63, 0.02, 1, 0, 0.5].map((throttle) => {
      animate({ ...pose, throttle });
      return light.visible;
    });
    const ion = { fired, grid: grid.count, plume: light.count };
    exterior.updateMatrixWorld(true);
    const spin = new Matrix4().makeRotationZ(quarter);
    const point = new Vector3();
    const transform = new Matrix4();
    const resources = new Set<{ dispose(): void }>();
    const shaft: { start: number; end: number }[] = [];
    const stator: Mesh[] = [],
      rotor: Mesh[] = [];
    const drive = new Set<Mesh>();
    let front = -Infinity,
      rear = Infinity,
      rotorFront = Infinity,
      rotorRear = -Infinity,
      radius = 0;
    for (const [mesh, rest] of initial) {
      resources.add(mesh.geometry);
      for (const material of [mesh.material].flat()) resources.add(material);
      const predicted = rest.premultiply(spin);
      const rotating = mesh.matrixWorld.elements.every(
        (value, i) => Math.abs(value - predicted.elements[i]!) < 1e-6,
      );
      const positions = mesh.geometry.getAttribute('position');
      const solid = opaque(mesh);
      if (solid) (rotating ? rotor : stator).push(mesh);
      const instances = mesh instanceof InstancedMesh ? mesh : undefined;
      if (instances) resources.add(instances);
      for (let i = 0; i < (instances?.count ?? 1); i++) {
        transform.identity();
        instances?.getMatrixAt(i, transform);
        transform.premultiply(mesh.matrixWorld);
        let start = Infinity,
          end = -Infinity;
        for (let j = 0; j < positions.count; j++) {
          const { x, y, z } = point.fromBufferAttribute(positions, j).applyMatrix4(transform);
          if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z))
            throw new Error('Invalid vertex in ' + mesh.name);
          if (solid && z >= 7600) {
            aft.expandByPoint(point);
            drive.add(mesh);
          }
          const r = Math.hypot(x, y);
          if (rotating) {
            radius = Math.max(radius, r);
            rotorFront = Math.min(rotorFront, z);
            rotorRear = Math.max(rotorRear, z);
          } else if (!solid) continue;
          else if (r < orbit / 4) {
            start = Math.min(start, z);
            end = Math.max(end, z);
          } else if (z < 0) front = Math.max(front, z);
          else rear = Math.min(rear, z);
        }
        if (start <= end) shaft.push({ start, end });
      }
    }
    const clearance = bearingClearance(stator, rotor);
    const propulsion = driveProfile([...drive], stator);
    const pools = poolViews(exterior);
    const collectors = collectorFaces(array);
    const seat = checkLaunchSeat(ctx, exterior);
    const disposals = Array.from(resources, (resource) => vi.spyOn(resource, 'dispose'));
    bag.dispose();
    const disposalCounts = disposals.map((spy) => spy.mock.calls.length);
    for (const spy of disposals) spy.mockRestore();
    return {
      bounds,
      aft,
      radius,
      rotorFront,
      rotorRear,
      front,
      rear,
      shaft,
      clearance,
      propulsion,
      ion,
      pools,
      collectors,
      seat,
      disposalCounts,
    };
  } finally {
    bag.dispose();
  }
}

describe('Selene structural geometry', () => {
  let ship: ReturnType<typeof inspectShip>;
  beforeAll(() => {
    ship = inspectShip();
  });

  it('turns the one-g districts about the shaft clear of the prow and solar arrays', () => {
    expect(ship.radius).toBeGreaterThanOrEqual(orbit);
    expect(ship.rotorFront).toBeLessThan(ship.rotorRear);
    expect([ship.front, ship.rear].every(Number.isFinite)).toBe(true);
    expect(ship.front).toBeLessThan(ship.rotorFront);
    expect(ship.rear).toBeGreaterThan(ship.rotorRear);
    expect(Math.min(...ship.clearance)).toBeGreaterThan(25);
    expect(Math.max(...ship.clearance)).toBeLessThan(35);
  });

  it('keeps three rotating pool floors radial and their forward windows clear', () => {
    expect(ship.pools).toHaveLength(3);
    for (const view of ship.pools) {
      expect(view.radius).toBeCloseTo(orbit);
      expect(view.tilt).toBeCloseTo(0);
      expect(view.forward.z).toBeCloseTo(-1);
      expect(view.floor).toBeCloseTo(7.4);
      expect(view.window).toBeCloseTo(45.4);
      expect(Math.min(...view.cabins)).toBeGreaterThan(5);
      expect(Math.max(...view.cabins)).toBeCloseTo(6.77, 2);
    }
  });

  it('seats the capsule on the cargo saddle without crushing the parachute cover', () => {
    expect(ship.seat.support).toBeCloseTo(launchSleeve, 4);
    for (const stage of ship.seat.gaps.slice(0, 2)) {
      expect(stage[0]).toBeGreaterThan(0.05);
      expect(stage[1]).toBeCloseTo(0, 5);
      expect(stage[2]).toBeCloseTo(0, 5);
      expect(stage[3]).toBeGreaterThan(0);
    }
    expect(Math.min(...ship.seat.gaps[2]!)).toBeGreaterThan(1);
  });

  it('centres the drive and keeps the two solar leaves clear of the radiators', () => {
    const { bounds, aft } = ship;
    expect(bounds.min.x).toBeCloseTo(-6986, 2);
    expect(bounds.max.x).toBeCloseTo(6986, 2);
    expect(bounds.max.z).toBeLessThan(6150);
    expect(aft.min.x).toBeCloseTo(-aft.max.x, 2);
    expect(aft.min.y).toBeCloseTo(-aft.max.y, 2);
    expect(aft.max.z).toBeCloseTo(9518, 2);
    expect(aft.min.z).toBeGreaterThan(bounds.max.z);
    for (const distance of ship.collectors) expect(distance).toBeCloseTo(66, 3);
  });

  it('keeps six independently shrouded ion grids visible through their flared nozzles', () => {
    for (const b of ship.propulsion.bells) {
      expect(b.lip).toBeCloseTo(9518, 2);
      expect(b.center).toBeCloseTo(9291, 2);
      expect(b.edge).toBeLessThan(b.center);
      expect(b.edge).toBeGreaterThan(9284);
      expect(b.lining).toBeGreaterThan(b.center + 18);
      expect(b.lining).toBeLessThan(b.lip - 91);
      expect(b.gap).toBeUndefined();
    }
  });

  it('follows ignition, cut-off and re-ignition on all six fixed grids', () => {
    expect(ship.ion).toEqual({ grid: 6, plume: 6, fired: [false, true, false, true, false, true] });
  });

  it('leaves open truss bays around the insulated main and gaps between all six radiator blades', () => {
    expect(ship.propulsion.open.filter(Boolean).length).toBeGreaterThanOrEqual(10);
    expect(ship.propulsion.tube).toBeCloseTo(136, 2);
    for (const panel of ship.propulsion.radiators) {
      expect(panel.face).toBeGreaterThan(6690);
      expect(panel.face).toBeLessThan(6720);
      expect(panel.gap).toBeUndefined();
    }
  });

  it('keeps a continuous axial projection from the probe through the reactor to the drive', () => {
    let reach = Math.min(...ship.shaft.map(({ start }) => start));
    expect(reach).toBeLessThan(-2 * orbit);
    for (const { start, end } of ship.shaft.toSorted((a, b) => a.start - b.start)) {
      expect(start).toBeLessThanOrEqual(reach);
      reach = Math.max(reach, end);
    }
    expect(reach).toBeCloseTo(ship.aft.max.z, 2);
  });

  it('releases the assembled geometries, shared materials and instance buffers exactly once', () => {
    expect(new Set(ship.disposalCounts)).toEqual(new Set([1]));
  });
});
