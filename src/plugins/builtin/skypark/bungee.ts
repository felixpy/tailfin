import { Group, MathUtils, Quaternion, Vector3 } from 'three/webgpu';
import type {
  ActionPilot,
  ActionPrompt,
  ExperienceView,
  LocalizedText,
  MotionControls,
  VehicleAction,
  VehicleSound,
} from '@/plugins/sdk';
import { isAtDeckReturn } from './deck-return';
import { bungeeCamera } from './bungee-camera';
import { deckLength, liftDoor, minClearance, stance } from './bungee-bed';
import { createFall, result, type Fall } from './bungee-motion';
import { bungeePlatform } from './bungee-platform';
import { bungeeRider } from './bungee-rider';
import { bungeeSound } from './bungee-sound';
import type { ShipContext } from './spec';

function text(en: string, zh: string, tw: string, ja: string, ko: string): LocalizedText {
  return { en, 'zh-CN': zh, 'zh-TW': tw, ja, ko };
}
const views: readonly ExperienceView[] = [
  { id: 1, label: text('Helmet', '头盔', '頭盔', 'ヘルメット', '헬멧') },
  { id: 2, label: text('Chase', '跟拍', '跟拍', '追従', '추적') },
  { id: 3, label: text('Wide', '全景', '全景', '全景', '전체') },
];
const launch = text('Jump', '起跳', '起跳', 'ジャンプ', '점프');
const steer = text(
  'Automatic wall run · Try a trick in the air',
  '自动沿墙回弹 · 腾空时可做花式',
  '自動沿牆回彈 · 騰空時可做花式',
  '自動で壁走り · 空中でトリック',
  '자동 벽 달리기 · 공중에서 트릭',
);
const home = text('Return to deck', '回到跳台', '回到跳臺', '台に戻る', '발판으로 돌아가기');
const walk = text(
  'Walk to the lit doors beneath the deck',
  '走向跳台下方的发光双门',
  '走向跳臺下方的發光雙門',
  '台の下の光る扉へ',
  '발판 아래 빛나는 문으로 걸어가세요',
);
const again = text('Jump again', '再次起跳', '再次起跳', 'もう一度', '다시 점프');
const landed = text(
  'Back on the launch deck',
  '成功落回跳台',
  '成功落回跳臺',
  '発射台に着地',
  '발판 착지 성공',
);
const low = text(
  'Waiting for ground clearance',
  '等待足够离地高度',
  '等待足夠離地高度',
  '高度を確保中',
  '안전 고도 대기 중',
);

const idle: MotionControls = {
  rollAxis: 0,
  pitchAxis: 0,
  rudderAxis: 0,
  throttleAxis: 0,
  level: false,
};
function prompt(state: Fall, altitudeM: number): ActionPrompt {
  const { phase } = state;
  if (state.running) return { label: home };
  if (phase === 'deck' || phase === 'complete') {
    if (altitudeM < minClearance) return { label: low, altitudeM };
    if (phase === 'deck') return { label: launch, detail: steer, altitudeM };
    return {
      label: again,
      ...(state.returned ? {} : { detail: landed }),
      dropM: state.drop,
      maxSpeedMps: state.peak,
    };
  }
  if (phase === 'net') return state.atExit ? { label: home } : { label: home, detail: walk };
  return { label: home };
}

function build(ctx: ShipContext, world: Group) {
  const { platform, update } = bungeePlatform(ctx);
  const rider = bungeeRider(ctx);
  world.add(platform, rider.root);
  return { update, rider };
}

