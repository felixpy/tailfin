import { Bone, MathUtils, Quaternion, Vector3 } from 'three/webgpu';
import type { Model } from '../index';
import { joint } from '../model';
import { limb } from '../limb';

export function diveGrip(model: Model) {
  const frame = joint(model, 'Root');
  const knee = new Vector3(),
    ankle = new Vector3(),
    target = new Vector3(),
    pole = new Vector3();
  const tangent = new Vector3(),
    up = new Vector3(0, 0, 1),
    orientation = new Quaternion();
  const arms = (['L', 'R'] as const).map((suffix) => {
    const get = (name: string) => joint(model, name + suffix);
    const sign = suffix === 'L' ? -1 : 1;
    const upper = get('Arm'),
      elbow = get('Elbow'),
      wrist = get('Wrist');
    const palm = new Bone();
    palm.name = 'DiveGrip' + suffix;
    palm.position.set(-sign * 0.018, 0, 0.083);
    wrist.add(palm);
    const shoulder = get('Clavicle');
    const arm = limb(frame, upper, elbow, wrist, palm, {
      hingeSign: 1,
      minimumBend: 0.115,
      maximumBend: 2.48,
      protractionRad: 0.29,
    });
    const chain = [shoulder, upper, elbow, wrist].map(({ quaternion }) => ({
      quaternion,
      from: new Quaternion(),
    }));
    return {
      arm,
      chain,
      sign,
      shoulder,
      elbow,
      cuff: get('ElbowFold'),
      knee: get('Knee'),
      ankle: get('Ankle'),
    };
  });
  return function grip(fold: number, tuck: boolean) {
    const strength = MathUtils.smoothstep(fold, 0.32, 0.84);
    for (const side of arms) {
      side.shoulder.quaternion.identity();
      if (!strength) continue;
      frame.worldToLocal(side.knee.getWorldPosition(knee));
      frame.worldToLocal(side.ankle.getWorldPosition(ankle));
      target.lerpVectors(knee, ankle, tuck ? 0.33 : 0.46);
      const clearance = 1 - MathUtils.smoothstep(fold, 0.65, 0.84);
      target.x += side.sign * (tuck ? 0.076 + 0.208 * clearance : 0.08 + 0.081 * clearance);
      tangent.subVectors(ankle, knee);
      tangent.x = 0;
      orientation.setFromUnitVectors(up, tangent.normalize());
      pole.set(side.sign * 0.86, tuck ? 0.24 : -0.44, tuck ? 0.22 : -0.31);
      for (const link of side.chain) link.from.copy(link.quaternion);
      side.arm.reach(target, orientation, pole);
      for (const link of side.chain) link.quaternion.slerp(link.from, 1 - strength);
      side.cuff.quaternion.identity().slerp(side.elbow.quaternion, 0.51);
    }
  };
}
