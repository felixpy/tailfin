import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as T from 'three/webgpu';
import { DisposableBag } from '@engine/core/disposable';
import { Footfalls } from '@/plugins/sdk/footfalls';
import type { Model, VehicleContext } from '@/plugins/sdk';
import { createElevator } from '@/plugins/sdk/orbital/elevator';
import { createArrivalCar } from '@/plugins/sdk/orbital/elevator-model';
import { ElevatorRide, shutterClosure, type Park } from '@/plugins/sdk/orbital/elevator-ride';
import { cabinEye, cabinWindowEye } from '@/plugins/sdk/orbital/elevator-shots';
import { elevatorView } from '@/plugins/sdk/orbital/elevator-view';
import { loadTestModel } from './glb';
import { indexStaticRaycasts } from './static-raycasts';

const port = new T.Vector3(811, 380000, -629);
const controls = (rollAxis = 0, pitchAxis = 0, rudderAxis = 0) => ({
  rollAxis,
  pitchAxis,
  rudderAxis,
  throttleAxis: 0,
  level: false,
});

function locate(parent: T.Object3D, name: string) {
  const node = parent.getObjectByName('Selene · ' + name);
  if (!node) throw new Error('Missing ' + name);
  return node;
}

describe.each([undefined, 'corona'] as const)('enclosed cabin from %s', (origin?: Park) => {
  const ship = new T.Group(),
    camera = new T.PerspectiveCamera(55, 1440 / 700);
  const bag = new DisposableBag();
  const ctx: VehicleContext = {
    id: origin ?? 'selene',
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
  const ink: string[] = [];
  let action: ReturnType<typeof createElevator>;
  beforeAll(() => {
    ship.add(new T.Group());
    ship.position.copy(port);
    vi.stubGlobal('document', {
      createElement: () => ({
        getContext: () => ({
          beginPath() {},
          moveTo() {},
          lineTo() {},
          stroke() {},
          fillRect() {},
          measureText(value: string) {
            return { width: value.length * 53 };
          },
          fillText(value: string) {
            ink.push(value);
          },
        }),
      }),
    });
    action = createElevator(ctx, ship, origin);
    indexStaticRaycasts(locate(action.world, 'passenger car'));
  });
  afterAll(() => {
    vi.unstubAllGlobals();
    bag.dispose();
  });
  function frame(dt: number) {
    const cut = action.step(dt, new T.Vector3(), { x: 0, z: 0 }, camera);
    action.world.updateMatrixWorld(true);
    return cut;
  }
  function boardAtEyeLevel() {
    action.reset();
    action.trigger(true);
    expect(action.status().perspective).toBe('third');
    expect(action.pilot?.button?.('perspective', true)).toBe(true);
    expect(action.status().perspective).toBe('first');
    action.selectView?.(1);
    frame(0);
  }
  function start() {
    ink.length = 0;
    boardAtEyeLevel();
    expect(action.chooseDestination?.('nadir')).toBe(!origin);
    expect(action.trigger(false)).toBe(true);
    frame(0);
  }
  function arrivalCar() {
    const room = createArrivalCar(ctx, origin ? 'selene' : 'nadir');
    indexStaticRaycasts(room.cabin);
    room.cabin.updateMatrixWorld(true);
    return room;
  }

  it('leaves the centre of the window clear and changes perspective in place', async () => {
    const scene = await loadTestModel('sky-gate');
    const model: Model = { ...ctx.model, scene, getNode: (name) => scene.getObjectByName(name) };
    const trip = createElevator({ ...ctx, model }, ship, origin);
    const draw = () => trip.step(0, new T.Vector3(), { x: 0, z: 0 }, camera);
    trip.trigger(true);
    draw();
    const pilot = trip.pilot!;
    const passenger = pilot.photoSubject?.();
    if (!passenger) throw new Error('Missing third-person passenger');
    expect(trip.status().perspective).toBe('third');
    expect(passenger.z).toBeLessThan(cabinWindowEye.z - 0.65);
    expect(passenger.clone().project(camera).x).toBeLessThan(-0.17);
    expect(passenger.clone().setY(0).project(camera).y).toBeGreaterThan(-0.86);
    expect(camera.position.distanceTo(passenger)).toBeGreaterThan(2);
    expect(pilot.button?.('perspective', true)).toBe(true);
    expect(pilot.button?.('perspective', false)).toBe(true);
    expect(draw()).toBe(true);
    expect(trip.status().perspective).toBe('first');
    expect(pilot.photoSubject?.()).toBeUndefined();
    expect(camera.position.x).toBeCloseTo(passenger.x);
    expect(camera.position.z).toBeCloseTo(passenger.z);
    expect(trip.selectView?.(1)).toBe(true);
    draw();
    expect(camera.position.z).toBeCloseTo(cabinWindowEye.z);
    trip.reset();
  });

  it('looks directly through both pressure panes from boarding through final approach', () => {
    boardAtEyeLevel();
    const cabin = locate(action.world, 'passenger car');
    const pane = locate(cabin, 'observation glass');
    if (!(pane instanceof T.Mesh) || !(pane.material instanceof T.Material))
      throw new Error('Missing pressure glazing');
    expect(pane.material.transparent).toBe(true);
    expect(pane.material.depthWrite).toBe(false);
    expect(camera.position.toArray()).toEqual([
      cabinWindowEye.x,
      cabinWindowEye.y,
      cabinWindowEye.z,
    ]);
    expect(camera.getWorldDirection(new T.Vector3()).x).toBeGreaterThan(0.99);
    const ray = new T.Raycaster();
    const direction = new T.Vector3();
    const glassOnly = () => {
      const hits = ray.intersectObject(cabin, true);
      expect(hits.length).toBeGreaterThan(0);
      for (const hit of hits) {
        expect(hit.object.name).toBe(pane.name);
        expect(hit.face!.normal.dot(ray.ray.direction)).toBeLessThan(0);
      }
    };
    for (const dt of [0, 1.18, 2.42, 19, 18, 1.8]) {
      frame(dt);
      expect(camera.near).toBe(0.034);
      expect(camera.far).toBe(460000);
      for (const [id, side] of [
        [1, 1],
        [3, -1],
      ] as const) {
        action.selectView?.(id);
        frame(0);
        expect(camera.getWorldDirection(direction).x * side).toBeGreaterThan(0.95);
        ray.set(camera.position, direction);
        glassOnly();
        const dip = Math.sqrt((1 + 650000 / 6371000) ** 2 - 1);
        ray.set(camera.position, direction.set(side, -dip, 0).normalize());
        glassOnly();
        for (const lateral of [-1.05, 0, 1.05])
          for (const tilt of [-0.38, -0.22, 0.22, 0.48]) {
            ray.set(camera.position, direction.set(side, tilt, lateral).normalize());
            glassOnly();
          }
      }
      if (!dt) {
        action.chooseDestination?.('sky-gate');
        action.trigger(false);
      }
    }
    expect(shutterClosure(42.4)).toBe(0);
    action.selectView?.(1);
    frame(0.9);
    expect(shutterClosure(43.3)).toBeGreaterThan(0.8);
    expect(pane.visible).toBe(true);
    ray.set(camera.position, camera.getWorldDirection(direction));
    glassOnly();
    frame(0.3);
    expect(pane.visible).toBe(false);
    expect(camera.far).toBe(cabinEye.far);
    expect(shutterClosure(43.6)).toBe(1);
  });

  it('frames the docking view with a lintel and the opposite view with a floor-level sill', () => {
    start();
    const cabin = locate(action.world, 'passenger car');
    const ray = new T.Raycaster();
    const before = camera.aspect;
    try {
      for (const aspect of [16 / 9, 1440 / 700]) {
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
        for (const id of [1, 3]) {
          action.selectView?.(id);
          frame(0);
          for (const point of [
            [-0.97, 0.1],
            [0.97, 0.1],
            [0, id === 1 ? 0.975 : -0.975],
          ]) {
            ray.setFromCamera(new T.Vector2(...point), camera);
            const hit = ray.intersectObject(cabin, true)[0]!;
            expect(hit.object.name).not.toContain('glass');
            expect(hit.distance).toBeLessThan(2.24);
          }
          ray.setFromCamera(new T.Vector2(0, id === 1 ? -0.96 : -0.79), camera);
          expect(ray.intersectObject(cabin, true)[0]!.object.name).toContain('glass');
        }
      }
    } finally {
      camera.aspect = before;
      camera.updateProjectionMatrix();
    }
  });

  it('reveals the outside down to the sill but seals the underside of both windows', () => {
    start();
    const cabin = locate(action.world, 'passenger car');
    const pane = locate(cabin, 'observation glass');
    const ray = new T.Raycaster();
    for (const side of [-1, 1])
      for (const along of [-1.05, 0, 1.05]) {
        const z = cabinWindowEye.z + along;
        const eye = new T.Vector3(side * 1.66, 1.56, z);
        const aim = new T.Vector3();
        for (const height of [0.1, 0.114, 0.128, 0.15, 0.55, 0.964, 1.036, 1.56]) {
          ray.set(eye.clone().setY(height), aim.set(side, 0, 0));
          const hits = ray.intersectObject(cabin, true);
          expect(hits.length).toBeGreaterThan(0);
          expect(hits.every((hit) => hit.object === pane)).toBe(height > 0.12);
        }
        for (const height of [-0.35, -0.01, 0.025, 0.058, 0.089]) {
          ray.set(
            eye,
            aim
              .set(side * 2.266, height, z)
              .sub(eye)
              .normalize(),
          );
          const solid = ray.intersectObject(cabin, true).find((hit) => hit.object !== pane);
          expect(solid?.point.y ?? -1).toBeGreaterThanOrEqual(-0.006);
          expect(Math.abs(solid!.point.x)).toBeLessThanOrEqual(2.267);
        }
        ray.set(
          eye,
          aim
            .set(side * 2.266, 0.175, z)
            .sub(eye)
            .normalize(),
        );
        expect(ray.intersectObject(cabin, true).map((hit) => hit.object.name)).toEqual([pane.name]);
      }
  });

  it('allows a continuous walk along both full-height windows without crossing a grip or corner', () => {
    start();
    const cabin = locate(action.world, 'passenger car');
    const ray = new T.Raycaster();
    const aim = new T.Vector3();
    for (const [id, side] of [
      [1, 1],
      [3, -1],
    ] as const) {
      action.selectView?.(id);
      action.pilot?.control({ ...controls(0, 1), sprint: true });
      for (let i = 0; i < 8; i++) frame(0.1);
      expect(side * camera.position.x).toBeCloseTo(1.66, 4);
      for (const along of [-1, 1]) {
        action.pilot?.control({ ...controls(side * along, 1), sprint: true });
        for (let i = 0; i < 24; i++) {
          frame(0.1);
          for (const h of [0.15, 0.964, camera.position.y]) {
            const at = camera.position.clone().setY(h);
            ray.set(at, aim.set(side, 0, 0));
            const hit = ray.intersectObject(cabin, true)[0]!;
            expect(hit.distance).toBeGreaterThan(0.295);
            expect(hit.distance).toBeLessThan(1.05);
            if (Math.abs(at.z - cabinWindowEye.z) >= 1.05) continue;
            expect(hit.object.name).toContain('glass');
          }
        }
        expect(camera.position.z * along).toBeGreaterThan(1.02);
      }
    }
  });

  it('covers oblique lines of sight at the shutter overlaps before room transfer', () => {
    start();
    frame(43.6);
    const cabin = locate(action.world, 'passenger car');
    const room = arrivalCar();
    const ray = new T.Raycaster();
    const shutters = (car: T.Object3D) =>
      car.getObjectsByProperty('name', 'Selene · window shutter').filter((leaf) => leaf.visible);
    const panels = shutters(cabin);
    const docked = shutters(room.cabin);
    expect(panels).toHaveLength(4);
    expect(docked).toHaveLength(4);
    for (const side of [-1, 1])
      for (const z of [-1.6, -0.2365, 1.16])
        for (const height of [0.12, 0.55, 0.964, 1.72, 2.165])
          for (const offset of [-1.19, -0.657, -0.625, -0.002, 0, 0.002, 0.625, 0.657, 1.19]) {
            const eye = new T.Vector3(side * 1.63, 1.56, z);
            const target = new T.Vector3(side * 2.167, height, cabinWindowEye.z + offset);
            ray.set(eye, target.sub(eye).normalize());
            const first = ray.intersectObjects(panels, true)[0]!;
            expect(first.distance).toBeCloseTo(ray.intersectObjects(docked, true)[0]!.distance, 5);
            expect(Math.abs(first.point.x)).toBeLessThan(2.2);
          }
  });

  it('keeps both passenger displays legible and unobstructed across aspect ratios', () => {
    start();
    const original = camera.aspect;
    const ray = new T.Raycaster();
    try {
      for (const [id, name] of [
        [4, 'destination fascia'],
        [2, 'cabin instruments'],
      ] as const) {
        action.selectView?.(id);
        const display = locate(action.world, name);
        if (!(display instanceof T.Mesh)) throw new Error('Missing passenger display');
        const geometry: unknown = display.geometry;
        if (!(geometry instanceof T.BufferGeometry)) throw new Error('Missing face');
        const screen: unknown = geometry.getAttribute('position');
        if (!(screen instanceof T.BufferAttribute)) throw new Error('Missing face corners');
        for (const aspect of [1440 / 700, 16 / 9, 3 / 2, 4 / 3, 0.68]) {
          camera.aspect = aspect;
          camera.updateProjectionMatrix();
          frame(0);
          for (let i = 0; i < screen.count; i++) {
            const corner = new T.Vector3()
              .fromBufferAttribute(screen, i)
              .multiplyScalar(0.99)
              .applyMatrix4(display.matrixWorld)
              .project(camera);
            expect(Math.abs(corner.x)).toBeLessThan(0.98);
            expect(Math.abs(corner.y)).toBeLessThan(0.98);
            ray.setFromCamera(new T.Vector2(corner.x, corner.y), camera);
            expect(ray.intersectObject(action.world, true)[0]?.object.name).toBe(display.name);
          }
        }
      }
    } finally {
      camera.aspect = original;
      camera.updateProjectionMatrix();
    }
  });

  it('seals the full sphere at the boarding gate, in transit and while waiting for handoff', () => {
    action.reset();
    ship.rotation.y = 1.271;
    try {
      start();
      const hull = locate(action.world, 'pressure hull');
      const ray = new T.Raycaster();
      const dir = new T.Vector3();
      let previous = 0;
      for (const [time, id] of [
        [0, 1],
        [0.6, 3],
        [1.2, 2],
        [3, 1],
        [22.6, 2],
        [41, 3],
        [43.9, 3],
        [45, 3],
        [49, 3],
      ] as const) {
        if (time < 43) {
          action.selectView?.(id);
          action.orbit?.(time * 363 - 137, id === 2 ? 2400 : -2400);
          action.zoom?.(id === 2 ? -3400 : 3400);
        }
        frame(time - previous);
        previous = time;
        const pose = camera.matrixWorld.clone();
        expect(frame(0)).toBe(false);
        expect(camera.matrixWorld.equals(pose)).toBe(true);
        expect(action.status().activeView).toBe(id);
        for (let ring = 0; ring <= 12; ring++)
          for (let i = 0; i < 24; i++) {
            dir
              .setFromSphericalCoords(1, (Math.PI * ring) / 12, (Math.PI * i) / 12)
              .applyQuaternion(camera.quaternion);
            ray.set(camera.position, dir);
            const hit = ray.intersectObject(hull, true)[0];
            expect(hit?.distance ?? 0).toBeGreaterThan(0.24);
            expect(hit?.distance ?? Infinity).toBeLessThan(6.6);
          }
        ray.set(camera.position, camera.getWorldDirection(dir));
        const contact = ray.intersectObject(action.world, true)[0]!;
        expect(contact.distance).toBeGreaterThan(camera.near);
        expect(contact.distance).toBeLessThan(6.6);
      }
      expect(action.holdCarrier).toBe(true);
      expect(action.status().transferReady).toBe(true);
      expect(action.world.getObjectByName('Selene · laminated induction track')).toBeUndefined();
      const transparent: string[] = [];
      action.world.traverseVisible((o) => {
        if (o instanceof T.Mesh && o.material instanceof T.Material && o.material.transparent)
          transparent.push(o.name);
      });
      expect(transparent).toEqual([]);
    } finally {
      ship.rotation.y = 0;
    }
  });

  it('keeps the eye clear of fittings when sprinting diagonally into the four corners', () => {
    start();
    action.selectView?.(2);
    const ray = new T.Raycaster();
    const direction = new T.Vector3();
    for (const [right, forward] of [
      [1, -1],
      [-1, -1],
      [-1, 1],
      [1, 1],
    ] as const) {
      action.pilot?.control({ ...controls(right, forward), sprint: true });
      for (let i = 0; i < 25; i++) frame(0.1);
      expect(camera.position.x * right).toBeGreaterThan(1.4);
      expect(-camera.position.z * forward).toBeGreaterThan(1.02);
      for (let i = 0; i < 8; i++) {
        direction.setFromSphericalCoords(1, Math.PI / 2, (Math.PI * i) / 4);
        ray.set(camera.position, direction);
        const hit = ray.intersectObject(action.world, true)[0];
        expect(hit?.distance ?? 0).toBeGreaterThan(0.24);
        expect(hit?.distance ?? Infinity).toBeLessThan(6.6);
      }
    }
  });

  it('recesses each grip and crosses the grain on the replaceable scuff plates', () => {
    start();
    frame(2);
    const ray = new T.Raycaster();
    for (const side of [-1, 1]) {
      const at = (x: number, y: number) => {
        ray.set(new T.Vector3(side * x, y, 1.7), new T.Vector3(0, 0, 1));
        return ray.intersectObject(action.world, true)[0]!;
      };
      const grip = at(0.224, 1.128).point.z;
      const sheet = at(0.38, 1.45);
      expect(at(0.253, 1.128).point.z - grip - 0.026).toBeGreaterThan(0.035);
      expect(at(0.282, 1.128).point.z).toBeLessThan(sheet.point.z);
      const grain = at(0.48, 1.45).uv!.sub(sheet.uv!);
      const scuff = at(0.48, 0.158).uv!.sub(at(0.38, 0.158).uv!);
      expect(grain.length()).toBeCloseTo(0.13, 5);
      expect(scuff.length()).toBeCloseTo(0.13, 5);
      expect(grain.dot(scuff)).toBeCloseTo(0, 6);
    }
  });

  it('retracts both pulls inside the pockets while an opaque second gate covers the doorway', () => {
    start();
    const cabin = locate(action.world, 'passenger car');
    const wall = locate(cabin, 'cabin structure');
    const ray = new T.Raycaster();
    for (const z of [-1.76, -0.082, 0.02, 0.084, 1.58, 1.764, 1.91, 2.067]) {
      ray.set(new T.Vector3(0, 0.31, z), new T.Vector3(0, -1, 0));
      expect(Math.abs(ray.intersectObject(cabin, true)[0]!.point.y)).toBeLessThan(0.0045);
    }
    const doors = cabin.getObjectsByProperty('name', 'Selene · sliding door');
    expect(doors).toHaveLength(2);
    for (const door of doors) {
      const bounds = new T.Box3().setFromObject(door);
      const x = Math.sign(door.position.x) * 1.021;
      const face = (sign: number) => {
        ray.set(new T.Vector3(x, 1.128, 1.92), new T.Vector3(0, 0, sign));
        return ray.intersectObject(wall, true)[0]!.point.z;
      };
      expect(Math.min(Math.abs(bounds.min.x), Math.abs(bounds.max.x))).toBeGreaterThan(0.75);
      expect(bounds.min.z - face(-1)).toBeGreaterThan(0.004);
      expect(face(1) - bounds.max.z).toBeGreaterThan(0.004);
      ray.set(new T.Vector3(x, 1.128, 1.862), new T.Vector3(0, 0, 1));
      expect(ray.intersectObject(door, true)[0]!.distance).toBeGreaterThan(0.027);
    }
    for (const dt of [0, 0.63, 0.55, 20, 22.6, 1.22, 4]) {
      frame(dt);
      for (const x of [-0.727, -0.42, 0.034, 0.42, 0.727]) {
        ray.set(new T.Vector3(x, 1.56, 1.1), new T.Vector3(0, 0, 1));
        const hit = ray.intersectObject(cabin, true)[0]!;
        expect(hit.point.z).toBeLessThan(2.26);
        const behindGate = Math.abs(x) < Math.abs(doors[0]!.position.x);
        expect(hit.object.parent?.name).toBe(behindGate ? wall.name : doors[0]!.name);
      }
    }
  });

  it('updates route, speed, countdown and directional light columns before the dock chime', () => {
    start();
    const lights = locate(action.world, 'altitude telltales');
    if (!(lights instanceof T.InstancedMesh)) throw new Error('Missing indicators');
    const first = new T.Color(),
      last = new T.Color();
    const read = () => {
      lights.getColorAt(origin ? 0 : lights.count - 1, first);
      lights.getColorAt(origin ? lights.count - 1 : 0, last);
    };
    read();
    expect(first.r).toBeGreaterThan(last.r);
    expect(ink).toContain(origin ? 'MOONWAKE' : 'DEEPNEEDLE');
    ink.length = 0;
    frame(0);
    expect(ink).toHaveLength(0);
    frame(22.6);
    expect(ink).toContain('50%');
    expect(ink).toContain('23 s');
    expect(ink).toContain(origin ? 'ASCENDING' : 'DESCENDING');
    expect(ink).toContain(origin ? '195.3' : '195.8');
    ink.length = 0;
    frame(21.03);
    expect(ink).toContain('DOCKING');
    expect(action.status().prompt?.label.en).toBe('Docking');
    frame(0.45);
    read();
    expect(first).toEqual(last);
    expect(first.g).toBeGreaterThan(first.r);
    expect(ink).toContain('DOCKED');
    expect(action.status().prompt?.label.en).toBe('Docked');
    expect(ink).toContain('0.0 km to go');
  });

  it('matches the room-side double doors at rest, then clears the walkway only in the room', () => {
    start();
    frame(45);
    const room = arrivalCar();
    const ray = new T.Raycaster();
    for (const x of [-0.713, -0.223, 0.145, 0.64])
      for (const y of [0.145, 1.128, 1.56, 2.29]) {
        ray.set(new T.Vector3(x, y, 0), new T.Vector3(0, 0, 1));
        const end = ray.intersectObject(action.world, true)[0]!;
        expect(end.object.parent?.name).toContain('sliding door');
        expect(ray.intersectObject(room.cabin, true)[0]!.distance).toBeCloseTo(end.distance, 5);
      }
    room.open(1);
    room.cabin.updateMatrixWorld(true);
    for (const x of [-0.73, 0, 0.73])
      for (const y of [0.085, 1.56, 2.31]) {
        ray.set(new T.Vector3(x, y, 0), new T.Vector3(0, 0, 1));
        expect(ray.intersectObject(room.cabin, true)).toHaveLength(0);
        expect(ray.intersectObject(action.world, true)[0]?.object.parent?.name).toContain(
          'sliding door',
        );
      }
  });
});

describe('Selene cabin controls', () => {
  function trip() {
    const ride = new ElevatorRide(),
      footfalls = new Footfalls(),
      view = elevatorView(footfalls);
    const world = new T.Group(),
      camera = new T.PerspectiveCamera(55, 16 / 9);
    const eye = new T.Vector3(0, 1.56, 0.02);
    ride.board(port);
    ride.choose('sky-gate');
    view.board();
    const frame = (dt = 1 / 60) => {
      ride.advance(dt, port);
      return view.frame(camera, world, eye, ride, dt);
    };
    frame(0);
    return { ride, view, camera, frame, footfalls };
  }

  it('keeps a held selection key out of walking and leaves a manual camera in place through transit', () => {
    const { ride, view, frame, camera } = trip();
    ride.control(controls(1));
    ride.depart();
    ride.control(controls(1));
    frame(1.81);
    expect(ride.stop.id).toBe('corona');
    expect(view.id).toBe(1);
    ride.control(controls());
    view.select(3);
    frame(0);
    const side = camera.matrixWorld.clone();
    for (const delta of [1, 7, 30, 3]) {
      expect(frame(delta)).toBe(false);
      expect(camera.matrixWorld.equals(side)).toBe(true);
      expect(view.id).toBe(3);
    }
    frame(2.19);
    expect(ride.transferReady).toBe(true);
    expect(view.id).toBe(3);
    expect(camera.matrixWorld.equals(side)).toBe(true);
  });

  it.each([undefined, 'corona'] as const)(
    'can walk before departure from %s without selecting another aircraft',
    (origin) => {
      const ride = new ElevatorRide(origin);
      const view = elevatorView(new Footfalls());
      const world = new T.Group(),
        camera = new T.PerspectiveCamera();
      const eye = new T.Vector3(0, 1.56, 0.02);
      ride.board(port);
      view.board();
      view.frame(camera, world, eye, ride, 0);
      const start = camera.position.clone();
      ride.control(controls(-1, 0));
      for (let i = 0; i < 25; i++) view.frame(camera, world, eye, ride, 1 / 60);
      expect(camera.position.distanceTo(start)).toBeGreaterThan(0.3);
      expect(ride.selected).toBe(!!origin);
      expect(ride.locomotion).toBe('walk');
      expect(ride.openStops()).toBe(!origin);
      if (origin) return;
      expect(ride.strafe).toBe(0);
      expect(ride.locomotion).toBeUndefined();
      ride.control(controls(1, 0));
      expect(ride.selected).toBe(true);
      expect(ride.button('back', true)).toBe(true);
      expect(ride.locomotion).toBe('walk');
      expect(ride.departed).toBe(false);
      ride.control(controls(1, 0));
      expect(ride.strafe).toBe(0);
      ride.control(controls());
      ride.control(controls(1, 0));
      expect(ride.strafe).toBe(1);
    },
  );
  it('reserves steering for a visible picker and resumes walking on reboarding', () => {
    const { ride, frame, view, camera } = trip();
    expect(ride.locomotion).toBeUndefined();
    ride.control({ ...controls(1), sprint: true });
    expect(ride.stop.id).toBe('corona');
    ride.depart();
    expect(ride.locomotion).toBe('walk');
    ride.control(controls());
    frame(7);
    const travel = (id: number, sprint: boolean) => {
      view.select(id);
      frame(0);
      const start = camera.position.clone();
      ride.control({ ...controls(-1), sprint });
      for (let i = 0; i < 21; i++) frame();
      const released = camera.position.clone();
      ride.control(controls());
      for (let i = 0; i < 30; i++) frame();
      expect(camera.position.distanceTo(released)).toBeLessThan(0.08);
      expect(view.id).toBe(id);
      return released.distanceTo(start);
    };
    expect(travel(2, true)).toBeGreaterThan(1.7 * travel(1, false));
    ride.board(port);
    expect(ride.locomotion).toBe('walk');
    expect(ride.sprint).toBe(false);
  });

  it.each([1, 2, 3, 4])(
    'walks from the present eye in view %i without a jump or unwanted pan',
    (id) => {
      const { ride, frame, view, camera } = trip();
      ride.depart();
      frame(8);
      view.select(id);
      view.orbit(31, -42);
      view.zoom(-90);
      frame(0);
      const position = camera.position.clone();
      const facing = camera.quaternion.clone();
      const fov = camera.fov;
      const direction = camera.getWorldDirection(new T.Vector3()).setY(0).normalize();
      ride.control(controls(0, 1));
      expect(frame(0)).toBe(false);
      expect(camera.position).toEqual(position);
      expect(frame()).toBe(false);
      expect(camera.position.distanceTo(position)).toBeLessThan(0.01);
      for (let i = 0; i < 19; i++) frame();
      expect(view.id).toBe(id);
      expect(camera.position.clone().sub(position).dot(direction)).toBeGreaterThan(0.34);
      expect(camera.quaternion.angleTo(facing)).toBeLessThan(1e-6);
      expect(camera.fov).toBeCloseTo(fov);
    },
  );

  it('counts only foot travel across the nonslip mat and metal tread, excluding tracking, wall contact and pauses', () => {
    const { ride, view, frame, camera, footfalls } = trip();
    const steps = vi.spyOn(footfalls, 'advance');
    ride.depart();
    frame(3);
    frame(5);
    expect(steps).not.toHaveBeenCalled();
    view.select(4);
    frame(0);
    const start = camera.position.z;
    ride.control(controls(0, 1));
    for (let i = 0; i < 34; i++) frame();
    expect(steps.mock.calls.at(-1)?.[2]).toBe('rubber');
    expect(steps.mock.calls.reduce((d, [n]) => d + n, 0)).toBeCloseTo(camera.position.z - start, 6);
    const pose = camera.position.clone();
    expect(Math.abs(footfalls.lift) + Math.abs(footfalls.sway)).toBeGreaterThan(0.001);
    frame(0);
    expect(camera.position).toEqual(pose);
    for (let i = 0; i < 180; i++) frame();
    expect(steps.mock.calls.at(-1)?.[2]).toBe('metal');
    expect(steps.mock.calls.at(-1)?.[0]).toBeCloseTo(0, 7);
    expect(camera.position.z).toBeCloseTo(1.21, 5);
    view.select(2);
    expect(footfalls.lift).toBeCloseTo(0, 10);
    expect(footfalls.sway).toBe(0);
  });

  it('slides along both side rails and releases immediately when turning away', () => {
    const { ride, view, frame, camera } = trip();
    ride.depart();
    frame(8);
    for (const side of [-1, 1]) {
      view.select(2);
      ride.control({ ...controls(side, 0), sprint: true });
      for (let i = 0; i < 90; i++) frame();
      expect(camera.position.x).toBeCloseTo(side * 1.66, 4);
      ride.control(controls(side, 1));
      for (let i = 0; i < 47; i++) frame();
      expect(camera.position.z).toBeLessThan(-0.86);
      expect(Math.abs(camera.position.x)).toBeLessThan(1.67);
      ride.control(controls(-side, 1));
      for (let i = 0; i < 90; i++) frame();
      expect(camera.position.z).toBeCloseTo(-1.64, 4);
      expect(Math.abs(camera.position.x)).toBeLessThan(0.5);
    }
  });

  it('keeps the passenger looking in their chosen direction as the shutters close and the picture fades', () => {
    const { ride, view, frame, camera } = trip();
    ride.depart();
    frame(0.22);
    const facing = camera.getWorldDirection(new T.Vector3());
    view.orbit(15, 1);
    const entry = camera.position.clone();
    frame(1.42);
    expect(view.id).toBe(1);
    expect(camera.position).toEqual(entry);
    expect(camera.getWorldDirection(new T.Vector3()).dot(facing)).toBeGreaterThan(0.98);
    view.select(3);
    view.orbit(207, 83);
    view.zoom(867);
    frame(43.35 - ride.tripTime);
    const pose = camera.matrixWorld.clone();
    expect(frame(0)).toBe(false);
    expect(camera.matrixWorld.equals(pose)).toBe(true);
    const previous = camera.position.clone();
    const direction = camera.quaternion.clone();
    for (let i = 0; i < 89; i++) {
      expect(frame()).toBe(false);
      expect(camera.position.distanceTo(previous)).toBeLessThan(0.044);
      expect(camera.quaternion.angleTo(direction)).toBeLessThan(0.09);
      previous.copy(camera.position);
      direction.copy(camera.quaternion);
    }
    expect(camera.matrixWorld.equals(pose)).toBe(true);
    expect(ride.blackout).toBe(1);
    const held = camera.matrixWorld.clone();
    expect(view.select(2)).toBe(false);
    view.orbit(-7699, -7699);
    view.zoom(4000);
    ride.control(controls(-1, 1, 1));
    for (const dt of [0.1, 0.2, 22]) {
      expect(frame(dt)).toBe(false);
      expect(camera.matrixWorld.equals(held)).toBe(true);
    }
    expect(ride.transferReady).toBe(true);
    expect(view.id).toBe(3);
    expect(ride.blackout).toBe(0);
  });
});
