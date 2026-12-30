import { Group, Vector3, Quaternion, Euler, MathUtils } from 'three/webgpu';
import type {
  ActionPilot,
  MotionControls,
  VehicleAction,
  VehicleContext,
  VehicleSound,
} from '../index';
import { hallPrompt, judging, move, park, swimPad, diveViews, swimViews } from './pool-guidance';
import { swimCamera } from './swim-camera';
import { poolReturn } from './pool-return';
import { poolMotion } from './swim-motion';
import { poolControls } from './controls';
import { poolLounge } from './pool-lounge';
import { divePreparation } from '@/gameplay/water-sports';
import { facility } from './facility';
import { waterLevel } from './surface';
import { observationSeat } from './observation-seat';
import { platformHall } from './platform-hall';
import { platformCamera } from './platform-camera';
import { level } from './tower-parts';
import { boardZ, createDive } from './dive';
import { wetSteps } from './swim-sound';
import { createPoolSound } from './ambience';
import { createImmersion } from './immersion';
import { createSplash } from './splash';

const { clamp } = MathUtils;
interface Berth {
  readonly origin: readonly [number, number, number];
  readonly yaw: number;
}
export function createPool(
  ctx: VehicleContext,
  ship: Group,
  berth?: Berth,
  ports: readonly { name: string }[] = [],
): VehicleAction & { sound: VehicleSound } {
  const space = ctx.id === 'selene';
  const attachment = ship.getObjectByName('Panorama pool shell');
  const heading = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), berth?.yaw ?? 0);
  const offset = new Vector3().fromArray(berth?.origin ?? [0, 0, 0]);
  const markers = ports.flatMap(({ name }) => ship.getObjectByName(name) ?? []);
  let marker = markers[0];
  const roll = new Quaternion(),
    down = new Vector3();
  const { world, avatar, surface, lane, lift, clock, floats } = facility(ctx, space);
  const seat = space ? observationSeat() : undefined;
  const dive = createDive(space ? 0.5 : 1);
  const audio = createPoolSound();
  const immersion = createImmersion(ctx);
  const splash = createSplash(ctx);
  if (!space) splash.root.scale.setScalar(0.605);
  world.add(splash.root);
  let impact = false;
  const base = new Euler(0, 0, 0, 'YXZ');
  const look = new Euler(0, 0, 0, 'YXZ');
  const head = new Quaternion();
  const local = new Vector3();
  const hall = space ? platformHall(local) : undefined;
  const lobby = space ? undefined : poolReturn(ctx, world);
  const swimmer = poolMotion(local, waterLevel, false, hall, lobby?.clear, !!lane);
  const follow = swimCamera(hall?.bottom, !!lane, lobby);
  const lens = new Vector3();
  const platformLens = platformCamera(look, lens);
  const lounge = poolLounge(local, swimmer, avatar, lens, look, hall);
  let seated = false;
  let third = true;
  const input = { rollAxis: 0, pitchAxis: 0, rudderAxis: 0, throttleAxis: 0, sprint: false };
  const views = space ? diveViews : swimViews;
  let activeView = 1,
    elapsed = 0,
    cut = false,
    yaw = 0,
    pitch = 0,
    zoom = 1;
  const diving = () => dive.pose.phase === 'flight' || dive.pose.phase === 'water';
  const atEdge = () => hall?.action() === 'jump' && dive.pose.phase === 'ready';
  const facingLift = () => swimmer.place === 'deck' && !lounge.resting && lobby?.facing(local, yaw);
  const photoEye = new Vector3();
  const waterSubject = () => {
    if (!avatar.root.visible) return;
    if (diving()) return avatar.root.position;
    if (swimmer.place === 'swim') return swimmer.focus;
    return ['entry', 'wade', 'climb'].includes(swimmer.place) ? local : undefined;
  };
  const pilot: ActionPilot = {
    photoSubject() {
      if (!third || !avatar.ready || !avatar.root.visible) return;
      const point = diving() ? dive.position.clone() : local.clone();
      point.y += diving() ? waterLevel : swimmer.place === 'swim' ? -0.2 : -0.55;
      return world.localToWorld(point);
    },
    photoLens(camera) {
      world.worldToLocal(photoEye.copy(camera.position));
      surface.animate(0, photoEye.y < waterLevel, photoEye, waterSubject());
      immersion.animate(0, photoEye, world.quaternion, camera);
    },
    waterVolume: immersion.volume,
    position: new Vector3(),
    velocity: new Vector3(),
    button(key, pressed) {
      if (key === 'perspective') {
        if (pressed) {
          third = !third;
          if (space) activeView = third ? 2 : 1;
          cut = true;
        }
        return true;
      }
      if (key === 'trickLeft' && dive.pose.phase === 'flight' && dive.form !== 'layout') {
        dive.compress(pressed, 'left');
        return true;
      }
      if (key !== 'technique' || lounge.resting) return false;
      if (dive.pose.phase === 'flight') dive.compress(pressed);
      else if (atEdge()) {
        if (pressed) dive.cycleForm();
      } else if (!space || swimmer.place === 'swim') {
        if (pressed) swimmer.cycle.change();
      } else return false;
      return true;
    },
    get tricks() {
      return dive.pose.phase === 'flight' && dive.form !== 'layout';
    },
    get locomotion() {
      return diving() ? undefined : ('swim' as const);
    },
    control({ rollAxis, pitchAxis, rudderAxis, throttleAxis, sprint }: MotionControls) {
      input.throttleAxis = throttleAxis;
      input.sprint = !!sprint;
      input.rollAxis = rollAxis;
      input.pitchAxis = pitchAxis;
      input.rudderAxis = rudderAxis;
    },
  };
  function locate(id: number) {
    if (!hall) return;
    seated = id === 7;
    hall.reset(id === 1 || id === 8 ? 'platform' : 'pool');
    if (id === 1 || id === 8) local.set(0, level + 1.562, id === 8 ? boardZ + 0.18 : 6.06);
    if (id === 3) local.set(3.99, 1.562, -9.35);
    if (id === 4) local.set(-1.38, -0.94, 3.59);
    if (id === 5) local.set(4.454, 1.562, 5.823);
    if (id === 6) local.set(2.96, 1.562, 6.67);
    if (seated && seat) {
      seat.reset();
      local.copy(seat.eye);
    }
    yaw = [0, 0, 0, 2.831, -0.21, 0.503, 1.864, -0.684, 0][id]!;
    pitch = [0, -0.445, 0, 0.324, -0.88, 0.125, -0.112, -0.137, 0][id]!;
    dive.reset();
    splash.reset();
    swimmer.reset();
    third = id === 8;
  }
  function selectView(id: number) {
    if (!world.visible || !views.some((v) => v.id === id)) return false;
    if (space && (diving() || hall?.riding) && id !== 1 && id !== 2 && id !== 8) return false;
    lounge.reset();
    activeView = id;
    zoom = 1;
    cut = true;
    if (space) {
      if (diving() || hall?.riding || id === 2) {
        third = id !== 1;
        if (diving()) yaw = pitch = 0;
      } else locate(id);
    }
    if (!space) {
      splash.reset();
      if (id === 1) local.set(-4.12, 1.562, 6.99);
      if (id === 2) local.set(0.82, 0.175, 3.77);
      if (id === 3) local.set(4.29, 1.46, -0.558);
      if (id === 4) local.set(4.417, 1.562, 5.755);
      if (id === 5) local.set(-1.58, -0.72, 3.74);
      if (id === 6) local.set(6.195, 4.452, 6.83);
      yaw = [0, -0.334, 0.811, 1.47, 0.866, 0.346, 0.98][id]!;
      pitch = [0, -0.106, 0.064, -0.89, -0.101, -0.49, -0.38][id]!;
      swimmer.reset();
    }
    return true;
  }
  function releaseView() {
    if (!world.visible) return;
    lounge.reset();
    lobby?.reset(false);
    surface.trace?.reset();
    hall?.reset('platform');
    lift?.pose(0, 0);
    audio.elevator(0, 0, 0, 0);
    world.visible = false;
    if (attachment) attachment.visible = true;
    ship.visible = true;
    cut = true;
  }
  let travelM = 0;
  function trigger(_follow: boolean, arrival?: 'lift' | 'elevator') {
    if (!world.visible) {
      ship.visible = !!berth;
      if (attachment) attachment.visible = false;
      world.visible = true;
      elapsed = 0;
      travelM = 0;
      let score = -Infinity;
      for (const port of markers) {
        port.getWorldQuaternion(roll);
        down.set(-0.31, 0.951, 0).applyQuaternion(roll);
        if (down.y > score) {
          marker = port;
          score = down.y;
        }
      }
      pilot.position.copy(ship.position);
      input.rollAxis = input.pitchAxis = input.rudderAxis = input.throttleAxis = 0;
      input.sprint = false;
      lift?.pose(0, 0);
      audio.elevator(0, 0, 0, 0);
      dive.reset();
      splash.reset();
      impact = false;
      selectView(1);
      if (space) selectView(2);
      else third = true;
      lobby?.reset(arrival === 'lift');
      if (arrival === 'lift') {
        hall?.reset('pool');
        if (hall) local.set(-3.76, 1.562, 7.97);
        else local.set(0, 1.562, 11.5);
        yaw = hall ? 0.064 : 0;
        pitch = hall ? 0.155 : -0.11;
        third = true;
        swimmer.reset();
      }
      return true;
    }
    if (facingLift()) return false;
    if (!seated && !diving() && lounge.toggle(third)) {
      cut = true;
      zoom = 1;
      return true;
    }
    if (!space) {
      releaseView();
      return true;
    }
    if (!hall || diving() || seated) return false;
    if (dive.pose.phase === 'finish') {
      const track = third;
      elapsed = 0;
      selectView(1);
      local.z = boardZ + 0.18;
      swimmer.reset();
      if (track) selectView(2);
      return true;
    }
    const action = hall.action();
    if (action === 'up' || action === 'down') return hall.ride();
    if (action === 'visit' || action === 'leave') {
      const visit = action === 'visit';
      hall.reset(visit ? 'balcony' : 'pool');
      local.set(5.78, hall.floor(5.78, 7) + 1.562, visit ? 7.313 : 6.53);
      yaw = visit ? 0.487 : 1.57;
      pitch = -0.196;
      swimmer.reset();
      cut = true;
      return true;
    }
    if (action !== 'jump') return false;
    if (!dive.start(local.x, local.z, divePreparation)) return false;
    swimmer.feet.reset();
    yaw = pitch = 0;
    elapsed = 0;
    cut = true;
    return true;
  }
  function swim(dt: number) {
    const { x, z } = local;
    const swimming = swimmer.place === 'swim';
    yaw -= input.rudderAxis * dt * 1.66;
    const disturbed = swimmer.step(dt, input, yaw, pitch);
    if (disturbed && !swimmer.impactSpeed) {
      const palm = (swimmer.cycle.catch ?? 0) * 0.218;
      surface.disturb(local.x + Math.cos(yaw) * palm, local.z - Math.sin(yaw) * palm);
    }
    if (dt > 0 && swimming && swimmer.place === 'swim')
      travelM += Math.hypot(local.x - x, local.z - z);
    impact = swimmer.impactSpeed > 0;
    look.set(pitch, yaw, 0);
    if (hall) return hall.storey === 'platform' ? 72 : 63;
    return [0, 60, 57, 63, 57, 67, 58][activeView]!;
  }
  function platform(dt: number) {
    const { pose, position } = dive;
    impact = dive.step(dt, input);
    avatar.dive(pose, position, third);
    splash.dive(dive, avatar.root, surface.disturb, impact);
    if (pose.phase === 'finish') {
      hall?.reset('pool');
      local.set(position.x, waterLevel + 0.184, position.z - 0.41);
      swimmer.reset();
      yaw = 0;
      pitch = -0.095;
      cut = true;
    }
    return platformLens.followDive(dive, third && avatar.ready ? activeView : 1, yaw, pitch);
  }
  function navigate(dt: number) {
    if (hall && lift) {
      hall.step(dt);
      lift.pose(hall.floorY, hall.door);
      audio.elevator(hall.floorY, hall.door, hall.inside, dt);
    }
    if (diving()) return platform(dt);
    if (seated && seat) {
      avatar.hide();
      yaw -= input.rudderAxis * dt * 1.45;
      seat.advance(dt, yaw, input);
      local.copy(seat.eye);
      look.set(pitch, yaw, 0);
      lens.copy(local);
      if (seat.standing) {
        seated = false;
        swimmer.reset();
        cut = true;
      }
      return 63;
    }
    const moving = Math.hypot(input.pitchAxis, input.rollAxis, input.throttleAxis) > 0.06;
    if (dive.pose.phase === 'finish' && moving) dive.reset();
    if (activeView === 8 && moving) {
      activeView = 2;
      pitch = -0.23;
      cut = true;
    }
    const fov = swim(dt);
    lobby?.step(dt, local);
    const track = third && (!hall || hall.inside === 0);
    avatar.draw(swimmer, local, yaw, track, dt, elapsed, cut, hall?.storey === 'platform');
    splash.walk(dt, swimmer, local, yaw, avatar.root, surface.disturb);
    lens.copy(local);
    if (track && avatar.ready) {
      if (hall && swimmer.place === 'deck') {
        if (activeView === 8) {
          dive.position.set(local.x, level + 0.955 - waterLevel, local.z);
          return platformLens.followDive(dive, 8, yaw, pitch);
        }
        return platformLens.followDeck(local, hall, yaw, pitch);
      }
      follow(lens, look, swimmer, yaw, pitch, dt, cut);
    } else {
      const sway = swimmer.feet.sway;
      lens.x += sway * Math.cos(yaw);
      lens.z -= sway * Math.sin(yaw);
    }
    return fov;
  }
  return {
    id: 'primary',
    world,
    sound: swimmer.feet.wrap(audio.sound, wetSteps),
    get following() {
      return world.visible;
    },
    get atReturnDoor() {
      return (
        world.visible &&
        !seated &&
        !lounge.resting &&
        !diving() &&
        swimmer.place === 'deck' &&
        !!(lobby?.atDoor || hall?.atReturnDoor)
      );
    },
    get pilot() {
      return world.visible ? pilot : undefined;
    },
    get shadowFocus() {
      return world.visible ? world.position : undefined;
    },
    shadowHalfExtentM: space ? 19.5 : 14.5,
    trigger,
    selectView,
    step(dt, carrier, _wind, camera) {
      if (!world.visible) return false;
      pilot.position.copy(ship.position);
      pilot.velocity.copy(carrier);
      elapsed += dt;
      base.setFromQuaternion(ship.quaternion, 'YXZ');
      if (berth) {
        world.position.copy(offset).applyQuaternion(ship.quaternion).add(ship.position);
        world.quaternion.copy(ship.quaternion).multiply(heading);
        pilot.position.copy(world.position);
      }
      if (space) {
        if (marker) marker.getWorldPosition(pilot.position);
        const horizon = Math.acos(6371000 / (6371000 + Math.max(0, pilot.position.y)));
        world.rotation.set(-horizon - 0.087, base.y, 0, 'YXZ');
        if (marker) {
          marker.getWorldQuaternion(roll).premultiply(head.copy(ship.quaternion).invert());
          world.quaternion.multiply(roll);
        }
      }
      const fov = lounge.view(dt, elapsed, third, input.rudderAxis) ?? navigate(dt);
      lounge.blend(dt, third);
      surface.trace?.follow(dt, swimmer);
      lane?.animate(dt, local, swimmer.laneSide, avatar.root);
      floats?.animate(dt, swimmer.place === 'swim' ? local : undefined, swimmer.focus, avatar.root);
      if (Math.abs(lens.y - waterLevel) < 0.0012) {
        lens.y = waterLevel + (lens.y >= waterLevel ? 0.0012 : -0.0012);
      }
      camera.position.copy(lens).applyQuaternion(world.quaternion).add(world.position);
      camera.quaternion.copy(world.quaternion).multiply(head.setFromEuler(look));
      const vfov =
        (2 *
          Math.atan(
            Math.tan((fov * Math.PI) / 360) *
              zoom *
              Math.max(1, 1.37 / Math.max(0.62, camera.aspect)),
          ) *
          180) /
        Math.PI;
      const far = space ? 16000 : 360000;
      const gap = Math.abs(lens.y - waterLevel);
      const near = gap < 0.024 ? 0.00038 : gap < 0.19 ? 0.009 : 0.062;
      if (camera.near !== near || camera.far !== far || camera.fov !== vfov) {
        camera.near = near;
        camera.far = far;
        camera.fov = vfov;
        camera.updateProjectionMatrix();
      }
      camera.focus = 6;
      camera.updateMatrixWorld();
      const submerged = lens.y < waterLevel;
      clock?.advance(dt);
      surface.animate(dt, submerged, lens, waterSubject());
      immersion.animate(dt, lens, world.quaternion, camera);
      audio.update(
        dt,
        submerged,
        diving() ? (impact ? dive.impactSpeed : 0) : swimmer.impactSpeed || swimmer.speed,
        impact,
        diving() ? undefined : swimmer.cycle,
      );
      const changed = cut;
      cut = false;
      return changed;
    },
    status() {
      const rest = facingLift() ? undefined : lounge.prompt;
      const action = hall?.action();
      const judgingDive = !!hall && (atEdge() || dive.pose.phase !== 'ready');
      const phase = judgingDive
        ? dive.pose.phase
        : hall?.riding
          ? 'lift'
          : !hall || swimmer.place === 'swim'
            ? 'swim'
            : 'walk';
      const prompt = judgingDive
        ? judging(dive)
        : action
          ? hallPrompt(action)
          : { label: park, detail: move, gamepadDetail: swimPad };
      return {
        views,
        activeView,
        phase: lounge.resting ? 'rest' : phase,
        ...(lounge.resting
          ? { resting: true, travelM }
          : !diving() && {
              travelM,
              depthM: swimmer.depth,
              ...(!rest && (!space || swimmer.place === 'swim') && { stroke: swimmer.cycle.style }),
              pool: poolControls(swimmer, local, !!rest),
            }),
        perspective: third ? 'third' : 'first',
        ...(judgingDive && dive.status()),
        busy: space && (phase === 'flight' || phase === 'water'),
        following: world.visible,
        elapsedSeconds: elapsed,
        prompt: rest ?? prompt,
      };
    },
    orbit(dx, dy) {
      if (lounge.resting) return lounge.orbit(dx * 0.0038 * zoom, dy * 0.0038 * zoom);
      yaw -= dx * 0.0038 * zoom;
      pitch = clamp(pitch - dy * 0.0038 * zoom, -1.45, 1.45);
    },
    zoom(delta) {
      zoom = clamp(zoom * Math.exp(delta * 0.0012), 0.47, 1.34);
    },
    releaseView,
    reset: releaseView,
    rebase() {},
  };
}
