import { Euler, MathUtils, type Group, type PerspectiveCamera, type Vector3 } from 'three/webgpu';
import type { ActionPrompt, ExperienceView } from '@/plugins/sdk';
import { localized as text } from '@/plugins/sdk/experiences';
import { Footfalls } from '@/plugins/sdk/footfalls';
import { lockTime, shuttersClosedAt, type ElevatorRide } from './elevator-ride';
import { cabinEye, cabinShots, cabinFov, transitFar } from './elevator-shots';
import type { Visitor } from '../deck/visitor';
import {
  approachStart,
  elevatorChase,
  exteriorId,
  riderClearAt,
  windowArrival,
} from './elevator-chase';
import type { Footprint } from './elevator-model-contact';
import { cabinWalk } from './elevator-walk';

const { clamp } = MathUtils;
export const elevatorViews: readonly ExperienceView[] = [
  { id: 1, label: text('Docking window', '对接舷窗', '對接舷窗') },
  { id: 2, label: text('Journey display', '行程屏', '行程屏') },
  { id: 3, label: text('Panorama window', '全景舷窗', '全景舷窗') },
  { id: 4, label: text('Passenger doors', '乘客舱门', '乘客艙門') },
];

const exterior = { id: exteriorId, label: text('Exterior', '室外跟拍', '室外跟拍') };
const interior = text('Inside cabin', '回到舱内', '回到艙內');
const transitViews = [...elevatorViews, exterior];

const directions = text(
  'A/D  Destination  ·  45 s ride',
  'A/D  选择目的地  ·  行程 45 秒',
  'A/D  選擇目的地  ·  行程 45 秒',
);
const seal = text('Closing doors', '舱门关闭', '艙門關閉');
const transfer = text('Boarding', '正在登舰', '正在登艦');
const docking = text('Docking', '靠站中', '靠站中');
const secured = text('Docked', '已到站', '已到站');

export function elevatorPrompt(ride: ElevatorRide): ActionPrompt {
  const { en, 'zh-CN': cn, 'zh-TW': tw } = ride.stop.name;
  if (!ride.departed) {
    if (!ride.up && !ride.choosing)
      return {
        label: text('Choose a destination', '选择目的地', '選擇目的地'),
        altitudeM: ride.altitude,
      };
    return {
      label: ride.up
        ? text('Ascend to ' + en, '上行至' + cn, '上行至' + tw)
        : ride.selected
          ? text('Descend to ' + en, '下行至' + cn, '下行至' + tw)
          : text('Choose a destination', '选择目的地', '選擇目的地'),
      detail: ride.up
        ? text(
            'Space elevator  ·  45 s to your quarters',
            '太空电梯  ·  45 秒后抵达你的小屋',
            '太空電梯  ·  45 秒後抵達你的小屋',
          )
        : directions,
      ...(!ride.up && {
        gamepadDetail: text(
          'LS ↔ Destination · 45 s ride',
          'LS ↔ 选择目的地 · 行程 45 秒',
          'LS ↔ 選擇目的地 · 行程 45 秒',
        ),
      }),
      altitudeM: ride.altitude,
    };
  }
  const time = ride.remaining + ' s';
  const label = ride.transferReady
    ? transfer
    : ride.arrived
      ? ride.tripTime < lockTime
        ? docking
        : secured
      : ride.moving
        ? text(en + '  ·  ' + time, cn + '  ·  ' + time, tw + '  ·  ' + time)
        : seal;
  const detail =
    ride.arrived || !ride.moving
      ? ride.stop.name
      : text(
          'Time ×60 · WASD walk · Shift run · Drag to look',
          '时间加速 ×60　WASD 行走　Shift 加速　拖动环顾',
          '時間加速 ×60　WASD 行走　Shift 加速　拖曳環顧',
        );
  return {
    label,
    detail,
    ...(ride.moving &&
      !ride.arrived && {
        gamepadDetail: text(
          'Time ×60 · LS walk · RS look · L3 run',
          '时间加速 ×60 · LS 行走 · RS 环顾 · L3 快跑',
          '時間加速 ×60 · LS 行走 · RS 環顧 · L3 快跑',
        ),
      }),
    altitudeM: ride.altitude,
    speedMps: ride.speed,
    distanceM: ride.distanceM,
  };
}

