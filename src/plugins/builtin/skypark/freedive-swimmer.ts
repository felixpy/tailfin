import {
  Bone,
  Euler,
  Group,
  MathUtils,
  MeshStandardNodeMaterial,
  Quaternion,
  SkinnedMesh,
  Vector3,
  type Node,
  type Object3D,
} from 'three/webgpu';
import { attribute, mix, positionGeometry, select, uint, uniform, varying, vec3 } from 'three/tsl';
import { limb, distributeTwist } from '@/plugins/sdk/limb';
import { createDiver } from '@/plugins/sdk/pool/diver';
import { createDiveGear } from '@/plugins/sdk/pool/dive-gear';
import type { VehicleContext } from '@/plugins/sdk';
import { diveAttitude } from './freedive-attitude';
import { shortest, type Freediver } from './freedive-motion';

function isBone(node: Object3D | undefined): node is Bone {
  return node instanceof Bone;
}

function isSkin(node: Object3D | undefined): node is SkinnedMesh {
  return node instanceof SkinnedMesh;
}

function swimmerRig(ctx: VehicleContext, root: Object3D) {
  const bone = (name: string) => {
    const node = root.getObjectByName(name);
    if (!isBone(node)) throw new Error('Missing swimmer joint ' + name);
    return node;
  };
  const frame = bone('Root'),
    neck = bone('Nape'),
    head = bone('Helmet'),
    spine = bone('Spine'),
    chest = bone('Chest');
  const first = uniform(0);
  const mesh = root.getObjectByName('Streamline');
  if (isSkin(mesh)) {
    const material = mesh.material;
    if (material instanceof MeshStandardNodeMaterial) {
      const hands = varying(positionGeometry.y).smoothstep(1.938, 2.023);
      if (material.colorNode && material.roughnessNode) {
        material.colorNode = (material.colorNode as Node<'vec3'>).mul(
          mix(vec3(1), vec3(0.34, 0.72, 0.98), hands),
        );
        material.roughnessNode = (material.roughnessNode as Node<'float'>).max(hands.mul(0.69));
      }
      const id = attribute('skinIndex', 'uvec4').x;
      const close = mesh.skeleton.bones.flatMap((part, index) =>
        /^(?:Helmet|Nape|Chest|Spine)$/.test(part.name) ? [id.equal(uint(index))] : [],
      );
      if (close.length) {
        const hide = varying(
          select(
            close.reduce((a, b) => a.or(b)),
            1,
            0,
          ),
        );
        material.maskNode = first.lessThan(0.5).or(hide.lessThan(0.5));
      }
    }
  }
  const sides = (['L', 'R'] as const).map((side) => {
    const get = (name: string) => bone(name + side);
    const sign = side === 'R' ? 1 : -1;
    const elbow = get('Elbow'),
      wrist = get('Wrist');
    const socket = new Bone();
    wrist.add(socket);
    const arm = limb(frame, get('Arm'), elbow, wrist, socket, {
      minimumBend: 0.18,
      maximumBend: 2.45,
      hingeSign: 1,
    });
    return {
      arm,
      sign,
      elbow,
      wrist,
      cuff: get('ElbowFold'),
      twist: distributeTwist(get('Forearm'), wrist, 0.55),
      pole: new Vector3(sign * 0.91, -0.45, -0.51),
      hip: get('Hip'),
      knee: get('Knee'),
      ankle: get('Ankle'),
      seat: get('SeatFold'),
      cap: get('Kneecap'),
    };
  });
  const wristPoint = new Vector3(),
    palm = new Quaternion(),
    bend = new Euler(),
    eye = new Vector3(),
    rim = new Vector3(),
    fingertip = new Vector3(0.0249, -0.0126, 0.1803),
    contact = new Vector3(),
    toRig = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2),
    forward = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI),
    plateBearing = new Quaternion(),
    vertical = new Vector3(0, 1, 0),
    unroll = new Quaternion();
  const gear = createDiveGear(ctx, root);
  return function animate(
    s: Freediver,
    mask: boolean,
    pitch: number,
    attitude: Quaternion,
    yaw: number,
  ) {
    const { lean, face, up } = diveAttitude(s);
    first.value = mask ? 1 : 0;
    const { sin, cos } = Math;
    const { smoothstep, lerp, clamp } = MathUtils;
    const effort = clamp(s.force, 0, 1);
    const inverted = smoothstep(lean, 0.94, 2.64);
    const reach = smoothstep(lean, 0.46, 1.54);
    const tuck = Math.max(
      s.nearGlass,
      (1 - smoothstep(s.radius, 0.87, 1.6)) * (1 - smoothstep(s.descent, 0.1, 0.92) * s.facingLine),
    );
    const ascent = smoothstep(-s.descent, 0.07, 1.08);
    const facing = cos(yaw - s.angle);
    const turning = s.inspect * (1 - smoothstep(facing, -0.3, 0.8));
    const tap =
      s.inspect *
      smoothstep(facing, 0.22, 0.82) *
      smoothstep(-up.y, 0.72, 0.97) *
      (1 - ascent) *
      smoothstep(s.depth, 29.16, 29.95) *
      (1 - smoothstep(s.depth, 30.08, 30.48));
    const cycle = s.stroke;
    const beat = cycle * 1.32;
    const stroke = cos(beat);
    const load = (0.27 + 0.73 * effort) * (1 - 0.69 * tuck);
    const crouch = smoothstep(s.depth, 28.18, 30.26);
    const flutter = load * stroke;
    const wobble = sin(beat - 0.47) * load;
    const roll = 0.046 * wobble + 0.067 * s.turn;
    const bow = lerp(-0.082, 0.11, reach) + 0.021 * flutter;
    spine.rotation.set(0.64 * bow, 0.036 * wobble, -roll);
    chest.rotation.set(0.36 * bow, -0.052 * wobble, -0.58 * roll);
    const look = clamp(lerp(pitch + lean, pitch * up.y, face) - bow, -0.55, 0.93);
    neck.rotation.set(look * 0.39, 0, 0.11 * roll);
    head.rotation.set(look * 0.61, 0.021 * sin(s.clock), 0.49 * roll);

    head.updateWorldMatrix(true, false);
    eye.set(0, 0.131, 0.096).applyMatrix4(head.matrixWorld);
    frame.worldToLocal(eye);
    root.position.set(-eye.x, 0.955 - eye.z, eye.y);
    for (const side of sides) {
      const { sign, hip, knee, ankle, seat, cap, pole } = side;
      const arc = cycle + sign * (0.25 + 0.24 * s.turn + effort * 0.48);
      const pull = sin(arc);
      const sweep = 0.5 - 0.5 * cos(arc);
      const lead = sign === -1 ? tap : 0;
      const streamline = sign === 1 ? ascent * smoothstep(s.depth, 0.45, 1.78) : 0;
      const drive = Math.max(reach, streamline) * (1 - tuck);
      const paddle = effort * (1 - tuck);
      const width = 0.312 + 0.11 * sweep + 0.056 * paddle;
      wristPoint.set(
        sign * lerp(width, 0.384 + 0.16 * sweep, drive),
        lerp(0.231 + 0.08 * pull + 0.089 * paddle, 0.109 + 0.063 * pull - 0.33 * inverted, drive),
        lerp(1.085 + 0.077 * pull + 0.131 * paddle, 1.995 - 0.156 * sweep + 0.041 * pull, drive),
      );
      wristPoint.y = lerp(wristPoint.y, 0.137 + 0.04 * pull, tuck);
      wristPoint.z = lerp(wristPoint.z, 1.04 - 0.08 * sweep, tuck);
      const phase = cycle * 0.56;
      const push = sign * cos(phase);
      const extended = smoothstep(push, -0.86, 0.59);
      const curve = 1 - push * push;
      const catchWidth = 0.264 + 0.109 * extended + 0.179 * curve;
      const pullDown = inverted * effort;
      wristPoint.x = lerp(wristPoint.x, sign * catchWidth, pullDown);
      wristPoint.y = lerp(
        wristPoint.y,
        0.174 - 0.393 * extended + 0.087 * sign * sin(phase) * curve,
        pullDown,
      );
      wristPoint.z = lerp(wristPoint.z, 1.09 + 0.936 * extended, pullDown);
      wristPoint.x = lerp(wristPoint.x, sign * 0.285, turning);
      wristPoint.y = lerp(wristPoint.y, 0.168, turning);
      wristPoint.z = lerp(wristPoint.z, 1.078, turning);
      pole.set(
        sign * (0.89 - 0.79 * pullDown),
        -0.58 - 0.45 * pullDown,
        (-0.43 + 0.1 * pull) * (1 - pullDown),
      );
      if (lead > 0) {
        plateBearing.setFromAxisAngle(vertical, s.angle);
        unroll.copy(attitude).invert().multiply(plateBearing);
        unroll.premultiply(toRig);
        palm.copy(unroll).multiply(forward);
        contact.copy(fingertip).applyQuaternion(palm);
        rim.set(0.085, s.depth - 30 + 0.007, 0.3055 - s.radius).applyQuaternion(unroll);
        rim.add(eye).sub(contact);
        wristPoint.lerp(rim, lead);
      }
      side.arm.reach(wristPoint, palm, pole);
      palm.setFromEuler(bend.set(0.04 + 0.076 * pull, -sign * 0.18, sign * (0.14 + 0.13 * sweep)));
      side.wrist.quaternion.slerp(palm, 1 - lead);
      side.twist();
      side.cuff.quaternion.identity().slerp(side.elbow.quaternion, 0.5);
      const kick = flutter * sign;
      const lag = sign * load * sin(beat - 0.35);
      const flex = 0.28 + 0.16 * lag + 0.094 * kick + 1.18 * crouch + 0.23 * turning;
      hip.rotation.set(
        0.21 + 0.31 * kick - 0.11 * inverted + (0.12 + 0.66 * tuck) * crouch + 0.52 * turning,
        sign * (-0.17 - 0.015 * lag),
        0,
      );
      knee.rotation.x = -flex;
      ankle.rotation.x = -0.94 - 0.13 * lag - 0.082 * ascent + 0.2 * crouch;
      cap.rotation.x = -flex * 0.5;
      seat.quaternion.identity().slerp(hip.quaternion, 0.56);
    }
    gear.update(s.clock, -flutter, flutter, mask);
  };
}

export function freediveSwimmer(ctx: VehicleContext) {
  const diver = createDiver(ctx, 'freedive');
  const root = new Group();
  root.name = 'Freediver';
  root.add(diver.root);
  let animate: ReturnType<typeof swimmerRig> | undefined;
  let lastClock = -1,
    heading = 0;
  function pose(state: Freediver, first: boolean, yaw: number, pitch: number) {
    root.position.copy(state.eye);
    const attitude = diveAttitude(state);
    const dt = state.clock - lastClock;
    if (lastClock < 0 || dt < 0 || dt > 1.25) heading = yaw;
    else heading += MathUtils.clamp(shortest(yaw - heading), -2.55 * dt, 2.55 * dt);
    lastClock = state.clock;
    root.rotation.set(0, heading, 0);
    root.quaternion.multiply(attitude.rotation);
    root.rotateZ(-state.turn * 0.072);
    if (!diver.ready) return;
    if (!animate) {
      diver.animate({ phase: 'finish', time: 0, pitch: 0, roll: 0, entry: 1 });
      animate = swimmerRig(ctx, diver.root);
    }
    animate(state, first, pitch, root.quaternion, heading);
  }
  return { root, pose };
}
