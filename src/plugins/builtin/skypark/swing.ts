import { Group, Vector3 } from 'three/webgpu';
import type { ActionPilot, ActionPrompt, VehicleAction, VehicleSound } from '@/plugins/sdk';
import { localized as text } from '@/plugins/sdk/experiences';
import { captureRelease, type FallRelease } from './fall-transfer';
import { swingCamera, views } from './swing-camera';
import { createSwingMotion, type SwingMotion } from './swing-motion';
import { passenger } from './swing-passenger';
import { swingSling } from './swing-pod';
import { swingRig } from './swing-rig';
import { finishMachinery } from './swing-finish';
import { swingSound } from './swing-sound';
import { liftThreshold } from './swing-panel';
import { isAtDeckReturn } from './deck-return';
import { swingWalk } from './swing-walk';
import type { ShipContext } from './spec';

const platformGuide = {
  detail: text(
    'WASD  Walk  ·  Shift  Sprint',
    'WASD  步行  ·  Shift  快跑',
    'WASD  步行  ·  Shift  快跑',
  ),
  gamepadDetail: text(
    'LS  Walk  ·  RS  Look',
    '左摇杆行走  ·  右摇杆环顾',
    '左搖桿行走  ·  右搖桿環顧',
  ),
};
const postureGuide = {
  detail: text('W  Tuck  ·  S  Extend', 'W  收身  ·  S  展开', 'W  收身  ·  S  展開'),
  gamepadDetail: text(
    'LS ↑  Tuck  ·  LS ↓  Extend',
    '左摇杆 ↑ 收身  ·  ↓ 展开',
    '左搖桿 ↑ 收身  ·  ↓ 展開',
  ),
};

function prompt(ride: SwingMotion): ActionPrompt {
  const { phase, distance, peak, maxDrop } = ride.state;
  switch (phase) {
    case 'ready':
      return { label: text('Grab the bar', '抓杠起摆', '抓槓起擺'), ...platformGuide };
    case 'locking':
      return { label: text('Cancel boarding', '取消抓杠', '取消抓槓') };
    case 'swing':
      return {
        label: text('End ride', '结束秋千', '結束鞦韆'),
        ...postureGuide,
        dropM: ride.drop,
        speedMps: ride.speed,
        distanceM: distance,
      };
    case 'complete':
      return {
        label: text('Ride again', '再荡一次', '再盪一次'),
        ...platformGuide,
        dropM: maxDrop,
        maxSpeedMps: peak,
        distanceM: distance,
      };
  }
}

function machinery(
  ctx: ShipContext,
  ship: Group,
  ride: SwingMotion,
  walk: ReturnType<typeof swingWalk>,
) {
  const exit = ctx.layout.exits[0];
  const mount = new Group(),
    actor = new Group();
  mount.name = 'Giant Canyon Swing';
  actor.name = 'Swing · rider';
  mount.position.fromArray(exit.origin);
  mount.rotation.y = exit.yawRad;
  const rig = swingRig(ctx);
  const harness = swingSling(ctx);
  rig.frame.add(harness.sling, actor);
  mount.add(rig.frame);
  ship.add(mount);
  finishMachinery(ctx, rig.frame);
  const rider = passenger(ctx, actor);
  function animate(inside: boolean, dt: number) {
    rig.update(ride);
    harness.update(ride);
    const distance = walk.place(actor, harness.sling, dt);
    const soles = rider?.pose(ride, walk.nav, inside);
    if (soles) walk.steps.track(distance, dt, soles.left, soles.right);
  }
  const empty = {
    step(dt: number) {
      mount.visible = true;
      actor.visible = false;
      ride.step(dt);
      rig.update(ride);
      harness.update(ride);
    },
    close() {
      mount.visible = false;
      actor.visible = true;
      ride.reset();
    },
  };
  return { mount, actor, empty, frame: rig.frame, eye: rider?.eye, pelvis: rider?.pelvis, animate };
}

