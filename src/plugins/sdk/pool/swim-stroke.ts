import { Bone, Euler, MathUtils, Quaternion, Vector3 } from 'three/webgpu';
import { biped } from '../articulation';
import { digits } from '../biped-joints';
import { limb, distributeTwist } from '../limb';
import type { Model } from '../index';
import { joint } from '../model';
import type { Stroke } from '@/gameplay/water-sports';
import { crawlCruise, crawlSprint, type SwimCycle } from './swim-cycle';

type Path = readonly (readonly [number, number, number])[];
const { cos, sin, PI } = Math;
const { smoothstep, lerp } = MathUtils;
const tau = 2 * PI;
const paths: Record<Stroke, Path> = {
  crawl: [
    [0.18, 0.13, 2.04],
    [0.202, 0.206, 2.032],
    [0.225, 0.384, 1.916],
    [0.189, 0.526, 1.64],
    [0.167, 0.52, 1.399],
    [0.2, 0.391, 1.166],
    [0.236, 0.17, 1.003],
    [0.302, -0.041, 1.025],
    [0.43, -0.146, 1.219],
    [0.47, -0.192, 1.521],
    [0.357, -0.15, 1.827],
    [0.242, -0.02, 1.99],
  ],
  breast: [
    [0.123, 0.117, 2.076],
    [0.201, 0.125, 2.034],
    [0.43, 0.203, 1.958],
    [0.564, 0.301, 1.748],
    [0.399, 0.409, 1.591],
    [0.209, 0.302, 1.632],
    [0.176, 0.17, 1.868],
    [0.144, 0.126, 2.02],
    [0.127, 0.122, 2.062],
    [0.124, 0.118, 2.074],
    [0.123, 0.095, 2.078],
    [0.122, 0.091, 2.079],
  ],
  butterfly: [
    [0.262, 0.131, 2.035],
    [0.358, 0.237, 1.976],
    [0.455, 0.394, 1.786],
    [0.324, 0.527, 1.558],
    [0.191, 0.479, 1.419],
    [0.221, 0.362, 1.143],
    [0.28, 0.109, 0.953],
    [0.384, -0.086, 0.999],
    [0.604, -0.214, 1.216],
    [0.711, -0.209, 1.489],
    [0.662, -0.18, 1.74],
    [0.429, -0.091, 1.958],
  ],
};
function spline(knots: Path, t: number, out: Vector3) {
  const n = knots.length;
  const i = Math.floor(t * n);
  const u = t * n - i;
  const a = knots[(i + n - 1) % n]!,
    b = knots[i % n]!,
    c = knots[(i + 1) % n]!,
    d = knots[(i + 2) % n]!;
  function axis(k: 0 | 1 | 2) {
    return (
      b[k] +
      0.5 *
        u *
        (c[k] -
          a[k] +
          u * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k] + u * (3 * (b[k] - c[k]) + d[k] - a[k])))
    );
  }
  return out.set(axis(0), axis(1), axis(2));
}
function recover(t: number) {
  return smoothstep(t, 0.5, 0.7) * (1 - smoothstep(t, 0.79, 0.97));
}

