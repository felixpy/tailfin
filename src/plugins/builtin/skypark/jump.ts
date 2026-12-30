import { Euler, Group, Quaternion, Vector3 } from 'three/webgpu';
import type { ActionChoice, ActionPilot, MotionControls, VehicleAction } from '@/plugins/sdk';
import type { FallRelease } from './fall-transfer';
import { jumpViews } from './jump-views';
import { deckWalk } from './jump-walk';
import type { jumpSmoke } from './jump-smoke';
import { createDeck } from './deck';
import { addDeckReturn, isAtDeckReturn } from './deck-return';
import { createJumper } from './poses';
import { createCanopy } from './canopy';
import { createDescent } from './descent';
import { createJumpCamera } from './jump-camera';
import { prompt } from './notices';
import type { JumpPose, ShipContext } from './spec';

const idle: MotionControls = {
  rollAxis: 0,
  rudderAxis: 0,
  pitchAxis: 0,
  throttleAxis: 0,
  level: false,
};

export function createJump(ctx: ShipContext, aircraft: Group, signal?: typeof jumpSmoke) {
  const world = new Group();
  const body = new Group();
  const jumper = createJumper(ctx);
  const canopy = createCanopy(ctx);
  const lens = createJumpCamera(ctx.sampleElevation, ctx.model.getNode('Helmet'));
  const walk = deckWalk();
  let smoke: ReturnType<typeof jumpSmoke> | undefined;
  world.add(body);
  body.add(jumper.root, canopy.root);
  body.visible = false;
  const velocity = new Vector3();
  const carrierVelocity = new Vector3();
  const previousAttitude = new Quaternion();
  const tangent = new Vector3();
  const previousTangent = new Vector3();
  const radius = new Vector3(),
    arc = new Vector3();
  const releasePoint = new Vector3();
  const turn = new Quaternion();
  const vertical = new Vector3(0, 1, 0);
  const orientation = new Quaternion();
  const euler = new Euler(0, 0, 0, 'YXZ');
  const decks = ctx.layout.exits.map(({ origin, yawRad }, index) => {
    const deck = createDeck(ctx, index);
    addDeckReturn(ctx, deck);
    deck.position.fromArray(origin);
    deck.rotation.y = yawRad;
    deck.visible = false;
    aircraft.add(deck);
    return deck;
  });
  let selected: 0 | 1 = 0;
  let controls = idle;
  let active = false;
  let cut = false;
  let fallOrigin: Vector3 | undefined;
  let emptyRig: FallRelease['rig'];
  let transfer: ReturnType<FallRelease['bind']> | undefined;
  let descent: ReturnType<typeof createDescent> | undefined;
  const deckState = {
    phase: 'deck' as const,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    bank: 0,
    wingsuit: true,
    time: -1,
    deployment: 0,
    pitch: 0,
    turn: 0,
    brake: 0,
    dt: 0,
  };
  function locateExit() {
    const deck = decks[selected]!;
    deck.localToWorld(releasePoint.set(walk.position.x, 0.96, walk.position.y));
    deck.getWorldQuaternion(orientation);
    orientation.multiply(turn.setFromAxisAngle(vertical, walk.yaw));
    euler.setFromQuaternion(orientation, 'YXZ');
  }
  function deckVelocity(dt: number, carrier: Vector3) {
    aircraft.getWorldQuaternion(turn);
    if (dt > 0) {
      previousTangent.copy(tangent);
      tangent.setScalar(0);
      const continuous = Math.abs(turn.dot(previousAttitude)) >= Math.cos(0.15 * dt);
      if (continuous && !turn.equals(previousAttitude)) {
        radius.copy(releasePoint).sub(aircraft.getWorldPosition(arc));
        arc.copy(radius).applyQuaternion(turn.invert()).applyQuaternion(previousAttitude);
        tangent.subVectors(radius, arc).multiplyScalar(1 / dt);
        turn.invert();
      }
      if (continuous && dt < 0.25) descent?.slipstream(arc.subVectors(tangent, previousTangent));
    }
    carrierVelocity.copy(carrier).add(tangent);
    previousAttitude.copy(turn);
  }
  function choose(axis: ActionChoice['axis'], index: 0 | 1) {
    if (!active || descent || walk.approaching) return false;
    if (axis === 'pitch') deckState.wingsuit = index === 0;
    else if (selected !== index) {
      selected = index;
      walk.reset();
      controls = idle;
      cut = true;
      lens.realign();
    }
    return true;
  }
  const pilot: ActionPilot = {
    position: body.position,
    photoSubject: () => body.position,
    photoLens: (camera) => smoke?.frame(camera, body),
    velocity,
    get tricks() {
      return descent?.state.phase === 'flight';
    },
    get locomotion() {
      return descent ? undefined : 'walk';
    },
    control(input) {
      controls = input;
    },
    button(command, pressed) {
      if (!active || descent?.result) return false;
      if (
        (command === 'technique' || command === 'trickLeft') &&
        descent?.state.phase === 'flight'
      ) {
        descent.technique(pressed, command === 'trickLeft' ? 'left' : 'right');
        return true;
      }
      if (command === 'perspective') {
        if (pressed) {
          lens.selectView(lens.activeView === 2 ? 1 : 2);
          cut = true;
        }
        return true;
      }
      if (command !== 'light' || !descent || !signal) return false;
      if (pressed) {
        smoke ??= signal(ctx, world);
        smoke.toggle();
      }
      return true;
    },
  };
  function releaseView() {
    if (!active) return;
    active = false;
    cut = true;
    body.visible = false;
    for (const deck of decks) deck.visible = false;
    descent = undefined;
    transfer?.restore();
    transfer = undefined;
    emptyRig?.close();
    emptyRig = undefined;
    fallOrigin = undefined;
    smoke?.reset();
    walk.reset();
    carrierVelocity.setScalar(0);
    tangent.setScalar(0);
    controls = idle;
    lens.reset();
  }
  ctx.bag.add(releaseView);

  function resumeFall(
    position: Pick<Vector3, 'x' | 'y' | 'z'>,
    incoming: Pick<Vector3, 'x' | 'y' | 'z'>,
    yawRad?: number,
    release?: FallRelease,
  ) {
    const { x, y, z } = position;
    const { x: vx, y: vy, z: vz } = incoming;
    const yaw = yawRad ?? (Math.hypot(vx, vz) > 0.1 ? Math.atan2(-vx, -vz) : 0);
    releaseView();
    if (release) {
      emptyRig = release.rig;
      transfer = release.bind(ctx.model.getNode('Pelvis'));
      lens.selectView(release.first ? 2 : 1);
    }
    selected = 0;
    active = cut = body.visible = true;
    deckState.wingsuit = false;
    releasePoint.set(x, y, z);
    fallOrigin = aircraft.worldToLocal(releasePoint.clone());
    body.position.copy(releasePoint);
    body.rotation.set(0, yaw, 0, 'YXZ');
    velocity.set(vx, vy, vz);
    descent = createDescent({ x, y, z, yaw, vx, vy, vz, wingsuit: false }, ctx.sampleElevation, {
      forward: 0,
      up: 0,
    });
  }

  function launch(remaining = 0) {
    locateExit();
    const { x, y, z } = releasePoint;
    const { x: vx, y: vy, z: vz } = carrierVelocity;
    descent = createDescent(
      {
        exit: selected,
        x: x - vx * remaining,
        y: y - vy * remaining,
        z: z - vz * remaining,
        yaw: euler.y,
        vx,
        vy,
        vz,
        wingsuit: deckState.wingsuit,
      },
      ctx.sampleElevation,
      walk.gait.push,
    );
    controls = idle;
  }

  const action: VehicleAction = {
    id: 'primary',
    world,
    choose,
    selectView(id) {
      if (!active || !lens.selectView(id)) return false;
      cut = true;
      return true;
    },
    get following() {
      return active;
    },
    get pilot() {
      return active ? pilot : undefined;
    },
    get shadowFocus() {
      return active ? body.position : undefined;
    },
    get atReturnDoor() {
      return (
        active && !descent && !walk.approaching && isAtDeckReturn(walk.position.x, walk.position.y)
      );
    },
    trigger(_follow, arrival) {
      if (!active) {
        active = cut = true;
        body.visible = true;
        controls = idle;
        walk.reset();
        if (arrival === 'lift') walk.position.y = -4.3;
        lens.reset();
        aircraft.getWorldQuaternion(previousAttitude);
        locateExit();
        body.position.copy(releasePoint);
        body.quaternion.copy(orientation);
        return true;
      }
      if (!descent) {
        if (walk.approaching) return false;
        if (walk.prepare(controls.sprint)) launch();
      } else if (descent.state.phase === 'flight') {
        descent.deploy();
        if (descent.result) smoke?.reset();
      } else if (descent.state.phase === 'complete') releaseView();
      else return false;
      return true;
    },
    step(dt, carrier, wind, camera) {
      if (active) {
        let airborneDt = dt;
        if (!descent) {
          const remaining = walk.step(dt, controls);
          locateExit();
          deckVelocity(dt, carrier);
          if (remaining !== undefined) {
            airborneDt = remaining;
            launch(remaining);
          }
        } else if (fallOrigin) {
          emptyRig?.step(dt);
          aircraft.localToWorld(releasePoint.copy(fallOrigin));
        } else {
          locateExit();
          if (descent.inWake) deckVelocity(dt, carrier);
        }
        if (descent) {
          const finished = !!descent.result;
          descent.step(airborneDt, controls, wind);
          if (!finished && descent.result) {
            cut = true;
            smoke?.reset();
          }
          const s = descent.state;
          body.position.set(s.x, s.y, s.z);
          body.rotation.set(0, s.yaw, -s.bank, 'YXZ');
          velocity.set(s.vx, s.vy, s.vz);
        } else {
          body.position.copy(releasePoint);
          body.quaternion.copy(orientation);
          velocity
            .set(walk.velocity.x, 0, walk.velocity.y)
            .applyQuaternion(decks[selected]!.getWorldQuaternion(turn))
            .add(carrierVelocity);
          Object.assign(deckState, {
            dt,
            x: releasePoint.x,
            y: releasePoint.y,
            z: releasePoint.z,
            yaw: euler.y,
            bank: -euler.z,
            vx: velocity.x,
            vy: velocity.y,
            vz: velocity.z,
          });
        }
        const state = descent?.state ?? deckState;
        for (const [i, deck] of decks.entries())
          deck.visible =
            !fallOrigin &&
            i === selected &&
            releasePoint.distanceToSquared(body.position) < 1_000_000;
        const pose = fallOrigin && state.time < 3.2 ? { ...state, time: 3.2 } : state;
        transfer?.restore();
        jumper.animate(pose, fallOrigin ? undefined : walk.gait);
        transfer?.blend(state.time, body.position);
        canopy.animate(state, jumper.risers, jumper.toggles);
        lens.frame(camera, pose, fallOrigin ? undefined : decks[selected]);
        if (
          transfer &&
          !transfer.frame(state.time, body.position, camera, lens.activeView === 2) &&
          state.time >= 0.72
        )
          transfer = undefined;
        if (descent && !descent.result) smoke?.step(airborneDt, body, descent.air, camera);
      }
      const changed = cut;
      cut = false;
      return changed;
    },
    status() {
      const state = active ? (descent?.state ?? deckState) : undefined;
      const rhythm = descent?.rhythm;
      const base = prompt(
        state,
        ctx.layout.exits,
        selected,
        descent?.altitudeM ?? 0,
        velocity.length(),
        releasePoint.distanceTo(body.position),
        walk.ready,
        walk.approaching,
      );
      return {
        ...(active && {
          views: jumpViews,
          activeView: lens.activeView,
          perspective: lens.activeView === 2 ? ('first' as const) : ('third' as const),
        }),
        ...(state?.phase === 'deck' && { canJump: walk.ready && !walk.approaching }),
        ...(descent && { aerial: descent.aerial }),
        ...(rhythm && { rhythm }),
        ...(fallOrigin && { returnExperience: 'swing' as const }),
        ...(fallOrigin && state?.phase === 'flight' && state.time < 0.92 && { fellFromBar: true }),
        ...(signal && descent && !descent.result && { smoke: smoke?.enabled ?? false }),
        busy:
          (!descent && walk.approaching) || state?.phase === 'opening' || state?.phase === 'canopy',
        ...(descent?.result && { result: descent.result }),
        following: active,
        elapsedSeconds: Math.max(0, state?.time ?? 0),
        phase: state?.phase ?? 'cruise',
        canDeploy: state?.phase === 'flight',
        exit: selected,
        wingsuit: deckState.wingsuit,
        headingRad: state?.yaw ?? 0,
        altitudeM: descent?.state.y ?? body.position.y,
        prompt: base,
      };
    },
    rebase(reproject) {
      descent?.rebase(reproject);
      smoke?.rebase(reproject);
    },
    reset() {
      releaseView();
      selected = 0;
      deckState.wingsuit = true;
    },
    releaseView,
    orbit(dx, dy) {
      if (!descent && lens.activeView <= 2) {
        walk.turn(dx * 0.00415);
        lens.orbit(0, dy);
      } else lens.orbit(dx, dy);
    },
    zoom: lens.zoom,
  };
  return {
    action,
    footfalls: walk.footfalls,
    resumeFall,
    get pose(): JumpPose | undefined {
      return active ? (descent?.state ?? deckState) : undefined;
    },
    speed: () => velocity.length(),
    distance: () => releasePoint.distanceTo(body.position),
  };
}
