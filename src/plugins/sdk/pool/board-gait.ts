import { Bone, MathUtils, Quaternion, SkinnedMesh, Vector3, type Object3D } from 'three/webgpu';
import type { Model } from '../index';
import { joint } from '../model';
import { bindFingers } from '../articulation';
import { limb } from '../limb';
import { armCycle } from '../deck/arm-cycle';
import { runClearance, runLift, runPitch, runSpeed } from '../deck/running';
import { stanceEnd, ankleAdvance, ankleSide } from './sole-path';
import { stepLength } from '../deck/step-length';

const { clamp, smoothstep } = MathUtils;
const { sin, cos, PI } = Math;
const xAxis = new Vector3(1, 0, 0);

function hasSkin(node: Object3D | undefined): node is SkinnedMesh {
  return node instanceof SkinnedMesh;
}

export function contactHull(model: Model, foot: Bone) {
  const skin = model.byName.get('Streamline');
  if (!hasSkin(skin)) throw Error('Missing swimmer skin');
  const id = skin.skeleton.bones.indexOf(foot);
  const toFoot = skin.skeleton.boneInverses[id]!.clone().multiply(skin.bindMatrix);
  const position = skin.geometry.getAttribute('position');
  const jointIndex = skin.geometry.getAttribute('skinIndex');
  const points: Vector3[] = [];
  for (let i = 0; i < position.count; i++) {
    if (jointIndex.getX(i) !== id) continue;
    const p = new Vector3().fromBufferAttribute(position, i).applyMatrix4(toFoot);
    if (p.z < 0) points.push(p);
  }
  const hull: Vector3[] = [];
  for (const p of points.toSorted((a, b) => a.y - b.y || a.z - b.z)) {
    if (hull.at(-1)?.y === p.y) continue;
    while (hull.length > 1) {
      const a = hull.at(-2)!,
        b = hull.at(-1)!;
      if ((b.y - a.y) * (p.z - a.z) > (p.y - a.y) * (b.z - a.z)) break;
      hull.pop();
    }
    hull.push(p);
  }
  if (!hull.length) throw Error('Missing ankle contacts');
  const base = hull.reduce((a, b) => (a.z <= b.z ? a : b));
  const length = [0];
  for (let i = 1; i < hull.length; i++) {
    const a = hull[i - 1]!,
      b = hull[i]!;
    length.push(length[i - 1]! + Math.hypot(b.y - a.y, b.z - a.z));
  }
  const origin = base.y - length[hull.indexOf(base)]!;
  const support = MathUtils.lerp(hull[0]!.y, hull.at(-1)!.y, 0.4);
  const i = hull.findIndex((p) => p.y > support);
  const pitch = i < 1 ? 0 : Math.atan2(hull[i - 1]!.z - hull[i]!.z, hull[i]!.y - hull[i - 1]!.y);
  const profile = hull.map(({ y, z }, index) => ({ y, z, offset: origin + length[index]! }));
  const height = Math.max(...profile.map(({ y, z }) => -y * sin(pitch) - z * cos(pitch)));
  return { profile, pitch, height };
}

type Footing = (right: number, forward: number, reach: number) => number;

