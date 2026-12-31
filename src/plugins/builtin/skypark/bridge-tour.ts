import { Euler, Group, MathUtils, Matrix4, Quaternion, Vector2, Vector3 } from 'three/webgpu';
import { DisposableBag, type ActionPilot, type VehicleAction } from '@/plugins/sdk';
import { localized as text } from '@/plugins/sdk/experiences';
import { visitor, type Visitor } from '@/plugins/sdk/deck/visitor';
import { Footfalls } from '@/plugins/sdk/footfalls';
import { bridgeCameras } from './bridge-cameras';
import { bridgeDisplayPose } from './bridge-display';
import { bridgeFloorplan } from './bridge-floorplan';
import type { ShipContext } from './spec';

const { clamp, lerp, smootherstep, degToRad, radToDeg } = MathUtils;
const labels = {
  WIDE: text('Exterior', '全船', '全船'),
  FWD: text('Bow', '船首', '船首'),
  DRIVE: text('Drive', '动力舱', '動力艙'),
  DOME: text('Observatory', '观测穹顶', '觀測穹頂'),
  DOWN: text('Below', '下视', '下視'),
};
const inspect = text('View cameras', '查看监控', '查看監控');
const stepBack = text('Step back', '退出监看', '退出監看');
const command = text('Take controls', '返回驾驶位', '返回駕駛位');
const explore = text('Walk the bridge', '驾驶室漫步', '駕駛室漫步');

