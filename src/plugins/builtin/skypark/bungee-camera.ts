import {
  Box3,
  MathUtils,
  Ray,
  Vector3,
  type PerspectiveCamera,
  type Quaternion,
  type Group,
} from 'three/webgpu';
import { liftSight } from '@/plugins/sdk/look-pitch';
import { deckHalf, liftDoor, half, far, rim, stance, surface, wall } from './bungee-bed';
import type { Fall } from './bungee-motion';

const { clamp, lerp, smoothstep } = MathUtils;
const structure = [
  new Box3(
    new Vector3(-deckHalf - 0.25, rim + 2.312, wall - 0.08),
    new Vector3(deckHalf + 0.25, 0, 12),
  ),
  new Box3(new Vector3(-1, rim, wall + 2.23), new Vector3(1, rim + 2.42, 12)),
  ...[-1, 1].map(
    (s) =>
      new Box3(
        new Vector3(s < 0 ? -deckHalf - 0.25 : 0.948, rim, wall - 0.074),
        new Vector3(s < 0 ? -0.948 : deckHalf + 0.25, rim + 2.342, wall + 2.5),
      ),
  ),
  ...[-1, 1].map(
    (side) =>
      new Box3(
        new Vector3(2.87 * side - 0.14, 0, -3.64),
        new Vector3(2.87 * side + 0.14, 1.13, 0.38),
      ),
  ),
];

const widest = 0.844;
const onWalkway = (z: number) => smoothstep(z, -4.5, 1.6);

