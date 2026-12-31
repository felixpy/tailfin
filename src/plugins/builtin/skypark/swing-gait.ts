import { Euler, MathUtils, Quaternion, Vector3 } from 'three/webgpu';
import type { Model } from '@/plugins/sdk';
import type { biped } from '@/plugins/sdk/articulation';
import { distributeTwist } from '@/plugins/sdk/limb';
import { joint } from '@/plugins/sdk/model';
import type { SwingWalker } from './swing-walk';
import { liftLimit, sideStep } from './sidestep';

const { clamp, lerp, smoothstep } = MathUtils;
const { sin, cos, PI, abs } = Math;

export function strideLength(speed: number, lateral: number) {
  const forward = lerp(1.143 + 0.21 * speed, 0.96 + 0.34 * speed, smoothstep(speed, 1.92, 3.62));
  return lerp(forward, 2 * sideStep(smoothstep(speed, 0.76, 1.3)), abs(lateral));
}

const tread = [
  [-0.071, -0.097],
  [0.12718, -0.097],
  [0.144891, -0.096841],
  [0.159831, -0.094693],
  [0.172497, -0.091586],
  [0.207003, -0.083058],
  [0.209971, -0.078458],
] as const;
function rollFoot(ankle: Vector3, pitch: number, yaw: number) {
  let previous = 0,
    roll = 0;
  for (let i = 0; i < tread.length; i++) {
    const [y, z] = tread[i]!;
    const next = tread[i + 1];
    const angle = next ? Math.max(pitch, -Math.atan2(next[1] - z, next[0] - y)) : pitch;
    roll += y * (cos(previous) - cos(angle)) + z * (sin(angle) - sin(previous));
    if (angle === pitch) {
      ankle.z -= y * sin(angle) + z * cos(angle);
      break;
    }
    previous = angle;
  }
  ankle.x -= sin(yaw) * roll;
  ankle.y += cos(yaw) * roll;
}

function support(sign: number) {
  let x = 0,
    z = 0,
    heading = 0,
    planted = false,
    start = -1,
    height = 0,
    last = 0;
  function place(nav: SwingWalker, ankle: Vector3, yaw: number, supporting: boolean) {
    const { localX, localZ, aim, elapsed } = nav;
    const c = cos(aim),
      s = sin(aim);
    const targetX = localX + c * ankle.x - s * ankle.y;
    const targetZ = localZ - s * ankle.x - c * ankle.y;
    const dt = elapsed - last;
    if (elapsed <= 0 || elapsed < last || elapsed - last > 0.15) {
      start = -1;
      planted = false;
    }
    last = elapsed;
    const slip = Math.hypot(x - targetX, z - targetZ);
    const angle = Math.atan2(sin(heading - aim - yaw), cos(heading - aim - yaw));
    const dx = x - localX,
      dz = z - localZ;
    const across = sign * (c * dx - s * dz),
      along = -s * dx - c * dz;
    const hold =
      supporting &&
      planted &&
      start < 0 &&
      across > 0.075 &&
      across < 0.43 &&
      abs(angle) < 0.42 &&
      (nav.forward === 0 ? abs(along) < 0.37 : nav.pace < 2 && slip < 0.25 && abs(along) < 0.56);
    if (hold) ankle.z = 0.001;
    const air = ankle.z > 0.00101;
    const redirect = dt > 0 && dt < 0.05 && slip > dt * 4;
    if (
      start < 0 &&
      !hold &&
      !air &&
      (planted ? slip > (nav.intensity < 0.04 ? 0.005 : 0.047) || abs(angle) > 0.24 : redirect)
    ) {
      start = elapsed;
      height = Math.min(0.039, liftLimit(Math.max(slip, 0.16 * abs(angle))));
    }
    if ((start < 0 && (!planted || air)) || (start >= 0 && elapsed - start >= 0.135)) {
      x = targetX;
      z = targetZ;
      heading = aim + yaw;
      planted = !air;
      start = -1;
      return yaw;
    }
    const t = start < 0 ? 0 : (elapsed - start) / 0.135;
    const blend = smoothstep(t, 0, 1);
    const turn = clamp(yaw + (1 - blend) * angle, -0.27, 0.27);
    const room = 0.075 + 0.17 * Math.max(0, turn * sign);
    ankle.x =
      sign * clamp(lerp(across, sign * ankle.x, blend), Math.min(sign * ankle.x, room), 0.43);
    ankle.y = lerp(along, ankle.y, blend);
    ankle.z = Math.max(ankle.z, 0.001 + height * sin(PI * t) ** 2);
    return turn;
  }
  return { place, loaded: () => planted && start < 0 };
}

