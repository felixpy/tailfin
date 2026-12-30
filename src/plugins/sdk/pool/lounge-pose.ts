import { Bone, Euler, Matrix4, Quaternion, SkinnedMesh, Vector3, type Group } from 'three/webgpu';
import type { Model } from '../index';
import { limb, distributeTwist } from '../limb';
import { joint } from '../model';
import type { Lounger } from './lounge-plan';
import { seatLoad } from './lounge-load';

const across = new Vector3(1, 0, 0);
const { cos, sin, PI, sqrt } = Math;

function handFrame(normal: Vector3, fingers: Vector3) {
  const forward = fingers.normalize();
  const thumb = new Vector3().crossVectors(forward, normal).normalize();
  const side = new Vector3().crossVectors(thumb, forward);
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(side, thumb, forward));
}

const atSide = handFrame(new Vector3(-cos(0.84), 0, -sin(0.84)), new Vector3(0.065, 1, 0.003));
const overBelly = handFrame(new Vector3(-0.33, 1, -0.08), new Vector3(0.82, 0.1115, -0.268));

function restingHand(get: (name: string) => Bone, sign: number) {
  const links: { bone: Bone; pose: Quaternion }[] = [];
  function link(name: string, x: number, y = 0, z = 0) {
    links.push({
      bone: get(name),
      pose: new Quaternion().setFromEuler(new Euler(x, y * sign, z * sign)),
    });
  }
  const flexion =
    sign < 0
      ? [
          [0.074, 0.096, 0.061],
          [0.052, 0.198, 0.09],
          [0.071, 0.093, 0.052],
          [0.04, 0.104, 0.043],
        ]
      : [
          [0.06, 0.15, 0.09],
          [0.06, 0.18, 0.11],
          [0.09, 0.2, 0.15],
          [0.035, 0.115, 0.045],
        ];
  for (const [i, digit] of ['Index', 'Middle', 'Ring', 'Little'].entries()) {
    const [base, middle, tip] = flexion[i]!;
    link(digit + '1', (i - 1.5) * (sign < 0 ? 0.015 : 0.027), base);
    link(digit + '2', 0, middle);
    link(digit + '3', 0, tip);
  }
  if (sign < 0) {
    link('Thumb1', 0.178, -0.11, 0.138);
    link('Thumb2', 0.28);
    link('Thumb3', 0.075);
  } else {
    link('Thumb1', -0.05, 0.028, -0.086);
    link('Thumb2', 0.181);
    link('Thumb3', 0.087);
  }
  return () => {
    for (const { bone, pose } of links) bone.quaternion.copy(pose);
  };
}

function projection(length: number, x: number, y: number) {
  return sqrt(Math.max(0, length * length - x * x - y * y));
}

function isSkin(node: unknown): node is SkinnedMesh {
  return node instanceof SkinnedMesh;
}

function neckAngle(skin: SkinnedMesh) {
  const points = skin.geometry.getAttribute('position');
  let depth = 0;
  for (let i = 0; i < points.count; i++)
    if (points.getY(i) > 1.63 && Math.abs(points.getX(i)) < 0.1)
      depth = Math.max(depth, points.getZ(i));
  return Math.atan2(0.098 - depth, 0.16);
}

