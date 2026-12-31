import { Bone, MathUtils, Quaternion, Vector3, type Group } from 'three/webgpu';
import type { Model } from '../index';
import { distributeTwist, limb } from '../limb';
import { joint } from '../model';
import { contactHull } from './board-gait';

const { lerp, smoothstep } = MathUtils;
const across = new Vector3(1, 0, 0);
const along = new Vector3(0, 0, 1);
const pi = Math.PI;

function arc(t: number, start: number, high: number, fall: number, end: number) {
  return smoothstep(t, start, high) * (1 - smoothstep(t, fall, end));
}

export function exitPath() {
  const lip = new Vector3(),
    normal = new Vector3();
  const motion = { t: 0, heading: 0, height: 0, forward: 0, lip, normal, end: 0 };
  function begin(to: Vector3) {
    if (Math.abs(to.x) > 3.8) normal.set(Math.sign(to.x), 0, 0);
    else normal.set(0, 0, Math.sign(to.z));
    motion.heading = Math.atan2(-normal.x, -normal.z);
    lip.set(normal.x ? normal.x * 3.8 : to.x, 0, normal.z ? (normal.z > 0 ? 6 : -9) : to.z);
    motion.end = (to.x - lip.x) * normal.x + (to.z - lip.z) * normal.z;
    motion.t = 0;
    motion.height = -0.595;
    motion.forward = -0.448;
  }
  function step(eye: Vector3, from: Vector3, to: Vector3, seconds: number) {
    const t = Math.min(1, seconds / 0.904);
    const pull = smoothstep(t, 0, 0.62);
    motion.t = t;
    motion.height =
      lerp(-0.595, 0.94, 0.582 * pull + 0.418 * smoothstep(t, 0.616, 1)) +
      0.122 * arc(t, 0.22, 0.53, 0.68, 0.96) +
      0.137 * arc(t, 0.515, 0.62, 0.72, 0.87) +
      0.077 * arc(t, 0.421, 0.52, 0.545, 0.612) -
      0.014 * arc(t, 0.595, 0.641, 0.672, 0.719) +
      0.041 * arc(t, 0.674, 0.753, 0.795, 0.896);
    motion.forward =
      lerp(-0.448, 0.096, 0.14 * pull + 0.86 * smoothstep(t, 0.445, 0.676)) +
      (motion.end - 0.096) * smoothstep(t, 0.797, 0.995);
    eye.lerpVectors(from, to, smoothstep(t, 0.05, 0.94));
    eye.y = lerp(from.y, to.y, 0.56 * pull + 0.44 * smoothstep(t, 0.53, 0.982));
    return t === 1;
  }
  return { motion, begin, step };
}
export function clamber(model: Model, root: Group) {
  const frame = joint(model, 'Root'),
    head = joint(model, 'Helmet'),
    pelvis = joint(model, 'Pelvis'),
    spine = joint(model, 'Spine'),
    chest = joint(model, 'Chest'),
    neck = joint(model, 'Nape');
  const sides = (['L', 'R'] as const).map((suffix) => {
    const get = (name: string) => joint(model, name + suffix);
    const hand = get('Wrist'),
      foot = get('Ankle'),
      ankle = new Bone(),
      contact = new Bone();
    foot.add(ankle);
    hand.add(contact);
    return {
      hand,
      upper: get('Arm'),
      reach: get('Elbow').position.length() + hand.position.length(),
      foot,
      sole: contactHull(model, foot),
      sign: suffix === 'L' ? -1 : 1,
      arm: limb(frame, get('Arm'), get('Elbow'), hand, contact, {
        minimumBend: 0.08,
        maximumBend: 2.51,
        hingeSign: -1,
        protractionRad: 0.22,
      }),
      leg: limb(frame, get('Hip'), get('Knee'), foot, ankle, {
        minimumBend: 0.06,
        maximumBend: 2.47,
        hingeSign: -1,
      }),
      twist: distributeTwist(get('Forearm'), hand, 0.54),
      hip: get('Hip'),
      seat: get('SeatFold'),
      knee: get('Knee'),
      cap: get('Kneecap'),
      elbow: get('Elbow'),
      cuff: get('ElbowFold'),
      collar: get('Clavicle'),
      pads: [
        { bone: get('Thumb1'), extension: 0.043 },
        { bone: get('Index1'), extension: -0.057 },
        { bone: get('Middle1'), extension: -0.003 },
        { bone: get('Ring1'), extension: 0.02 },
        { bone: get('Little1'), extension: 0.07 },
      ],
    };
  });
  const pole = new Vector3(),
    goal = new Vector3(),
    swingAxis = new Vector3(),
    bend = new Quaternion(),
    pose = new Quaternion(),
    pronation = new Quaternion();
  return function climb(
    { t, heading, lip, normal, forward, height, end }: ReturnType<typeof exitPath>['motion'],
    approach = 1,
  ) {
    const press = arc(t, 0, 0.55, 0.674, 1);
    root.rotation.set(0, heading, 0, 'YXZ');
    root.position.copy(lip).addScaledVector(normal, forward);
    root.position.y = height;
    model.scene.position.set(0, -0.94, 0);
    const carry = 0.166 * arc(t, 0.63, 0.76, 0.788, 0.93);
    pelvis.position.set(carry, 0, 0.94);
    const pivot = arc(t, 0.42, 0.604, 0.684, 0.884);
    const load = arc(t, 0.505, 0.667, 0.674, 0.84);
    pelvis.rotation.set(-0.73 * press - 0.072 * load, 0, 0);
    spine.rotation.set(
      -0.157 * (1 - t) - 0.423 * press - 0.259 * load,
      -0.225 * pivot - 0.063 * load,
      -0.25 * pivot - 0.06 * load,
    );
    chest.rotation.set(
      -0.097 * (1 - t) - 0.195 * press,
      -0.096 * pivot - 0.054 * load,
      -0.126 * pivot - 0.033 * load,
    );
    neck.rotation.set(0.027 + 0.247 * press + 0.15 * load, 0, 0.074 * pivot);
    head.rotation.set(0.75 * press, 0.062 * pivot, 0.27 * pivot);

    const spread = arc(t, 0.55, 0.72, 0.812, 0.965);
    const brace = arc(t, 0.25, 0.46, 0.68, 0.86);
    const grip = smoothstep(t, 0, 0.13);
    const lift = 1 - smoothstep(approach, 0.58, 1);
    for (const part of sides) {
      const { sign } = part;
      const lead = sign > 0;
      const release = smoothstep(t, lead ? 0.593 : 0.666, 0.969);
      const balance = lead ? arc(t, 0.448, 0.578, 0.653, 0.845) : 0;
      const roll = lead ? smoothstep(t, 0.456, 0.66) : smoothstep(t, 0.666, 0.855);
      const swing = lerp(smoothstep(t, lead ? 0.58 : 0.697, 0.821), 0.65, balance);
      const plantWidth = lerp(0.256, lead ? 0.348 : 0.284, grip);
      const reachWidth = lead ? 0.182 * arc(t, 0.448, 0.531, 0.567, 0.67) : 0;
      const width =
        lerp(plantWidth, 0.25, release) +
        (lead ? 0.092 * spread : 0.168 * arc(t, 0.666, 0.739, 0.79, 0.943));
      part.collar.rotation.set(0.139 * press, lead ? 0 : -0.292 * load, lead ? 0 : -0.24 * load);
      goal.set(
        sign * width + carry * release + 0.065 * balance + reachWidth,
        lerp(lerp(0.061, 0.275, grip) - forward, 0.083 * sign, release) -
          0.385 * lift -
          0.045 * balance,
        0.94 +
          lerp(lerp(0.15355, lead ? 0.034 : 0.035, grip) - height, -0.088, release) +
          0.14 * lift +
          0.617 * balance +
          (lead ? 0 : 0.133 * arc(t, 0.666, 0.716, 0.749, 0.852)),
      );
      pole.set(
        sign * lerp(0.52, lead ? 1.32 : 0.74, brace),
        -1 - (lead ? 0.1 * balance : 1.67 * pivot),
        0.042 + 0.62 * arc(t, 0.02, 0.105, 0.138, 0.315) + 0.49 * balance,
      );
      const pitch = lerp(pi * 0.545, pi * 0.5 + (lead ? 0.161 : 0.168), grip);
      pose
        .setFromAxisAngle(across, -lerp(pitch, pi * 0.95, swing))
        .multiply(pronation.setFromAxisAngle(along, sign * (pi * 0.5 + 0.06 * grip) * (1 - roll)));
      const straighten = smoothstep(t, lead ? 0.461 : 0.679, lead ? 0.589 : 0.73);
      if (straighten > 0) {
        part.upper.getWorldPosition(swingAxis);
        frame.worldToLocal(swingAxis);
        const distance = goal.distanceTo(swingAxis);
        const flex = distance - part.reach + 0.059;
        if (flex > 0) {
          const relief = flex + 0.041 * Math.expm1(-flex / 0.041);
          goal.lerp(swingAxis, (relief / distance) * straighten);
        }
      }
      part.arm.reach(goal, pose, pole);
      for (const { bone, extension } of part.pads)
        bone.rotation.set(0, -sign * extension * grip * (1 - release), 0);
      swingAxis.copy(along).applyQuaternion(part.hand.quaternion);
      bend.setFromUnitVectors(swingAxis, pole.copy(part.hand.position).normalize());
      part.hand.quaternion.premultiply(pose.identity().slerp(bend, 0.87 * straighten));
      part.twist();
      part.cuff.quaternion.identity().slerp(part.elbow.quaternion, 0.51);
      const up = smoothstep(t, lead ? 0.345 : 0.53, lead ? 0.526 : 0.727);
      const land = smoothstep(t, lead ? 0.472 : 0.645, lead ? 0.588 : 0.856);
      const reach = lerp(-0.563, lead ? -0.355 : -0.504, up);
      const depth = lerp(
        Math.max(-1.178, height - (lead ? 0.619 : 0.714)),
        lead ? 0.116 : 0.265,
        up,
      );
      const setDown = smoothstep(t, lead ? 0.538 : 0.754, lead ? 0.601 : 0.863);
      const step = lead ? smoothstep(t, 0.867, 0.986) : 0;
      const landing = lead ? lerp(0.088, end - 0.012, step) : end - 0.012;
      const planted = lead ? 1 - step : 0;
      const plant = lerp(
        0.092 + (lead ? 0.024 * smoothstep(t, 0.23, 0.47) : 0),
        0.069 + 0.245 * planted,
        land,
      );
      const clearance = lead
        ? 0.036 * Math.sin(pi * step)
        : 0.013 * arc(t, 0.751, 0.778, 0.787, 0.814);
      goal.set(
        sign * plant + (lead ? 0 : carry * (1 - land)),
        lerp(reach, landing, land) - forward,
        0.94 + lerp(depth, part.sole.height, setDown) + clearance - height,
      );
      if (lead) goal.z = Math.min(goal.z, 0.94 - Math.sqrt(Math.max(0, 0.319 ** 2 - goal.y ** 2)));
      const flare = lead ? arc(t, 0.29, 0.43, 0.542, 0.76) : 0;
      pole.set(sign * lerp(0.236, 1.056, flare), 1, lerp(0.13, 0.44, flare));
      pose.setFromAxisAngle(across, lerp(-0.83, part.sole.pitch, up));
      if (lead) pose.premultiply(pronation.setFromAxisAngle(along, -0.36 * planted * up));
      part.leg.reach(goal, pose, pole);
      const point = 1 - smoothstep(t, lead ? 0.447 : 0.733, lead ? 0.522 : 0.85);
      part.foot.quaternion.slerp(pose.setFromAxisAngle(across, -0.375), point);
      part.seat.quaternion.identity().slerp(part.hip.quaternion, 0.55);
      part.cap.quaternion.identity().slerp(part.knee.quaternion, 0.5);
    }
  };
}
