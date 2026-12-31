import {
  Group,
  MathUtils,
  Mesh,
  PerspectiveCamera,
  Quaternion,
  Raycaster,
  Vector2,
  Vector3,
} from 'three/webgpu';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { suspension } from '@/plugins/builtin/skypark/nadir-suspension';
import { Frame } from '@/plugins/builtin/skypark/nadir-frame';
import { layout } from '@/plugins/builtin/skypark/nadir-layout';
import { createPromenade } from '@/plugins/builtin/skypark/promenade';
import { pilasters } from '@/plugins/builtin/skypark/promenade-fixtures';
import {
  galleryArc,
  liftBank,
  promenade,
  promenadePoint,
} from '@/plugins/builtin/skypark/promenade-layout';
import { guide } from '@/plugins/builtin/skypark/promenade-field-guide';
import { coffeeCup, ledge, teaspoon } from '@/plugins/builtin/skypark/promenade-tea';
import type { ShipContext } from '@/plugins/builtin/skypark/spec';
import { DisposableBag, type Model } from '@/plugins/sdk';
import { loadTestModel } from './glb';
import { Footfalls } from '@/plugins/sdk/footfalls';

const { degToRad } = MathUtils;
const start = degToRad(62.66);
const radiusAtEntry = 89.45;
const entrance = promenadePoint(radiusAtEntry, 361.61, start);

function gallery(scene = new Group()) {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  const ship = new Group();
  const ctx: ShipContext = {
    id: 'nadir',
    layout,
    bag,
    lighting: { sunElevation: 27, sunAzimuth: 145 },
    model: {
      scene,
      animations: [],
      gltf: {} as Model['gltf'],
      getNode: (name) => scene.getObjectByName(name),
      byName: new Map(),
    },
    sampleElevation: () => 0,
    reduceFlashes: () => false,
  };
  const action = createPromenade(ctx, ship);
  const camera = new PerspectiveCamera(50, 1440 / 700);
  const carrier = new Vector3(38, 0.5, -41);
  const step = (dt = 0) => action.step(dt, carrier, { x: 4, z: -2 }, camera);
  const walk = (pitchAxis: number, rollAxis = 0, rudderAxis = 0, sprint = false) =>
    action.pilot!.control({
      pitchAxis,
      rollAxis,
      rudderAxis,
      sprint,
      throttleAxis: 0,
      level: false,
    });
  const point = () => ship.worldToLocal(camera.position.clone());
  const direction = () =>
    camera
      .getWorldDirection(new Vector3())
      .applyQuaternion(ship.getWorldQuaternion(new Quaternion()).invert());
  return { ctx, ship, bag, action, camera, carrier, step, walk, point, direction };
}

