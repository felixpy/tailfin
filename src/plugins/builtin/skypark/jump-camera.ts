import {
  Box3,
  Euler,
  MathUtils,
  Ray,
  Vector3,
  type Object3D,
  type PerspectiveCamera,
} from 'three/webgpu';
import type { JumpPose } from './spec';
import { jumpDirector, pole, wrap } from './jump-views';

type Subject = JumpPose & {
  x: number;
  y: number;
  z: number;
  yaw: number;
  bank: number;
  vx: number;
  vy: number;
  vz: number;
};

const { clamp, lerp, smoothstep } = MathUtils;
const launchViews = {
  bridge: { tilt: 0.406 },
  ring: { tilt: 0.39 },
  tower: { tilt: 0.406 },
  side: { yaw: 1.096, tilt: 0.59, radius: 4.23, fov: 35.3, lead: 0.125, height: 0.14 },
  doors: { yaw: 2.459, tilt: 0.258, radius: 5.61, fov: 45, lead: -0.39, height: -0.25 },
  shaft: { yaw: 2.565, tilt: 0.9, radius: 8.95, fov: 54, lead: 1, height: -0.58 },
  girder: { yaw: -2.155, tilt: 0.446, radius: 11.79, fov: 53, lead: 0.05, height: 0.11 },
};

function sideBearing(ship: unknown, time: number) {
  const gate = ship === 'sky-gate';
  const exit = gate ? 1.18 : ship === 'nadir' ? 1.68 : 1.86;
  const bearing = lerp(launchViews.side.yaw, exit, smoothstep(time, 0.12, 2.6));
  const clear = gate ? smoothstep(time, 9, 18) : smoothstep(time, 5.8, 11.5);
  return lerp(bearing, 1.86, clear);
}

const deckBounds = [
  new Box3(new Vector3(-3.25, -0.87, -12.28), new Vector3(3.25, 0.12, 0.2)),
  new Box3(new Vector3(-3.18, 0.1, -1.88), new Vector3(3.18, 3.37, 0.2)),
  new Box3(new Vector3(-3.18, 2.67, -2.16), new Vector3(3.18, 3.37, 0.2)),
  new Box3(new Vector3(-4.66, -3.1, -1.39), new Vector3(4.66, 4.85, 0.2)),
  new Box3(new Vector3(-2.6, 1.27, -11.98), new Vector3(-2.19, 1.65, -11.56)),
  ...[-1, 1].flatMap((side) => [
    new Box3(
      new Vector3(2.91 * side - 0.28, -0.29, -11.12),
      new Vector3(2.91 * side + 0.28, 1.21, 0.2),
    ),
    new Box3(
      new Vector3(2.54 * side - 0.73, -0.29, -12.28),
      new Vector3(2.54 * side + 0.73, 1.29, -10.79),
    ),
  ]),
];

