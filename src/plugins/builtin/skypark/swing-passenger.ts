import { Euler, Group, MathUtils, Object3D, Quaternion, Vector3 } from 'three/webgpu';
import { biped, type Grasp } from '@/plugins/sdk/articulation';
import { copyJumper, helmetView } from '@/plugins/sdk/deck/rig';
import { clothing } from './outfit';
import { swingGait } from './swing-gait';
import { barY, barRadius, gripWidth, ropeX, slope } from './swing-pod';
import type { ShipContext } from './spec';
import type { SwingMotion } from './swing-motion';
import type { SwingWalker } from './swing-walk';

const { lerp, clamp, smoothstep } = MathUtils;
const { sin, cos } = Math;
const barGrip: Grasp = {
  fingers: [
    [0.3965, 0.8692, 0.2585],
    [0.5575, 1.0067, 0.3285],
    [0.656, 1.0726, 0.6146],
    [0.4569, 0.9839, 0.4316],
  ],
  thumb: [-0.6449, 0.3107, 0.2725, -0.7899, -0.3683],
};
const ropeGrip: Grasp = {
  fingers: [
    [0.7024, 0.8727, 0.5548],
    [0.7887, 1.2018, 0.3991],
    [0.9249, 1.2418, 0.7996],
    [0.7434, 1.0645, 0.722],
  ],
  thumb: [-0.4007, 0.1895, 0.2488, -0.54, -0.3617],
};

function pin(parent: Object3D, name: string) {
  const node = new Object3D();
  node.name = name;
  parent.add(node);
  return node;
}

