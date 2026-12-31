import { Group, Quaternion, Vector3 } from 'three/webgpu';
import type {
  ActionPilot,
  ActionPrompt,
  ExperienceView,
  VehicleAction,
  VehicleSound,
} from '@/plugins/sdk';
import { localized as text } from '@/plugins/sdk/experiences';
import { createShaft } from '@/plugins/sdk/pool/shaft';
import { createSurface, waterLevel } from '@/plugins/sdk/pool/surface';
import { createImmersion } from '@/plugins/sdk/pool/immersion';
import { createPoolSound } from '@/plugins/sdk/pool/ambience';
import { depthBerths } from './pool-berths';
import { breathHold, type Freediver } from './freedive-motion';
import { diveCamera } from './freedive-camera';
import { diveGuide } from './freedive-guide';
import { freediveSwimmer } from './freedive-swimmer';
import type { ShipContext } from './spec';

const views: readonly ExperienceView[] = [
  { id: 1, label: text('Mask', '第一人称', '第一人稱') },
  { id: 2, label: text('Track', '跟拍', '跟拍') },
  { id: 3, label: text('Window', '侧窗', '側窗') },
  { id: 4, label: text('Deep shaft', '深井', '深井') },
];
const leave = text('Leave dive', '返回飞行器', '返回飛行器');
const retry = text('Dive again', '再潜一次', '再潛一次');
const detail = text(
  'WASD move · C dive · R rise · Shift sprint',
  'WASD 移动 · C 下潜 · R 上浮 · Shift 加速',
  'WASD 移動 · C 下潛 · R 上浮 · Shift 加速',
);
const gamepadDetail = text(
  'LS move · RS look · LT dive · RT rise',
  'LS 移动 · RS 转头 · LT 下潜 · RT 上浮',
  'LS 移動 · RS 轉頭 · LT 下潛 · RT 上浮',
);
function prompt(s: Freediver): ActionPrompt {
  if (s.phase === 'complete') {
    const time = s.elapsed.toFixed(1) + ' s';
    return {
      label: retry,
      detail: text(
        '30 m round trip · ' + time,
        '30 米往返完成 · ' + time,
        '30 公尺往返完成 · ' + time,
      ),
    };
  }
  return { label: leave, detail, gamepadDetail, speedMps: s.velocity.length() };
}

export function createFreedive(
  ctx: ShipContext,
  ship: Group,
): VehicleAction & { sound: VehicleSound } {
  const world = new Group();
  world.name = 'Freediving well';
  world.visible = false;
  const { origin, yaw } = depthBerths[ctx.id];
  const offset = new Vector3().fromArray(origin);
  const orientation = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw);
  const shaft = ship.getObjectByName('Dive shaft shell');
  let previousVisible = false;
  const glass = createShaft(ctx);
  const surface = createSurface(ctx, true);
  const medium = createImmersion(ctx, true);
  const line = diveGuide(ctx, waterLevel);
  const swimmer = freediveSwimmer(ctx);
  world.add(glass, line.root, swimmer.root, surface.mesh);
  const audio = createPoolSound();
  const motion = breathHold(waterLevel);
  const s = motion.state;
  const lens = diveCamera(waterLevel);
  const steering = { pitchAxis: 0, rollAxis: 0, rudderAxis: 0, throttleAxis: 0, sprint: false };
  let cut = false;
  const pilot: ActionPilot = {
    locomotion: 'swim',
    waterVolume: medium.volume,
    position: new Vector3(),
    velocity: new Vector3(),
    control(input) {
      steering.pitchAxis = input.pitchAxis;
      steering.rollAxis = input.rollAxis;
      steering.rudderAxis = input.rudderAxis;
      steering.throttleAxis = input.throttleAxis;
      steering.sprint = !!input.sprint;
    },
  };
  function place() {
    world.quaternion.multiplyQuaternions(ship.quaternion, orientation);
    world.position.copy(offset).applyQuaternion(ship.quaternion).add(ship.position);
    pilot.position.copy(s.eye).applyQuaternion(world.quaternion).add(world.position);
  }
  function clear() {
    steering.pitchAxis = steering.rollAxis = steering.rudderAxis = 0;
    steering.throttleAxis = 0;
    steering.sprint = false;
    pilot.velocity.setScalar(0);
    motion.reset();
    lens.reset();
  }
  function releaseView() {
    if (!world.visible) return;
    world.visible = false;
    if (shaft) shaft.visible = previousVisible;
    clear();
    cut = true;
  }
  function trigger() {
    if (!world.visible) {
      clear();
      if (shaft) {
        previousVisible = shaft.visible;
        shaft.visible = false;
      }
      world.visible = cut = true;
      place();
    } else if (s.phase === 'complete') {
      motion.rearm();
    } else releaseView();
    return true;
  }
  return {
    id: 'primary',
    world,
    sound: audio.sound,
    trigger,
    releaseView,
    reset: releaseView,
    get following() {
      return world.visible;
    },
    get pilot() {
      return world.visible ? pilot : undefined;
    },
    get shadowFocus() {
      return world.visible ? world.position : undefined;
    },
    get shadowHalfExtentM() {
      return Math.min(36, Math.max(14.5, s.depth + 6));
    },
    selectView(id) {
      if (!world.visible || !lens.select(id)) return false;
      cut = true;
      return true;
    },
    step(dt, carrier, _wind, camera) {
      if (world.visible) {
        const under = s.eye.y < waterLevel;
        lens.turn(dt, steering.rudderAxis);
        motion.step(dt, steering, lens.bearing, lens.tilt);
        place();
        pilot.velocity.copy(s.velocity).applyQuaternion(world.quaternion).add(carrier);
        lens.frame(camera, world, s, dt);
        swimmer.root.visible = lens.view !== 3 || s.eye.distanceToSquared(lens.local) > 1;
        swimmer.pose(s, lens.view === 1, lens.bearing, lens.tilt);
        line.animate(s, dt);
        glass.advanceClock(dt);
        const submerged = lens.local.y < waterLevel;
        const wet = s.eye.y < waterLevel;
        if (under !== wet || (s.depth < 0.32 && s.clock % 1.39 < dt))
          surface.disturb(s.eye.x, s.eye.z);
        surface.animate(dt, submerged, lens.local);
        medium.animate(dt, lens.local, world.quaternion, camera);
        audio.update(dt, submerged, s.velocity.length(), false);
      }
      const changed = cut;
      cut = false;
      return changed;
    },
    status() {
      return {
        phase: world.visible ? s.phase : 'cruise',
        busy: false,
        following: world.visible,
        elapsedSeconds: s.elapsed,
        views,
        activeView: lens.view,
        prompt: prompt(s),
        depthM: s.depth,
        maxDepthM: s.maxDepth,
      };
    },
    orbit: lens.orbit,
    zoom: lens.zoom,
    rebase(reproject) {
      if (!world.visible) return;
      for (const point of [world.position, pilot.position]) {
        const shifted = reproject(point.x, point.z);
        point.x = shifted.x;
        point.z = shifted.z;
      }
    },
  };
}
