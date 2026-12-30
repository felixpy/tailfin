import { Euler, MathUtils, Quaternion, Vector3, type Bone } from 'three/webgpu';
import type { biped } from '@/plugins/sdk/articulation';
import { stance } from './bungee-bed';
import { toeRise } from './bungee-step';
import { stepHeight, stepRise, footReach, padFace, strideTime } from './bungee-wall';
import type { Fall } from './bungee-motion';

const { smoothstep, lerp, clamp } = MathUtils;
const { PI } = Math;

export function freeHand(wrist: Bone, palm: Bone) {
  const axis = wrist.position.clone().normalize();
  const rest = palm.position.clone().normalize();
  const hand = new Vector3(),
    straighten = new Quaternion(),
    adjustment = new Quaternion();
  return () => {
    hand.copy(rest).applyQuaternion(wrist.quaternion);
    const bend = hand.angleTo(axis);
    if (bend < 1e-5) return;
    straighten.setFromUnitVectors(hand, axis);
    adjustment.identity().slerp(straighten, 1 - (0.185 * Math.tanh(bend / 0.185)) / bend);
    wrist.quaternion.premultiply(adjustment);
  };
}

type Rig = ReturnType<typeof biped>;

export function aerialArm(
  rig: Rig,
  side: Rig['sides'][number],
  hip: Bone,
  knee: Bone,
  ankle: Bone,
  palm: Bone,
) {
  const { measure, clavicle, sign } = side;
  const length = measure.upperArm + measure.forearm + measure.palm;
  const offset = measure.shoulder.clone().sub(rig.measure.chest).sub(clavicle.position);
  const shoulder = new Vector3(),
    target = new Vector3(),
    hand = new Vector3();
  function update() {
    shoulder
      .copy(offset)
      .applyQuaternion(clavicle.quaternion)
      .add(clavicle.position)
      .applyQuaternion(rig.chest.quaternion)
      .add(rig.chest.position)
      .applyQuaternion(rig.spine.quaternion)
      .add(rig.spine.position)
      .applyQuaternion(rig.pelvis.quaternion)
      .add(rig.pelvis.position);
  }
  const from = new Vector3();
  function sweep(goal: Vector3, weight: number) {
    if (weight >= 1) return goal.copy(target);
    from.copy(goal).sub(shoulder);
    target.sub(shoulder);
    const radius = lerp(from.length(), target.length(), weight);
    const angle = from.angleTo(target);
    const sine = Math.sin(angle);
    if (sine < 0.001) return goal.lerp(target.add(shoulder), weight);
    return goal
      .copy(shoulder)
      .addScaledVector(from.normalize(), (radius * Math.sin((1 - weight) * angle)) / sine)
      .addScaledVector(target.normalize(), (radius * Math.sin(weight * angle)) / sine);
  }
  function extend(goal: Vector3, out: number, forward: number, up: number, weight: number) {
    if (!weight) return;
    target
      .set(sign * out, forward, up)
      .multiplyScalar(length)
      .add(shoulder);
    sweep(goal, weight);
  }
  function gather(goal: Vector3, pike: number, tuck: number) {
    if (!pike && !tuck) return;
    target
      .copy(ankle.position)
      .multiplyScalar(lerp(0.34, 0.97, pike))
      .applyQuaternion(knee.quaternion)
      .add(knee.position)
      .applyQuaternion(hip.quaternion)
      .add(hip.position)
      .applyQuaternion(rig.pelvis.quaternion)
      .add(rig.pelvis.position);
    target.x += sign * lerp(1.08, 0.75, pike) * measure.palm;
    target.y += 0.51 * measure.palm * (1 - pike);
    target.z += 0.48 * measure.palm * pike;
    target
      .sub(shoulder)
      .clampLength(0, 0.81 * length)
      .add(shoulder);
    sweep(goal, Math.max(pike, tuck));
  }
  const span = measure.upperArm + measure.forearm;
  function soften(goal: Vector3, orientation: Quaternion) {
    hand.copy(palm.position).applyQuaternion(orientation);
    target.copy(goal).sub(hand).sub(shoulder);
    const distance = target.length();
    const beyond = distance - 0.89 * span;
    if (beyond <= 0) return;
    const lateral = smoothstep(Math.abs(target.x) / distance, 0.67, 0.93);
    const margin = (0.094 - 0.046 * lateral) * span;
    goal.addScaledVector(target, (margin * Math.tanh(beyond / margin) - beyond) / distance);
  }
  return { update, extend, gather, soften };
}

