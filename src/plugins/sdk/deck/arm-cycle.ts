import { MathUtils } from 'three/webgpu';

import { joint } from '../model';
import type { Model } from '../index';
import type { biped } from '../articulation';

const { lerp, smoothstep } = MathUtils;

export function armCycle(phase: number, sign: number, speed: number) {
  const fast = smoothstep(speed, 1.1, 1.83);
  const run = smoothstep(speed, 1.83, 3);
  const transition = smoothstep(speed, 1.4, 2.55);
  const drive = 0.58 + 0.42 * smoothstep(speed, 0.2, 1.12);
  const c = Math.cos(phase),
    s = Math.sin(phase);
  const c2 = c * c - s * s,
    s2 = 2 * c * s;
  const c3 = c2 * c - s2 * s,
    s3 = s2 * c + c2 * s;
  const flexion =
    ((sign * (-6.006 * c + 1.66 * s - 0.59 * c3 + 0.21 * s3) + 3.414 * c2 - 1.194 * s2) * Math.PI) /
    180;
  const rotation = ((-4.097 * c + 1.956 * s + 0.197 * c3 - 0.133 * s3) * Math.PI) / 180;
  const runBend =
    ((sign * (-4.12 * c + 9.656 * s + 0.34 * c3 + 2.114 * s3) + 6.823 * c2 - 10.818 * s2) *
      Math.PI) /
    180;
  const runArm = ((sign * (-12.872 * c + 11.085 * s) - 4.08 * c2 + 2.634 * s2) * Math.PI) / 180;
  const lead = 0.34 - 0.13 * fast;
  const swing = -sign * Math.cos(phase + lead);
  const bend = -sign * Math.cos(phase + lead - 0.18);
  const shoulder = lerp(rotation, -Math.cos(phase + lead + 0.105) * 0.078, transition);
  const passing = Math.sin(phase + lead) * sign;
  return {
    shoulder: drive * (shoulder - Math.cos(phase + lead + 0.105) * (0.032 * fast + 0.048 * run)),
    swing: lerp(-0.063 + swing * drive * (0.121 + 0.123 * fast), -0.316 + runArm, run),
    fold: lerp(
      0.692 + 0.016 * fast + drive * lerp(1.14 * flexion, bend * 0.199, transition),
      1.864 + runBend,
      run,
    ),
    lift: 0.237 + 0.024 * bend + 0.042 * run,
    droop: -0.055 - 0.054 * passing - 0.036 * run,
    pronate: -0.131 + 0.071 * passing + 0.038 * run,
    curl: 1 + 0.88 * run,
    open: 0.204 - 0.039 * bend - 0.114 * run,
  };
}

type Side = ReturnType<typeof biped>['sides'][number];

export function freeArm(model: Model, side: Side) {
  const { sign, measure } = side;
  const arm = joint(model, 'Arm' + side.side);
  const spread = Math.atan2(
    Math.max(0, sign * (measure.hip.x - measure.shoulder.x) + 0.11),
    measure.upperArm,
  );
  return (pose: ReturnType<typeof armCycle>, weight: number, drive: number) => {
    const lift = lerp(0.207, pose.lift, weight) + spread * 0.32;
    const swing = -0.144 + weight * 0.081 + drive * (pose.swing + 0.063);
    const fold = lerp(0.553, pose.fold, weight);
    const droop = lerp(-0.095, pose.droop, weight);
    const turn = lerp(-0.096, pose.pronate, weight);
    side.clavicle.rotation.set(0, -sign * (0.015 + 0.04 * lift), sign * 0.017);
    arm.rotation.set(
      swing,
      -sign * lift,
      sign * (0.14 + 0.08 * weight - Math.max(0, fold - 0.93) * 0.3),
      'XYZ',
    );
    side.bendArm(fold, droop, sign * turn);
    side.finishArm();
    side.grasp(undefined, lerp(0.158, pose.open, weight), lerp(1, pose.curl, weight));
  };
}