export function swimStroke(model: Model) {
  const rig = biped(model);
  const { pelvis: hips, spine, chest, nape: neck, helmet: head } = rig;
  const frame = joint(model, 'Root');
  const goal = new Vector3(),
    pole = new Vector3(),
    angles = new Euler(),
    palm = new Quaternion();
  const sides = rig.sides.map(({ side: suffix, sign, measure, clavicle, grasp }) => {
    const get = (name: string) => joint(model, name + suffix);
    const hand = get('Wrist'),
      elbow = get('Elbow'),
      grip = new Bone();
    hand.add(grip);
    const joints = digits.flatMap((name) => [1, 2, 3].map((i) => get(name + i)));
    const rest = joints.map((bone) => bone.quaternion.clone());
    grasp();
    const relaxed = joints.map((bone) => bone.quaternion.clone());
    grasp(
      {
        fingers: [
          [0.053, 0.07, 0.044],
          [0.046, 0.062, 0.04],
          [0.036, 0.052, 0.033],
          [0.029, 0.043, 0.03],
        ],
        thumb: [0.065, 0.062, 0.04, -0.087, -0.037],
      },
      0.084,
    );
    const fingers = joints.map((bone, i) => {
      const firm = bone.quaternion.clone();
      bone.quaternion.copy(rest[i]!);
      return { bone, firm, relaxed: relaxed[i]!, rest: rest[i]! };
    });
    return {
      sign,
      fingers,
      shoulder: clavicle,
      origin: measure.shoulder.clone().add(rig.standing),
      scale: (measure.upperArm + measure.forearm) / 0.578,
      straight: new Quaternion().setFromUnitVectors(
        new Vector3(0, 0, 1),
        hand.position.clone().normalize(),
      ),
      arm: limb(frame, get('Arm'), elbow, hand, grip, {
        minimumBend: 0.115,
        maximumBend: 2.43,
        hingeSign: -1,
        protractionRad: 0.29,
      }),
      elbow,
      cuff: get('ElbowFold'),
      hand,
      twist: distributeTwist(get('Forearm'), hand, 0.54),
      hip: get('Hip'),
      seat: get('SeatFold'),
      knee: get('Knee'),
      cap: get('Kneecap'),
      foot: get('Ankle'),
    };
  });
  let last: Stroke = 'crawl',
    blend = 1;
  const weights = new Vector3(1, 0, 0),
    start = new Vector3(),
    path = new Vector3();
  function add(knots: Path, t: number, weight: number) {
    if (!weight) return 0;
    goal.addScaledVector(spline(knots, t, path), weight);
    return path.lengthSq() * weight;
  }
  function stroke(
    cycle: SwimCycle,
    dt: number,
    time: number,
    drive: number,
    deep: number,
    reach: number,
    tight: number,
    floor: number,
    pace = crawlCruise,
  ) {
    const { style, phase } = cycle;
    if (last !== style) {
      start.copy(weights);
      last = style;
      blend = 0;
    }
    blend = Math.min(1, blend + dt * 2.6);
    weights
      .set(style === 'crawl' ? 1 : 0, style === 'breast' ? 1 : 0, style === 'butterfly' ? 1 : 0)
      .lerp(start, 1 - smoothstep(blend, 0, 1));
    const { x: crawl, y: breast, z: fly } = weights;
    const beat = phase * tau;
    const turn = smoothstep(phase, 0.305, 0.55) * (1 - smoothstep(phase, 0.62, 0.814));
    const inhale = lerp(0.5 - 0.5 * cos(beat), turn, crawl);
    const breath = drive * (1 - deep) * inhale;
    const paceUp = smoothstep(pace, crawlCruise, crawlSprint);
    const roll = drive * crawl;
    const strokeAngle = beat - 0.755;
    const shoulder = roll * lerp(0.887, 0.853, paceUp) * cos(strokeAngle);
    const pelvis = roll * lerp(0.435, 0.321, paceUp) * cos(strokeAngle - lerp(0.467, 0.84, paceUp));
    const twist = shoulder - pelvis;
    const nod = breath * (1 - 0.82 * crawl);
    const look = -0.92 * shoulder - 1.32 * roll * (1 - deep) * turn;
    const wave =
      drive *
      (crawl * 0.033 * cos(beat * 2) -
        breast * 0.144 * cos(beat) +
        fly * 0.149 * sin(beat * 2 - 0.358));
    hips.position.copy(rig.standing);
    hips.rotation.set(-wave * 0.53, 0, pelvis);
    spine.rotation.set(0.035 + wave * 0.48, 0.024 * shoulder, twist * 0.365);
    chest.rotation.set(0.043 + wave * 0.52 + 0.073 * nod, 0, twist * 0.635);
    neck.rotation.set(0.114 + nod * 0.14, 0, look * 0.392);
    head.rotation.set(0.07 + nod * 0.13, 0, look * 0.608);
    for (const part of sides) {
      const { sign, hip, seat, knee, cap, foot } = part;
      const alternate = sign < 0 ? (phase + 0.5) % 1 : phase;
      const paddle = sin(time * 3.2 + sign * 0.67);
      const flip = sin(beat * 3 + (sign * PI) / 2) * (1 - 0.45 * floor);
      const whip = sin(beat * 2 - 0.86);
      const fold = 0.5 - 0.5 * cos(beat - 0.34);
      const frog = fold * fold;
      const extension =
        crawl * (0.156 + 0.219 * flip) +
        breast * (0.065 + 0.58 * frog) +
        fly * (0.145 + 0.21 * whip);
      const curl =
        crawl * (0.231 + 0.199 * sin(3 * beat + (sign * PI) / 2 - 0.81)) +
        breast * (0.118 + 1.59 * frog) +
        fly * (0.23 + 0.201 * sin(beat * 2 - 1.558));
      const flare = lerp(-0.039, -0.047 - 0.352 * frog, breast);
      const kick = lerp(drive, 1, deep * 0.91) * (1 - 0.36 * tight * (1 - reach));
      hip.rotation.set(
        lerp(0.92 + 0.196 * paddle, extension, kick),
        sign * lerp(-0.298, flare, kick),
        breast * sign * 0.457 * frog * drive,
      );
      knee.rotation.set(-lerp(1.865 + 0.13 * paddle, curl, kick), 0, 0);
      foot.rotation.set(
        lerp(-0.61, -1.073 + breast * 0.99 * frog, kick),
        sign * 0.046,
        -breast * sign * 0.86 * frog * drive,
      );
      seat.quaternion.identity().slerp(hip.quaternion, 0.55);
      cap.quaternion.identity().slerp(knee.quaternion, 0.5);
      goal.setScalar(0);
      const square =
        add(paths.crawl, alternate, crawl) +
        add(paths.breast, phase, breast) +
        add(paths.butterfly, phase, fly);
      const spread = square - goal.lengthSq();
      goal.x += spread * 0.49;
      goal.y += spread * 0.835;
      const sweep = drive * reach;
      const lane = lerp(0.452 + 0.068 * paddle, goal.x, sweep);
      goal.x = lane * (1 - 0.35 * tight * smoothstep(lane, 0.19, 0.49));
      const insweep =
        breast * sweep * smoothstep(phase, 0.313, 0.47) * (1 - smoothstep(phase, 0.51, 0.69));
      goal.y = lerp(0.36 + 0.054 * cos(time * 3.2), goal.y, sweep);
      goal.y *= 1 - 0.57 * floor * (1 - 0.52 * insweep) - 0.46 * tight * (1 - reach);
      goal.z = lerp(1.319 + 0.064 * paddle + 0.31 * deep, goal.z, sweep);
      goal
        .set(sign * (goal.x - 0.168), goal.y - 0.025, goal.z - 1.498)
        .multiplyScalar(part.scale)
        .add(part.origin);
      const glide =
        breast * sweep * (1 - smoothstep(phase, 0, 0.212) + smoothstep(phase, 0.313, 0.522));
      const recovery = sweep * (crawl * recover(alternate) + fly * 0.42 * recover(phase));
      const tuck = -0.77 + 0.49 * glide + 0.22 * insweep;
      pole.set(
        sign * (1.27 * cos(tuck) - 0.46 * recovery),
        1.27 * sin(tuck) + 0.217 * deep * (1 - glide) - 0.26 * recovery,
        -0.316,
      );
      part.shoulder.quaternion.identity();
      part.arm.reach(goal, palm.identity(), pole);
      const pronation =
        crawl * (0.78 * cos(tau * alternate - 0.145) + 0.035) +
        fly * (0.71 * cos(beat + 0.28) + 0.04);
      const flex = crawl * cos(alternate * tau) + fly * cos(beat);
      angles.set(
        0.036 + 0.052 * recovery + 0.15 * glide,
        sign * (-0.115 * flex * sweep + 0.174 * recovery - 0.118 * glide),
        sign * (pronation * sweep + 0.37 * recovery + 0.25 * glide - 0.34 * insweep),
        'ZXY',
      );
      part.hand.quaternion.copy(part.straight).multiply(palm.setFromEuler(angles));
      const relax = (1 - sweep) * (0.32 + 0.14 * paddle) + 0.84 * recovery + 0.28 * insweep;
      for (const { bone, firm, relaxed } of part.fingers)
        bone.quaternion.slerpQuaternions(firm, relaxed, relax);
      part.twist();
      part.cuff.quaternion.identity().slerp(part.elbow.quaternion, 0.51);
    }
    return inhale;
  }
  function release() {
    for (const part of sides) for (const { bone, rest } of part.fingers) bone.quaternion.copy(rest);
  }
  return Object.assign(stroke, { release });
}