export function airLeg(hip: Bone, knee: Bone, ankle: Bone, sign: number) {
  const angles = new Euler();
  const rotation = new Quaternion();
  const bend = (joint: Bone, w: number, x: number, y = 0, z = 0) => {
    joint.quaternion.slerp(rotation.setFromEuler(angles.set(x, sign * y, sign * z)), w);
  };
  return (
    tuck: number,
    twist: number,
    pike: number,
    star: number,
    step: number,
    phase: number,
    open: number,
  ) => {
    if (open) {
      bend(hip, open, 0.135, 0.055);
      bend(knee, open, -0.065);
      bend(ankle, open, -0.32);
    }
    if (tuck) {
      bend(hip, tuck, 1.91, 0.045, -0.025);
      bend(knee, tuck, -2.18);
      bend(ankle, tuck, -0.19);
    } else if (twist) {
      bend(hip, twist, 0.21, 0.062);
      bend(knee, twist, -0.23);
      bend(ankle, twist, -0.27);
    } else if (pike) {
      bend(hip, pike, 2.176, 0.04, 0.042);
      bend(knee, pike, -0.053);
      bend(ankle, pike, -0.41);
    } else if (star) {
      bend(hip, star, 0.178, -0.293, -0.085);
      bend(knee, star, -0.168);
      bend(ankle, star, -0.325, -0.062);
    } else if (step) {
      const swing = sign * Math.sin(phase);
      bend(hip, step, 0.425 + 0.404 * swing, 0.019, -0.035);
      bend(knee, step, -0.716 + 0.155 * swing - 0.185 * sign * Math.cos(phase));
      bend(ankle, step, -0.165 + 0.174 * swing);
    }
  };
}