export function passenger(ctx: ShipContext, actor: Group) {
  if (!ctx.model.getNode('Pelvis')) return;
  const paint = clothing(ctx);
  const model = copyJumper(ctx, paint);
  const body = biped(model);
  model.scene.position.set(0, 0, 0);
  model.scene.name = 'Swing passenger';
  actor.add(model.scene);
  const helmet = helmetView(ctx, model);
  const eye = pin(body.helmet, 'Passenger eye');
  eye.position.set(0, 0.11, 0.102);
  const gait = swingGait(model, body);
  const targets = gait.limbs.map(() => ({
    hand: pin(actor, 'Swing grip'),
    boot: pin(actor, 'Swing boot'),
  }));
  const { standing, pelvis } = body;
  const initial = model.scene.quaternion.clone();
  const flipAxis = new Vector3(1, 0, 0);
  const rotation = new Quaternion();
  const reachAssist = clamp(
    0.551 - Math.min(...body.sides.map(({ measure: m }) => m.upperArm + m.forearm)),
    0,
    0.1,
  );
  const point = new Vector3(),
    lower = new Vector3(),
    offset = new Vector3();
  const bar = new Quaternion(),
    cord = new Quaternion(),
    wrist = new Quaternion(),
    orient = new Euler();
  const zAxis = new Vector3(0, 0, 1);
  const barTilt = Math.atan(slope);
  const { PI } = Math;
  function pose(ride: SwingMotion, nav: SwingWalker, inside: boolean) {
    paint.update();
    helmet(inside);
    const { sit, trim, freeTime } = ride.state;
    const { mount, rise, pike, tuck, lean, swivel, flip, fold, reaching } = ride.bar.pose;
    model.scene.position.setScalar(0);
    model.scene.quaternion.copy(initial);
    const fall = ride.bar.falling;
    const walk = (1 - sit) * nav.intensity;
    const swing = sit === 1 ? 0 : gait.pose(nav, sit, ride.state.phase === 'locking');
    const counter = swing * (nav.advance + 0.23 * nav.lateral);
    const speed = smoothstep(ride.speed, 0, 89);
    const hanging = smoothstep(freeTime, 0, 0.68);
    const pull = smoothstep(mount, 0, 0.335);
    const press = smoothstep(mount, 0.37, 0.73);
    const sitBack = smoothstep(mount, 0.76, 1);
    const reset = smoothstep(rise, 0, 0.257);
    const lift = smoothstep(rise, 0.37, 1);
    const brace = smoothstep(ride.load, 0.85, 3.2);
    const compact = Math.max(tuck, Math.max(0, trim) * 0.56);
    const lazy = Math.max(0, -trim);
    const wind = Math.cos(swivel) * speed;
    const forward =
      lerp(lerp(0.002 - 0.074 * wind - 0.088 * pike, -0.385, pull), -0.409, press) +
      0.393 * sitBack -
      0.26 * reset +
      0.243 * lift;
    const hips =
      lerp(
        lerp(lerp(0.945, 0.905 + 0.046 * compact + 0.049 * pike, hanging), barY - 0.433, pull),
        barY + 0.504,
        press,
      ) -
      0.364 * sitBack +
      0.341 * reset +
      0.482 * lift +
      reachAssist * hanging * (1 - pull);
    const inclination =
      lerp(0.065 * wind - 0.08 * compact - 0.14 * pike, -0.18, pull) -
      0.032 * press +
      0.269 * sitBack -
      0.418 * reset +
      0.326 * lift -
      0.21 * fall -
      0.27 * fold;
    if (sit === 1) {
      pelvis.position.set(standing.x + 0.043 * lean, forward, hips);
      pelvis.rotation.set(inclination, -0.045 * lean, 0);
    }
    const bend = lerp(
      -0.044 - 0.029 * walk,
      -0.067 * brace - 0.127 * compact - 0.24 * fold - 0.102 * pike - 0.051 * reset + 0.064 * lift,
      sit,
    );
    const sideLook = nav.lateral * walk * (1 - sit);
    body.spine.rotation.set(
      bend * 0.53 + 0.0053 * sin(nav.elapsed * 2.1),
      walk * nav.lateral * 0.055 - 0.068 * lean,
      -0.086 * counter - 0.085 * sideLook,
    );
    body.chest.rotation.set(bend * 0.47, -0.067 * lean, -0.051 * counter - 0.11 * sideLook);
    const gaze = lerp(
      nav.tilt,
      -0.112 - 0.154 * ride.lean - 0.18 * pike + 0.12 * wind - inclination * 0.61,
      sit,
    );
    body.nape.rotation.set(0.42 * gaze, 0, -0.036 * counter - 0.16 * sideLook);
    body.helmet.rotation.set(0.58 * gaze, 0.017 * wind, 0.112 * lean - 0.187 * sideLook);
    const grasp = smoothstep(sit, 0.018, 0.97);
    for (const [index, limb] of gait.limbs.entries()) {
      const { side, foot, shoe, socket, settleFolds, shoulder, palm } = limb;
      const { hand, boot } = targets[index]!;
      const sign = side.sign;
      const length = side.measure.upperArm + side.measure.forearm;
      const reach = clamp((0.5952 - length) / 0.118, -1, 1);
      const phase = sign > 0 ? 0.103 : 0;
      const change = smoothstep(mount, 0.24 + phase, 0.337 + phase);
      const regrip = smoothstep(mount, 0.31 + phase, 0.36 + phase);
      const stretch = clamp(1 - Math.abs(2 * change - 1), 0, 1);
      const liftHand = smoothstep(rise, 0.071 + phase, 0.81 + phase);
      const contact =
        0.332 +
        0.548 * smoothstep(mount, 0.39, 0.74) -
        0.241 * sitBack +
        0.402 * liftHand +
        0.324 * smoothstep(rise, 0.713, 1);
      bar.setFromEuler(
        orient.set(1.47 - Math.max(-reach, 0) * 0.47 - 1.11 * pull, 0, (sign * PI) / 2, 'XYZ'),
      );
      cord
        .setFromAxisAngle(zAxis, sign * barTilt)
        .multiply(wrist.setFromEuler(orient.set(0, -sign * 1.21, 0)));
      hand.quaternion.copy(bar).slerp(cord, change);
      hand.position.set(
        sign * lerp(gripWidth - reach * 0.074, ropeX(contact), change),
        barY + contact * change,
        -0.047 * stretch,
      );
      hand.position.add(
        offset
          .set(lerp(0.003494, -0.002294, change) * sign, 0, lerp(-0.005848, -0.009607, change))
          .applyQuaternion(hand.quaternion),
      );
      if (reaching > 0) {
        hand.position.y -= reaching * (0.072 + sign * 0.025);
        hand.position.z -= 0.081 * reaching;
        hand.position.lerp(point.set(sign * 0.22, hips + 0.14, -0.531), fold);
      }
      if (fall > 0) {
        hand.position.lerp(point.set(sign * 0.657, hips + 0.32, -0.291), fall);
      }
      const striding = sign * counter;
      side.clavicle.rotation.set(
        0,
        -sign * (0.2 + 0.181 * Math.max(reach, 0) - 0.16 * change) * grasp,
        sign * (0.049 - 0.047 * striding),
      );
      side.elbow.set(
        sign * lerp(0.21, 0.41 + 0.3 * change, grasp),
        lerp(-1, -0.65, grasp),
        lerp(-0.13, -0.49, grasp),
      );
      if (grasp < 1) {
        const { upperArm, forearm } = side.measure;
        const a = 0.123 + striding * (0.18 + 0.065 * smoothstep(nav.pace, 1.9, 3.62));
        const b = a - 0.396 - walk * (0.18 + 0.06 * striding);
        actor.worldToLocal(shoulder.getWorldPosition(point));
        point.x += sign * (upperArm + forearm) * (0.14 + 0.35 * sin(PI * grasp));
        point.y -= 0.99 * (upperArm * cos(a) + forearm * cos(b));
        point.z += 0.99 * (upperArm * sin(a) + forearm * sin(b)) - 0.39 * sin(PI * grasp);
        wrist.setFromEuler(orient.set(-PI / 2 - b, -sign * 0.424, 0));
        point.add(offset.copy(palm).applyQuaternion(wrist));
        hand.position.lerp(point, 1 - grasp);
        hand.position.z +=
          0.065 * smoothstep(sit, 0.59, 0.775) * (1 - smoothstep(sit, 0.805, 0.91));
        hand.quaternion.slerp(wrist, 1 - grasp);
      }
      side.arm.pin(hand, null, side.elbow);
      if (sit < 0.81) {
        const end = limb.wrist;
        const axis = end.worldToLocal(limb.elbow.getWorldPosition(point)).negate().normalize();
        wrist.setFromUnitVectors(offset.copy(palm).normalize(), axis);
        cord.identity().slerp(wrist, 1 - smoothstep(sit, 0.516, 0.81));
        end.quaternion.multiply(cord);
        hand.position.copy(actor.worldToLocal(end.localToWorld(point.copy(palm))));
      }
      const opening = lerp(
        0.454 - 0.042 * walk + 0.02 * striding,
        0.94,
        smoothstep(sit, 0.25, 0.72),
      );
      const open = Math.max(
        fall,
        reaching * (1 - 0.53 * fold),
        opening * (1 - smoothstep(sit, 0.885, 0.997)),
        stretch * (1 - regrip * 0.28),
      );
      side.grasp(
        change > 0.5 ? ropeGrip : barGrip,
        open,
        1,
        sit < 1 ? open * (1 - smoothstep(sit, 0.67, 0.87)) : open,
      );
      side.knee.set(sign * lerp(0.02, 0.067, sit), 1, 0.135);
      if (sit === 1) {
        const ankleY = lerp(-0.018 - 0.099 * wind + 0.084 * lazy, 0.271, compact);
        const ankleZ = lerp(hips - 0.841 + 0.079 * speed, hips - 0.29, compact);
        const kneel = smoothstep(mount, 0.19, 0.64);
        const through = smoothstep(mount, 0.679, 0.841);
        const plant = smoothstep(rise, 0.024 + phase, 0.28 + phase);
        const toeClear = smoothstep(rise, 0.016 + phase, 0.13 + phase);
        const angle = PI * 0.5 * pike;
        let fwd = lerp(ankleY, forward + 0.842 * sin(angle), Math.min(1, 3 * pike));
        let up = lerp(ankleZ, hips - 0.842 * cos(angle), Math.min(1, 3 * pike));
        fwd = lerp(fwd, -0.294, kneel);
        up = lerp(up, hips - 0.263, kneel);
        fwd = lerp(fwd, 0.431, through);
        up = lerp(up, barY + 0.235, through) + 0.074 * sin(through * PI);
        up = lerp(up, barY - 0.269, sitBack);
        fwd = lerp(fwd, -0.051, plant);
        up = lerp(up, barY + 0.291, toeClear);
        up = lerp(up, barY + barRadius + 0.097, smoothstep(rise, 0.21 + phase, 0.373 + phase));
        fwd = lerp(fwd, -0.215 + sign * 0.094, fall);
        up = lerp(up, hips - 0.734 + sign * 0.034, fall);
        const pitch =
          lerp(-0.211 * hanging - 0.26 * compact + 0.92 * pike, -0.037, kneel) * (1 - toeClear);
        const yaw = sign * lerp(-0.063, -0.04, reset);
        shoe.setFromEuler(orient.set(pitch, 0, yaw, 'ZXY'));
        lower.set(sign * (0.109 + 0.034 * plant), fwd, up);
        lower.add(offset.copy(socket).applyQuaternion(shoe));
        side.knee.y = cos(angle * (1 - kneel));
        side.knee.z = sin(angle * (1 - kneel)) + 0.135;
        side.leg.reach(lower, shoe, side.knee);
        boot.position.set(lower.x, lower.z, -lower.y);
      } else side.leg.reach(foot, shoe, side.knee);
      settleFolds();
    }
    if (flip > 0 && (flip < 1 || fall > 0)) {
      const pivot = actor.worldToLocal(pelvis.getWorldPosition(point));
      pivot.y += 0.134;
      pivot.z -= 0.112 * fold;
      rotation.setFromAxisAngle(flipAxis, flip * PI * 2 + 0.47 * fall);
      model.scene.quaternion.premultiply(rotation);
      model.scene.position.copy(pivot).sub(offset.copy(pivot).applyQuaternion(rotation));
      const arc = sin(PI * flip);
      model.scene.position.y += 0.222 * arc;
      model.scene.position.z -= 0.364 * arc;
    }
    if (sit === 0) return gait.clearance;
    return;
  }
  return { eye, pose, pelvis };
}