export function createBungee(
  ctx: ShipContext,
  ship: Group,
  random = Math.random,
): VehicleAction & { sound: VehicleSound } {
  const world = new Group();
  world.visible = false;
  world.name = 'Skybound trampoline';
  const mount = new Group();
  const exit = ctx.layout.exits[0];
  mount.position.fromArray(exit.origin);
  mount.rotation.y = exit.yawRad;
  mount.translateZ(-deckLength);
  ship.add(mount);
  const camera = bungeeCamera();
  const wind = new Vector3(),
    inverse = new Quaternion();
  let rig: ReturnType<typeof build> | undefined;
  let motion = createFall(random);
  let controls = idle,
    altitude = 0,
    cut = false;
  const command = { ...idle };
  function heading() {
    const { phase, returned, netYaw } = motion.state;
    const atTop = camera.view === 1 && phase === 'complete' && !returned;
    return camera.heading + (atTop ? Math.PI : netYaw);
  }

  function setView(id: number) {
    if (!world.visible || !views.some((view) => view.id === id)) return false;
    camera.set(id);
    cut = true;
    return true;
  }
  const pilot: ActionPilot = {
    photoSubject: () => pilot.position,
    locomotion: 'walk',
    get tricks() {
      return !motion.state.standing && motion.state.phase !== 'net' && !motion.state.stopping;
    },
    position: new Vector3(),
    velocity: new Vector3(),
    control(input) {
      controls = input;
    },
    button(key, pressed) {
      if (!world.visible) return false;
      if (key === 'technique' || key === 'trickLeft') {
        motion.technique(pressed, key === 'trickLeft' ? 'left' : 'right');
      } else if (key === 'absorb') {
        if (pressed) motion.stop();
      } else if (key === 'perspective') {
        if (pressed) setView(camera.view === 1 ? 2 : 1);
      } else return false;
      return true;
    },
  };

  function origin() {
    mount.getWorldPosition(world.position);
    mount.getWorldQuaternion(world.quaternion);
  }
  function locate() {
    const p = pilot.position
      .copy(motion.state.position)
      .applyQuaternion(world.quaternion)
      .add(world.position);
    const ground = ctx.sampleElevation(p.x, p.z);
    altitude = p.y - stance - (Number.isFinite(ground) ? Math.max(0, ground) : 0);
  }
  function releaseView() {
    if (!world.visible) return;
    world.visible = false;
    controls = idle;
    camera.reset();
    motion = createFall(random);
    cut = true;
  }
  return {
    id: 'primary',
    world,
    sound: bungeeSound({
      get state() {
        return motion.state;
      },
      get active() {
        return world.visible;
      },
      get view() {
        return camera.view;
      },
    }),
    get following() {
      return world.visible;
    },
    get pilot() {
      return world.visible ? pilot : undefined;
    },
    get shadowFocus() {
      return world.visible ? pilot.position : undefined;
    },
    get shadowHalfExtentM() {
      return camera.view === 3 ? 21 : 8;
    },
    get atReturnDoor() {
      const { phase, running, landing, position } = motion.state;
      return (
        world.visible &&
        (phase === 'deck' || phase === 'complete') &&
        !running &&
        !landing &&
        isAtDeckReturn(position.x, position.z - deckLength)
      );
    },
    trigger(_follow, arrival) {
      if (!world.visible) {
        rig ??= build(ctx, world);
        if (arrival === 'lift') motion.state.position.z = liftDoor - 2.92;
        origin();
        locate();
        cut = world.visible = true;
        return true;
      }
      const { state } = motion;
      if (state.standing && !state.running && state.phase !== 'net') return motion.jump(altitude);
      motion.home();
      controls = idle;
      camera.set(camera.view);
      cut = true;
      locate();
      return true;
    },
    selectView: setView,
    step(dt, carrier, breeze, lens) {
      if (world.visible && rig) {
        origin();
        wind.set(breeze.x, 0, breeze.z).applyQuaternion(inverse.copy(world.quaternion).invert());
        wind.x = MathUtils.clamp(wind.x * 0.018, -0.37, 0.37);
        wind.z = MathUtils.clamp(wind.z * 0.018, -0.37, 0.37);
        const bearing = heading();
        const c = Math.cos(bearing),
          s = Math.sin(bearing);
        Object.assign(command, controls);
        command.sprint = !!controls.sprint;
        command.rollAxis = c * controls.rollAxis - s * controls.pitchAxis;
        command.pitchAxis = s * controls.rollAxis + c * controls.pitchAxis;
        motion.step(dt, command, wind);
        const { state } = motion;
        locate();
        pilot.velocity.copy(state.velocity).applyQuaternion(world.quaternion).add(carrier);
        rig.update(state);
        rig.rider.pose(state, camera.view === 1, heading());
        camera.frame(lens, world, state, rig.rider.root.quaternion, dt);
      }
      const changed = cut;
      cut = false;
      return changed;
    },
    status() {
      const { state } = motion;
      return {
        phase: world.visible ? state.phase : 'cruise',
        following: world.visible,
        busy: world.visible && altitude < minClearance && state.standing && state.phase !== 'net',
        elapsedSeconds: state.time,
        views,
        activeView: camera.view,
        perspective: camera.view === 1 ? 'first' : 'third',
        trampoline: result(state),
        rhythm: motion.rhythm.view,
        prompt: prompt(state, altitude),
      };
    },
    rebase(reproject) {
      if (!world.visible) return;
      for (const p of [world.position, pilot.position]) {
        const at = reproject(p.x, p.z);
        p.x = at.x;
        p.z = at.z;
      }
    },
    releaseView,
    reset: releaseView,
    orbit: camera.orbit,
    zoom: camera.zoom,
  };
}