export function createSwing(
  ctx: ShipContext,
  ship: Group,
  release?: (point: Vector3, velocity: Vector3, transfer: FallRelease) => void,
): VehicleAction & { sound: VehicleSound } {
  let rig: ReturnType<typeof machinery> | undefined;
  const world = new Group(),
    ride = createSwingMotion((x, y) => {
      const m = rig!.frame.matrixWorld.elements;
      return m[13] + x * m[1] + y * m[5];
    }),
    lens = swingCamera(),
    walk = swingWalk(ride);
  let active = false,
    cut = false,
    tracked = false,
    distance = 0;
  const position = new Vector3(),
    carrierVelocity = new Vector3(),
    velocity = new Vector3();
  const pelvis = new Vector3(),
    offset = new Vector3(),
    previous = new Vector3(),
    origin = new Vector3();
  function selectView(id: number) {
    if (!active || !lens.select(id)) return false;
    cut = true;
    return true;
  }
  const pilot: ActionPilot = {
    position,
    velocity,
    photoSubject: () =>
      rig?.pelvis?.getWorldPosition(new Vector3()) ??
      rig?.actor.localToWorld(new Vector3(0, 0.94, 0)),
    locomotion: 'walk',
    get tricks() {
      return ride.state.phase === 'swing';
    },
    control: walk.control,
    button(command, pressed) {
      if (
        active &&
        (command === 'technique' || command === 'trickLeft') &&
        ride.state.phase === 'swing'
      ) {
        ride.bar.rhythm.technique(pressed, command === 'trickLeft' ? 'left' : 'right');
        return true;
      }
      if (command !== 'perspective' || !active) return false;
      return !pressed || selectView(views[lens.id % views.length]!.id);
    },
  };
  function releaseView() {
    if (rig) rig.mount.visible = false;
    if (active) cut = true;
    active = tracked = false;
    velocity.set(0, 0, 0);
    carrierVelocity.set(0, 0, 0);
    distance = 0;
    walk.reset();
    if (!ride.bar.lost) ride.reset();
    lens.select(2);
  }
  return {
    id: 'primary',
    world,
    sound: walk.steps.wrap(
      swingSound(
        ride,
        () => active,
        () => distance,
      ),
    ),
    get connection() {
      return active && ride.bar.lost && release ? 'skydive' : undefined;
    },
    get following() {
      return active;
    },
    get shadowFocus() {
      return active ? position : undefined;
    },
    shadowHalfExtentM: 10,
    get pilot() {
      return active ? pilot : undefined;
    },
    get atReturnDoor() {
      const { x, z } = walk.nav;
      return active && ride.parked() && isAtDeckReturn(x, z - liftThreshold);
    },
    trigger(_follow, arrival) {
      if (active) {
        if (ride.parked()) return walk.trigger();
        walk.trigger();
        lens.select(lens.id);
      }
      rig ??= machinery(ctx, ship, ride, walk);
      if (ride.bar.lost) rig.empty.close();
      if (!active && arrival === 'lift') walk.reset(true);
      rig.mount.visible = true;
      rig.animate(lens.id === 1, 0);
      rig.actor.getWorldPosition(position);
      velocity.copy(carrierVelocity);
      tracked = false;
      active = cut = true;
      return true;
    },
    selectView,
    status() {
      const { phase, time } = ride.state;
      return {
        following: active,
        busy: false,
        elapsedSeconds: time,
        ...(phase === 'swing' && {
          rhythm: ride.bar.view,
          swingArc: { angle: ride.angle, pass: ride.state.pass, trim: ride.state.trim },
        }),
        ...(active && phase === 'complete' && { swingSpeedMps: ride.state.peak }),
        phase: active ? phase : 'cruise',
        views,
        activeView: lens.id,
        perspective: lens.id === 1 ? 'first' : 'third',
        prompt: active
          ? prompt(ride)
          : { label: text('Giant Canyon Swing', '云峡巨荡', '雲峽巨盪') },
      };
    },
    step(dt, carrier, _wind, camera) {
      if (active && rig) {
        rig.frame.updateWorldMatrix(true, false);
        ride.step(dt, walk.nav.forward, walk.nav.right);
        rig.animate(lens.id === 1, dt);
        rig.actor.getWorldPosition(position);
        if (rig.pelvis) rig.pelvis.getWorldPosition(pelvis);
        else rig.actor.localToWorld(pelvis.set(0, 0.92, 0));
        offset.copy(pelvis).sub(ship.getWorldPosition(origin));
        carrierVelocity.copy(carrier);
        velocity.copy(carrier);
        if (tracked && dt > 0)
          velocity.addScaledVector(previous.subVectors(offset, previous), 1 / dt);
        previous.copy(offset);
        tracked = true;
        lens.frame(camera, rig.actor, ride, walk.nav, dt, rig.eye);
        if (ride.bar.lost && release && dt > 0)
          release(
            pelvis.clone(),
            velocity.clone(),
            captureRelease(pelvis, rig.pelvis, camera, lens.id === 1, rig.empty),
          );
        distance = camera.position.distanceTo(position);
      }
      const changed = cut;
      cut = false;
      return changed;
    },
    rebase(reproject) {
      if (!active) return;
      const p = reproject(position.x, position.z);
      position.x = p.x;
      position.z = p.z;
      tracked = false;
    },
    orbit(dx, dy) {
      if (ride.parked() && lens.id !== 3) walk.orbit(dx, dy);
      else lens.orbit(dx, dy);
    },
    zoom: lens.zoom,
    reset: releaseView,
    releaseView,
  };
}