function boardStep(nav: SwingWalker, sign: number, ankle: Vector3, release: number) {
  const side = nav.x < 0 ? -1 : 1;
  const outside = sign === side;
  const d = nav.board;
  const fromX = side * 0.68 + sign * 0.107 * cos(nav.entryAim);
  const fromZ = 1.76 - sign * 0.107 * sin(nav.entryAim);
  const first = outside ? 0.36 : 0;
  const land = outside ? 1.61 : 0.61;
  const toe = outside ? 2.27 : 1.23;
  const stop = outside ? 3.033 : 2.18;
  const u = clamp((d - first) / (land - first), 0, 1);
  const v = clamp((d - toe) / (stop - toe), 0, 1);
  const w = outside ? 0 : clamp((d - 2.49) / 0.44, 0, 1);
  const blend = (t: number) => smoothstep(t, 0, 1);
  const targetX = sign * 0.126;
  const targetZ = outside ? 0.039 : 0.011;
  const leadX = side * (outside ? 0.79 : 0.555);
  const leadZ = outside ? 0.56 : 1.06;
  const x = lerp(
    lerp(lerp(fromX, leadX, blend(u)), outside ? targetX : side * 0.373, blend(v)),
    targetX,
    blend(w),
  );
  const z = lerp(
    lerp(lerp(fromZ, leadZ, blend(u)), outside ? targetZ : 0.186, blend(v)),
    targetZ,
    blend(w),
  );
  const dx = x - nav.localX,
    dz = z - nav.localZ;
  const rise = (t: number) => sin(PI * t) ** 2;
  ankle.set(
    cos(nav.aim) * dx - sin(nav.aim) * dz,
    -sin(nav.aim) * dx - cos(nav.aim) * dz,
    (z < 1.08 ? 0.0035 : 0.001) +
      (outside ? 0.119 : 0.077) * rise(u) +
      (outside ? 0.074 : 0.124) * rise(v) +
      0.063 * rise(w),
  );
  const heel = smoothstep(u, 0.61, 0.94) * (1 - smoothstep(d, land, land + 0.23));
  const start = outside ? smoothstep(d, 0.043, first + 0.11) * (1 - smoothstep(u, 0.1, 0.73)) : 0;
  const push = smoothstep(d, toe - 0.22, toe + 0.075) * (1 - smoothstep(v, 0.1, 0.66));
  const pitch = 0.204 * heel - 0.68 * start - (outside ? 0.325 : 0.74) * push;
  const yaw = nav.entryAim * (1 - blend(u)) - nav.aim - sign * lerp(0.085, 0.071, blend(u));
  return { pitch: lerp(pitch, 0.078, release), yaw: lerp(yaw, -sign * 0.13, release) };
}

