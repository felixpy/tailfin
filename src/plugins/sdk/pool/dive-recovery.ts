import { Bone, MathUtils, Quaternion, Vector3 } from 'three/webgpu';
import type { Model } from '../index';
import { distributeTwist } from '../limb';
import { joint } from '../model';
import { recoverySeconds, stance, surfaceDepth } from './dive';
import type { DivePose } from './diver';
import { SwimCycle } from './swim-cycle';
import { swimStroke } from './swim-stroke';

const { smoothstep, smootherstep } = MathUtils;

function pulse(t: number, entry: number, peak: number, end: number) {
  return smoothstep(t, entry, peak) * (1 - smoothstep(t, peak, end));
}

export function diveRecovery(model: Model, standing: Vector3) {
  const pelvis = joint(model, 'Pelvis');
  const spine = joint(model, 'Spine'),
    chest = joint(model, 'Chest');
  const neck = joint(model, 'Nape'),
    head = joint(model, 'Helmet');
  const tread = swimStroke(model),
    cycle = new SwimCycle();
  const tilt = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -0.208);
  const blend = [...model.byName.values()].flatMap((bone) =>
    bone instanceof Bone ? [{ bone, from: new Quaternion() }] : [],
  );
  const sides = (['L', 'R'] as const).map((suffix) => {
    const get = (name: string) => joint(model, name + suffix);
    const forearm = get('Forearm'),
      hand = get('Wrist');
    return {
      sign: suffix === 'R' ? 1 : -1,
      shoulder: get('Clavicle'),
      upper: get('Arm'),
      elbow: get('Elbow'),
      cuff: get('ElbowFold'),
      forearm,
      hand,
      pronate: distributeTwist(forearm, hand, 0.54),
      hip: get('Hip'),
      seat: get('SeatFold'),
      knee: get('Knee'),
      cap: get('Kneecap'),
      foot: get('Ankle'),
    };
  });
  function release() {
    tread.release();
    for (const { forearm } of sides) forearm.quaternion.identity();
  }

  function underwater({ phase, time, pitch, roll, turn = 1, twist = 0, clock }: DivePose) {
    const t = phase === 'finish' ? recoverySeconds : time;
    const seconds = clock ?? t;
    const settle = smootherstep(t, 2.63, recoverySeconds);
    const curl = pulse(t, 0.31, 0.97, 1.68);
    const drive = pulse(t, 1.31, 1.81, 2.23);
    const catchUp = pulse(t, 2, 2.35, 2.79);
    const lead = Math.sign(twist) || 1;
    const body = -0.44 * turn * curl + 0.103 * drive - 0.127 * catchUp;
    const glance =
      -0.147 -
      0.22 * turn * curl +
      0.43 * smoothstep(t, 1.02, 1.68) +
      0.19 * pulse(t, 1.67, 2.42, 3.1);
    release();
    pelvis.position.copy(standing);
    pelvis.rotation.set(0.088 * body - 0.18 * smoothstep(t, 1.66, 2.75), 0, 0.092 * lead * curl);
    spine.rotation.set(body * 0.46, 0, 0);
    chest.rotation.set(body * 0.54, 0, -0.19 * lead * curl);
    neck.rotation.set(glance * 0.49, 0, 0);
    head.rotation.set(glance * 0.51 + 0.038 * Math.sin(pitch), -0.027 * Math.sin(roll), 0);

    for (const {
      sign,
      shoulder,
      upper,
      elbow,
      cuff,
      hand,
      pronate,
      hip,
      seat,
      knee,
      cap,
      foot,
    } of sides) {
      const u = t + 0.035 * lead * sign;
      const brake = pulse(u, 0.16, 0.81, 1.54);
      const reach = smoothstep(u, 0.8, 1.54);
      const pull = pulse(u, 1.46, 1.97, 2.43);
      const press = smoothstep(u, 2.39, 2.84);
      const gather = pulse(u, 0.81, 1.18, 1.57) + pulse(u, 1.94, 2.255, 2.585);
      const sweep = 2.37 * brake + 0.63 * reach + 2.2 * pull + 2.06 * press;
      const blade = 0.82 * brake + pull + press;
      shoulder.rotation.set(-0.105 * gather, sign * 0.086 * blade, 0);
      upper.rotation.set(
        -0.26 * reach - 0.5 * gather - 0.14 * brake + 0.078 * blade,
        sign * sweep,
        0,
        'YXZ',
      );
      elbow.rotation.set(
        -0.23 * brake - 0.21 * reach - 0.98 * gather - 0.18 * blade,
        -sign * 0.14 * gather,
        0,
      );
      cuff.quaternion.identity().slerp(elbow.quaternion, 0.51);
      hand.rotation.set(
        -0.19 * blade + 0.16 * gather,
        -sign * 0.17 * reach,
        sign * (0.32 * blade - 0.92 * brake + 0.94 * gather),
      );
      pronate();

      const gatherKnee =
        (0.69 + 0.31 * Math.abs(turn)) * pulse(u, 0.52, 1.31, 1.86) +
        0.74 * pulse(u, 1.93, 2.33, 2.68);
      const heels = pulse(u, 0.67, 1.52, 1.97) + 0.82 * pulse(u, 2.02, 2.41, 2.74);
      const fan = pulse(u, 0.79, 1.65, 2.09) + 0.76 * pulse(u, 2.14, 2.49, 2.82);
      const flare = 0.21 * gatherKnee + 0.32 * fan;
      hip.rotation.set(
        1.08 * gatherKnee + 0.084 * reach,
        sign * (0.018 - flare),
        sign * 0.46 * heels,
      );
      knee.rotation.set(-1.95 * heels - 0.075 * reach, 0, 0);
      foot.rotation.set(-1.1 + 0.98 * heels, sign * 0.13 * fan, -sign * 0.78 * fan);
      seat.quaternion.identity().slerp(hip.quaternion, 0.55);
      cap.quaternion.identity().slerp(knee.quaternion, 0.5);
    }
    if (settle === 0) return;
    for (const { bone, from } of blend) from.copy(bone.quaternion);
    tread(cycle, 0, seconds, 0, 0, 1, 0, 0);
    pelvis.quaternion.premultiply(tilt);
    pelvis.position.z -= 1.652;
    pelvis.position.applyQuaternion(tilt);
    pelvis.position.y += 0.41;
    pelvis.position.z += stance + surfaceDepth + 0.099 + 0.009 * Math.sin(seconds * 2.1);
    pelvis.position.lerp(standing, 1 - settle);
    for (const { bone, from } of blend) bone.quaternion.slerp(from, 1 - settle);
  }
  return Object.assign(underwater, { release });
}
