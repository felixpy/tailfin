import { Euler, Group, MathUtils, Matrix4, Quaternion, Vector2, Vector3 } from 'three/webgpu';
import {
  DisposableBag,
  type ActionPilot,
  type ExperienceView,
  type VehicleAction,
  type VehicleSound,
} from '@/plugins/sdk';
import { localized as text } from '@/plugins/sdk/experiences';
import { visitor, type Visitor } from '@/plugins/sdk/deck/visitor';
import { Footfalls } from '@/plugins/sdk/footfalls';
import { galleryArc, liftBank, promenade } from './promenade-layout';
import { createPromenadeRooms } from './promenade-rooms';
import type { ShipContext } from './spec';

const { clamp, degToRad } = MathUtils;
const lower = degToRad(galleryArc.first) + galleryArc.clearance / promenade.inside;
const upper = degToRad(galleryArc.last) - galleryArc.clearance / promenade.inside;
const eye = promenade.floor + 1.61;
const pace = 1.68;
const liftStop = promenade.inside + 1.035;
const acrossLift = (angle: number) => Math.abs(angle - liftBank.center) * promenade.inside;
const innerLimit = (angle: number) =>
  MathUtils.lerp(liftStop, 88.4, MathUtils.smoothstep(acrossLift(angle), 3.04, 5.51));
const enter = text('Promenade', '环廊漫步', '環廊漫步');
const leave = text('Return to ship', '返回飞行器', '返回飛行器');
const move = text(
  'WASD walk · Shift run · Drag to look',
  'WASD 行走　Shift 加速　拖动环顾',
  'WASD 行走　Shift 加速　拖曳環顧',
);

const pad = text(
  'LS walk · RS look · L3 run',
  'LS 行走 · RS 环顾 · L3 快跑',
  'LS 行走 · RS 環顧 · L3 快跑',
);

const stations = [
  { id: 1, label: enter, degrees: 62.66, radius: 89.45, bearing: 0.15, pitch: -0.012, fov: 66 },
  {
    id: 2,
    label: text('Panorama', '全景窗', '全景窗'),
    degrees: 64.2,
    radius: 91.55,
    bearing: 1.79,
    pitch: -0.142,
    fov: 61,
  },
  {
    id: 3,
    label: text('Lounge', '休息舱', '休息艙'),
    degrees: galleryArc.lounge - 1.05,
    radius: 91.72,
    bearing: -1.305,
    pitch: -0.004,
    fov: 56,
  },
  {
    id: 4,
    label: text('Cloud deck', '俯看云海', '俯看雲海'),
    degrees: 71,
    radius: 91.92,
    bearing: 1.1,
    pitch: -0.45,
    fov: 61,
  },
  {
    id: 5,
    label: text('Refreshments', '茶水台', '茶水臺'),
    degrees: galleryArc.pantry + 0.58,
    radius: 90.55,
    bearing: -1.777,
    pitch: -0.072,
    fov: 51,
  },
] as const;
const views: readonly ExperienceView[] = stations.map(({ id, label }) => ({ id, label }));