export function swingGait(model: Model, body: ReturnType<typeof biped>) {
  const { pelvis, standing } = body;
  const clearance = { left: 0, right: 0 };
  const kneeRoot = new Vector3(),
    boardingAnkle = new Vector3(),
    orientation = new Euler();
  const limbs = body.sides.map((side) => {
    const bone = (name: string) => joint(model, name + side.side);
    const hip = bone('Hip'),
      knee = bone('Knee');
    const { thigh, shin, upperArm, forearm } = side.measure;
    const length = thigh + shin - 0.0018;
    const elbow = bone('Elbow'),
      seat = bone('SeatFold'),
      pad = bone('Kneecap'),
      cuff = bone('ElbowFold');
    const twist = distributeTwist(bone('Forearm'), bone('Wrist'), 0.62);
    function settleFolds() {
      twist();
      seat.quaternion.identity().slerp(hip.quaternion, 0.57);
      pad.quaternion.identity().slerp(knee.quaternion, 0.51);
      cuff.quaternion.identity().slerp(elbow.quaternion, 0.5);
    }
    return {
      side,
      hip,
      length,
      shoulder: bone('Arm'),
      elbow,
      wrist: bone('Wrist'),
      palm: bone('Palm').position,
      thumb: bone('Thumb1'),
      folded: Math.sqrt(upperArm ** 2 + forearm ** 2 + 2 * upperArm * forearm * Math.cos(2.56)),
      settleFolds,
      support: support(side.sign),
      socket: bone('Foot').position,
      foot: new Vector3(),
      shoe: new Quaternion(),
    };
  });
  function pose(nav: SwingWalker, sit: number, boarding: boolean) {
    const { pace, lateral, advance } = nav;
    const phase = (nav.travel + 0.31) % 1;
    const wave = phase * PI * 2;
    const run = smoothstep(pace, 1.92, 3.62);
    const span = strideLength(pace, lateral);
    const sideways = abs(lateral);
    const duty = lerp(clamp(0.686 - 0.049 * pace, 0.573, 0.654), 0.366, run);
    const back = Math.max(0, -advance);
    const stance = lerp(duty * (1 - 0.119 * back), Math.min(duty, 0.266 / span), sideways);
    const finalStep = boarding ? smoothstep(nav.board, 2.18, 2.94) : 0;
    const weight = nav.intensity * (1 - sit) * (1 - finalStep);
    const hipSwing = cos(wave) * weight;
    const sway = sin(wave) * weight;
    const height = lerp(
      standing.z - 0.009 - weight * (0.024 + 0.021 * cos(2 * wave - 0.35) + 0.043 * run),
      0.948,
      finalStep,
    );
    pelvis.position.set(
      standing.x + 0.021 * sway,
      lerp(standing.y, 0.008, sit),
      lerp(height, 0.945, sit),
    );
    pelvis.rotation.set(-0.015 * sit, 0, 0.099 * hipSwing * advance);
    for (const limb of limbs) {
      const { side, foot, shoe, socket, hip, length, support: anchor } = limb;
      const sign = side.sign;
      const u = sign > 0 ? phase : (phase + 0.5) % 1;
      const swing = clamp((u - stance) / (1 - stance), 0, 1);
      const push =
        smoothstep(u, stance - 0.168, stance + 0.034) * (1 - smoothstep(swing, 0.17, 0.73));
      const heel = 1 - smoothstep(u, 0, 0.094) + smoothstep(swing, 0.665, 0.955);
      const rocker =
        weight * advance * ((0.239 + 0.12 * back) * heel - (0.883 - 0.654 * back) * push);
      const air =
        weight *
        smoothstep(nav.intensity, 0.05, 0.25) *
        (0.075 + run * 0.064) *
        sin(PI * swing) ** 2;
      const lead = lerp(0.412 + 0.067 * back, 0.5, sideways);
      const along = weight * span * (stance * lead + smoothstep(swing, 0, 1) - u);
      const width = 0.107 + weight * (0.139 * Math.min(1, sideways * 2.3) - 0.023);
      const room = width - 0.082;
      foot.set(sign * width + clamp(lateral * along, -room, room), advance * along, 0.001 + air);
      const release = smoothstep(sit, 0.74, 1);
      let pitch = rocker,
        yaw = -sign * (0.085 - 0.032 * weight);
      const align = boarding ? nav.entry * (1 - smoothstep(abs(nav.aim), 0.65, 1.35)) : 0;
      const other = limbs[sign > 0 ? 0 : 1]!;
      if (align < 1)
        yaw = anchor.place(nav, foot, yaw, !boarding && nav.right === 0 && !other.support.loaded());
      if (align > 0) {
        const step = boardStep(nav, sign, boardingAnkle, release);
        foot.lerp(boardingAnkle, align);
        const cross =
          Math.max(0, 0.083 - sign * foot.x) * smoothstep(abs(nav.entryAim), 0.32, 0.44);
        foot.x += sign * cross;
        foot.z += 0.031 * sin(PI * align) + 0.034 * smoothstep(cross, 0, 0.08);
        pitch = lerp(pitch, step.pitch, align);
        yaw = lerp(yaw, step.yaw, align);
      }
      if (sign < 0) clearance.left = foot.z;
      else clearance.right = foot.z;
      rollFoot(foot, pitch, yaw);
      shoe.setFromEuler(orientation.set(pitch, 0, yaw, 'ZXY'));
      kneeRoot.copy(hip.position).applyQuaternion(pelvis.quaternion);
      const x = foot.x - pelvis.position.x - kneeRoot.x;
      const y = foot.y - pelvis.position.y - kneeRoot.y;
      const top = foot.z - kneeRoot.z + Math.sqrt(Math.max(0, length * length - x * x - y * y));
      const z = pelvis.position.z;
      pelvis.position.z = Math.min(z, top) - 0.002 * Math.max(0, 1 - abs(z - top) / 0.008) ** 2;
      foot.add(kneeRoot.copy(socket).applyQuaternion(shoe));
    }
    return hipSwing;
  }
  return { limbs, pose, clearance };
}
