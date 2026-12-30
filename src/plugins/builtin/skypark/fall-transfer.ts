import {
  MathUtils,
  Quaternion,
  Vector3,
  type Object3D,
  type PerspectiveCamera,
} from 'three/webgpu';

const { smootherstep, lerp } = MathUtils;

export type FallRelease = ReturnType<typeof captureRelease>;

export function captureRelease(
  pivot: Vector3,
  pelvis: Object3D | undefined,
  camera: PerspectiveCamera,
  first: boolean,
  rig?: { step: (dt: number) => void; close: () => void },
) {
  const { near, focus, fov } = camera;
  const rotation = camera.quaternion.clone();
  const offset = camera.position.clone().sub(pivot);
  const origin = offset.clone().applyQuaternion(rotation.clone().invert());
  const distance = Math.max(0.001, origin.length());
  origin.normalize();
  const attitude = pelvis?.getWorldQuaternion(new Quaternion());
  const pose = new Map<string, Quaternion>();
  pelvis?.traverse((joint) => {
    if (joint !== pelvis && joint.type === 'Bone' && joint.name)
      pose.set(joint.name, joint.quaternion.clone());
  });
  return {
    first,
    rig,
    bind(target?: Object3D) {
      const joints: { joint: Object3D; from: Quaternion; to: Quaternion }[] = [];
      target?.traverse((joint) => {
        const from = pose.get(joint.name);
        if (from) joints.push({ joint, from, to: new Quaternion() });
      });
      const q = new Quaternion(),
        center = new Vector3(),
        arm = new Vector3();
      const planned = new Quaternion(),
        position = new Vector3();
      let active = false,
        aim = true;
      function restore() {
        if (!active || !target) return;
        target.position.copy(position);
        target.quaternion.copy(planned);
        for (const { joint, to } of joints) joint.quaternion.copy(to);
        active = false;
      }
      function blend(time: number, body: Vector3) {
        const f = smootherstep(time, 0, 0.72);
        if (f >= 1 || !target?.parent || !attitude) return;
        active = true;
        position.copy(target.position);
        planned.copy(target.quaternion);
        target.parent.worldToLocal(center.copy(body));
        target.position.lerp(center, 1 - f);
        target.parent.getWorldQuaternion(q).invert().multiply(attitude);
        target.quaternion.slerp(q, 1 - f);
        for (const { joint, from, to } of joints) {
          to.copy(joint.quaternion);
          joint.quaternion.slerp(from, 1 - f);
        }
        target.updateWorldMatrix(false, true);
      }
      function frame(time: number, body: Vector3, lens: PerspectiveCamera, inside: boolean) {
        if (first !== inside) aim = false;
        const f = smootherstep(time, 0, first ? 0.65 : distance > 35 ? 1.65 : 1.04);
        if (!aim || f >= 1) return false;
        if (first) {
          lens.position.lerp(center.copy(body).add(offset), 1 - smootherstep(time, 0, 0.16));
          lens.quaternion.slerp(rotation, 1 - f);
        } else {
          arm.subVectors(lens.position, body).applyQuaternion(q.copy(lens.quaternion).invert());
          const range = arm.length();
          lens.quaternion.slerp(rotation, 1 - f);
          arm
            .normalize()
            .lerp(origin, 1 - f)
            .normalize()
            .applyQuaternion(lens.quaternion);
          lens.position.copy(body).addScaledVector(arm, distance * Math.pow(range / distance, f));
        }
        lens.near = lerp(near, lens.near, f);
        lens.focus = lerp(focus, lens.focus, f);
        lens.fov = lerp(fov, lens.fov, f);
        lens.updateProjectionMatrix();
        return true;
      }
      return { restore, blend, frame };
    },
  };
}
