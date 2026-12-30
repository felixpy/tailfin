import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as T from 'three/webgpu';
import { DisposableBag } from '@engine/core/disposable';
import type { Model, VehicleContext } from '@/plugins/sdk';
import { carScale, ElevatorRide } from '@/plugins/sdk/orbital/elevator-ride';
import { planetLight } from '@/plugins/sdk/orbital/capsule-model-coating';
import { elevatorTerminals } from '@/plugins/sdk/orbital/elevator-terminal';
import { tethers } from '@/plugins/sdk/orbital/elevator-model-track';
import { runningGear } from '@/plugins/sdk/orbital/elevator-model-trolleys';
import {
  guideX,
  guideZ,
  guideAngle,
  guideFace,
  guideRollerRadius,
} from '@/plugins/sdk/orbital/elevator-model-guide';
import {
  railX,
  railZ,
  railFace,
  wheelRadius,
  skirtRadius,
} from '@/plugins/sdk/orbital/elevator-model-yard';

const port = new T.Vector3(811, 380000, -629);

describe('orbital elevator running gear', () => {
  const world = new T.Group(),
    ride = new ElevatorRide();
  const bag = new DisposableBag();
  const ctx: VehicleContext = {
    id: 'selene',
    bag,
    model: {
      scene: new T.Group(),
      animations: [],
      byName: new Map(),
      getNode: () => undefined,
      gltf: {} as Model['gltf'],
    },
    sampleElevation: () => 0,
    lighting: { sunElevation: 42, sunAzimuth: 109 },
    reduceFlashes: () => false,
  };
  let terminal: ReturnType<typeof elevatorTerminals>,
    track: ReturnType<typeof tethers>,
    gear: ReturnType<typeof runningGear>;
  beforeAll(() => {
    terminal = elevatorTerminals(ctx);
    world.add(terminal.top, terminal.base);
    track = tethers(ctx, world);
    gear = runningGear(ctx, world, planetLight(ctx).limb);
  });
  afterAll(() => bag.dispose());
  function locate(name: string, parent: T.Object3D = world) {
    const node = parent.getObjectByName('Selene · ' + name);
    if (!node) throw new Error('Missing ' + name);
    return node;
  }
  function frame(dt: number) {
    ride.advance(dt, port);
    terminal.animate(ride);
    track(ride);
    gear(ride);
    world.updateMatrixWorld(true);
  }
  function car(x: number, y: number, z: number) {
    return new T.Vector3(x, y, z).multiplyScalar(carScale);
  }
  function start() {
    ride.board(port);
    ride.choose('corona');
    ride.depart();
    frame(0);
  }

  it('meets both seals with the same jamb and lintel clearance at either station altitude', () => {
    start();
    for (const berth of ['upper concourse', 'transfer concourse']) {
      if (berth === 'transfer concourse') frame(44.03);
      const seal = locate('boarding seal', locate(berth));
      for (const [x, y, depth] of [
        [-0.832, 1.217, 2.08],
        [0.832, 1.217, 2.08],
        [0, 2.405, 2.087],
      ] as const) {
        const aft = new T.Raycaster(car(x, y, 2), new T.Vector3(0, 0, 1));
        const lip = aft.intersectObject(seal, true)[0]!.point.z;
        expect(lip).toBeCloseTo(depth * carScale, 5);
      }
    }
    expect(terminal.base.position.y).toBe(0);
    expect(ride.altitude).toBe(10500);
  });

  it('connects the forward stabilizer at both berths and rolls without crossing the guide', () => {
    start();
    const rollers = locate('guide rollers');
    if (!(rollers instanceof T.InstancedMesh)) throw new Error('Missing anti-sway truck');
    const axis = new T.Vector3(Math.cos(guideAngle), 0, -Math.sin(guideAngle));
    const guide = car(guideX, 0, guideZ);
    const tracks = world.getObjectsByProperty('name', 'Selene · laminated induction track');
    const ray = new T.Raycaster();
    const section = (y: number, side: number, objects: T.Object3D[]) => {
      ray.set(
        guide
          .clone()
          .setY(y * carScale)
          .addScaledVector(axis, side * 0.58 * carScale),
        axis.clone().multiplyScalar(-side),
      );
      return 0.58 - ray.intersectObjects(objects, true)[0]!.distance / carScale;
    };
    expect(section(5.44, 1, [locate('suspension gantry')])).toBeGreaterThan(0.2);
    frame(1.75);
    expect(rollers.count).toBe(4);
    const transform = new T.Matrix4();
    const centre = new T.Vector3();
    const phase = locate('upper concourse').position.y / (guideRollerRadius * carScale);
    for (let i = 0; i < rollers.count; i++) {
      rollers.getMatrixAt(i, transform);
      centre.setFromMatrixPosition(transform);
      const side = Math.sign(centre.x);
      expect(section(centre.y, side, tracks)).toBeCloseTo(guideFace, 5);
      expect(Math.abs(centre.x) - guideRollerRadius).toBeCloseTo(guideFace, 5);
      expect(transform.elements[1]).toBeCloseTo(-side * Math.sin(phase), 5);
    }
    frame(20);
    expect(locate('guide inspection marks').visible).toBe(false);
    expect(section(8384, 1, tracks)).toBeCloseTo(guideFace, 5);
    expect(section(-12070, -1, tracks)).toBeCloseTo(guideFace, 5);
    frame(23.25);
    expect(section(-1.95, 1, [locate('transfer gallery')])).toBeGreaterThan(0.3);
    expect(locate('guide inspection marks').visible).toBe(true);
  });

  it('rotates opposed rollers on their own traction faces and withdraws the collar before departure', () => {
    start();
    const top = locate('upper concourse'),
      seal = locate('boarding seal', top);
    const wheels = locate('opposed traction rollers');
    if (!(wheels instanceof T.InstancedMesh)) throw new Error('Missing roller train');
    expect(wheels.count).toBe(8);
    const outward = new T.Raycaster(car(0.832, 1.216, 2), new T.Vector3(0, 0, 1));
    const wall = 2.08 * carScale;
    const closed = outward.intersectObject(seal)[0]!.point.z;
    expect(closed).toBeCloseTo(wall, 5);
    frame(1.59);
    expect(top.position.y).toBe(0);
    expect(new T.Box3().setFromObject(seal).min.z - wall).toBeGreaterThan(0.46);
    frame(0.16);
    const transform = new T.Matrix4(),
      centre = new T.Vector3();
    const phase = top.position.y / (wheelRadius * carScale);
    expect(phase).toBeGreaterThan(0);
    for (let i = 0; i < wheels.count; i++) {
      wheels.getMatrixAt(i, transform);
      centre.setFromMatrixPosition(transform);
      const side = Math.sign(centre.z - railZ);
      expect(Math.abs(centre.x)).toBeCloseTo(railX, 5);
      expect(Math.abs(centre.z - railZ) - wheelRadius).toBeCloseTo(railFace, 5);
      expect(transform.elements[6]).toBeCloseTo(Math.sin(side * phase), 5);
    }
  });

  it('maintains flush buffer contact during the whole stroke', () => {
    start();
    const dock = locate('transfer concourse');
    const seats = locate('capture seats', dock);
    const pads = locate('landing buffers');
    const gap = () =>
      new T.Box3().setFromObject(pads).min.y - new T.Box3().setFromObject(seats).max.y;
    frame(43.25);
    expect(gap()).toBeGreaterThan(1);
    frame(0.35);
    for (let i = 0; i < 16; i++) {
      expect(gap()).toBeCloseTo(0, 5);
      frame(0.031);
    }
    expect(new T.Box3().setFromObject(pads).min.y).toBeCloseTo(-0.63 * carScale, 5);
    expect(locate('retracting pressure collar', dock).position.z).toBe(0);
  });

  it('takes up radial clearance at three points without pushing through the apron', () => {
    start();
    const bank = locate('centring rollers');
    if (!(bank instanceof T.InstancedMesh)) throw new Error('Missing radial stops');
    const matrix = new T.Matrix4();
    const ray = new T.Raycaster();
    const centre = new T.Vector3();
    expect(bank.count).toBe(3);
    for (const [dt, expected] of [
      [43.6, 0.098],
      [0.215, 0.049],
      [0.215, 0],
    ] as const) {
      frame(dt);
      for (let i = 0; i < bank.count; i++) {
        bank.getMatrixAt(i, matrix);
        centre.setFromMatrixPosition(matrix);
        const out = centre.clone().setY(0).normalize();
        ray.set(car(0, centre.y + 0.00001, 0), out);
        const tread = ray.intersectObject(bank)[0]!.distance;
        const apron = skirtRadius * carScale;
        expect(tread - apron).toBeCloseTo(expected * carScale, 5);
      }
    }
  });
});