export function createBridgeTour(ctx: ShipContext, ship: Group) {
  const world = new Group();
  world.name = 'Bridge · watchkeeper';
  world.visible = false;
  const floor = bridgeFloorplan(ctx.id);
  const screen = bridgeDisplayPose(ctx.id);
  const views = bridgeCameras[ctx.id].map(({ code }, index) => ({
    id: index + 1,
    label: labels[code],
  }));
  const focusDistance = screen.height * 2.55;
  const focus = screen.center.clone().addScaledVector(screen.normal, focusDistance);
  const side = Math.sign(screen.center.x);
  const up = new Vector3(0, 1, 0);
  const sight = new Quaternion(),
    aim = new Matrix4();
  const mount = new Matrix4().makeTranslation(...ctx.layout.eye);
  const mountWorld = new Matrix4(),
    inverse = new Matrix4();
  const orientation = new Quaternion(),
    look = new Euler(0, 0, 0, 'YXZ');
  const point = new Vector3(),
    last = new Vector3();
  const gait = new Vector2(),
    input = new Vector2();
  const feet = new Footfalls();
  let channel = 0,
    elapsedSeconds = 0,
    turn = 0,
    blend = 0,
    lens = 64;
  let focused = false,
    cut = false,
    third = true;
  let walker: Visitor | undefined;
  let resources: DisposableBag | undefined;

  function canInspect() {
    const x = point.x - screen.center.x,
      z = point.z - screen.center.z;
    return !atHelm() && z > 0.24 && z < -screen.center.z + 0.94 && Math.abs(x) < 1.15;
  }
  function atHelm() {
    return point.z > 0.13 && Math.hypot(point.x, point.z - 0.43) < 0.64;
  }
  function stop() {
    input.setScalar(0);
    gait.setScalar(0);
    turn = 0;
  }
  function selectView(id: number) {
    if (!focused || !views.some((view) => view.id === id)) return false;
    channel = id - 1;
    return true;
  }
  function cycle(direction: 'left' | 'right') {
    channel = (channel + views.length + (direction === 'right' ? 1 : -1)) % views.length;
  }
  const pilot: ActionPilot = {
    position: new Vector3(),
    velocity: new Vector3(),
    locomotion: 'walk',
    photoSubject: () => (focused ? undefined : walker?.subject()),
    control({ pitchAxis, rollAxis, rudderAxis, sprint }) {
      if (focused || blend > 0) return;
      input
        .set(rollAxis, pitchAxis)
        .clampLength(0, 1)
        .multiplyScalar(sprint ? 3.3 : 1.65);
      turn = rudderAxis;
    },
    button(cmd, pressed) {
      if (focused && (cmd === 'left' || cmd === 'right')) {
        if (pressed) cycle(cmd);
        return true;
      }
      if (focused && cmd === 'back') {
        if (pressed) focused = false;
        return true;
      }
      if (focused || cmd !== 'perspective') return false;
      if (pressed) {
        third = !third;
        cut = true;
      }
      return true;
    },
  };
  function followShip() {
    ship.getWorldQuaternion(orientation);
    mountWorld.multiplyMatrices(ship.matrixWorld, mount);
    world.matrix.copy(mountWorld);
    if (world.parent) {
      world.parent.updateWorldMatrix(true, false);
      world.matrix.premultiply(inverse.copy(world.parent.matrixWorld).invert());
    }
    world.matrix.decompose(world.position, world.quaternion, world.scale);
    world.matrixWorldNeedsUpdate = true;
    pilot.position.copy(point).applyMatrix4(mountWorld);
  }
  function walk(dt: number) {
    look.y -= turn * dt * 1.55;
    last.copy(point);
    const c = Math.cos(look.y),
      s = Math.sin(look.y);
    const response = input.lengthSq() ? 18 : 32;
    const gain = -Math.expm1(-response * dt);
    const right = input.x * dt + (gait.x - input.x) * (gain / response);
    const forward = input.y * dt + (gait.y - input.y) * (gain / response);
    gait.lerp(input, gain);
    floor.move(point, right * c - forward * s, -forward * c - right * s);
    point.y = floor.floor(point.x, point.z) + 1.65;
    pilot.velocity.subVectors(point, last);
    const distance = pilot.velocity.length();
    if (dt > 0) pilot.velocity.divideScalar(dt);
    walker?.advance(dt, distance, point.x, point.z, look.y, look.x);
    feet.advance(distance, dt, 'metal', walker?.steps);
  }
  function release() {
    if (!world.visible) return;
    world.visible = false;
    world.clear();
    walker = undefined;
    resources?.dispose();
    resources = undefined;
    focused = false;
    blend = 0;
    stop();
    feet.reset();
    pilot.velocity.setScalar(0);
  }
  ctx.bag.add(release);

  const action = {
    id: 'primary',
    world,
    get inputCue() {
      if (focused) return 'camera-' + channel;
      return canInspect() ? 'inspect' : atHelm() ? 'helm' : undefined;
    },
    get following() {
      return world.visible;
    },
    get atReturnDoor() {
      return world.visible && Math.abs(point.x) < 0.85 && point.z > 1.13;
    },
    get pilot() {
      return world.visible ? pilot : undefined;
    },
    get shadowFocus() {
      return world.visible ? pilot.position : undefined;
    },
    shadowHalfExtentM: 9,
    trigger(_follow, arrival) {
      if (world.visible) {
        if (focused || canInspect()) {
          stop();
          focused = !focused;
        } else if (atHelm()) release();
        else return false;
        return true;
      }
      if (ctx.bag.isDisposed) return false;
      const bag = new DisposableBag();
      try {
        walker = visitor({ ...ctx, bag }, world, {
          floor: floor.floor(0, 0),
          shoulder: [side * 0.96, 0.245, 1.62],
          ceiling: 1.48,
          clear: (x, z) => floor.clear(x, z, 0.095),
        });
      } catch (error) {
        world.clear();
        bag.dispose();
        throw error;
      }
      resources = bag;
      if (arrival === 'lift') point.set(floor.spawn[0], 0, 1.07);
      else point.set(floor.spawn[0], 0, floor.spawn[1]);
      elapsedSeconds = 0;
      world.visible = cut = third = true;
      look.set(-0.1, 0, 0);
      lens = 64;
      followShip();
      return true;
    },
    selectView,
    step(dt, carrier, _wind, camera) {
      if (!world.visible) return false;
      elapsedSeconds += dt;
      walk(dt);
      followShip();
      pilot.velocity.applyQuaternion(orientation).add(carrier);
      blend = clamp(blend + ((focused ? 1 : -1) * dt) / 0.38, 0, 1);
      const t = smootherstep(blend, 0, 1);
      camera.position.copy(point);
      if (!third) {
        camera.position.x += feet.sway * Math.cos(look.y);
        camera.position.y += feet.lift;
        camera.position.z -= feet.sway * Math.sin(look.y);
      }
      camera.quaternion.setFromEuler(look);
      if (t < 1) walker?.follow(dt, camera.position, camera.quaternion, third);
      if (third && t >= 0.64) walker?.show(0, false);
      if (t > 0) {
        camera.position.lerp(focus, t);
        if (third) {
          const x = camera.position.x + side * 2.15 * t * (1 - t);
          camera.position.x = side * Math.min(side * x, 2.08);
        }
        sight.setFromRotationMatrix(aim.lookAt(camera.position, screen.center, up));
        camera.quaternion.slerp(sight, t);
      }
      camera.position.applyMatrix4(mountWorld);
      camera.quaternion.premultiply(orientation);
      const aspect = Math.max(0.5, camera.aspect);
      const wide = Math.tan(degToRad(lens) * 0.5) * Math.max(1, 1.38 / aspect);
      const tight = (0.6 * Math.max(screen.height, screen.width / aspect)) / focusDistance;
      const angle = radToDeg(2 * Math.atan(lerp(wide, tight, t)));
      if (camera.near !== 0.035 || camera.far !== 360000 || angle !== camera.fov) {
        camera.near = 0.035;
        camera.far = 360000;
        camera.fov = angle;
        camera.updateProjectionMatrix();
      }
      camera.focus = lerp(4.2, focusDistance, t);
      camera.updateMatrixWorld();
      const changed = cut;
      cut = false;
      return changed;
    },
    status() {
      const helm = atHelm(),
        nearby = canInspect();
      return {
        phase: focused ? 'monitor' : 'bridge',
        following: world.visible,
        busy: false,
        elapsedSeconds,
        ...(focused
          ? { views, activeView: channel + 1 }
          : { perspective: third ? ('third' as const) : ('first' as const) }),
        prompt: focused
          ? { label: stepBack }
          : nearby
            ? { label: inspect }
            : helm
              ? { label: command }
              : { label: explore, passive: true },
      };
    },
    orbit(dx, dy) {
      if (focused || blend > 0) return;
      look.y -= dx * lens * 0.000047;
      look.x = clamp(look.x - dy * lens * 0.000047, -1.45, 1.45);
    },
    zoom(delta) {
      if (!focused && !blend) lens = clamp(lens * Math.exp(delta * 0.0013), 28, 84);
    },
    rebase() {},
    releaseView: release,
    reset: release,
  } satisfies VehicleAction;

  return {
    action,
    cycle,
    sound: feet.wrap(),
    get focused() {
      return focused || blend > 0;
    },
    get channel() {
      return channel;
    },
    get view() {
      return bridgeCameras[ctx.id][channel]!;
    },
  };
}