export function loungePose(model: Model, root: Group) {
  const skin = model.byName.get('Streamline');
  if (!isSkin(skin)) throw Error('Missing swim skin');
  const adjustment = neckAngle(skin);
  const load = seatLoad(skin, root);
  const frame = joint(model, 'Root');
  const pelvis = joint(model, 'Pelvis');
  const spine = joint(model, 'Spine'),
    chest = joint(model, 'Chest');
  const neck = joint(model, 'Nape'),
    head = joint(model, 'Helmet');
  const goal = new Vector3(),
    shoulder = new Vector3(),
    elbow = new Vector3();
  const palm = new Quaternion(),
    recline = new Quaternion();
  const sides = (['L', 'R'] as const).map((side) => {
    const get = (name: string) => joint(model, name + side);
    const sign = side === 'L' ? -1 : 1;
    const wrist = get('Wrist'),
      socket = new Bone();
    wrist.add(socket);
    return {
      sign,
      hip: get('Hip'),
      knee: get('Knee'),
      ankle: get('Ankle'),
      seat: get('SeatFold'),
      cap: get('Kneecap'),
      collar: get('Clavicle'),
      upper: get('Arm'),
      armLength: get('Elbow').position.length(),
      forearmLength: wrist.position.length(),
      elbow: get('Elbow'),
      cuff: get('ElbowFold'),
      arm: limb(frame, get('Arm'), get('Elbow'), wrist, socket, {
        minimumBend: 0.13,
        maximumBend: 2.4,
        hingeSign: -1,
      }),
      twist: distributeTwist(get('Forearm'), wrist, 0.56),
      hand: restingHand(get, sign),
    };
  });

  function settle(c: Lounger, time: number) {
    root.position.set(c.x, c.floor, c.z);
    root.rotation.set(0, c.yaw, 0, 'YXZ');
    model.scene.position.set(0, 0, 0);
    const breath = 0.006 * sin(time * 1.48);
    const lean = PI / 2 - c.slope;
    const height = c.hipHeight;
    const hip = -c.hipBack;
    recline.setFromAxisAngle(across, lean);
    pelvis.position.set(0, hip, height);
    pelvis.rotation.set(lean - 0.08, 0, 0);
    const pillow = c.surface !== 'teak';
    spine.rotation.set(pillow ? 0.14 : 0.107, 0, 0);
    chest.rotation.set((pillow ? -0.09 : 0.026) + breath, 0, 0);
    neck.rotation.set((pillow ? -0.392 : 0.083) + adjustment - breath, 0, 0);
    head.rotation.set(pillow ? 0.1 : 0.02, 0, 0.065);
    for (const s of sides) {
      const { sign } = s;
      const bend = 0.049 + 0.032 * sign;
      s.hip.rotation.set(PI / 2 + bend - pelvis.rotation.x, -sign * 0.105, -sign * 0.042);
      s.knee.rotation.set(-2 * bend - 0.092 + sign * 0.002, 0, 0);
      s.ankle.rotation.set(-0.28 - sign * 0.047, 0, -sign * 0.18);
      s.seat.quaternion.identity().slerp(s.hip.quaternion, 0.55);
      s.cap.quaternion.identity().slerp(s.knee.quaternion, 0.5);
      s.collar.rotation.set(0, sign > 0 ? 0.18 : -0.135, 0);
      frame.worldToLocal(s.upper.getWorldPosition(shoulder));
      elbow.copy(shoulder).sub(pelvis.position).applyAxisAngle(across, -lean);
      const x = sign > 0 ? 0.249 : -0.289;
      const normal = -0.086;
      const along = elbow.z - projection(s.armLength, x - elbow.x, normal - elbow.y);
      elbow.set(x, normal, along).applyQuaternion(recline).add(pelvis.position);
      if (sign > 0) {
        const z = c.top + 0.038;
        goal.set(0.271, elbow.y + projection(s.forearmLength, 0.271 - x, z - elbow.z), z);
        palm.copy(atSide);
      } else {
        const depth = pillow ? 0.13095 : 0.13155;
        const belly = 0.1649;
        const reach = projection(s.forearmLength, depth - normal, along - belly);
        goal
          .set(x + reach, depth, belly)
          .applyQuaternion(recline)
          .add(pelvis.position);
        palm.copy(recline).multiply(overBelly);
      }
      s.arm.reach(goal, palm, elbow.sub(shoulder));
      s.twist();
      s.cuff.quaternion.identity().slerp(s.elbow.quaternion, 0.51);
      s.hand();
    }
    load.press(c);
  }
  return Object.assign(settle, { restore: load.restore });
}
