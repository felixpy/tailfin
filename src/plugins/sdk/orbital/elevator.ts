import { Euler, Group } from 'three/webgpu';
import type { VehicleAction, VehicleContext, VehicleSound } from '@/plugins/sdk';
import { rendezvous } from './rendezvous';
import { parkStops } from './park-stops';
import { visitor } from '../deck/visitor';
import { Footfalls } from '@/plugins/sdk/footfalls';
import { createElevatorModel } from './elevator-model';
import { ElevatorRide, duration, type Park } from './elevator-ride';
import { elevatorPrompt, elevatorView } from './elevator-view';
import { elevatorAudio } from './elevator-audio';

const destinations = parkStops(duration);

export function createElevator(
  ctx: VehicleContext,
  ship: Group,
  origin?: Park,
  exterior?: Group,
): VehicleAction & { sound: VehicleSound } {
  const footfalls = new Footfalls();
  const model = createElevatorModel(ctx);
  const world = new Group();
  const walker = visitor(ctx, world, {
    floor: 0,
    shoulder: [1.11, 0.15, 2.11],
    ceiling: 2.34,
    clear: (x, z) => Math.abs(x) < 1.91 && z > -1.91 && z < 1.55,
  });
  const view = elevatorView(footfalls, walker, model.track);
  const ride = new ElevatorRide(origin, view.toggle, walker.subject);
  world.name = 'Selene · orbital elevator';
  world.visible = false;
  const berths = rendezvous(ride, origin, exterior);
  world.add(model.root, berths.start, berths.finish);
  const yaw = new Euler(0, 0, 0, 'YXZ');
  let cut = false,
    visibleOnExit = true;
  function board() {
    ride.board(ship.position);
    berths.board();
    berths.update();
    model.animate(ride);
    view.board();
    world.rotation.y = yaw.setFromQuaternion(ship.quaternion, 'YXZ').y;
    visibleOnExit = ship.visible;
    ship.visible = false;
    world.visible = true;
    cut = true;
  }
  function releaseView() {
    if (!world.visible) return;
    ship.visible = visibleOnExit;
    world.visible = false;
    footfalls.reset();
    cut = true;
  }
  ctx.bag.add(releaseView);
  return {
    id: 'primary',
    world,
    orbitalScene: true,
    localExterior: true,
    holdCarrier: true,
    shadowFocus: world.position,
    sound: footfalls.wrap(elevatorAudio(ride, () => world.visible)),
    get following() {
      return world.visible;
    },
    get pilot() {
      return world.visible ? ride : undefined;
    },
    trigger() {
      if (world.visible) return ride.openStops() || ride.depart();
      board();
      return true;
    },
    chooseDestination(id) {
      return world.visible && ride.choose(id);
    },
    choose(axis, index) {
      return world.visible && axis === 'roll' && ride.select(index === 0 ? -1 : 1);
    },
    selectView(id) {
      return world.visible && view.select(id);
    },
    step(dt, _carrier, _wind, camera) {
      if (world.visible) {
        ride.advance(dt, ship.position);
        berths.update();
        if (view.frame(camera, world, model.eye, ride, dt)) cut = true;
        model.animate(ride, view.outside);
      }
      const changed = cut;
      cut = false;
      return changed;
    },
    status() {
      if (!world.visible)
        return {
          following: false,
          busy: false,
          elapsedSeconds: 0,
          transferReady: false,
        };
      return {
        following: true,
        busy: ride.departed,
        elapsedSeconds: ride.elapsed,
        ...(ride.selected ? { destination: ride.stop.id } : {}),
        ...(ride.choosing ? { destinations } : {}),
        transferReady: ride.transferReady,
        transitioning: ride.arrived && (!ride.transferReady || ride.blackout > 0),
        phase: ride.arrived
          ? 'docked'
          : ride.moving
            ? ride.up
              ? 'ascending'
              : 'descending'
            : ride.departed
              ? 'closing'
              : ride.choosing && !ride.selected
                ? 'selecting'
                : 'boarding',
        views: view.views,
        activeView: view.id,
        ...(!view.locked && {
          perspective: view.third ? ('third' as const) : ('first' as const),
          ...(view.toggleLabel && { perspectiveAction: view.toggleLabel }),
        }),
        prompt: elevatorPrompt(ride),
      };
    },
    orbit: view.orbit,
    zoom: view.zoom,
    rebase(reproject) {
      if (!world.visible) return;
      const { x, z } = reproject(ride.position.x, ride.position.z);
      ride.position.x = x;
      ride.position.z = z;
    },
    releaseView,
    reset: releaseView,
  };
}
