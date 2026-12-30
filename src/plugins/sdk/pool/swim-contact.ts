import { Matrix4, Vector3, type Bone, type Node, type SkinnedMesh } from 'three/webgpu';
import { Fn, If, float, normalLocal, positionLocal, uniform, varying } from 'three/tsl';

type V = Node<'vec3'>;

function shadow(a: V, b: V, radius: number) {
  const segment = b.sub(a);
  const offset = a.sub(positionLocal);
  const t = segment.dot(offset).negate().div(segment.dot(segment).max(0.0001)).clamp();
  const d = offset.add(segment.mul(t));
  const distance = d.length().max(radius);
  const facing = d
    .dot(normalLocal)
    .add(radius * 0.26)
    .div(distance.add(radius * 0.26))
    .clamp();
  const solid = float(radius).div(distance).pow2();
  return facing.mul(solid).mul(0.79).oneMinus();
}

export function swimContact(
  mesh: Pick<SkinnedMesh, 'matrixWorld' | 'skeleton'>,
  arm: Node<'float'> = float(0),
) {
  const points = new Map<Bone, ReturnType<typeof source>>();
  function source() {
    return uniform(new Vector3());
  }
  function joint(name: string) {
    const bone = mesh.skeleton.bones.find((item) => item.name === name);
    if (!bone) return;
    let position = points.get(bone);
    if (!position) {
      position = source();
      points.set(bone, position);
    }
    return position;
  }
  let open: Node<'float'> = float(1);
  function include(start: string, end: string, r: number) {
    const a = joint(start),
      b = joint(end);
    if (a && b) open = open.mul(shadow(a, b, r));
  }
  include('Pelvis', 'Nape', 0.119);
  for (const side of ['L', 'R']) {
    include('Hip' + side, 'Knee' + side, 0.082);
    include('Arm' + side, 'Elbow' + side, 0.056);
    include('Elbow' + side, 'Wrist' + side, 0.039);
    include('Wrist' + side, 'Middle2' + side, 0.032);
  }
  const resting = uniform(0);
  const wrist = joint('WristL');
  const ends: { bone: Bone; offset: Vector3; tip: ReturnType<typeof source> }[] = [];
  let pads: Node<'float'> = float(1);
  function pad(name: string, offset: Vector3) {
    const bone = mesh.skeleton.getBoneByName(name);
    if (!bone) return;
    const tip = source();
    ends.push({ bone, offset, tip });
    return tip;
  }
  function digit(name: string, middle: Vector3, end: Vector3, radius: number) {
    const base = pad(name + '2L', middle);
    const tip = pad(name + '3L', end);
    if (base && tip) pads = pads.min(shadow(base, tip, radius));
  }
  digit('Thumb', new Vector3(0.019, 0.009, 0.01), new Vector3(0.029, 0.009, 0.024), 0.01);
  digit('Index', new Vector3(0.003, -0.009, 0.006), new Vector3(0.002, -0.011, 0.024), 0.008);
  digit('Middle', new Vector3(0.004, -0.007, 0.003), new Vector3(0.001, -0.007, 0.024), 0.008);
  digit('Ring', new Vector3(0.001, -0.004, 0.003), new Vector3(-0.002, -0.003, 0.022), 0.007);
  digit('Little', new Vector3(-0.007, -0.002, 0.003), new Vector3(-0.006, 0, 0.019), 0.006);
  const fingers = Fn(() => {
    const attenuation = float(1).toVar();
    if (wrist && ends.length) {
      const offset = positionLocal.sub(wrist);
      If(
        resting.greaterThan(0).and(arm.lessThan(0.5)).and(offset.dot(offset).lessThan(0.068)),
        () => {
          attenuation.assign(pads);
        },
      );
    }
    return attenuation;
  })();
  const inverse = new Matrix4();
  return {
    fingers: fingers.mul(0.72).add(0.28),
    exposure: varying(open).setInterpolation('perspective', 'centroid').clamp(0.14, 1).min(fingers),
    update(reclined = false) {
      resting.value = reclined ? 1 : 0;
      inverse.copy(mesh.matrixWorld).invert();
      for (const [bone, position] of points) {
        position.value.setFromMatrixPosition(bone.matrixWorld).applyMatrix4(inverse);
      }
      if (reclined)
        for (const { bone, offset, tip } of ends) {
          tip.value.copy(offset).applyMatrix4(bone.matrixWorld).applyMatrix4(inverse);
        }
    },
  };
}
