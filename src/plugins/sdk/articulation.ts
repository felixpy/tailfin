import { Euler, Quaternion, Vector3, type Bone, type Object3D } from 'three/webgpu';
import { joint } from './model';
import { distributeTwist, limb } from './limb';
import type { Model, Seat } from './index';

import { digits } from './biped-joints';

const down = new Vector3(0, 0, -1);
const hinge = new Vector3(1, 0, 0);
const axis = new Vector3(0, 0, 1);

type Flexion = readonly [number, number, number];
export interface Grasp {
  fingers: readonly [Flexion, Flexion, Flexion, Flexion];
  thumb: readonly [number, number, number, number, number];
}

export function bindFingers(bone: (name: string) => Bone, sign: number) {
  const fingers = digits.map(
    (name) => [bone(name + '1'), bone(name + '2'), bone(name + '3')] as const,
  );
  const first = fingers[digits.indexOf('Index')]!;
  const last = fingers[digits.indexOf('Little')]!;
  const hand = new Quaternion().setFromUnitVectors(first[1].position.clone().normalize(), down);
  const knuckles = first[0].position.clone().sub(last[0].position).applyQuaternion(hand);
  const q = new Quaternion();
  hand.premultiply(q.setFromAxisAngle(axis, Math.atan2(knuckles.x, knuckles.y)));
  const back = hand.clone().invert();
  const rotateDigits = Math.abs(hand.w) < 1 - 1e-9;

  function grasp(hold?: Grasp, open = 0, curl = 1, thumbOpen = open) {
    for (const [i, [base, middle, end]] of fingers.entries()) {
      if (i === 4) {
        const [a, b, c, d, e] = hold?.thumb ?? [-0.1, 0.1, 0.12, -0.21, -0.1];
        base.rotation.set(
          a + (0.65 - a) * thumbOpen,
          sign * (b - 0.36 * thumbOpen),
          sign * (c - 0.17 * thumbOpen),
        );
        middle.rotation.set(d + (-0.065 - d) * thumbOpen, 0, 0);
        end.rotation.set(e + (-0.035 - e) * thumbOpen, 0, 0);
      } else {
        const [a, b, c] = hold?.fingers[i] ?? [
          (0.13 + 0.02 * (3 - i)) * curl,
          0.24 * curl,
          0.16 * curl,
        ];
        base.rotation.set((i - 1.55) * 0.139 * open, sign * (a + (0.051 - a) * open), 0);
        middle.rotation.set(0, sign * (b + (0.078 - b) * open), 0);
        end.rotation.set(0, sign * (c + (0.057 - c) * open), 0);
      }
      if (rotateDigits) {
        for (const link of fingers[i]!) link.quaternion.premultiply(back).multiply(hand);
      }
    }
  }

  return { hand, grasp };
}

export function biped(model: Model) {
  const pelvis = joint(model, 'Pelvis');
  const spine = joint(model, 'Spine');
  const chest = joint(model, 'Chest');
  const nape = joint(model, 'Nape'),
    helmet = joint(model, 'Helmet');
  const frame = joint(model, 'Root');
  const standing = pelvis.position.clone();
  function restPoint(node: Bone) {
    const p = new Vector3();
    let cursor: Object3D | null = node;
    while (cursor !== frame) {
      if (!cursor) throw new Error('Joint outside biped Root: ' + node.name);
      p.multiply(cursor.scale).applyQuaternion(cursor.quaternion).add(cursor.position);
      cursor = cursor.parent;
    }
    return p;
  }
  const origin = restPoint(pelvis);
  const fromPelvis = (node: Bone) => restPoint(node).sub(origin);
  const measure = { chest: fromPelvis(chest) };
  const sides = (['L', 'R'] as const).map((side, index) => {
    const bone = (name: string) => joint(model, name + side);
    const sign = index * 2 - 1;
    const clavicle = bone('Clavicle');
    const hip = bone('Hip'),
      kneeJoint = bone('Knee'),
      elbowJoint = bone('Elbow');
    const proportions = {
      shoulder: fromPelvis(bone('Arm')),
      hip: fromPelvis(hip),
      grip: fromPelvis(bone('Palm')),
      sole: fromPelvis(bone('Foot')),
      upperArm: elbowJoint.position.length(),
      forearm: bone('Wrist').position.length(),
      palm: bone('Palm').position.length(),
      thigh: kneeJoint.position.length(),
      shin: bone('Ankle').position.length(),
      foot: bone('Foot').position.length(),
    };
    const shoulder = bone('Arm'),
      wrist = bone('Wrist');
    const upper = new Quaternion().setFromUnitVectors(
      elbowJoint.position.clone().normalize(),
      down,
    );
    const lower = new Quaternion().setFromUnitVectors(wrist.position.clone().normalize(), down);
    const elbowBind = upper.clone().invert(),
      wristBind = lower.clone().invert();
    const q = new Quaternion();
    const { hand, grasp } = bindFingers(bone, sign);
    function bendArm(flexion: number, droop: number, twist: number) {
      shoulder.quaternion.multiply(upper);
      elbowJoint.quaternion
        .copy(elbowBind)
        .multiply(q.setFromAxisAngle(hinge, flexion))
        .multiply(lower);
      wrist.quaternion
        .copy(wristBind)
        .multiply(q.setFromAxisAngle(hinge, droop))
        .multiply(q.setFromAxisAngle(axis, twist))
        .multiply(hand);
    }
    const forearm = distributeTwist(bone('Forearm'), wrist, 0.62);
    const arm = limb(frame, shoulder, elbowJoint, wrist, bone('Palm'), {
      minimumBend: 0.09,
      protractionRad: 0.34,
      maximumBend: 2.61,
      hingeSign: 1,
    });
    const leg = limb(frame, hip, kneeJoint, bone('Ankle'), bone('Foot'), {
      minimumBend: 0.075,
      maximumBend: 2.57,
      hingeSign: -1,
    });
    const elbow = new Vector3(sign * 0.385, -0.7, -1);
    const knee = new Vector3(sign * 0.43, 1, 0.135);
    const shoe = new Quaternion().setFromEuler(new Euler(0.078, 0, -sign * 0.13, 'ZXY'));
    const thigh = bone('SeatFold'),
      pad = bone('Kneecap'),
      cuff = bone('ElbowFold');
    function finishArm() {
      forearm();
      cuff.quaternion.identity().slerp(elbowJoint.quaternion, 0.5);
    }
    function finishLeg() {
      thigh.quaternion.identity().slerp(hip.quaternion, 0.57);
      pad.quaternion.identity().slerp(kneeJoint.quaternion, 0.51);
    }
    return {
      sign,
      side,
      measure: proportions,
      bendArm,
      finishArm,
      finishLeg,
      clavicle,
      arm,
      leg,
      elbow,
      knee,
      grasp,
      mount(seat: Seat, rightHand = seat.rightGrip) {
        arm.pin(index === 0 ? seat.leftGrip : rightHand, null, elbow);
        leg.pin(index === 0 ? seat.leftStep : seat.rightStep, shoe, knee);
        finishArm();
        finishLeg();
      },
    };
  });
  const rest = [...model.byName.values()]
    .filter((node) => node.type === 'Bone')
    .map((bone) => ({
      bone,
      orientation: bone.quaternion.clone(),
      position: bone.position.clone(),
    }));
  function stand() {
    for (const { bone, orientation, position } of rest) {
      bone.position.copy(position);
      bone.quaternion.copy(orientation);
    }
    for (const side of sides) side.grasp();
  }
  return { pelvis, spine, chest, nape, helmet, standing, sides, stand, measure };
}
