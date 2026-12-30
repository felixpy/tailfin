import { Euler, Group, MathUtils, Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import {
  DisposableBag,
  type ActionPilot,
  type VehicleAction,
  type VehicleContext,
  type VehicleSound,
  type LocalizedText,
} from '../index';
import { Footfalls } from '../footfalls';
import { CrewSteps } from './locomotion';
import { CabinHull } from './cabin-hull';
import { station } from './plan';
import { Navigation } from './navigation';
import { gallery } from './gallery';
import { arriveByLift } from './arrival';
import { operator } from './operator';
import { followShoulder } from './shoulder';
import type { Board } from './floor';
import { resonance } from './resonance';
import { portDepression } from '../orbital/room-light';

export interface ResidenceView {
  id: number;
  label: LocalizedText;
  x: number;
  z: number;
  bearing: number;
  pitch: number;
  fov: number;
}
export interface Cabin {
  enter: LocalizedText;
  leave?: LocalizedText;
  views: readonly ResidenceView[];
  board: Board;
  floors: readonly string[];
  rest?: Matrix4;
  floor?: (x: number, z: number) => Parameters<Footfalls['advance']>[2];
  build: (bag: DisposableBag) => { room: Group; animate?: (dt: number) => void };
  audio?: (listener: {
    readonly inside: boolean;
    readonly x: number;
    readonly z: number;
    readonly yaw: number;
  }) => VehicleSound;
}
export interface Residence extends VehicleAction {
  sound: VehicleSound;
}
export function residence(ctx: VehicleContext, ship: Group, cabin: Cabin): Residence {
  const orbital = !cabin.rest;
  let exteriorVisible = ship.visible;
  const eye = orbital ? 1.56 : 1.572;
  const world = new Group();
  world.name = orbital ? 'Selene_Quarters' : 'Private quarters · ' + ctx.id;
  world.visible = false;
  const rest = cabin.rest ?? new Matrix4();
  const transform = new Matrix4(),
    inverse = new Matrix4();
  const bearing = new Quaternion(),
    base = new Euler(0, 0, 0, 'YXZ'),
    look = new Euler(0, 0, 0, 'YXZ');
  const steps = new Footfalls();
  const gait = new CrewSteps();
  function resetSteps() {
    gait.reset();
    steps.reset();
  }
  const sound = resonance(
    cabin.audio?.({
      get inside() {
        return world.visible;
      },
      get x() {
        return nav.x;
      },
      get z() {
        return nav.z;
      },
      get yaw() {
        return nav.yaw;
      },
    }),
  );
  const nav: Navigation = new Navigation(
    orbital,
    cabin.board,
    cabin.floors,
    sound.cue,
    cabin.leave,
  );
  const stations = cabin.views.map(({ id, label }) => ({ id, label }));
  let active = cabin.views[0]!.id,
    elapsed = 0,
    travelM = 0,
    bag: DisposableBag | undefined;
  let room: ReturnType<Cabin['build']> | undefined;
  let hall: ReturnType<typeof gallery> | undefined;
  let arrival: ReturnType<typeof arriveByLift>;
  let cut = false;
  let body: ReturnType<typeof operator> | undefined;
  const chase = followShoulder();
  let inFrame = false;
  const pilot: ActionPilot = {
    locomotion: 'walk' as const,
    get blackout() {
      return arrival?.blackout ?? MathUtils.smoothstep(nav.moving, 1.45, 1.78);
    },
    photoSubject: () =>
      inFrame ? new Vector3(nav.x, eye - 0.57, nav.z).applyMatrix4(transform) : undefined,
    position: new Vector3(),
    velocity: new Vector3(),
    control(input) {
      if (arrival) return;
      nav.input.set(input.rollAxis, input.pitchAxis);
      nav.sprint = !!input.sprint;
      nav.turn = input.rudderAxis;
    },
    button: (key, down) => !!arrival || nav.button(key, down),
  };
  function attach() {
    if (orbital) {
      pilot.position.copy(ship.position);
      base.setFromQuaternion(ship.quaternion, 'YXZ');
      world.rotation.set(
        -Math.acos(6371000 / (6371000 + Math.max(0, ship.position.y))) - portDepression,
        base.y,
        0,
        'YXZ',
      );
      bearing.copy(world.quaternion);
      transform.makeRotationFromQuaternion(bearing);
    } else {
      ship.visible = exteriorVisible && (nav.z <= 6.62 || nav.doors.card > 0);
      ship.updateWorldMatrix(true, false);
      transform.multiplyMatrices(ship.matrixWorld, rest);
      if (ship instanceof CabinHull) ship.openPassage(transform);
      bearing.setFromRotationMatrix(transform);
      world.matrix.copy(transform);
      if (world.parent) {
        world.parent.updateWorldMatrix(true, false);
        world.matrix.premultiply(inverse.copy(world.parent.matrixWorld).invert());
      }
      world.matrix.decompose(world.position, world.quaternion, world.scale);
      world.matrixWorldNeedsUpdate = true;
      pilot.position.set(nav.x, arrival?.eye ?? eye, nav.z).applyMatrix4(transform);
    }
  }
  function selectView(id: number) {
    const view = cabin.views.find((v) => v.id === id);
    if (!view || !world.visible || arrival || nav.halted) return false;
    active = id;
    nav.placeAt(view.x, view.z, view.bearing, view.pitch, view.fov);
    resetSteps();
    attach();
    return true;
  }
  function releaseView() {
    if (!world.visible) return;
    ship.visible = exteriorVisible;
    if (ship instanceof CabinHull) ship.enabled = false;
    world.visible = false;
    inFrame = false;
    world.clear();
    room = undefined;
    hall = undefined;
    arrival = undefined;
    body = undefined;
    bag?.dispose();
    bag = undefined;
    nav.reset();
    elapsed = travelM = 0;
    pilot.velocity.setScalar(0);
    resetSteps();
    cut = true;
  }
  ctx.bag.add(releaseView);
  return {
    id: 'primary',
    sound: steps.wrap(sound.sound),
    world,
    get following() {
      return world.visible;
    },
    get pilot() {
      return world.visible ? pilot : undefined;
    },
    get shadowFocus() {
      return world.visible && !orbital ? pilot.position : undefined;
    },
    shadowHalfExtentM: 9,
    get connection() {
      return nav.connection;
    },
    trigger(_follow, source) {
      if (world.visible) {
        if (arrival) return true;
        if (nav.halted || nav.atWindow || nav.place === 'lift') nav.use();
        else if (nav.place === 'gallery') selectView(1);
        else return false;
        return true;
      }
      if (ctx.bag.isDisposed) return false;
      exteriorVisible = ship.visible;
      bag = new DisposableBag();
      try {
        room = cabin.build(bag);
        world.add(room.room);
        hall = gallery({ ...ctx, bag }, room.room);
        body = operator({ ...ctx, bag }, room.room);
        nav.reset();
        if (source === 'lift') nav.placeAt(station.liftX, 15.08, 0.18, -0.04, 66);
        if (source === 'elevator') {
          arrival = arriveByLift({ ...ctx, bag }, room.room, nav, cabin.views[0]!, eye);
        }
        if (orbital) ship.visible = false;
        world.visible = true;
        if (arrival || source === 'lift') {
          active = cabin.views[0]!.id;
          hall(nav.doors);
          attach();
          return true;
        }
        return selectView(cabin.views[0]!.id);
      } catch (e) {
        bag.dispose();
        bag = undefined;
        world.clear();
        throw e;
      }
    },
    selectView,
    chooseDestination: (id) => nav.choose(id),
    step(dt, carrier, _wind, camera) {
      if (world.visible) {
        elapsed += dt;
        const stride = arrival ? arrival.advance(dt) : nav.advance(dt);
        if (!arrival && dt > 0) travelM += stride;
        gait.update(dt, stride, nav);
        hall?.(nav.doors);
        if (arrival?.done) {
          arrival = undefined;
          nav.third = nav.cut = true;
          resetSteps();
        } else if (dt > 0)
          steps.advance(
            stride,
            dt,
            nav.z > 3.38 ? 'metal' : (cabin.floor?.(nav.x, nav.z) ?? 'metal'),
            gait,
          );
        attach();
        if (!orbital)
          pilot.velocity
            .set(nav.board.velocity.x, 0, nav.board.velocity.y)
            .applyQuaternion(bearing)
            .add(carrier);
        else pilot.velocity.copy(carrier);
        look.set(nav.pitch, nav.yaw, 0);
        const damp = arrival || nav.scope ? 0 : 1;
        camera.position.set(
          nav.x + damp * steps.sway * Math.cos(nav.yaw),
          (arrival?.eye ?? eye) + steps.lift * damp,
          nav.z - damp * steps.sway * Math.sin(nav.yaw),
        );
        camera.quaternion.setFromEuler(look);
        inFrame = chase(nav, dt, camera.position, camera.quaternion);
        body?.(dt, gait, nav, inFrame);
        camera.position.applyMatrix4(transform);
        camera.quaternion.premultiply(bearing);
        const roomFov = MathUtils.radToDeg(
          2 *
            Math.atan(
              Math.tan(MathUtils.degToRad(nav.fov) / 2) *
                Math.max(1, (orbital ? 1.43 : 1.24) / Math.max(0.64, camera.aspect)),
            ),
        );
        const roomNear = orbital ? 0.035 : 0.027;
        const roomFar = 360000;
        const focus = nav.scope ? 5000 : 3.7;
        const lens = arrival?.lens(camera.aspect, roomFov, roomNear, roomFar, focus);
        const fov = lens?.fov ?? roomFov;
        const near = lens?.near ?? roomNear;
        const far = lens?.far ?? roomFar;
        if (camera.fov !== fov || camera.near !== near || camera.far !== far) {
          camera.fov = fov;
          camera.near = near;
          camera.far = far;
          camera.updateProjectionMatrix();
        }
        camera.focus = lens?.focus ?? focus;
        camera.updateMatrixWorld();
        room?.animate?.(dt);
      }
      const result = cut || nav.cut;
      cut = nav.cut = false;
      return result;
    },
    status() {
      if (!world.visible)
        return {
          following: false,
          busy: false,
          elapsedSeconds: 0,
          phase: 'cruise',
          prompt: { label: cabin.enter },
        };
      return {
        busy: !!arrival || !!nav.moving,
        ...(arrival && { transitioning: true }),
        following: true,
        elapsedSeconds: elapsed,
        travelM,
        phase: nav.place === 'room' ? 'quarters' : nav.place,
        ...(!arrival &&
          !nav.halted &&
          nav.place === 'room' && { views: stations, activeView: active }),
        atWindow: nav.atWindow,
        x: nav.x,
        z: nav.z,
        y: arrival?.eye ?? eye + steps.lift,
        headingRad: nav.yaw,
        pitchRad: nav.pitch,
        habitat: nav.status,
        perspective: nav.third && !nav.scope ? 'third' : 'first',
        ...(!arrival && { prompt: nav.prompt }),
      };
    },
    orbit(dx, dy) {
      if (!arrival) nav.orbit(dx, dy);
    },
    zoom(delta) {
      if (!arrival) nav.zoom(delta);
    },
    rebase() {
      if (world.visible) attach();
    },
    releaseView,
    reset: releaseView,
  };
}
