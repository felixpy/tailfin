import { Group, MathUtils, Matrix4, Quaternion, Vector3, type Bone } from 'three/webgpu';
import { biped, type Grasp } from '@/plugins/sdk/articulation';
import { armCycle } from '@/plugins/sdk/deck/arm-cycle';
import { joint, prepareSkin } from '@/plugins/sdk/model';
import { spring } from '@/plugins/sdk/spring';
import { dressCrew } from '@/plugins/sdk/surface';
import type { JumpPose, ShipContext } from './spec';
import type { DeckGait } from './jump-walk';
import { deckFoot, deckHips } from './jump-step';
import { clothing } from './outfit';
import { flightGear } from './poses-nylon';
import { makeWingsuit } from './poses-wing';

const { sin, cos, PI } = Math;
const { clamp, lerp, smoothstep } = MathUtils;
const xAxis = new Vector3(1, 0, 0);
const zAxis = new Vector3(0, 0, 1);
const grip: Grasp = {
  fingers: [
    [0.89, 0.88, 0.61],
    [0.86, 0.92, 0.72],
    [0.8, 1.08, 0.8],
    [0.78, 0.94, 0.64],
  ],
  thumb: [-0.1, 0.29, 0.56, -0.78, -0.46],
};

interface Motion {
  t: number;
  airborne: number;
  support: number;
  wing: boolean;
  track: number;
  opening: number;
  pull: number;
  deployment: number;
  stowed: Vector3;
  hands: number;
  turn: number;
  brake: number;
  rollDrive: number;
  rollTuck: number;
  stance: number;
  wind: number;
  gait: DeckGait | undefined;
  step: number;
  swing: number;
  cycle: readonly [ArmCycle, ArmCycle] | undefined;
  lean: number;
  gather: number;
}

type ArmCycle = ReturnType<typeof armCycle>;
type Rig = ReturnType<typeof biped>;
type LimbSide = Rig['sides'][number];

