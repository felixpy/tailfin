import {
  MathUtils,
  Quaternion,
  Vector3,
  type Group,
  type Object3D,
  type PerspectiveCamera,
} from 'three/webgpu';
import { liftSight } from '@/plugins/sdk/look-pitch';
import { localized as text } from '@/plugins/sdk/experiences';
import type { ExperienceView } from '@/plugins/sdk';
import { bankX, plunge, type SwingMotion } from './swing-motion';
import { liftDoor } from './swing-panel';
import type { SwingWalker } from './swing-walk';

export const views: readonly ExperienceView[] = [
  { id: 1, label: text('First person', '第一人称', '第一人稱') },
  { id: 2, label: text('Third person', '第三人称', '第三人稱') },
  { id: 3, label: text('Arc view', '弧线侧视', '弧線側視') },
];

const { clamp, lerp, smoothstep } = MathUtils;
const widest = 0.36;

export function swingCamera() {
  const target = new Vector3(),
    offset = new Vector3(),
    up = new Vector3(0, 1, 0),
    lateral = new Vector3(1, 0, 0),
    correction = new Quaternion(),
    orientation = new Quaternion();
  let view = 2;
  let riding = false;
  let followZoom = widest;
  let yaw = 0,
    pitch = 0,
    zoom = 0,
    aimYaw = 0,
    aimPitch = 0,
    aimZoom = 0;

  function select(id: number) {
    if (!views.some((v) => v.id === id)) return false;
    if (riding && view === 2) followZoom = aimZoom;
    view = id;
    yaw = pitch = aimYaw = aimPitch = 0;
    zoom = aimZoom = view === 3 ? Math.log(21 / 680) : riding && view === 2 ? followZoom : 0;
    return true;
  }

  function frame(
    camera: PerspectiveCamera,
    actor: Group,
    ride: SwingMotion,
    nav: SwingWalker,
    dt: number,
    eye?: Object3D,
  ) {
    const { sit, walk, omega } = ride.state;
    const away = !ride.parked();
    if (riding !== away) {
      riding = away;
      followZoom = widest;
      if (view === 2) aimZoom = riding ? followZoom : 0;
    }
    const smooth = dt > 0 ? -Math.expm1(-17 * dt) : 1;
    if (ride.parked() && view !== 3) {
      yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
      aimYaw = aimPitch = 0;
    }
    yaw = lerp(yaw, aimYaw, smooth);
    pitch = lerp(pitch, aimPitch, smooth);
    zoom = lerp(zoom, aimZoom, smooth);
    const scale = Math.exp(zoom);
    const rush = clamp(ride.speed / 114, 0, 1);
    const travel = Math.sign(omega) * smoothstep(ride.speed, 0, 43);
    const slope = -Math.sin(ride.angle);
    const descent = slope * Math.sign(omega) * smoothstep(ride.speed, 0, 23);
    const { swivel, mount, rise } = ride.bar.pose;
    actor.getWorldQuaternion(orientation);
    orientation.multiply(correction.setFromAxisAngle(up, -swivel));
    orientation.multiply(correction.setFromAxisAngle(lateral, -ride.lean));
    offset.set(0, 0, 1).applyQuaternion(orientation);
    orientation.setFromAxisAngle(up, Math.atan2(offset.x, offset.z));
    camera.up.copy(up);
    if (view === 1) {
      if (eye) eye.getWorldPosition(camera.position);
      else actor.localToWorld(camera.position.set(0, 1.61 - 0.276 * sit, -0.11));
      orientation.multiply(correction.setFromAxisAngle(up, swivel));
      const follow = 1 - smoothstep(Math.hypot(yaw, pitch), 0.15, 1.18);
      const aim =
        (1 - smoothstep(Math.abs(pitch), 0.15, 1.1)) *
          (nav.tilt + 0.76 * ride.lean * Math.cos(swivel)) +
        follow * (0.185 * rush - 0.21 * descent);
      const tilt = clamp(aim + pitch * walk, -1.445, 1.395);
      target
        .setFromSphericalCoords(4, Math.PI / 2 - tilt, Math.PI + yaw * walk)
        .applyQuaternion(orientation)
        .add(camera.position);
      camera.near = 0.034;
      camera.fov = clamp((71 + 5 * sit + 11 * rush * rush) * scale, 47, 96);
      camera.focus = 3.6;
    } else if (view === 2) {
      const door =
        (1 - sit) *
        smoothstep(nav.localZ, liftDoor - 4.6, liftDoor - 1.15) *
        smoothstep(-Math.cos(nav.aim), -0.06, 0.96);
      const around = lerp(0.36 * (1 - door), 1.455 - 0.421 * travel, sit) + yaw * walk;
      const elevation = clamp(
        lerp(0.16 - nav.tilt * 0.47, 0.22 + 0.27 * descent - 0.17 * rush, sit) - pitch * walk,
        -0.43 * sit,
        0.98,
      );
      const distance = lerp(
        3.02,
        5.26 - 0.59 * rush + 0.45 * Math.abs(descent) + 0.5 * mount + 0.36 * rise,
        sit,
      );
      offset.setFromSphericalCoords(distance, Math.PI / 2 - elevation, around);
      const nearDock = 1 - smoothstep(ride.drop, 1.4, 7.6);
      const lift = Math.max(0, offset.z - 0.63) * nearDock * sit;
      offset.z -= lift;
      offset.y += lift;
      const center = 1.021 + 0.122 * door + 0.094 * sit + 1.1 * mount + 0.73 * rise;
      target.set(0, center, -0.29 + 0.29 * sit);
      actor.localToWorld(target);
      offset.y = Math.max(offset.y, 0.32 + nearDock * 1.08 - center);
      camera.position.copy(offset).applyQuaternion(orientation).add(target);
      camera.near = 0.06;
      camera.fov = clamp(
        Math.max(
          49 + 6 * door + 9 * rush * rush,
          (2 * Math.atan(0.411 / camera.aspect) * 180) / Math.PI,
        ) * scale,
        36,
        93,
      );
      if (!sit && nav.localZ > liftDoor - 4 && actor.parent) {
        const root = actor.parent;
        const boom = root.worldToLocal(camera.position);
        const stop = -bankX - liftDoor + 0.55;
        if (boom.x < stop) {
          boom.x = stop;
          const clearance = Math.hypot(boom.x - actor.position.x, boom.z - actor.position.z);
          const tuck = 1 - smoothstep(clearance, 0.47, 2.8);
          boom.y = Math.max(boom.y, 1.41 + tuck * 1.38);
          camera.fov = lerp(camera.fov, 83, tuck);
        }
        root.localToWorld(boom);
      }
      camera.focus = camera.position.distanceTo(target);
    } else {
      const canyon = actor.parent!;
      const track = 1 - Math.min(1, scale * scale);
      offset.set(0, 1.13, -0.09).applyQuaternion(actor.quaternion).add(actor.position);
      target.set(0, -0.414 * plunge, 0).lerp(offset, track);
      const dock =
        (1 - smoothstep(ride.drop, 0, 14)) *
        (1 - smoothstep(scale, 0.05, 0.36)) *
        (1 - sit + sit * (1 - smoothstep(ride.state.freeTime, 0, 2.6)));
      camera.position
        .setFromSphericalCoords(
          680 * scale,
          Math.PI / 2 - 0.071 + pitch - 0.144 * dock,
          Math.PI + yaw - 0.387 * dock,
        )
        .add(target);
      canyon.localToWorld(camera.position);
      canyon.localToWorld(target);
      camera.near = 0.085;
      camera.fov = (360 / Math.PI) * Math.atan(Math.max(302, (bankX + 96) / camera.aspect) / 680);
      camera.focus = camera.position.distanceTo(target);
    }
    camera.lookAt(target);
    if (view === 2) liftSight(camera, target, nav.tilt, 1 - sit);
    camera.far = 360000;
    camera.updateProjectionMatrix();
  }
  return {
    get id() {
      return view;
    },
    select,
    frame,
    orbit(dx: number, dy: number) {
      aimYaw -= dx * 0.00366;
      if (view === 1) aimYaw = clamp(aimYaw, -1.87, 1.87);
      if (view === 3) aimYaw = clamp(aimYaw, -0.66, 0.66);
      aimPitch = clamp(
        aimPitch - dy * 0.00366,
        view === 3 ? -0.61 : -1.41,
        view === 3 ? 0.61 : 1.41,
      );
    },
    zoom(delta: number) {
      aimZoom =
        view === 3
          ? clamp(aimZoom + delta * 0.005, -5.08, 0)
          : clamp(aimZoom + delta * 0.0011, -0.38, widest);
    },
  };
}