export function bungeeCamera() {
  const eye = new Vector3(),
    target = new Vector3(),
    hit = new Vector3(),
    ray = new Ray();
  const memory = Array.from({ length: 3 }, () => ({ yaw: 0, pitch: 0, zoom: 0 }));
  let view = 2,
    aim = memory[1]!;
  let yaw = 0,
    pitch = 0,
    zoom = 0,
    azimuth = 0,
    elevation = 0;
  let immediate = true;
  let airborne = false;
  let freeLook = 0;
  function set(id: number) {
    aim = memory[id - 1]!;
    if (view === id) {
      aim.pitch = aim.yaw = 0;
      aim.zoom = view === 2 && airborne ? widest : 0;
    }
    view = id;
    immediate = true;
  }
  function follow(lens: PerspectiveCamera, state: Fall, dt: number) {
    const wide = view === 3,
      p = state.position;
    const under = smoothstep(stance - p.y, 0.2, 4.25);
    const ground = surface(p.x, p.z);
    const dent = smoothstep(ground - (p.y - state.bedOffset), 0, 3.93);
    const nearWall = 1 - smoothstep(wall - p.z, 1.83, 6.7);
    const trackWall =
      nearWall *
      (state.bounces && !state.standing
        ? 1
        : Math.max(
            under,
            !state.returned && state.phase === 'complete' ? smoothstep(state.landing, 0.04, 1) : 0,
          ));
    const floor = state.phase === 'net';
    const walkway = wide ? 0 : onWalkway(p.z);
    const door =
      smoothstep(p.z, liftDoor - 4.6, liftDoor - 1.15) * smoothstep(-Math.cos(yaw), -0.06, 0.96);
    const orbit = wide
      ? 1.96
      : floor
        ? state.netYaw + 0.278
        : lerp(lerp(lerp(0.954, 0.851, under), 1.935, trackWall), 0.258 * (1 - door), walkway);
    const rise = wide
      ? 0.492 + 0.25 * smoothstep(p.x, 4.8, 10.1)
      : floor
        ? 0.224
        : lerp(
            lerp(0.814, 0.59, under) + lerp(0.13, 0.063, under) * state.airborne,
            0.162,
            trackWall,
          ) +
          0.115 * dent;
    const k = immediate || dt === 0 ? 1 : -Math.expm1(-8.2 * dt);
    const swivel = orbit - azimuth;
    azimuth += k * Math.atan2(Math.sin(swivel), Math.cos(swivel));
    elevation = lerp(elevation, lerp(rise, 0.236, walkway), k);
    if (wide) {
      const up = smoothstep(p.z, -4.5, -1.7);
      const across = smoothstep(p.z, -1.7, 5);
      target.set(
        0.46 * p.x,
        lerp(lerp(-5.77, p.y, 0.273), p.y + 0.12, up),
        lerp(Math.min(wall - 0.81, lerp(-13.4, p.z, 0.615)), p.z - 0.86, across),
      );
    } else
      target.set(
        p.x,
        p.y + (floor ? 0.238 : 0.068 - 0.5 * state.airborne * (1 - trackWall)) - 0.16 * dent,
        p.z,
      );
    const wideDistance = 19.16 + 7.83 * smoothstep(Math.abs(p.x), 3.54, 10.6);
    const distance = wide ? wideDistance : 5.08 + 0.56 * under + 1.02 * dent - trackWall * 1.32;
    const radius = clamp(distance * Math.exp(zoom), wide ? 9 : 2.33, wide ? 42 : 11);
    const side = Math.abs(p.x);
    const clearance = Math.max(0.18, 2.73 - side);
    const nearRail = smoothstep(p.z, -5.5, -3.64) * smoothstep(p.y, 0.42, 0.95);
    const guard = Math.atan2(Math.max(0, 1.225 - target.y), clearance);
    const tilt = clamp(elevation + pitch, lerp(-0.69, guard, nearRail), 1.392);
    ray.origin.copy(target);
    ray.direction.setFromSphericalCoords(1, Math.PI / 2 - tilt, azimuth + yaw);
    let reach = radius;
    for (const block of structure) {
      if (ray.intersectBox(block, hit))
        reach = Math.min(reach, Math.max(0.61, hit.distanceTo(target) - 0.214));
    }
    ray.at(reach, eye);
    if (eye.z > liftDoor - 0.55) {
      eye.z = liftDoor - 0.55;
      const gap = Math.hypot(eye.x - p.x, eye.z - p.z);
      const tuck = 1 - smoothstep(gap, 0.48, 2.85);
      eye.y = Math.max(eye.y, 1.41 + 1.38 * tuck);
      reach = Math.max(eye.distanceTo(target), radius * (1 - 0.36 * tuck));
    }
    if (!wide) {
      const constrained = smoothstep(rim + 2.7 - p.y, 0, 2.5);
      eye.x = lerp(eye.x, clamp(eye.x, -half + 0.45, half - 0.45), constrained);
      eye.z = lerp(eye.z, Math.max(eye.z, far + 0.45), constrained);
    }
    const samples = Math.ceil(Math.hypot(eye.x - p.x, eye.z - p.z) / 0.171);
    for (let i = 1; i <= samples; i++) {
      const t = i / samples;
      const x = lerp(p.x, eye.x, t),
        z = lerp(p.z, eye.z, t);
      if (z > wall || z < far || Math.abs(x) > half) continue;
      const min = state.cloth.height(x, z) + Math.min(0.297, state.bedOffset * 0.7);
      eye.y = Math.max(eye.y, p.y + (min - p.y) / t);
    }
    lens.position.copy(eye);
    lens.up.set(0, 1, 0);
    lens.lookAt(target);
    freeLook = lerp(freeLook, state.standing ? 1 : 0, k);
    if (!wide) liftSight(lens, target, Math.min(1.38, -elevation - pitch * 1.48), freeLook);
    lens.focus = eye.distanceTo(target);
    lens.fov = clamp(((wide ? 57 : 54) * Math.max(1, 0.92 / lens.aspect) * radius) / reach, 31, 87);
    lens.near = wide ? 0.22 : 0.083;
  }
  function frame(lens: PerspectiveCamera, root: Group, state: Fall, rider: Quaternion, dt: number) {
    const started = !state.standing;
    if (airborne !== started) {
      airborne = started;
      memory[1]!.zoom = airborne ? widest : 0;
    }
    const k = immediate || dt === 0 ? 1 : -Math.expm1(-23 * dt);
    yaw = lerp(yaw, aim.yaw, k);
    pitch = lerp(pitch, aim.pitch, k);
    zoom = lerp(zoom, aim.zoom, k);
    if (view === 1) {
      const fall = Math.tanh(-state.velocity.y / 12);
      const load = smoothstep(state.load, 0.08, 7);
      const tilt =
        lerp(
          (state.phase === 'net' ? -0.311 : lerp(-0.674, -0.101, onWalkway(state.position.z))) -
            0.294 * fall +
            0.277 * load,
          0.258,
          state.wallRun,
        ) + pitch;
      lens.position
        .set(0, 0.709 - 0.322 * load, -0.197 - 0.042 * state.pitch - 0.11 * load)
        .applyQuaternion(rider)
        .add(state.position);
      lens.rotation.set(
        clamp(tilt, -1.445, 1.23),
        yaw * (state.standing ? 0 : smoothstep(state.time, 0.19, 1.12)),
        -0.049 * state.lean,
        'YXZ',
      );
      lens.quaternion.premultiply(rider);
      lens.focus = 6;
      lens.fov = clamp((79 + 3 * fall) * Math.exp(zoom), 39, 91);
      lens.near = 0.049;
    } else follow(lens, state, dt);
    immediate = false;
    lens.position.applyQuaternion(root.quaternion).add(root.position);
    lens.quaternion.premultiply(root.quaternion);
    lens.far = 360000;
    lens.updateProjectionMatrix();
  }
  return {
    set,
    frame,
    get view() {
      return view;
    },
    get heading() {
      return aim.yaw;
    },
    reset() {
      airborne = false;
      for (const memoryView of memory) memoryView.yaw = memoryView.pitch = memoryView.zoom = 0;
      set(2);
    },
    orbit(dx: number, dy: number) {
      aim.yaw -= dx * 0.0055;
      aim.pitch = clamp(
        aim.pitch + dy * (view === 1 ? -0.0046 : 0.0046),
        view === 1 ? -0.95 : -1.15,
        view === 1 ? 1.89 : 1.01,
      );
    },
    zoom(delta: number) {
      aim.zoom = clamp(aim.zoom + delta * 0.00104, -0.781, view === 1 ? 0.182 : widest);
    },
  };
}