export function elevatorView(footfalls = new Footfalls(), walker?: Visitor, track?: Footprint) {
  const look = new Euler(0, 0, 0, 'YXZ');
  const walk = cabinWalk();
  const chase = elevatorChase();
  let third = true;
  let outside = false;
  let canLeave = false;
  let view = 1,
    yaw: number = cabinShots[0].yaw,
    pitch: number = cabinShots[0].pitch,
    zoom = 1,
    walking = false,
    approach = false,
    cut = false;

  function select(id: number) {
    if (id === exteriorId && canLeave) {
      outside = true;
      chase.reset();
      footfalls.reset();
      cut = true;
      return true;
    }
    const pose = cabinShots[id - 1];
    if (approach || !pose) return false;
    footfalls.reset();
    outside = false;
    view = id;
    yaw = pose.yaw;
    pitch = pose.pitch;
    const side = walker && third && id !== 4 ? 0.78 : 0;
    const aft = walker && third && id === 4 ? 1.13 : 0;
    walk.place(pose.x - side * Math.cos(yaw), pose.z + side * Math.sin(yaw) + aft);
    walker?.reset();
    zoom = 1;
    walking = false;
    cut = true;
    return true;
  }
  return {
    get id() {
      return outside ? exteriorId : view;
    },
    get outside() {
      return outside;
    },
    get views() {
      if (approach) return [];
      return canLeave ? transitViews : elevatorViews;
    },
    get locked() {
      return approach;
    },
    get toggleLabel() {
      return outside ? interior : canLeave && third ? exterior.label : undefined;
    },
    get third() {
      return outside || third;
    },
    toggle() {
      if (approach) return false;
      if (!outside && third && canLeave) return select(exteriorId);
      if (outside) {
        outside = false;
        third = false;
        walker?.reset();
      } else third = !third;
      cut = true;
      return true;
    },
    board() {
      canLeave = false;
      third = true;
      approach = false;
      select(1);
    },
    select,
    orbit(dx: number, dy: number) {
      if (approach || (!dx && !dy)) return;
      if (outside) return chase.orbit(dx, dy);
      const drag = 0.0032 * zoom;
      yaw -= dx * drag;
      pitch = clamp(pitch - dy * drag, -Math.PI / 2, Math.PI / 2);
    },
    zoom(delta: number) {
      if (approach || !delta) return;
      if (outside) return chase.zoom(delta);
      zoom = clamp(zoom * Math.exp(0.00115 * delta), 0.48, 1.2);
    },
    frame(camera: PerspectiveCamera, world: Group, eye: Vector3, ride: ElevatorRide, dt = 0) {
      canLeave = ride.departed && ride.tripTime < approachStart;
      if (outside && ride.tripTime >= windowArrival) {
        approach = false;
        third = false;
        select(1);
        cut = false;
      }
      approach = ride.tripTime >= shuttersClosedAt || (outside && !canLeave);
      if (!outside && !approach && dt > 0 && (ride.strafe || ride.forward || ride.turn))
        walking = true;
      let distance = 0;
      if (!outside && walking && !approach && dt > 0) {
        yaw -= ride.turn * Math.min(0.15, dt) * 1.27;
        distance = walk.step(ride, yaw, dt);
      }
      walker?.advance(dt, distance, walk.foot.x, walk.foot.z, yaw, pitch);
      if (!outside && walking && !approach && dt > 0) {
        const mat = Math.abs(walk.foot.x) < 1.25 && Math.abs(walk.foot.z + 0.2) < 1.18;
        footfalls.advance(distance, dt, mat ? 'rubber' : 'metal', walker?.steps);
      }
      const sway = third && walker ? 0 : footfalls.sway;
      const x = walk.foot.x + sway * Math.cos(yaw);
      const z = walk.foot.z - sway * Math.sin(yaw);
      camera.position.set(x, eye.y + (third && walker ? 0 : footfalls.lift), z);
      look.set(pitch, yaw, 0);
      camera.quaternion.setFromEuler(look);
      camera.focus = view === 2 ? 1.85 : cabinEye.focus;
      const fov = outside
        ? chase.frame(camera, ride.tripTime, walker ? walk.foot : undefined)
        : cabinShots[view - 1]!.fov * zoom;
      if (outside) {
        walker?.show(dt, ride.tripTime < riderClearAt);
      } else walker?.follow(dt, camera.position, camera.quaternion, third);
      if (track && walker)
        track(walk.foot, yaw + walker.steps.bearing, walker.subject() ? walker.steps : undefined);
      camera.position.applyQuaternion(world.quaternion);
      camera.quaternion.premultiply(world.quaternion);

      const vertical = cabinFov(camera.aspect, fov);
      const far = ride.tripTime < shuttersClosedAt ? transitFar : cabinEye.far;
      if (camera.fov !== vertical || camera.near !== cabinEye.near || camera.far !== far) {
        camera.fov = vertical;
        camera.near = cabinEye.near;
        camera.far = far;
        camera.updateProjectionMatrix();
      }
      camera.updateMatrixWorld();
      const changed = cut;
      cut = false;
      return changed;
    },
  };
}
