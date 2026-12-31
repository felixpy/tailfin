import { Matrix4, Quaternion, SkinnedMesh, Vector3, type Bone } from 'three/webgpu';
import type { Model } from './index';
import { joint } from './model';

export function fitSleeves(model: Model, swimming: boolean) {
  const mesh = model.byName.get(swimming ? 'Streamline' : 'VanguardShell');
  if (!(mesh instanceof SkinnedMesh)) throw Error('Missing fitted skin');
  const skeleton = mesh.skeleton;
  skeleton.boneInverses = skeleton.boneInverses.map((m) => m.clone());
  function align(bone: Bone, q: Quaternion) {
    const index = skeleton.bones.indexOf(bone);
    if (index === -1) throw Error('Unbound ' + bone.name);
    skeleton.boneInverses[index]!.premultiply(new Matrix4().makeRotationFromQuaternion(q));
  }
  for (const suffix of ['L', 'R'] as const) {
    const s = suffix === 'L' ? -1 : 1;
    const pivot = (name: string) => joint(model, name + suffix);
    const upper = pivot('Arm'),
      elbow = pivot('Elbow'),
      fold = pivot('ElbowFold'),
      wrist = pivot('Wrist');
    const x = new Vector3(s, 0, 0);
    if (swimming) {
      upper.position.set(0.121 * s, 0.02, 0.045);
      elbow.position.set(-0.037 * s, 0.024, 0.288);
      wrist.position.set(-0.097 * s, 0.021, 0.269);
    } else {
      upper.position.set(0.154 * s, -0.01, 0.024);
      elbow.position.set(0.065 * s, -0.05, -0.304);
      wrist.position.set(0.04 * s, 0.082, -0.265);
    }
    fold.position.copy(elbow.position);
    const direction = (p: Vector3) => new Quaternion().setFromUnitVectors(x, p.clone().normalize());
    const arm = direction(elbow.position),
      forearm = direction(wrist.position);
    align(upper, arm);
    align(fold, arm.clone().slerp(forearm, 0.5));
    align(elbow, forearm);
    align(pivot('Forearm'), forearm);
    const hand = new Quaternion().setFromAxisAngle(
      new Vector3(0, 1, 0),
      (s * (swimming ? -1 : 1) * Math.PI) / 2,
    );
    wrist.traverse((b) => {
      if (b !== wrist) b.position.applyQuaternion(hand);
      if ('isBone' in b) align(b as Bone, hand);
    });
  }
  model.scene.updateMatrixWorld(true);
}