describe('Nadir promenade', () => {
  it('keeps the cabin direction sign in sight on entry in both perspectives', async () => {
    const { action, camera, step } = gallery(await loadTestModel('sky-gate'));
    action.trigger(true);
    const blade = degToRad(pilasters.start);
    const room = action.world.getObjectByName('Nadir · passenger promenade')!;
    for (const third of [true, false]) {
      if (!third) action.pilot!.button?.('perspective', true);
      for (const aspect of [1440 / 700, 16 / 9]) {
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
        step();
        action.world.updateMatrixWorld(true);
        for (const z of [0.24, 1.17]) {
          const point = promenadePoint(promenade.inside + z, promenade.floor + 2.831, blade);
          const ray = new Raycaster(
            camera.position,
            point.clone().sub(camera.position).normalize(),
          );
          const hit = ray.intersectObject(room, true)[0];
          expect(hit?.object.name).toBe('Nadir · wayfinding and art');
          const screen = point.project(camera);
          expect(Math.abs(screen.x)).toBeLessThan(0.94);
          expect(Math.abs(screen.y)).toBeLessThan(0.88);
        }
      }
    }
  });

  it('allows a return only on the floor in front of the two lifts, never from the carpet', () => {
    const { action, walk, step } = gallery();
    const gait = vi.spyOn(Footfalls.prototype, 'advance');
    onTestFinished(() => gait.mockRestore());
    expect(action.atReturnDoor).toBe(false);
    action.trigger(true);
    const advance = (forward: number, right: number, time: number) => {
      walk(forward, right);
      for (let i = 0; i < 50; i++) step(time / 50);
      walk(0);
      step(0.31);
    };
    for (const side of [-1, 1]) {
      action.selectView!(1);
      advance(-1, 0, 5.278);
      const point = action.pilot!.position;
      expect(Math.atan2(point.x, -point.z)).toBeCloseTo(liftBank.center, 3);
      expect(action.atReturnDoor).toBe(false);
      advance(0, 1, 0.886);
      expect(gait.mock.lastCall?.[2]).toBe('carpet');
      expect(action.atReturnDoor).toBe(false);
      advance(0, 1, 0.714);
      expect(gait.mock.lastCall?.[2]).toBe('tile');
      expect(action.atReturnDoor).toBe(true);
      action.world.updateMatrixWorld(true);
      const aim = point.clone().setY(0).normalize().negate();
      const ray = new Raycaster(point.clone().setY(promenade.floor + liftBank.callHeight), aim);
      const lift = action.world.getObjectByName('Nadir · lift hall')!;
      const reach = ray.intersectObject(lift)[0]!.distance;
      expect(reach).toBeGreaterThan(0.63);
      expect(reach).toBeLessThan(0.71);
      advance(side, 0, 0.811);
      expect(action.atReturnDoor).toBe(true);
      advance(side, 0, 0.795);
      expect(action.atReturnDoor).toBe(false);
      advance(-side, 0, 1.58);
      expect(action.atReturnDoor).toBe(true);
      advance(0, -1, 1.92);
      expect(action.atReturnDoor).toBe(false);
    }
    for (const view of action.status().views!) {
      action.selectView!(view.id);
      expect(action.atReturnDoor).toBe(false);
    }
  });

  it('arrives from the lift looking out on the gallery and restores the ordinary entrance on replay', async () => {
    const {
      action,
      step,
      walk,
      point,
      direction,
      camera: lens,
    } = gallery(await loadTestModel('sky-gate'));
    expect(action.trigger(true, 'lift')).toBe(true);
    expect(step()).toBe(true);
    const p = action.pilot!.position;
    const radial = p.clone().setY(0).normalize();
    expect((liftBank.center - Math.atan2(p.x, -p.z)) * promenade.inside).toBeCloseTo(
      liftBank.doorOffset,
      4,
    );
    expect(action.atReturnDoor).toBe(false);
    expect(action.status()).toMatchObject({ travelM: 0, perspective: 'third' });
    const camera = point();
    expect(Math.hypot(camera.x, camera.z)).toBeGreaterThan(promenade.inside + 0.5);
    expect(p.distanceTo(camera)).toBeGreaterThan(1.1);
    expect(direction().dot(radial)).toBeGreaterThan(0.58);
    for (const mullion of [57, 60]) {
      const post = promenadePoint(promenade.outside, p.y, degToRad(mullion)).project(lens);
      expect(Math.abs(post.x)).toBeGreaterThan(0.125);
    }
    action.pilot!.button?.('perspective', true);
    walk(-1);
    step(0.47);
    expect(action.atReturnDoor).toBe(true);
    action.releaseView();
    expect(action.atReturnDoor).toBe(false);
    expect(action.trigger(true)).toBe(true);
    step();
    expect(action.pilot!.position.distanceTo(entrance)).toBeLessThan(1e-8);
    expect(action.atReturnDoor).toBe(false);
  });

  it('keeps the tea tables clear of the armrests and seats the service and guide on the inserts', () => {
    const { action } = gallery();
    expect(action.trigger(true)).toBe(true);
    action.world.updateMatrixWorld(true);
    const { inside, floor } = promenade;
    const sample = (x: number, z: number, art = false) => {
      const angle = degToRad(galleryArc.lounge) - x / inside;
      const ray = new Raycaster(
        promenadePoint(inside + z, floor + 0.96, angle),
        new Vector3(0, -1, 0),
      );
      const name = art ? 'wayfinding and art' : 'observation alcove';
      const mesh = action.world.getObjectByName('Nadir · ' + name)!;
      const hit = ray.intersectObject(mesh)[0];
      return hit && hit.point.y - floor;
    };
    for (const side of [-1, 1]) {
      expect(sample(side * 1.817, 1.028)).toBeGreaterThan(0.72);
      expect(sample(side * 1.9, 1.028)).toBeUndefined();
      expect(sample(side * ledge.x, ledge.z - 0.228)).toBeCloseTo(ledge.top, 4);
    }
    expect(sample(coffeeCup.x, coffeeCup.z)).toBeCloseTo(ledge.top + 0.076, 4);
    const bowlX = teaspoon.x - 0.061 * Math.cos(teaspoon.yaw);
    const bowlZ = teaspoon.z + 0.061 * Math.sin(teaspoon.yaw);
    expect(sample(bowlX, bowlZ)).toBeCloseTo(teaspoon.h + 0.0011, 4);
    expect(sample(teaspoon.x, teaspoon.z + 0.024)).toBeCloseTo(teaspoon.h, 4);
    for (const side of [-1, 1]) {
      const x = guide.x + side * 0.101 * Math.cos(guide.yaw);
      const z = guide.z - side * 0.101 * Math.sin(guide.yaw);
      const block = sample(x, z)!;
      const page = sample(x, z, true)!;
      expect(block).toBeGreaterThan(ledge.top + 0.009);
      expect(page - block).toBeGreaterThan(0);
      expect(page - block).toBeLessThan(0.001);
    }
  });

  it('tracks the walking rig, switches to eye height in place and starts fresh on re-entry', async () => {
    const { action, step, camera, walk } = gallery(await loadTestModel('sky-gate'));
    expect(action.trigger(true)).toBe(true);
    step();
    const pilot = action.pilot!;
    const crew = action.world.getObjectByName('Crew')!;
    expect(action.status().perspective).toBe('third');
    expect(camera.position.distanceTo(pilot.position)).toBeGreaterThan(2);
    expect(pilot.photoSubject?.()?.y).toBeCloseTo(361.06);
    walk(0, 1);
    for (let i = 0; i < 28; ++i) step(1 / 60);
    walk(0);
    for (let i = 0; i < 30; ++i) step(1 / 60);
    const stopped = pilot.position.clone();
    expect(pilot.button?.('perspective', true)).toBe(true);
    pilot.button?.('perspective', false);
    expect(step()).toBe(true);
    expect(crew.visible).toBe(false);
    expect(camera.position.distanceTo(stopped)).toBeLessThan(0.001);
    expect(action.status().perspective).toBe('first');
    expect(pilot.photoSubject?.()).toBeUndefined();
    action.trigger(true);
    action.trigger(true);
    step();
    expect(action.status().perspective).toBe('third');
  });

  it('keeps the furnishings, sightline and pilot on the same tilted airframe through a rebase', () => {
    const { ship, action, camera, carrier, point, direction, step } = gallery();
    const mount = new Group(),
      stage = new Group();
    mount.position.set(800, 11000, 1227);
    mount.rotation.set(0.11, -1.17, 0.056, 'YXZ');
    stage.position.set(-72, 170, 441);
    stage.rotation.y = 0.44;
    mount.add(ship);
    stage.add(action.world);
    expect(action.trigger(true)).toBe(true);
    const landmark = promenadePoint(86.6, 361.61, degToRad(67.5));
    for (const offset of [0, 23520]) {
      mount.position.x -= offset;
      mount.rotation.y += 0.6;
      ship.rotation.z -= 0.043;
      action.rebase((x, z) => ({ x: x - offset, z }));
      step();
      const onDeck = action.world.localToWorld(landmark.clone());
      expect(onDeck.distanceTo(ship.localToWorld(landmark.clone()))).toBeLessThan(1e-8);
      expect(point().distanceTo(entrance)).toBeLessThan(1e-8);
      expect(action.pilot!.position.distanceTo(camera.position)).toBeLessThan(1e-8);
      expect(action.pilot!.velocity).toEqual(carrier);
      const gaze = direction();
      expect(Math.atan2(gaze.z, gaze.x)).toBeCloseTo(start - 0.15, 8);
      const lounge = onDeck.project(camera);
      expect(lounge.x).toBeGreaterThan(0);
      expect(lounge.x).toBeLessThan(0.95);
    }
  });

  it('keeps both the panoramic horizon and the downward cloud view clear of the column', () => {
    const { ctx, action, camera, step } = gallery();
    const frame = new Frame(ctx);
    suspension(frame);
    const column = frame.assemble();
    column.updateMatrixWorld(true);
    const ray = new Raycaster();
    ray.far = 160;
    const blocked = (x: number) => {
      ray.setFromCamera(new Vector2(x, 0), camera);
      return ray.intersectObject(column, true).length > 0;
    };
    action.trigger(true, 'lift');
    step();
    expect(blocked(0)).toBe(false);
    for (const aspect of [16 / 9, 1440 / 700]) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      action.selectView!(1);
      step();
      for (const x of [-0.9, -0.65, -0.35]) expect(blocked(x)).toBe(false);
      action.selectView!(2);
      step();
      for (const x of [-0.6, 0, 0.6]) expect(blocked(x)).toBe(false);
      action.selectView!(4);
      step();
      expect(blocked(-0.75)).toBe(false);
      expect(blocked(0)).toBe(false);
      expect(ray.ray.direction.y).toBeLessThan(-0.25);
    }
  });

  it('ends at physical bulkheads without wrapping, resetting or continuing footfalls', () => {
    const { action, carrier, walk, direction, step } = gallery();
    const gait = vi.spyOn(Footfalls.prototype, 'advance');
    onTestFinished(() => gait.mockRestore());
    const point = () => action.pilot!.position.clone();
    action.trigger(true);
    step();
    walk(1);
    let distance = 0,
      previous = point(),
      error = 0;
    action.world.updateMatrixWorld(true);
    const checkEnd = (degrees: number) => {
      const center = promenadePoint(radiusAtEntry, 361.61, degToRad(degrees));
      const stopped = point();
      const ray = new Raycaster(stopped.clone(), center.sub(stopped).normalize());
      const distanceToWall = ray.intersectObject(action.world, true)[0]!.distance;
      expect(distanceToWall).toBeGreaterThan(0.85);
      expect(distanceToWall).toBeLessThan(1.1);
      ray.ray.origin.y = 360.45;
      const distanceToCabinet = ray.intersectObject(action.world, true)[0]!.distance;
      expect(distanceToCabinet).toBeGreaterThan(0.25);
      expect(distanceToCabinet).toBeLessThan(0.45);
      expect(step(30)).toBe(false);
      expect(point()).toEqual(stopped);
      expect(action.pilot!.velocity).toEqual(carrier);
      expect(gait).toHaveBeenLastCalledWith(0, 30, 'carpet', expect.objectContaining({ delta: 0 }));
    };
    for (let i = 0; i < 100; i++) {
      step(0.25);
      const p = point(),
        f = direction().setY(0).normalize();
      distance += p.distanceTo(previous);
      previous = p;
      const tangent = new Vector3(-p.z, 0, p.x).normalize();
      error = Math.max(error, Math.abs(tangent.dot(f) - Math.cos(0.15)));
    }
    expect(distance).toBeGreaterThan(20);
    expect(distance).toBeLessThan(25);
    expect(error).toBeLessThan(1e-7);
    checkEnd(galleryArc.last);
    const farEnd = point();
    walk(-1, 0, 0, true);
    step(12);
    checkEnd(galleryArc.first);
    expect(farEnd.distanceTo(point())).toBeGreaterThan(32);
    expect(farEnd.distanceTo(point())).toBeLessThan(39);
    expect(action.status().elapsedSeconds).toBe(97);
    action.selectView!(1);
    walk(0, -1);
    step(5);
    const radius = () => Math.hypot(point().x, point().z);
    expect(radius()).toBeCloseTo(92.2, 6);
    const window = point();
    walk(1, -1);
    step(2);
    expect(radius()).toBeCloseTo(92.2, 6);
    expect(point().distanceTo(window)).toBeGreaterThan(2);
    walk(0, 1);
    step(5);
    expect(radius()).toBeCloseTo(88.4, 6);
    expect(point().y).toBeCloseTo(361.61);
  });

  it('counts deck travel only, crosses onto dry tile, and rests against the window', () => {
    const { action, ship, walk, step, camera } = gallery();
    const gait = vi.spyOn(Footfalls.prototype, 'advance');
    onTestFinished(() => gait.mockRestore());
    const dt = 1 / 60;
    action.trigger(true);
    action.pilot!.button?.('perspective', true);
    ship.position.set(1_000, 12_000, 200);
    step(dt);
    expect(gait).toHaveBeenLastCalledWith(0, dt, 'carpet', expect.objectContaining({ delta: 0 }));
    walk(0, -1, 0, true);
    for (let i = 0; i < 25; i++) step(dt);
    expect(camera.position.distanceTo(action.pilot!.position)).toBeGreaterThan(0.001);
    const pose = camera.position.clone();
    step(0);
    expect(camera.position).toEqual(pose);
    for (let i = 0; i < 90; i++) step(dt);
    expect(gait).toHaveBeenLastCalledWith(0, dt, 'tile', expect.objectContaining({ delta: 0 }));
    expect(gait.mock.calls.reduce((sum, [distance]) => sum + distance, 0)).toBeCloseTo(
      92.2 - radiusAtEntry,
      6,
    );
    expect(camera.position).toEqual(action.pilot!.position);
    action.selectView!(3);
    step(0);
    expect(camera.position).toEqual(action.pilot!.position);
  });

  it('leaves the carpet on a manual turn, runs along the gaze and stops without recentering', () => {
    const { action, walk, point, direction, step } = gallery();
    action.trigger(true);
    expect(action.pilot?.locomotion).toBe('walk');
    const travel = (sprint: boolean) => {
      action.selectView!(1);
      action.orbit(126, -63);
      step();
      const forward = direction().setY(0).normalize();
      const from = point();
      walk(1, 0, 0, sprint);
      expect(step(0.35)).toBe(false);
      const delta = point().sub(from);
      expect(delta.clone().normalize().dot(forward)).toBeGreaterThan(0.999);
      walk(0);
      const released = point();
      step(0.4);
      expect(point().distanceTo(released)).toBeLessThan(0.13);
      const stopped = point(),
        gaze = direction();
      step(4);
      expect(point().distanceTo(stopped)).toBeLessThan(1e-8);
      expect(direction().distanceTo(gaze)).toBeLessThan(1e-8);
      return delta.length();
    };
    expect(travel(true)).toBeGreaterThan(1.8 * travel(false));
  });

  it('cuts once per station and keeps pause, look, zoom and movement independent', () => {
    const { action, camera, point, direction, step, walk } = gallery();
    expect(action.selectView!(1)).toBe(false);
    action.trigger(true);
    step(1);
    const views = action.status().views!;
    expect(views.map((v) => v.id)).toEqual([1, 2, 3, 4, 5]);
    for (const view of views) {
      expect(action.selectView!(view.id)).toBe(true);
      expect(step()).toBe(true);
      expect(step()).toBe(false);
      expect(action.status()).toMatchObject({
        activeView: view.id,
        phase: 'promenade',
        elapsedSeconds: 1,
      });
      const r = Math.hypot(point().x, point().z);
      expect(r).toBeGreaterThanOrEqual(88.4);
      expect(r).toBeLessThanOrEqual(92.2);
    }
    for (const [id, angle] of [
      [3, galleryArc.lounge],
      [5, galleryArc.pantry],
    ] as const) {
      action.selectView!(id);
      step();
      const target = promenadePoint(86.95, 361.4, degToRad(angle)).project(camera);
      expect(Math.abs(target.x)).toBeLessThan(0.1);
      expect(Math.abs(target.y)).toBeLessThan(0.1);
    }
    expect(action.selectView!(8)).toBe(false);
    expect(action.selectView!(2)).toBe(true);
    step();
    expect(action.status().atWindow).toBe(true);
    const before = point();
    walk(1);
    action.orbit(50, -5000);
    action.zoom(-5000);
    step();
    expect(direction().y).toBeGreaterThan(0.995);
    expect(point()).toEqual(before);
    expect(camera.fov).toBeCloseTo(26);
    action.orbit(0, 5000);
    step(0.25);
    expect(direction().y).toBeLessThan(-0.995);
    expect(point().distanceTo(before)).toBeGreaterThan(0.2);
  });

  it('loads the rooms on demand and releases them on return, reset or vehicle disposal', () => {
    const { action, ship, bag, step } = gallery();
    expect(action.world.children).toHaveLength(0);
    for (const exit of [() => action.trigger(true), action.reset, () => bag.dispose()]) {
      expect(action.trigger(true)).toBe(true);
      step();
      const [room] = action.world.children;
      const mesh = room!.children.find((child): child is Mesh => child instanceof Mesh)!;
      const disposed = vi.fn<() => void>();
      mesh.geometry.addEventListener('dispose', disposed);
      exit();
      action.releaseView();
      expect(disposed).toHaveBeenCalledOnce();
      expect(action.world.children).toHaveLength(0);
      expect(action.pilot).toBeUndefined();
      expect(action.status()).toMatchObject({
        following: false,
        phase: 'cruise',
        elapsedSeconds: 0,
      });
      expect(ship.visible).toBe(true);
    }
    expect(action.trigger(true)).toBe(false);
  });
});
