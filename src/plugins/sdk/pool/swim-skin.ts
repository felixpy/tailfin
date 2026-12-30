import { Bone, DetachedBindMode, Matrix4, Skeleton, type SkinnedMesh } from 'three/webgpu';

class SwimSkin extends Skeleton {
  private readonly toBind = new Matrix4();
  private readonly joints: Bone[];
  private readonly mesh: SkinnedMesh;

  constructor(mesh: SkinnedMesh) {
    const { bones, boneInverses } = mesh.skeleton;
    super(
      bones.map(({ name }) => {
        const bone = new Bone();
        bone.name = name;
        return bone;
      }),
      boneInverses,
    );
    this.joints = bones;
    this.mesh = mesh;
  }

  override update() {
    this.toBind.copy(this.mesh.matrixWorld).invert().premultiply(this.mesh.bindMatrix);
    for (let i = 0; i < this.bones.length; i++)
      this.bones[i]!.matrixWorld.multiplyMatrices(this.toBind, this.joints[i]!.matrixWorld);
    super.update();
  }
}

export function bindSwimSkin(mesh: SkinnedMesh) {
  mesh.bindMode = DetachedBindMode;
  mesh.skeleton = new SwimSkin(mesh);
  mesh.bindMatrixInverse.copy(mesh.bindMatrix).invert();
}