function articulate(ctx: ShipContext, rig: Rig, frame: Bone, side: LimbSide) {
  const { sign, clavicle, measure } = side;
  const bone = (id: string) => joint(ctx.model, id + side.side);
  const arm = bone('Arm'),
    elbow = bone('Elbow'),
    wrist = bone('Wrist');
  const hip = bone('Hip'),
    knee = bone('Knee'),
    ankle = bone('Ankle');
  const roll = new Quaternion();
  const pole = side.knee.clone();
  const { footprint, shoe, supportHeight, plantSole } = deckFoot(
    sign,
    hip,
    bone('Foot').position,
    measure.thigh + measure.shin,
  );
  const relaxedHip = new Quaternion(),
    relaxedKnee = new Quaternion(),
    relaxedShoe = new Quaternion();

  const palm = bone('Palm');
  const riser = new Vector3(
    measure.shoulder.x * 0.7,
    0.017,
    measure.shoulder.z - rig.measure.chest.z + 0.087,
  );
  const inverse = new Matrix4(),
    hand = new Matrix4();
  const commanded = new Vector3(),
    target = new Vector3(),
    bend = new Vector3();
  const forearm = new Vector3(),
    toward = new Vector3();
  const orientation = new Quaternion();
  const freeArm = new Quaternion(),
    freeElbow = new Quaternion(),
    freeWrist = new Quaternion();

  function contactHand(m: Motion, reach: number) {
    const pocket = smoothstep(reach, 0.32, 1);
    const catchTape = smoothstep(m.deployment, 0.49, 0.68) * (1 - m.hands);
    if (!pocket && !catchTape) return;
    wrist.updateWorldMatrix(true, false);
    inverse.copy(frame.matrixWorld).invert();
    hand.multiplyMatrices(inverse, wrist.matrixWorld);
    commanded.copy(palm.position).applyMatrix4(hand);
    orientation.setFromRotationMatrix(hand);
    if (pocket) {
      target
        .set(sign * 0.161, -0.251, -0.233)
        .applyMatrix4(rig.chest.matrixWorld)
        .applyMatrix4(inverse);
      target.sub(commanded).clampLength(0, measure.palm).add(commanded);
    } else {
      target.copy(riser).applyMatrix4(rig.chest.matrixWorld).applyMatrix4(inverse).add(m.stowed);
      target.x += sign * 0.141;
    }
    const weight = Math.max(pocket, catchTape);
    const fraction = Math.min(1, 2 * Math.sqrt(weight));
    const blend = fraction * (2 - fraction);
    target.lerp(commanded, 1 - weight / blend);
    bend.setFromMatrixPosition(elbow.matrixWorld).applyMatrix4(inverse);
    forearm.subVectors(commanded, bend).normalize();
    toward.subVectors(target, bend).normalize();
    orientation.premultiply(roll.setFromUnitVectors(forearm, toward));
    bend.sub(toward.setFromMatrixPosition(arm.matrixWorld).applyMatrix4(inverse));
    freeArm.copy(arm.quaternion);
    freeElbow.copy(elbow.quaternion);
    freeWrist.copy(wrist.quaternion);
    side.arm.reach(target, orientation, bend);
    const fade = 1 - blend;
    arm.quaternion.slerp(freeArm, fade);
    elbow.quaternion.slerp(freeElbow, fade);
    wrist.quaternion.slerp(freeWrist, fade);
  }

  function pose(m: Motion) {
    const { t, wing, track, airborne, opening } = m;
    const pushing = sign === m.support;
    const extension = smoothstep(
      airborne,
      pushing ? 0.11 : 0.18,
      (wing ? 0.85 : 0.74) + (pushing ? 0 : 0.076),
    );
    const launch = 1 - opening;
    const drive =
      smoothstep(airborne, 0, 0.194) *
      (1 - smoothstep(airborne, 0.194, 0.696)) *
      launch *
      (1 - m.pull);
    const reach = wing || sign > 0 ? m.pull : 0;
    const steady = !wing && sign < 0 ? m.pull : 0;
    const bank = m.turn * sign;
    const rollSide = m.rollDrive * sign;
    const narrow = m.rollTuck;
    const command = m.hands * clamp(m.brake + Math.max(0, bank) * 0.76, 0, 1);
    const pull = command * (0.666 + 0.389 * (1 - command) ** 3);
    const chatter = sin(4.17 * t + sign * 0.95) + 0.44 * cos(7.19 * t - sign);
    const glide = extension * (1 - opening);
    const steer = smoothstep(opening, 0.15, 0.96);
    const walking = m.stance * (1 - (m.gait?.upright ?? 1));
    const walk = m.gait?.walk ?? 0;
    const cycle = m.cycle?.[sign < 0 ? 0 : 1];
    const blend = walking * walk;
    const swing = sign * m.swing;
    const run = m.gait?.run ?? 0;
    const ready = m.stance - walking;
    const test = ready * (sign < 0 ? m.wind : 0);

    function angle(idle: number, free: number, atPack: number, suspended: number) {
      return lerp(lerp(lerp(idle, free, glide), atPack, reach), suspended, steer);
    }

    const lift = angle(
      lerp(0.285 + sign * 0.031 + ready * 0.062 + 0.193 * test, cycle?.lift ?? 0, blend) +
        0.18 * m.gather,
      (wing ? 1.292 - 0.29 * narrow : 1.47 - 1.3 * narrow) -
        (wing ? 0.16 : 0.31 - 0.19 * narrow) * rollSide -
        0.084 * bank +
        0.021 * chatter +
        0.13 * steady +
        0.07 * m.brake,
      1.248,
      1.57 - 1.217 * pull,
    );
    const sweep = angle(
      0.017 - 0.29 * ready * sign + 0.17 * test,
      (wing ? 0.064 : -0.263) +
        (wing ? 0.11 : 0.24) * rollSide +
        0.085 * bank +
        0.018 * chatter -
        0.062 * m.brake +
        (pushing ? 0.131 : -0.098) * drive,
      -0.914,
      -0.084 - 0.104 * pull,
    );
    const rotate = angle(
      -0.08 - ready * sign * 0.119 - 1.16 * test,
      wing ? -0.49 : -1.32 + 1.06 * narrow,
      1.888,
      -1.224 + 1.31 * smoothstep(pull, 0, 0.74),
    );
    const fold = angle(
      lerp(
        0.385 + 0.03 * chatter + 1.444 * test + walking * (0.22 + 0.47 * run),
        cycle?.fold ?? 0,
        blend,
      ) +
        drive * (pushing ? 0.434 : 0.166),
      wing
        ? 0.146 + 0.029 * chatter + 0.12 * narrow
        : 1.363 + 0.126 * bank + 0.044 * chatter - 1.07 * narrow,
      1.599,
      1.99 - 0.746 * pull ** 2,
    );
    const pronate = angle(
      lerp(-0.12 + 0.54 * test, cycle?.pronate ?? 0, blend),
      wing ? -1.05 : -0.142,
      0.027,
      -1.08 + 1.06 * pull,
    );
    const droop = angle(
      lerp(0.045 - 0.117 * test, cycle?.droop ?? 0, blend),
      0.217 + 0.034 * chatter + 0.092 * bank,
      0.029,
      0.065,
    );
    const raised = lerp(glide, 1, reach);
    clavicle.rotation.set(
      0,
      -sign * (0.088 * raised + 0.169 * steer * (1 - pull) - 0.085 * reach),
      sign * (0.026 + 0.06 * raised - 0.131 * reach + 0.041 * steer),
    );
    arm.rotation.set(0, -sign * lift, sign * sweep, 'ZYX');
    arm.quaternion.multiply(roll.setFromAxisAngle(zAxis, sign * rotate));
    if (walking || drive)
      arm.quaternion.premultiply(
        roll.setFromAxisAngle(
          xAxis,
          lerp(-swing * (0.29 + 0.32 * run), (cycle?.swing ?? 0) - 0.61 * m.lean, blend) +
            drive * (pushing ? 0.452 : -0.334) -
            0.342 * m.gather,
        ),
      );
    side.bendArm(fold, droop, sign * pronate);
    contactHand(m, reach);
    side.finishArm();
    const hold = Math.max(smoothstep(m.deployment, 0.61, 0.715), reach);
    side.grasp(
      grip,
      (1 - hold) *
        lerp(
          0.49 + 0.29 * glide + 0.33 * test - (sign > 0 ? 0.16 * ready : 0),
          cycle?.open ?? 0,
          blend,
        ),
    );

    const stretch = track * (1 - 0.63 * m.pull);
    const tuck = (1 - smoothstep(airborne, 0.225, 0.765)) * launch;
    const trail =
      smoothstep(airborne, 0.126, 0.351) * (1 - smoothstep(airborne, 0.351, 0.836)) * launch;
    const scissor = sign * (0.06 + 0.037 * sin(t * 2.58));
    const spread =
      stretch * ((wing ? 0.355 : 0.29) + 0.037 * bank + 0.012 * chatter - 0.16 * narrow) +
      0.087 * tuck;
    const thigh =
      stretch * ((wing ? -0.021 : -0.123) + 0.029 * bank + 0.013 * chatter - 0.083 * rollSide) +
      opening * (0.714 + 0.192 * m.brake + scissor) +
      (pushing ? -0.317 : 1.026) * tuck;
    const finish = (m.gait?.gather ?? 0) * (1 - smoothstep(airborne, 0.15, 0.36));
    const flex =
      stretch * ((wing ? -0.071 : -1.065 + 0.79 * narrow) + 0.031 * chatter) -
      opening * (0.648 - 0.291 * m.brake + 0.51 * scissor) -
      (pushing ? 0.13 * tuck + 0.437 * trail + 0.389 * finish : 1.482 * tuck);
    hip.rotation.set(thigh, -sign * spread, -sign * (0.099 * stretch + 0.058 * opening), 'YXZ');
    knee.rotation.set(flex, 0, 0);
    ankle.rotation.set(
      stretch * ((wing ? -0.448 : -0.306) - 0.067 * bank + 0.027 * chatter + 0.097 * m.brake) -
        opening * (0.172 + 0.114 * m.brake) -
        (pushing ? 0.473 - 0.372 * finish : 0.311) * tuck,
      sign * (0.104 * stretch - 0.051 * opening),
      -sign * (0.115 * stretch + 0.053 * opening),
    );
    const plant = pushing
      ? 1 -
        smoothstep(
          airborne,
          0.06 + 0.016 * (m.gait?.gather ?? 0),
          0.172 + 0.038 * (m.gait?.gather ?? 0),
        )
      : 1 - smoothstep(airborne, 0, 0.181);
    if (plant) {
      relaxedHip.copy(hip.quaternion);
      relaxedKnee.copy(knee.quaternion);
      relaxedShoe.copy(ankle.quaternion);
      plantSole(m.gait, pushing, airborne, run);
      pole.x = sign * (0.09 + 0.059 * m.step * Math.abs(m.gait?.lateral ?? 0));
      side.leg.reach(footprint, shoe, pole);
      hip.quaternion.slerp(relaxedHip, 1 - plant);
      knee.quaternion.slerp(relaxedKnee, 1 - plant);
      ankle.quaternion.slerp(relaxedShoe, 1 - plant);
    }
    side.finishLeg();
  }
  return { supportHeight, pose, riser, commanded };
}