export function createJumpCamera(
  sampleElevation: (x: number, z: number) => number,
  helmet?: Object3D,
) {
  const director = jumpDirector();
  const look = new Euler(0, 0, 0, 'YXZ');
  const gaze = new Vector3();
  const target = new Vector3();
  const pelvis = new Vector3();
  const arm = new Ray();
  const hit = new Vector3();
  let previous: JumpPose['phase'] | undefined;
  let deckSight = 0,
    lookWeight = 0,
    lookView = 0;
  let heading = 0,
    bank = 0,
    slope = 0,
    speed = 0;

  function clearance(x: number, z: number) {
    const ground = sampleElevation(x, z);
    return (Number.isFinite(ground) ? Math.max(0, ground) : 0) + 1.18;
  }

  function walkCamera(
    platform: Object3D,
    eye: Vector3,
    origin: Vector3,
    time: number,
    freeLook: number,
  ) {
    const p = platform.worldToLocal(arm.origin.copy(origin));
    const q = platform.worldToLocal(hit.copy(eye));
    q.z = Math.min(q.z, -2.34);
    const x = clamp(p.x, -2.09, 2.09),
      z = Math.max(-11.52, p.z);
    const rail = 0.4 / (2.69 - Math.abs(x));
    const post = 0.61 / Math.max(0.73, 13.55 + z - Math.abs(x));
    const sensor = 0.8 / Math.max(0.85, Math.hypot(x + 2.19, Math.max(0, z + 11.56)));
    const range = Math.hypot(q.x - p.x, q.z - p.z);
    const headroom = lerp(1.83, Math.sqrt(Math.max(0.54 ** 2, 1.83 ** 2 - range ** 2)), freeLook);
    q.y = Math.max(q.y, p.y + Math.max(headroom, range * Math.max(rail, post, sensor)));
    eye.lerp(platform.localToWorld(q), 1 - smoothstep(time, 0, 0.55));
  }

  function clearDeck(platform: Object3D, eye: Vector3, origin: Vector3) {
    platform.worldToLocal(arm.origin.copy(origin));
    platform.worldToLocal(arm.direction.copy(eye)).sub(arm.origin).normalize();
    const radius = eye.distanceTo(origin);
    let reach = radius;
    for (const box of deckBounds) {
      if (arm.intersectBox(box, hit))
        reach = Math.min(reach, Math.max(0.31, hit.distanceTo(arm.origin) - 0.14));
    }
    if (reach < radius) eye.lerp(origin, 1 - reach / radius);
    return eye.distanceTo(target);
  }

  function reset() {
    previous = undefined;
    lookWeight = 0;
    director.reset();
  }

  function frame(camera: PerspectiveCamera, state: Subject, platform?: Object3D) {
    const { x, y, z, vx, vy, vz, dt, phase } = state;
    const deck = phase === 'deck';
    const time = deck ? 0 : state.time;
    if (deck && previous && previous !== phase) reset();
    if (!deck && previous === 'deck') director.leaveDeck();
    const first = !previous;
    previous = phase;
    const track = first || deck ? 1 : -Math.expm1(-6.8 * dt);
    const glide = first ? 1 : -Math.expm1(-4.2 * dt);
    heading = wrap(heading + wrap(state.yaw - heading) * track);
    bank = lerp(bank, state.bank, track);
    slope = lerp(slope, Math.atan2(Math.max(0, -vy), Math.max(4, Math.hypot(vx, vz))), glide);
    speed = lerp(speed, smoothstep(Math.hypot(vx, vy, vz), 12, 65), glide);

    const { yaw, pitch, zoom } = director.update(dt);
    const scale = Math.exp(zoom);
    const follow = 1 - smoothstep(Math.hypot(yaw, pitch, zoom), 0, 1);
    const close = 1 - smoothstep(scale, 0.28, 0.96);

    const launch = smoothstep(time, 0, 1.28);
    const chute = smoothstep(state.deployment, 0.068, 0.338);
    const open = smoothstep(state.deployment, 0.19, 0.65);
    const flight = launch * (1 - chute);
    const fabric = open * chute;
    const prone = launch * (1 - smoothstep(state.deployment, 0.2, 0.78));
    const standing = 1 - flight - chute;
    const turn = flight * bank * bank;

    if (director.id === 2) {
      lookWeight = 0;
      if (helmet) {
        helmet.localToWorld(camera.position.set(0, 0.076, 0.111));
        gaze.setFromMatrixColumn(helmet.matrixWorld, 1).normalize();
      } else {
        gaze.set(-Math.sin(state.yaw), 0, -Math.cos(state.yaw));
        camera.position.set(x, y + 0.753, z).addScaledVector(gaze, 0.089);
      }
      const lateral = gaze.z * Math.sin(state.yaw) - gaze.x * Math.cos(state.yaw);
      const tilt =
        -0.166 - 0.133 * standing + prone * (0.54 * state.pitch - 0.16 * slope) + 0.105 * gaze.y;
      const roll = -state.bank * (0.28 + 0.28 * prone) - (state.rollRad ?? 0);
      look.set(director.elevation(tilt, -pole), state.yaw + yaw + 0.34 * lateral * launch, roll);
      camera.quaternion.setFromEuler(look);
      camera.up.set(0, 1, 0);
      camera.focus = deck ? 6 : 55;
      camera.near = 0.26;
      camera.far = 360000;
      camera.fov = clamp(
        (Math.atan(Math.tan(((69 + 5 * flight) * Math.PI) / 360) * scale) * 360) / Math.PI,
        22,
        90,
      );
      camera.updateProjectionMatrix();
      return;
    }

    const chase = director.id === 1;
    const side = director.id === 3;
    const front = director.id === 4;
    const tracking = side || front;
    const ship: unknown = platform?.userData['jumpShip'];
    const tower = ship === 'nadir';
    const views = launchViews;
    const board = ship === 'corona' ? views.ring : tower ? views.tower : views.bridge;
    const back = tower ? views.shaft : views.doors;
    const lip = side ? views.side : front ? back : director.id === 5 ? views.girder : undefined;
    const atDeck = 1 - launch;
    const offset = chase ? (0.42 * flight + 2.1 * chute) * bank * follow : 0;
    const room = chase
      ? 0.16 + (0.33 * flight - 0.13 * turn) * follow
      : 0.04 + (side ? 0.23 : 0.12) * flight;
    const lead =
      lerp(room - 0.66 * (chute - fabric), 0.05 + 0.4 * prone, close) +
      (lip?.lead ?? 0) * atDeck * follow;
    const level = chase ? 0.125 : 0.18 * Math.sin(state.pitch);
    const height =
      lerp(
        -0.05 * standing + level * flight + 1.73 * chute + 0.92 * fabric,
        0.48 * (1 - prone + prone * Math.sin(state.pitch)),
        close,
      ) +
      (lip?.height ?? 0) * atDeck * follow;
    const cos = Math.cos(heading),
      sin = Math.sin(heading);
    target.set(x + offset * cos - lead * sin, y + height, z - offset * sin - lead * cos);

    const azimuth =
      yaw +
      (chase
        ? 0.21 * launch + (state.wingsuit ? 0.108 : -0.08) * flight + 0.34 * chute - 0.24 * fabric
        : side
          ? sideBearing(ship, time)
          : front
            ? lerp(Math.PI - 0.164, back.yaw, atDeck)
            : lerp(-0.87, views.girder.yaw, atDeck));
    const dive = Math.max(0.32 * slope, -state.pitch, state.wingsuit ? 0 : 0.43);
    const tilt = chase
      ? 0.214 +
        0.09 * standing +
        (board.tilt - 0.304) * atDeck +
        (0.11 + dive) * prone -
        0.057 * chute -
        0.04 * fabric
      : side
        ? lerp(0.19, views.side.tilt, atDeck) + 0.07 * prone - 0.083 * chute
        : front
          ? lerp(0.145, back.tilt, atDeck) - (0.345 - 0.39 * state.pitch) * prone - 0.12 * chute
          : lerp(0.486, views.girder.tilt, atDeck) + 0.105 * prone - 0.19 * chute;
    const railAngle = director.id === 5 ? yaw + views.girder.yaw : azimuth;
    const beyond = smoothstep(Math.abs(wrap(railAngle)), 1.82, 2.15);
    const rail = lerp(0.05 + 0.54 * Math.abs(Math.sin(azimuth)), -0.34, beyond);
    const arc = lerp(rail, 0.63, smoothstep(time, 0, 1.23));
    const limit = arc * (1 - smoothstep(time, 1.57, 2.7)) - pole * smoothstep(time, 2.25, 3.1);
    const elevation = director.elevation(tilt, deck ? -pole : limit);
    if (deck) {
      deckSight = elevation;
      lookWeight = smoothstep(-pitch, 0, Math.max(0.22, tilt));
      lookView = director.id;
    }
    const freeLook = lookView === director.id ? lookWeight * (1 - smoothstep(time, 0, 0.82)) : 0;
    const fov = chase
      ? 45 + (9 + 5 * speed) * flight + 5 * chute
      : tracking
        ? lerp(39, lip?.fov ?? 39, atDeck) + 1.5 * flight + 8 * chute
        : views.girder.fov - 5 * chute;
    const spread = side ? 1.29 : front ? 1.14 : 0.75;
    const fit = Math.max(
      1,
      (0.58 * standing + spread * flight + 1.1 * chute) / Math.max(0.25, camera.aspect),
    );
    const distance = chase
      ? 4.9 - 0.85 * flight + 0.42 * turn + 4.52 * chute + 2.05 * fabric
      : tracking
        ? lerp(4.23, lip?.radius ?? 4.23, atDeck) -
          (front ? 1.08 : 0.72) * flight +
          5.22 * chute +
          2.36 * fabric
        : lerp(7.45, views.girder.radius, atDeck) + 5.4 * flight + 10.4 * chute + 5.1 * fabric;
    const desired = distance * fit * scale;
    const wide = 6.75 * beyond * atDeck;
    let radius = clamp(
      desired,
      1.8 + 5 * chute,
      lerp(7.75 + wide, 52, smoothstep(time, 0.36, 1.18)),
    );
    const eye = camera.position;
    eye
      .setFromSphericalCoords(radius, Math.PI / 2 - Math.max(limit, elevation), heading + azimuth)
      .add(target);
    if (platform && time < 6) {
      const origin = pelvis.set(x, y, z).lerp(target, smoothstep(time, 0.56, 1.28));
      if (time < 0.55) walkCamera(platform, eye, origin, time, freeLook);
      radius = deck ? eye.distanceTo(target) : clearDeck(platform, eye, origin);
    }
    const floor = clearance(eye.x, eye.z);
    if (eye.y < floor) {
      const rise = Math.asin(clamp((floor - target.y) / radius, -1, 1));
      eye
        .setFromSphericalCoords(radius, Math.PI / 2 - Math.min(rise, pole), heading + azimuth)
        .add(target);
      eye.y = Math.max(eye.y, clearance(eye.x, eye.z));
    }
    camera.up.set(0, 1, 0);
    camera.lookAt(target);
    if (freeLook > 0) {
      const down = Math.asin(clamp((eye.y - target.y) / eye.distanceTo(target), -1, 1));
      camera.rotateX((down - deckSight) * freeLook);
    }
    if (chase) camera.rotateZ(-bank * follow * (0.15 * flight + 0.08 * chute));
    camera.focus = eye.distanceTo(target);
    camera.near = clamp(radius * 0.06, 0.09, 0.72);
    camera.far = 360000;
    camera.fov = Math.min(
      82,
      (Math.atan((Math.tan((fov * Math.PI) / 360) * desired) / radius) * 360) / Math.PI,
    );
    if (phase === 'complete' && camera.aspect > 1.1) {
      const shift = smoothstep(camera.aspect, 1.1, 1.54) * 0.32;
      const halfWidth = camera.focus * camera.aspect * Math.tan((camera.fov * Math.PI) / 360);
      camera.translateX(-shift * halfWidth);
      eye.y = Math.max(eye.y, clearance(eye.x, eye.z));
    }
    camera.updateProjectionMatrix();
  }

  return {
    reset,
    frame,
    realign() {
      previous = undefined;
    },
    get activeView() {
      return director.id;
    },
    selectView: director.select,
    orbit: director.orbit,
    zoom: director.zoom,
  };
}