export function wallPose() {
  let active = 0,
    step = 1,
    first = true,
    anchor = 0,
    phase = 0,
    weight = 0,
    forward = 0,
    height = stepRise;
  let wallHeading = PI,
    heading = 0,
    turn = 0,
    standing = true;
  let lastTime = -1,
    lastRequest = 0,
    lastHeading = NaN,
    releasePhase = 1,
    releaseHeight = stepRise - stepHeight;
  function update(state: Fall, look: number) {
    const support = state.wallFoot || state.wallTrail;
    const engage = state.wallRun;
    const leaving = !support && state.wallKick > 0;
    const dt = state.clock - lastTime;
    heading += Math.atan2(Math.sin(look - heading), Math.cos(look - heading));
    if (lastTime < 0 || dt < 0 || standing)
      wallHeading = PI + 2 * PI * Math.round((heading - PI) / (2 * PI));
    standing = state.standing;
    lastTime = state.clock;
    const target = Math.max(lerp(engage, 1, smoothstep(engage, 0.94, 0.99)), state.wallKick);
    const blend =
      dt === 0 && lastRequest === target
        ? weight
        : dt > 0 && dt < 0.5
          ? clamp(target, weight - dt * 3.02, weight + dt * 4.34)
          : target;
    lastRequest = target;
    weight = support ? 1 : state.standing || state.load > 0 ? 0 : blend;
    if (support && (active !== support || state.wallPhase < phase)) {
      first = !active;
      step = support;
      anchor = state.position.x;
    }
    if (active && leaving) {
      releasePhase = phase;
      releaseHeight = height;
    }
    active = support;
    if (!active && !leaving) {
      first = true;
      step = 1;
    }
    const released = smoothstep(1 - weight, 0, 0.42);
    phase = active ? state.wallPhase : leaving ? lerp(releasePhase, 1, released) : 0;
    height = active
      ? state.wallY - state.position.y
      : leaving
        ? lerp(releaseHeight, stepRise - stepHeight, released)
        : stepRise;
    forward = Math.min(padFace - state.position.z, footReach);
    const facing = leaving ? smoothstep(weight, 0, 0.98) : Math.min(1, weight / 0.91);
    const face = standing ? 0 : Math.max(smoothstep(state.time, 0.19, 1.12), facing);
    const desired = lerp(heading, wallHeading, face);
    if (dt !== 0 || desired !== lastHeading) {
      const delta = Math.atan2(Math.sin(desired - turn), Math.cos(desired - turn));
      turn = dt > 0 && dt < 0.5 && !support ? turn + clamp(delta, -dt * 6.2, dt * 6.2) : desired;
    }
    lastHeading = desired;
    return turn;
  }
  function hipClearance(state: Fall) {
    const compression = footReach - (padFace - state.position.z);
    return weight * (0.111 + 0.44 * clamp(compression, 0, 0.23));
  }
  function leg(state: Fall, s: number, foot: Vector3, orientation: Euler, knee: Vector3) {
    if (!weight) return;
    const stepping = s !== step;
    const low = stepRise - stepHeight;
    const over = Math.max(0, low - height);
    const trailing = smoothstep(over, 0, 0.44);
    const planted = Math.max(height, low) - over * Math.max(0, 1 - over / 0.33) ** 2;
    const swing = smoothstep(phase, 0, 1);
    const lift = stepping
      ? lerp(Math.sin(PI * phase) ** 2, first ? 1 : 0.44, 1 - smoothstep(phase, 0, 0.47))
      : 0.44 * trailing;
    const unload = smoothstep(stepping ? phase : (stepRise - planted) / stepHeight, 0.01, 0.68);
    const roll = 0.97 * (stepping ? 1 - unload : unload) + 0.43 * lift;
    const sin = Math.sin(roll),
      cos = Math.cos(roll);
    const pivot = toeRise(sin, cos);
    const slide = 0.083 * (1 - cos) - 0.012 * sin;
    let catchUp = 0;
    if (stepping) {
      catchUp = (1 - phase) * smoothstep(phase, 0.84, 1) * strideTime * state.velocity.y;
    } else if (!active && !state.wallKick && state.velocity.z > 0.7 && state.velocity.y > 0) {
      const until = Math.max(0, (padFace - state.position.z - footReach) / state.velocity.z);
      const travel = until * state.velocity.y;
      const lead = Math.min(0.082, travel) + 0.053 * Math.tanh(Math.max(0, travel - 0.082) / 0.053);
      catchUp = lead * (1 - smoothstep(until, 0.018, 0.146));
    }
    const rise = (stepping ? lerp(low, stepRise, swing) : planted) + catchUp + 0.086 * lift;
    const lock =
      active && !stepping ? clamp(state.position.x - anchor, -0.198, 0.198) * (1 - trailing) : 0;
    foot.x = lerp(foot.x, s * (0.161 + 0.058 * lift) + lock, weight);
    foot.y = lerp(foot.y, forward - pivot - 0.148 * lift, weight);
    foot.z = lerp(foot.z, stance + rise + slide, weight);
    orientation.x = lerp(orientation.x, PI / 2 - roll, weight * weight);
    if (!active && state.wallKick > 0) {
      const peel = smoothstep(1 - weight, 0, 0.21) * smoothstep(weight, 0, 0.36);
      const sole = state.position.y + foot.z - stance;
      const tuck = peel * (1 - smoothstep(sole, 0.05, 0.63)) * smoothstep(sole, -0.76, -0.36);
      foot.y -= tuck * (stepping ? 0.035 : 0.144);
      foot.z += tuck * (stepping ? 0.01 : 0.083);
      if (!stepping) orientation.x -= 0.42 * tuck;
    }
    orientation.y *= 1 - weight;
    orientation.z *= 1 - weight;
    knee.x = lerp(knee.x, s * 0.121, weight);
    knee.y = lerp(knee.y, 0.23, weight);
    knee.z = lerp(knee.z, 1, weight);
  }
  function arm(
    s: number,
    goal: Vector3,
    orientation: Euler,
    elbow: Vector3,
    extend: ReturnType<typeof aerialArm>['extend'],
  ) {
    if (!weight) return;
    const swing = -s * step * Math.cos(PI * phase);
    extend(goal, 0.244 - 0.106 * swing, 0.613 + 0.14 * swing, -0.125 + 0.372 * swing, weight);
    orientation.x = lerp(orientation.x, 1.9 + 0.62 * swing, weight);
    orientation.y = lerp(orientation.y, -s * 0.135, weight);
    orientation.z = lerp(orientation.z, s * 0.206, weight);
    elbow.x = lerp(elbow.x, s * 0.52, weight);
    elbow.y = lerp(elbow.y, -0.76, weight);
    elbow.z = lerp(elbow.z, -0.83, weight);
  }
  return {
    update,
    leg,
    arm,
    hipClearance,
    get weight() {
      return weight;
    },
    get sway() {
      return step * Math.sin(PI * phase) ** 2 * weight;
    },
    get swing() {
      return step * Math.cos(PI * phase) * weight;
    },
  };
}