export function createJumper(ctx: ShipContext) {
  const { model } = ctx;
  const root = new Group(),
    body = new Group();
  root.name = 'Skydiver';
  root.add(body);
  body.add(model.scene);
  model.scene.position.y = -0.96;
  const rig = biped(model);
  const { pelvis, spine, chest, nape, helmet, sides } = rig;
  const standing = pelvis.position.clone();
  const frame = joint(model, 'Root');
  const limbs = sides.map((side) => articulate(ctx, rig, frame, side));
  const stowed = new Vector3();
  const risers = [new Vector3(), new Vector3()] as const;
  const toggles = [new Vector3(), new Vector3()] as const;
  const palms = [joint(model, 'PalmL'), joint(model, 'PalmR')] as const;
  const local = new Matrix4();
  const paint = clothing(ctx);
  const suit = makeWingsuit(ctx, frame, paint.suit, sides);
  dressCrew(
    { model, bag: ctx.bag, ...(ctx.reflectSky && { reflectSky: ctx.reflectSky }) },
    [0.088, 0.17, 0.25],
  );
  flightGear(ctx, paint);
  prepareSkin(model.scene);

  const shoulder = spring(14),
    look = spring(22),
    brakes = spring(19);
  let last: JumpPose['phase'] | undefined;
  let clock = 0;

  function animate(state: JumpPose & { bank?: number }, gait?: DeckGait) {
    paint.update();
    const { time, phase, dt, wingsuit: wing, pitch } = state;
    if (phase === 'complete' && last === phase) return;
    const deck = phase === 'deck';
    const reset = last === undefined || (deck && last !== 'deck') || dt > 0.35;
    clock += dt;
    last = phase;
    const t = clock;
    const airborne = deck ? 0 : Math.max(0, time);
    const stance = 1 - smoothstep(airborne, 0.012, 0.239);
    const step = (gait?.weight ?? 0) * stance;
    const support = gait && gait.weight > 0.24 && Math.sin(gait.phase) > 0 ? 1 : -1;
    const carry = airborne * Math.max(0, 1 - airborne / 0.18) ** 2;
    const armPhase = gait ? gait.phase - gait.armLag + gait.phaseRate * carry : 0;
    const direction = gait ? gait.forward + (1 - Math.abs(gait.forward)) * gait.lateral : 0;
    const facing = direction < 0 ? PI - armPhase : armPhase;
    const speed = gait ? (gait.phaseRate * gait.stride) / PI : 0;
    const cycle =
      gait?.walk && stance && gait.upright < 1
        ? ([armCycle(facing, -1, speed), armCycle(facing, 1, speed)] as const)
        : undefined;
    const across = (gait?.facing ?? 0) * stance;
    const swing = step * cos(armPhase) * direction * (1 - 0.26 * Math.abs(across));
    const yaw = lerp(0.146 * swing, step * (cycle?.[0].shoulder ?? 0), gait?.walk ?? 0);
    const wind = 0.76 + 0.115 * sin(t * 1.31) + 0.053 * sin(2.65 * t + 0.71);
    const gather = (gait?.gather ?? 0) * (1 - smoothstep(airborne, 0, 0.19));
    deckHips(pelvis.position, standing, gait, stance, wind, gather);
    if (gait && gait.settle < 1 && gait.fast < 1 && stance) {
      let height = pelvis.position.z;
      for (const limb of limbs)
        height = Math.min(height, limb.supportHeight(gait, pelvis.position));
      pelvis.position.z = lerp(pelvis.position.z, height, (1 - gait.fast) * stance);
    }
    const { deployment } = state;
    const opening = smoothstep(deployment, 0.2, 0.78);
    const track = smoothstep(airborne, 0.33, 1.057) * (1 - opening);
    const pull = smoothstep(deployment, 0.002, 0.148) * (1 - smoothstep(deployment, 0.174, 0.356));
    const hands = smoothstep(deployment, 0.68, 0.94);
    const turn = lerp(shoulder(deck ? 0 : state.turn, dt, reset), state.turn, hands);
    const aim = look(deck ? 0 : state.turn, dt, reset);
    const brake = lerp(brakes(deck ? 0 : state.brake, dt, reset), state.brake, hands);
    const flight = smoothstep(airborne, 0.073, 1.024) * (1 - opening);
    const reach =
      smoothstep(airborne, 0.017, 0.25) *
      (1 - smoothstep(airborne, 0.25, 0.75)) *
      (1 - opening) *
      (1 - pull);
    const impulse = sin(PI * opening);
    const breath = 0.011 * sin(2.51 * t) + 0.004 * sin(4.11 * t + 0.76);
    const dive = clamp(-pitch, 0, 0.96);

    const brace = deck ? 0 : (state.bank ?? 0) * (1 - smoothstep(airborne, 0.072, 0.47));
    const roll = state.rollRad ?? 0;
    const rollDrive = (state.rollDrive ?? 0) * (1 - pull);
    const rollTuck = (state.rollTuck ?? 0) * (1 - pull);
    const lead = 0.6 * Math.sin(roll) + 0.4 * rollDrive;
    body.rotation.set(
      (lerp(wing ? -0.3 : -0.2, pitch, smoothstep(airborne, 0.41, 1.08)) - PI * 0.5) * flight -
        0.124 * reach +
        (0.142 + 0.091 * brake) * opening +
        0.129 * impulse,
      roll,
      brace,
      'ZXY',
    );
    const arch = (wing ? 0.177 : 0.219) * flight - 0.13 * rollTuck;
    const lean =
      -0.169 * (1 - flight - opening) +
      arch -
      0.141 * opening -
      0.164 * impulse +
      breath -
      0.214 * reach -
      stance * (0.07 + 0.052 * wind) -
      0.175 * gather;
    const balanced = wing ? 1 - pull : 1;
    spine.rotation.set(
      0.48 * lean,
      0.052 * turn * balanced - 0.034 * stance + 0.085 * lead + 0.057 * across,
      -0.053 * turn * balanced -
        0.103 * (stance - step) +
        0.55 * yaw +
        support * 0.086 * reach -
        0.087 * across,
    );
    const steer = turn * (1 - pull);
    chest.rotation.set(
      0.52 * lean,
      0.053 * steer + 0.051 * stance + 0.12 * lead,
      -0.068 * steer +
        (wing ? 0 : 0.083 * pull) -
        (stance - step) * (0.046 + 0.073 * wind) +
        0.45 * yaw -
        0.112 * across +
        support * 0.097 * reach,
    );
    const glance = 0.104 * sin(1.12 * t) * (1 - flight) + 0.034 * sin(2.36 * t + 0.71);
    const gaze =
      -0.447 * aim +
      glance +
      0.156 * pull +
      (stance - step) * (0.15 + 0.18 * wind) -
      0.89 * yaw -
      0.38 * across;
    const extensionRad =
      ((wing ? 0.619 : 0.558) + 0.091 * dive) * flight +
      0.206 * reach +
      0.126 * gather +
      0.045 * (1 - flight - opening) -
      0.162 * impulse -
      0.081 * opening;
    nape.rotation.set(0.396 * extensionRad, -0.108 * turn - 0.14 * lead, 0.41 * gaze);
    helmet.rotation.set(0.604 * extensionRad + breath, -0.098 * turn, 0.59 * gaze, 'ZXY');
    if (deployment > 0.49 && hands < 1) {
      const tilt =
        (wing ? 0.853 : 0.56) * (1 - smoothstep(deployment, 0.12, 0.78)) -
        0.064 * sin(PI * smoothstep(deployment, 0.68, 1)) +
        0.026 * state.brake;
      stowed.set(0, 0.336, 0.068).applyAxisAngle(xAxis, PI / 2 - body.rotation.x + tilt);
    }
    const motion = {
      t,
      wing,
      airborne,
      support,
      track,
      opening,
      pull,
      deployment,
      stowed,
      hands,
      turn,
      brake,
      rollDrive,
      rollTuck,
      stance,
      wind,
      gait,
      step,
      swing,
      cycle,
      lean,
      gather,
    };
    for (const limb of limbs) limb.pose(motion);

    frame.updateWorldMatrix(true, true);
    local.copy(root.matrixWorld).invert();
    for (const i of [0, 1] as const) {
      risers[i].copy(limbs[i]!.riser).applyMatrix4(chest.matrixWorld).applyMatrix4(local);
      if (hands > 0 && hands < 1)
        toggles[i].copy(limbs[i]!.commanded).applyMatrix4(frame.matrixWorld);
      else toggles[i].setFromMatrixPosition(palms[i].matrixWorld);
      toggles[i].applyMatrix4(local);
    }
    const pressure = smoothstep(airborne, 0.298, 1.16) * (1 - opening) * (1 - 0.32 * rollTuck);
    suit(wing, t, pressure, deployment, 1 - smoothstep(airborne, 0.14, 0.69));
  }

  return { root, animate, risers, toggles };
}
