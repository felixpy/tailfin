import { Group, MathUtils } from 'three/webgpu';
import type { VehicleAction, VehicleContext, VehicleSound } from '@/plugins/sdk';
import { parkStops } from '@/plugins/sdk/orbital/park-stops';
import type { MotionControls } from '@/plugins/sdk';
import { createPassenger } from './capsule-passenger';
import { createCapsuleModel } from './capsule-model';
import { CapsuleFlight } from './capsule-flight';
import { capsulePrompt, capsuleViews, createCapsuleView } from './capsule-view';
import { createRecoveryClouds } from './capsule-clouds';
import { createDeck } from './capsule-deck';
import { createSilk } from './capsule-silk';
import { createPlasma, thermalField } from './capsule-plasma';
import { capsuleSound } from './capsule-audio';
import { capturePitch } from './capsule-berth';

const { smoothstep } = MathUtils;
const destinations = parkStops(115);
class ReturnFlight extends CapsuleFlight {
  departed = false;
  constructor(private readonly mount: Group) {
    super();
  }
  get recoveryMount() {
    return this.departed ? this.mount : undefined;
  }
  override control(input: MotionControls) {
    const rollAxis = this.choice.steer(input.rollAxis, this.departed);
    if (this.departed) super.control({ ...input, rollAxis });
  }
}

function attitude(body: Group, f: CapsuleFlight) {
  const t = f.elapsed;
  const aligned = smoothstep(f.range, 1450, 18200);
  const arc = Math.atan2(f.forward, f.sink) * smoothstep(t, 7, 17) * aligned;
  const turn = -1.9 * smoothstep(t, 2, 11) * aligned;
  const free = smoothstep(f.range, 0, 30);
  const sway = free * f.chute;
  const buffet = 0.006 * f.heat;
  const longitudinal =
    arc +
    capturePitch * (1 - smoothstep(t, 3, 10)) +
    free * f.pitch * (0.069 + aligned * 0.097) +
    sway * 0.034 * Math.sin(1.48 * t) +
    buffet * Math.sin(t * 23.4);
  const lateral =
    -free * f.bank * (0.09 + aligned * 0.13) +
    sway * 0.038 * Math.cos(1.62 * t) +
    buffet * Math.sin(t * 31.5);
  body.rotation.set(
    longitudinal,
    turn - (0.28 * f.yaw + 0.41 * f.bank * aligned) * free,
    lateral,
    'XYZ',
  );
}

export function createCapsule(
  ctx: VehicleContext,
  ship: Group,
): VehicleAction & { sound: VehicleSound } {
  const view = createCapsuleView();
  const field = thermalField(ctx);
  const clouds = createRecoveryClouds(ctx);
  const deck = createDeck(ctx);
  const f = new ReturnFlight(deck.mount);
  const model = createCapsuleModel(ctx, field, deck.root);
  const crew = createPassenger(ctx, model.root);
  const plasma = createPlasma(ctx, field);
  const silk = createSilk(ctx);
  const world = new Group();
  const station = new Group();
  world.name = 'Selene · guided return';
  world.visible = false;
  model.root.add(plasma.root);
  world.add(station, model.dock.root, model.root, silk.root, deck.root, clouds.root);
  let cut = false;
  function restore() {
    const exterior = station.children[0];
    if (exterior) ship.add(exterior);
  }
  function board() {
    f.departed = false;
    f.launch(ship);
    crew.board();
    view.select(1);
    world.rotation.y = f.orientation.y;
    station.quaternion.copy(world.quaternion).invert().multiply(ship.quaternion);
    station.position.copy(f.station);
    const exterior = ship.children[0];
    if (exterior) station.add(exterior);
    world.visible = true;
    ship.visible = false;
    cut = true;
  }
  function releaseView() {
    if (!world.visible) return;
    restore();
    ship.visible = true;
    world.visible = false;
    cut = true;
  }
  ctx.bag.add(restore);
  return {
    id: 'primary',
    world,
    localExterior: true,
    shadowFocus: world.position,
    sound: capsuleSound(
      f,
      () => world.visible && f.departed,
      () => view.id === 2,
    ),
    get following() {
      return world.visible;
    },
    get pilot() {
      return world.visible ? f : undefined;
    },
    get holdCarrier() {
      return world.visible && !f.departed;
    },
    chooseDestination(id) {
      return world.visible && !f.departed && f.choice.choose(id);
    },
    choose(axis, index) {
      return (
        world.visible && !f.departed && axis === 'roll' && f.choice.select(index === 0 ? -1 : 1)
      );
    },
    trigger() {
      if (!world.visible) {
        board();
        return true;
      }
      if (!f.departed) {
        if (!f.choice.selected) return false;
        deck.select(f.choice.stop.id);
        f.departed = true;
        return true;
      }
      return !f.landed && f.deploy(false);
    },
    step(dt, carrier, wind, camera) {
      if (world.visible) {
        if (f.elapsed === 0) f.setSeparationSpeed(carrier.length());
        if (f.departed) f.advance(dt);
        f.position.x = ship.position.x;
        f.position.z = ship.position.z;
        world.rotation.y = f.course;
        station.position.copy(f.station);
        if (f.station.lengthSq() > 380000 ** 2) restore();
        attitude(model.root, f);
        const contact = model.dock.animate(station, model.root);
        clouds.animate(f);
        deck.animate(f);
        model.animate(f, view.id === 2, contact);
        crew.animate(f.elapsed, f.heat, f.chute, view.id === 2);
        silk.animate(f, model.root.quaternion, wind);
        plasma.animate(f, ctx.reduceFlashes(), model.root.quaternion);
        if (view.frame(camera, world, model.root, model.eye, f, ctx.reduceFlashes())) cut = true;
      }
      const changed = cut;
      cut = false;
      return changed;
    },
    selectView(id) {
      return world.visible && view.select(id);
    },
    status() {
      if (!world.visible) return { following: false, busy: false, elapsedSeconds: 0 };
      return {
        following: true,
        ...(f.choice.selected && { destination: f.choice.stop.id }),
        ...(!f.departed && { destinations }),
        transferReady: f.landed && f.touchdown >= 3.8,
        elapsedSeconds: f.elapsed,
        ...(f.landed && { recoveryMissM: f.distance }),
        busy: f.departed && !f.canDeploy,
        canDeploy: f.canDeploy,
        phase: !f.departed
          ? f.choice.selected
            ? 'boarding'
            : 'selecting'
          : f.landed
            ? 'complete'
            : f.deployed
              ? 'canopy'
              : f.heat > 0.04
                ? 'entry'
                : 'descent',
        activeView: view.id,
        views: capsuleViews,
        prompt: capsulePrompt(f),
      };
    },
    orbit: view.orbit,
    zoom: view.zoom,
    rebase(reproject) {
      if (!world.visible) return;
      const next = reproject(f.position.x, f.position.z);
      f.position.x = next.x;
      f.position.z = next.z;
    },
    releaseView,
    reset: releaseView,
  };
}