function footprint(
  target: Vector3,
  phase: number,
  weight: number,
  sign: number,
  sole: ReturnType<typeof contactHull>,
  stride: number,
  run: number,
  fast: number,
  armLift: number,
  floor?: Footing,
) {
  const toeOff = stanceEnd(stride, run, fast);
  const stance = phase / toeOff;
  const swing = clamp((phase - toeOff) / (1 - toeOff), 0, 1);
  const heel = 1 - smoothstep(stance, 0, 0.18) + smoothstep(swing, 0.69, 0.92);
  const roll = 0.28 * smoothstep(stance, 0.585, 1.13) + 0.72 * smoothstep(stance, 0.798, 1.13);
  const push = roll * (1 - smoothstep(swing, 0.2, 0.716));
  const stancePitch = sole.pitch * (1 - smoothstep(armLift, 0, 1));
  const moving = MathUtils.lerp(0.338 * heel - push, runPitch(stance, swing, fast), run);
  const pitch = MathUtils.lerp(stancePitch, moving, weight);
  const s = sin(pitch),
    c = cos(pitch);
  let support = -Infinity,
    rocker = 0;
  for (const { y, z, offset } of sole.profile) {
    const height = -y * s - z * c;
    if (height <= support) continue;
    support = height;
    rocker = offset - y * c + z * s;
  }
  const pass = swing + (0.14 - 0.106 * run) * swing * (1 - swing);
  const progress = phase - smoothstep(pass, 0, 1);
  const clearance = MathUtils.lerp(0.048 * sin(PI * swing), runClearance(swing, fast), run);
  target.set(
    ankleSide(sign, weight),
    ankleAdvance(stride, toeOff, progress, run, weight) + rocker,
    support + clearance * weight,
  );
  if (floor) {
    let raised = -Infinity;
    const airborne = Math.sin(PI * swing) * weight;
    const reach = 0.048 + 0.183 * airborne;
    const sample = (f: number) =>
      Math.max(floor(target.x - 0.044, f, reach), floor(target.x + 0.044, f, reach));
    for (const { y, z } of sole.profile) {
      const forward = target.y + y * c - z * s;
      const height = Math.max(sample(forward - 0.025), sample(forward + 0.006));
      raised = Math.max(raised, height - y * s - z * c);
    }
    if (airborne > 0) {
      const takeoff = target.y - rocker - stride * smoothstep(pass, 0, 1) * weight;
      const surface = (at: number) => Math.max(sample(at - 0.064), sample(at + 0.188));
      const previous = surface(takeoff);
      const next = surface(takeoff + stride * weight);
      if (next > previous) {
        const rise = MathUtils.lerp(previous, next, smoothstep(swing, 0, 0.51));
        raised += Math.max(0, support + rise - raised) * weight * smoothstep(airborne, 0, 0.35);
      }
    }
    target.z += raised - support + 0.028 * airborne;
  }
  return pitch;
}

