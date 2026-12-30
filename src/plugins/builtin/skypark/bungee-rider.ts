import { Euler, Group, MathUtils, Quaternion, Vector3 } from 'three/webgpu';
import { biped } from '@/plugins/sdk/articulation';
import { joint } from '@/plugins/sdk/model';
import { closed, copyJumper, helmetView } from '@/plugins/sdk/deck/rig';
import { clothing } from './outfit';
import { channel, launchZ, stance, wall as lip } from './bungee-bed';
import { netSupport, stridePose } from './bungee-step';
import { doubleFlip } from './bungee-tricks';
import { aerialArm, airLeg, freeHand, wallPose } from './bungee-pose';
import type { Fall } from './bungee-motion';
import type { ShipContext } from './spec';
const { smoothstep, lerp } = MathUtils;
const preFlex = 0.305;
const landingArc = Math.PI - Math.asin(Math.sqrt(preFlex));
export { closed, copyJumper, helmetView };

export function bungeeRider(ctx: ShipContext) {
  const paint = clothing(ctx);
  const model = copyJumper(ctx, paint);
  const rig = biped(model);
  const root = new Group();
  root.name = 'Skybound · jumper';
  root.add(model.scene);
  const goal = new Vector3(),
    foot = new Vector3(),
    pole = new Vector3(),
    world = new Vector3();
  const height = -0.5 * (rig.sides[0]!.measure.sole.z + rig.sides[1]!.measure.sole.z);
  const wall = wallPose();
  const gait = stridePose();
  const angle = new Euler(),
    orientation = new Quaternion();
  const limbs = rig.sides.map((side) => {
    const bone = (name: string) => joint(model, name + side.side);
    const hip = bone('Hip'),
      knee = bone('Knee'),
      ankle = bone('Ankle'),
      palm = bone('Palm');
    return {
      side,
      relax: freeHand(bone('Wrist'), palm),
      flight: airLeg(hip, knee, ankle, side.sign),
      arm: aerialArm(rig, side, hip, knee, ankle, palm),
      leg: side.measure.thigh + side.measure.shin,
    };
  });
  const helmet = helmetView(ctx, model);
  let previousTime = -1,
    previousCompression = 0,
    crouch = 0;
  function pose(state: Fall, first: boolean, look = 0) {
    paint.update();
    const { position: p, lean, pitch, clock } = state;
    const dt = clock - previousTime;
    previousTime = clock;
    root.position.copy(p);
    helmet(first);
    const turn = wall.update(state, first ? look : state.direction);
    gait.update(state, turn, first);
    const { walk, stride } = gait;
    model.scene.rotation.y = gait.yaw;
    const brace = wall.weight;
    const back = state.backDrop * (1 - brace);
    const free = 1 - brace - back;
    const load = smoothstep(state.load, 0.08, 7);
    const overDeck =
      state.bounces > 0 && Math.abs(p.x) < channel && p.z > lip - 0.36 && p.y >= stance;
    const room = overDeck ? p.y - stance : state.height;
    const approach = overDeck && state.velocity.y < 0 ? 1 - smoothstep(room, 0, 0.74) : 0;
    const air = state.airborne * (1 - approach);
    const landing = state.phase === 'complete' ? state.landing : 0;
    const preparing =
      state.phase === 'deck' ||
      (state.phase === 'fall' && state.bounces === 0 && state.velocity.y > 0);
    const relaxed = state.standing
      ? 1 - state.landing
      : preparing
        ? 1 - smoothstep(state.time, 0, 0.23)
        : 0;
    const standing = relaxed * (1 - walk);
    const footing = Math.max(approach, landing + relaxed);
    const ready = preparing
      ? (1 - smoothstep(state.time, 0, 0.159)) *
        (1 - smoothstep(p.z - launchZ, 0, 1.42)) *
        (1 - walk)
      : 0;
    const foldDown =
      smoothstep(-state.velocity.y, 1, overDeck ? 5 : 12) *
      (1 - smoothstep(room, 0.56, overDeck ? 1.82 : 3.94));
    const compression = Math.max(
      load,
      Math.sin(landing * landingArc) ** 2,
      foldDown * (overDeck ? preFlex : state.stopping ? 0.68 : 0.34),
      state.running ? gait.sprint * 0.17 : 0,
    );
    if (dt !== 0 || previousCompression !== compression) {
      crouch =
        dt > 0 && dt < 0.2
          ? MathUtils.clamp(compression, crouch - dt * 6.6, crouch + dt * 5.4)
          : compression;
      previousCompression = compression;
    }
    const squat = free * crouch;
    const twist = free * state.twist.tuck,
      tuck = free * state.flip.tuck;
    const coil = state.figure === 'fullIn' ? Math.sign(state.twist.angle) * twist : 0;
    const progress = Math.abs(state.flip.angle) / (2 * Math.PI) - Number(doubleFlip(state.figure));
    const release = smoothstep(progress, 0.42, 0.84);
    const open = free * smoothstep(progress, 0.58, 0.9) * (1 - smoothstep(progress, 0.916, 1));
    const pike = state.pike * free * (1 - tuck);
    const star = state.star * free * (1 - tuck) * (1 - pike);
    const shape = Math.max(pike, star);
    const step = state.airwalk * (1 - tuck) * (1 - shape) * free;
    const reach = air * (1 - step) * (1 - tuck) * (1 - twist) * (1 - shape) * free;
    const windup = air * free * state.windup;
    const rise = smoothstep(state.velocity.y, 1, 12) * reach;
    const descend = smoothstep(-state.velocity.y, 1, 12) * reach;
    const prepare = reach * foldDown;
    const spread =
      state.bounces === 0 && state.phase === 'fall'
        ? Math.max(air, smoothstep(state.time, 0.05, 0.48) * smoothstep(state.height, 2, 7))
        : air;
    const walkCycle = Math.cos(stride) * walk;
    const shift = Math.sin(stride) * walk;
    const planted = state.phase === 'net' || state.load > 0 || state.phase === 'compression';
    const bank = planted ? 0 : air * (1 - tuck) * (1 - twist) * free * (1 - shape) * (1 - foldDown);
    root.rotation.set(
      free * state.flip.angle - 0.062 * bank * pitch + Math.PI * 0.5 * back,
      turn,
      -0.097 * bank * lean,
      'YXZ',
    );
    if (state.twist.angle) root.rotateY(free * state.twist.angle);
    const breath = 0.008 * Math.sin(clock * 2.85);
    rig.pelvis.position.set(
      rig.standing.x + shift * 0.021 + 0.022 * wall.sway,
      rig.standing.y +
        back * 0.063 -
        squat * 0.127 -
        wall.hipClearance(state) +
        0.021 * Math.abs(wall.sway),
      height +
        lerp(-0.028, 0.005, standing) -
        0.296 * squat -
        0.05 * tuck +
        gait.pelvisLift -
        0.024 * pike,
    );
    rig.pelvis.rotation.set(
      0.485 * brace - 0.344 * pike - 0.075 * back,
      0.035 * bank * lean - 0.062 * wall.swing - 0.043 * shift,
      walkCycle * 0.092 +
        0.081 * step * Math.sin(state.stepAngle) +
        0.078 * wall.swing -
        0.082 * coil,
    );
    const fold =
      -0.052 -
      0.507 * squat -
      0.45 * tuck +
      0.116 * open +
      0.205 * brace -
      0.82 * pike +
      0.13 * star -
      0.045 * ready -
      0.074 * walk -
      0.1 * gait.sprint +
      0.106 * rise -
      0.117 * windup -
      0.145 * prepare;
    rig.spine.rotation.set(
      0.51 * fold + breath,
      0.029 * lean * free - 0.026 * shift,
      -0.073 * walkCycle - 0.104 * wall.swing,
    );
    rig.chest.rotation.set(
      0.49 * fold,
      0,
      -0.114 * walkCycle +
        0.138 * step * Math.sin(state.stepAngle) -
        0.125 * wall.swing +
        0.23 * coil,
    );
    rig.nape.rotation.set(
      -0.12 - 0.226 * back + 0.119 * walk + 0.18 * squat - 0.138 * tuck + 0.267 * pike,
      0,
      -0.101 * lean * free,
    );
    rig.helmet.rotation.set(
      -0.156 -
        0.16 * air +
        0.127 * walk -
        0.275 * back +
        0.228 * squat +
        0.119 * brace +
        0.228 * rise -
        0.088 * descend +
        0.295 * pike +
        0.17 * star,
      0,
      -0.102 * lean,
    );

    const elevation = 0.125 + 1.36 * spread + 0.62 * rise - 0.25 * descend - 0.38 * prepare;
    const span = 0.846 + 0.118 * standing + 0.086 * spread;
    const swing = Math.sin(state.stepAngle);
    for (const { side, flight, arm, leg, relax } of limbs) {
      const s = side.sign;
      const strideX = s * swing;
      const drift = 0.013 * Math.sin(clock * 4 + s * 1.77);
      const forward =
        0.091 +
        0.024 * footing +
        s * 0.076 * air +
        0.16 * rise +
        0.115 * descend +
        s * 0.032 * ready;
      foot.set(s * (0.154 - 0.04 * footing + air * 0.026), forward, 0.004);
      if (!planted) {
        foot.z += air * (0.108 + drift);
        foot.z += (0.066 + 0.049 * s) * (descend - prepare) - 0.051 * rise;
        foot.z = lerp(foot.z, 0.004, prepare);
      }
      angle.set(-0.31 * rise, 0, -s * 0.084, 'ZXY');
      pole.copy(side.knee);
      pole.x = s * lerp(0.177, 0.022, Math.max(relaxed, walk));
      gait.leg(s, foot, angle);
      if (state.phase === 'net') {
        foot.z += netSupport(state, foot, angle, turn + gait.yaw) - (p.y - stance);
      } else if (planted) {
        world.set(foot.x, 0, -foot.y).applyQuaternion(root.quaternion).add(p);
        const bed = state.cloth.height(world.x, world.z);
        foot.z += (bed - (p.y - stance)) * (1 - back);
      }
      foot.x = lerp(foot.x, side.measure.hip.x + s * 0.048 * leg, back);
      foot.y = lerp(foot.y, rig.pelvis.position.y + (0.635 - 0.024 * load) * leg, back);
      foot.z = lerp(foot.z, rig.pelvis.position.z - (0.655 - 0.157 * load) * leg, back);
      angle.x = lerp(angle.x, 0.17 + 0.09 * load, back);
      pole.x = lerp(pole.x, s * 0.19, back);
      wall.leg(state, s, foot, angle, pole);
      side.leg.reach(foot, orientation.setFromEuler(angle), pole);
      flight(tuck, twist, pike, star, step, state.stepAngle, open);
      side.finishLeg();

      side.clavicle.rotation.set(
        0,
        -s * (0.066 * air + 0.071 * squat),
        s * (0.09 * walk + 0.13 * tuck),
      );
      arm.update();
      arm.extend(
        goal,
        Math.sin(elevation) * span,
        0.087 + 0.14 * spread - 0.03 * ready,
        -Math.cos(elevation) * span,
        1,
      );
      goal.z += drift * (1 - 0.67 * standing);
      arm.extend(goal, 0.32, 0.67, 0.06, windup);
      arm.extend(goal, 0.34, 0.702, -0.16, squat);
      arm.extend(goal, 0.235, 0.18 - 0.445 * strideX, -0.42 - 0.134 * strideX, step);
      const cross = Math.max(twist, tuck);
      const grip = tuck * (1 - Math.abs(coil));
      arm.extend(goal, -0.113, 0.45, -0.224 + s * coil * 0.16, twist * (1 - grip));
      arm.extend(goal, 0.119, 0.525, -0.337, Math.max(grip, pike));
      arm.extend(goal, 0.8, 0.14, 0.506, star);
      arm.gather(goal, pike, grip * (1 - release));
      angle.set(
        0.302 -
          0.11 * standing +
          0.738 * reach +
          0.57 * cross -
          1.32 * rise +
          1.247 * pike +
          0.79 * squat -
          0.86 * strideX * step +
          1.71 * star,
        -s * (0.096 + 0.227 * standing + 0.975 * reach + 1.09 * star - 0.497 * rise - 0.461 * pike),
        s * (0.119 - 0.21 * reach),
        'XYZ',
      );
      pole.copy(side.elbow);
      pole.x += s * (pike + 0.57 * tuck);
      gait.arm(s, goal, angle, pole);
      arm.extend(
        goal,
        0.092 + 0.055 * load,
        0.962 - 0.082 * load,
        0.045 - 0.09 * load,
        state.backDrop,
      );
      angle.x = lerp(angle.x, 1.76, state.backDrop);
      angle.y = lerp(angle.y, -s * 0.2, state.backDrop);
      angle.z = lerp(angle.z, 0, state.backDrop);
      pole.x = lerp(pole.x, s * 0.78, state.backDrop);
      wall.arm(s, goal, angle, pole, arm.extend);
      orientation.setFromEuler(angle);
      arm.soften(goal, orientation);
      side.arm.reach(goal, orientation, pole);
      relax();
      side.finishArm();
      side.grasp(undefined, 0.17 + 0.54 * reach + 0.53 * star + 0.271 * brace);
    }
  }
  return { root, pose };
}