export function createPromenade(
  ctx: ShipContext,
  ship: Group,
): VehicleAction & { sound: VehicleSound } {
  const world = new Group();
  world.name = 'Nadir · promenade furnishings';
  world.visible = false;
  const inverse = new Matrix4();
  const orientation = new Quaternion();
  const look = new Euler(0, 0, 0, 'YXZ');
  const input = new Vector2();
  const gait = new Vector2();
  const target = new Vector2();
  const stride = new Vector2();
  const footfalls = new Footfalls();
  let rooms: DisposableBag | undefined;
  let walker: Visitor | undefined;
  let third = true;
  let station: (typeof stations)[number] = stations[0];
  let angle = 0,
    radius = 0,
    bearing = 0,
    pitch = 0,
    fov = 0;
  let elapsed = 0,
    travelM = 0,
    followCarpet = false,
    turnInput = 0,
    cut = false;

  const pilot: ActionPilot = {
    locomotion: 'walk',
    position: new Vector3(),
    velocity: new Vector3(),
    button(cmd, pressed) {
      if (cmd !== 'perspective') return false;
      if (pressed) {
        third = !third;
        cut = true;
      }
      return true;
    },
    photoSubject: () => walker?.subject(),
    control({ pitchAxis, rollAxis, rudderAxis, sprint }) {
      input
        .set(pitchAxis, rollAxis)
        .clampLength(0, 1)
        .multiplyScalar(sprint ? 3.85 : pace);
      turnInput = rudderAxis;
    },
  };

  function walk(dt: number) {
    if (turnInput) followCarpet = false;
    bearing -= turnInput * dt * 1.52;
    const course = followCarpet ? 0 : bearing;
    const c = Math.cos(course),
      s = Math.sin(course);
    target.set(input.x * c + input.y * s, input.x * s - input.y * c);
    const response = input.lengthSq() ? 18 : 32;
    const gain = -Math.expm1(-response * dt);
    stride
      .subVectors(gait, target)
      .multiplyScalar(gain / response)
      .addScaledVector(target, dt);
    gait.lerp(target, gain);
    if (!input.lengthSq() && gait.lengthSq() < 1e-6) gait.setScalar(0);
    const desired = clamp(radius + stride.y, liftStop, 92.2);
    const mean = (radius + desired) * 0.5;
    const aim = angle + stride.x / mean;
    const taken = clamp(aim, lower, upper);
    const next = Math.max(desired, innerLimit(taken));
    if (next !== radius + stride.y) gait.y = 0;
    if (aim !== taken) gait.x = 0;
    const travelled = Math.hypot((taken - angle) * (next + radius) * 0.5, next - radius);
    travelM += travelled;

    angle = taken;
    radius = next;
    return travelled;
  }

  function follow() {
    ship.getWorldQuaternion(orientation);
    world.matrix.copy(ship.matrixWorld);
    if (world.parent) {
      world.parent.updateWorldMatrix(true, false);
      world.matrix.premultiply(inverse.copy(world.parent.matrixWorld).invert());
    }
    world.matrix.decompose(world.position, world.quaternion, world.scale);
    world.matrixWorldNeedsUpdate = true;
    pilot.position
      .set(radius * Math.sin(angle), eye, -radius * Math.cos(angle))
      .applyMatrix4(ship.matrixWorld);
  }

  function selectView(id: number, fromLift = false) {
    const view = stations.find((item) => item.id === id);
    if (!world.visible || !view) return false;
    station = view;
    followCarpet = !fromLift && view === stations[0];
    angle = fromLift
      ? liftBank.center - liftBank.doorOffset / promenade.inside
      : degToRad(view.degrees);
    radius = fromLift ? promenade.inside + 1.925 : view.radius;
    bearing = fromLift ? 0.815 : view.bearing;
    pitch = fromLift ? -0.082 : view.pitch;
    fov = view.fov;
    turnInput = 0;
    gait.setScalar(0);
    input.setScalar(0);
    footfalls.reset();
    walker?.reset();
    follow();
    cut = true;
    return true;
  }

  function releaseView() {
    if (!world.visible) return;
    world.visible = false;
    world.clear();
    walker = undefined;
    rooms?.dispose();
    rooms = undefined;
    pilot.velocity.setScalar(0);
    footfalls.reset();
    elapsed = 0;
    travelM = 0;
    cut = true;
  }
  ctx.bag.add(releaseView);

  return {
    id: 'primary',
    world,
    sound: footfalls.wrap(),
    get following() {
      return world.visible;
    },
    get atReturnDoor() {
      return (
        world.visible &&
        radius < 87.87 &&
        acrossLift(angle) <= liftBank.doorOffset + liftBank.doorWidth * 0.5
      );
    },
    get pilot() {
      return world.visible ? pilot : undefined;
    },
    get shadowFocus() {
      return world.visible ? pilot.position : undefined;
    },
    shadowHalfExtentM: 18,
    trigger(_follow, arrival) {
      if (world.visible) {
        releaseView();
        return true;
      }
      if (ctx.bag.isDisposed) return false;
      rooms = new DisposableBag();
      try {
        const local = { ...ctx, bag: rooms };
        world.add(createPromenadeRooms(local, ctx));
        walker = visitor(local, world, {
          floor: promenade.floor,
          shoulder: [0.59, 0.255, 2.65],
          ceiling: promenade.ceiling,
          clear(x, z) {
            const r = Math.hypot(x, z);
            const theta = Math.atan2(x, -z);
            return (
              r >= innerLimit(theta) - 0.49 &&
              r <= 92.46 &&
              theta >= lower - 0.006 &&
              theta <= upper + 0.006
            );
          },
        });
      } catch (error) {
        rooms.dispose();
        rooms = undefined;
        throw error;
      }
      world.visible = third = true;
      return selectView(1, arrival === 'lift');
    },
    selectView,
    step(dt, carrier, _wind, camera) {
      if (world.visible) {
        elapsed += dt;
        const distance = dt > 0 ? walk(dt) : 0;
        follow();
        const c = Math.cos(angle),
          s = Math.sin(angle);
        pilot.velocity
          .set(gait.x * c + gait.y * s, 0, gait.x * s - gait.y * c)
          .applyQuaternion(orientation)
          .add(carrier);
        look.set(pitch, bearing - angle - Math.PI / 2, 0);
        const x = radius * s,
          z = -radius * c;
        walker?.advance(dt, distance, x, z, look.y, pitch);
        if (dt > 0)
          footfalls.advance(
            distance,
            dt,
            radius >= 87.894 && radius < 90.776 ? 'carpet' : 'tile',
            walker?.steps,
          );
        const sway = third ? 0 : footfalls.sway;
        camera.position.set(
          x + sway * Math.cos(look.y),
          eye + (third ? 0 : footfalls.lift),
          z - sway * Math.sin(look.y),
        );
        camera.quaternion.setFromEuler(look);
        walker?.follow(dt, camera.position, camera.quaternion, third);
        camera.position.applyMatrix4(ship.matrixWorld);
        camera.quaternion.premultiply(orientation);
        const vertical =
          2 *
          Math.atan(Math.tan(degToRad(fov) / 2) * Math.max(1, 1.38 / Math.max(0.6, camera.aspect)));
        const vfov = MathUtils.radToDeg(vertical);
        if (camera.fov !== vfov || camera.near !== 0.035 || camera.far !== 360000) {
          camera.near = 0.035;
          camera.far = 360000;
          camera.fov = vfov;
          camera.updateProjectionMatrix();
        }
        camera.focus = 5;
        camera.updateMatrixWorld();
      }
      const changed = cut;
      cut = false;
      return changed;
    },
    status() {
      const following = world.visible;
      const stop = stations.find(
        (v) =>
          v.id > 1 && Math.hypot((degToRad(v.degrees) - angle) * radius, v.radius - radius) < 1.35,
      );
      const overlook = stop && (['panorama', 'lounge', 'cloudDeck', 'tea'] as const)[stop.id - 2];
      return {
        following,
        travelM,
        ...(overlook && { overlook }),
        busy: false,
        elapsedSeconds: elapsed,
        phase: following ? 'promenade' : 'cruise',
        ...(following && {
          views,
          perspective: third ? ('third' as const) : ('first' as const),
          activeView: station.id,
          atWindow: radius >= 91.5,
        }),
        prompt: following ? { label: leave, detail: move, gamepadDetail: pad } : { label: enter },
      };
    },
    orbit(dx, dy) {
      if (dx) followCarpet = false;
      bearing -= dx * fov * 0.000047;
      pitch = clamp(pitch - dy * fov * 0.000047, -1.54, 1.54);
    },
    zoom(delta) {
      fov = clamp(fov * Math.exp(delta * 0.0013), 26, 84);
    },
    rebase() {},
    releaseView,
    reset: releaseView,
  };
}