export function boardGait(model: Model) {
  const saved: { bone: Bone; ready: Quaternion }[] = [];
  function pivot(name: string) {
    const bone = joint(model, name);
    saved.push({ bone, ready: bone.quaternion.clone() });
    return bone;
  }
  const frame = joint(model, 'Root');
  const pelvis = pivot('Pelvis'),
    readyHip = pelvis.position.clone();
  const spine = pivot('Spine'),
    chest = pivot('Chest'),
    neck = pivot('Nape'),
    head = pivot('Helmet');
  const sides = (['L', 'R'] as const).map((suffix) => {
    const get = (name: string) => pivot(name + suffix);
    const sign = suffix === 'L' ? -1 : 1;
    const hip = get('Hip'),
      knee = get('Knee'),
      foot = get('Ankle');
    const socket = new Bone();
    foot.add(socket);
    const leg = limb(frame, hip, knee, foot, socket, {
      minimumBend: 0.065,
      maximumBend: 2.31,
      hingeSign: -1,
    });
    return {
      sign,
      hip,
      knee,
      foot,
      sole: contactHull(model, foot),
      standing: frame.worldToLocal(foot.getWorldPosition(new Vector3())),
      leg,
      length: knee.position.length() + foot.position.length() - 0.0014,
      toe: new Vector3(),
      orientation: new Quaternion(),
      pole: new Vector3(),
      seat: get('SeatFold'),
      cap: get('Kneecap'),
      grasp: bindFingers(get, sign).grasp,
      collar: get('Clavicle'),
      upper: get('Arm'),
      elbow: get('Elbow'),
      cuff: get('ElbowFold'),
      wrist: get('Wrist'),
    };
  });
  const upperBody = saved.filter(
    ({ bone }) =>
      bone !== pelvis &&
      !sides.some(
        (side) =>
          bone === side.hip ||
          bone === side.knee ||
          bone === side.foot ||
          bone === side.seat ||
          bone === side.cap,
      ),
  );
  const start = new Vector3();

  function restore() {
    pelvis.position.copy(readyHip);
    for (const { bone, ready } of saved) bone.quaternion.copy(ready);
  }
  function pose(
    speed: number,
    cycles: number,
    reach: number,
    secs: number,
    floor?: Footing,
    stride = 2 * stepLength(speed),
    arms = reach,
  ) {
    const raised = clamp(reach, 0, 1);
    if (raised === 1 && arms === 1) {
      restore();
      return;
    }
    const run = smoothstep(speed, 1.83, 3);
    const fast = runSpeed(speed);
    const weight = smoothstep(speed, 0.035, 0.75) * (1 - raised);
    const phase = MathUtils.euclideanModulo(cycles + 0.5, 1);
    const wave = phase * PI * 2;
    const passing = sin(wave) * weight;
    const step = cos(wave) * weight;
    const breathe = sin(secs * 2.11) * 0.012 * (1 - weight);
    const settle = sin(secs * 1.06) * (1 - weight) * (1 - raised);
    const sway = 2 * wave - 0.16;
    const height = 0.928 - 0.016 * cos(sway) + 0.0017 * sin(2 * sway);
    pelvis.position
      .set(
        -0.027 * passing + 0.009 * settle,
        0,
        MathUtils.lerp(0.943, MathUtils.lerp(height, 0.955 + runLift(wave, fast), run), weight),
      )
      .lerp(readyHip, raised);
    pelvis.rotation.set(0, 0.014 * passing, -(0.096 + 0.02 * run) * step);
    for (const { sign, toe, orientation, hip, length, sole, standing } of sides) {
      const t = sign === -1 ? phase : (phase + 0.5) % 1;
      const pitch = footprint(toe, t, weight, sign, sole, stride, run, fast, raised, floor);
      toe.x = MathUtils.lerp(toe.x, standing.x, raised);
      toe.y = MathUtils.lerp(toe.y, standing.y, raised);
      orientation.setFromAxisAngle(xAxis, pitch);
      start.copy(hip.position).applyQuaternion(pelvis.quaternion);
      const dx = toe.x - start.x - pelvis.position.x;
      const dy = toe.y - start.y - pelvis.position.y;
      const limit = toe.z - start.z + Math.sqrt(Math.max(0, length ** 2 - dx ** 2 - dy ** 2));
      pelvis.position.z = Math.min(pelvis.position.z, limit);
    }
    const right = armCycle(wave - PI, 1, speed),
      left = armCycle(wave - PI, -1, speed);
    const opposition = right.shoulder * weight - pelvis.rotation.z;
    spine.rotation.set(
      -0.028 - (0.027 + 0.08 * run) * weight + 0.56 * breathe,
      -0.028 * passing - 0.009 * settle,
      0.54 * opposition,
    );
    chest.rotation.set(
      0.006 - (0.019 + 0.06 * run) * weight + 0.44 * breathe,
      0.017 * passing,
      0.46 * opposition,
    );
    neck.rotation.set(
      -0.03 - (0.04 - 0.048 * run) * weight - 0.4 * breathe,
      0.004 * passing,
      -0.038 * step,
    );
    head.rotation.set(
      -0.02 - (0.039 - 0.07 * run) * weight - 0.48 * breathe,
      0.009 * passing,
      -0.048 * step,
    );
    for (const side of sides) {
      const { sign, leg, knee, hip, seat, cap, elbow, cuff, pole, upper, wrist, toe, orientation } =
        side;
      pole.set(sign * 0.056 * (1 - raised), 1, 0.12);
      leg.reach(toe, orientation, pole);
      seat.quaternion.identity().slerp(hip.quaternion, 0.55);
      cap.quaternion.identity().slerp(knee.quaternion, 0.5);
      const arm = sign > 0 ? right : left;
      const swing = (arm.swing + 0.063) * weight * (1.215 - 0.215 * run) + sign * 0.011 * settle;
      side.grasp(undefined, arm.open, arm.curl);
      const lift = sin(PI * arms);
      side.collar.rotation.set(0, sign * 0.31, 0.01 * step);
      upper.rotation.set(-0.144 + swing + 0.72 * lift, sign * (2.77 - 0.22 * lift), 0, 'XYZ');
      elbow.rotation.set(
        -MathUtils.lerp(0.32, arm.fold + 0.052 * run, weight) - 0.43 * lift,
        sign * (0.34 - 0.115 * run),
        0,
      );
      cuff.quaternion.identity().slerp(elbow.quaternion, 0.51);
      wrist.rotation.set(
        0.07 - (arm.droop + 0.055) * weight,
        sign * MathUtils.lerp(-0.079, arm.pronate, weight),
        sign * 0.046,
      );
    }
    if (arms > 0) for (const { bone, ready } of upperBody) bone.quaternion.slerp(ready, arms);
  }
  return { pose, restore };
}
