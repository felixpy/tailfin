import { divePreparation, diveShape, type DiveForm } from '@/gameplay/water-sports';
import { Group, MathUtils, Vector3 } from 'three/webgpu';
import { bindWaterCrew, type fitSwimmer } from './water-crew';
import type { Model, VehicleContext } from '@/plugins/sdk';
import { joint } from '../model';
import { diveGrip } from './dive-grip';
import { boardGait } from './board-gait';
import { diveRecovery } from './dive-recovery';

export interface DivePose {
  phase: 'ready' | 'flight' | 'water' | 'finish';
  time: number;
  pitch: number;
  roll: number;
  twist?: number;
  entry: number;
  compression?: number;
  form?: DiveForm;
  turn?: number;
  clock?: number;
}

type Discipline = 'platform' | 'freedive';

function swimmer(model: Model, wet: ReturnType<typeof fitSwimmer>, discipline: Discipline) {
  const pelvis = joint(model, 'Pelvis');
  const standing = pelvis.position.clone();
  const segment = new Vector3();
  const lateral = new Vector3(1, 0, 0);
  const spine = joint(model, 'Spine'),
    chest = joint(model, 'Chest');
  const head = joint(model, 'Helmet'),
    neck = joint(model, 'Nape');
  const sides = (['L', 'R'] as const).map((side) => ({
    sign: side === 'R' ? 1 : -1,
    upper: joint(model, 'Arm' + side),
    elbow: joint(model, 'Elbow' + side),
    cuff: joint(model, 'ElbowFold' + side),
    wrist: joint(model, 'Wrist' + side),
    hip: joint(model, 'Hip' + side),
    fold: joint(model, 'SeatFold' + side),
    knee: joint(model, 'Knee' + side),
    cap: joint(model, 'Kneecap' + side),
    foot: joint(model, 'Ankle' + side),
  }));
  const grip = discipline === 'platform' ? diveGrip(model) : undefined;
  model.scene.position.y = -0.955;
  return ({ phase, time, entry, pitch, roll, compression = 0, form = 'layout' }: DivePose) => {
    wet.value = phase === 'finish' ? 1 : entry;
    const standby = phase === 'ready';
    const flying = phase === 'flight';
    const reach = standby ? 0 : flying ? MathUtils.smoothstep(time, 0.01, 0.23) : 1;
    const breath = standby ? 0.011 * Math.sin(2.1 * time) : 0;
    const dip =
      flying && time < 0
        ? MathUtils.smoothstep(time, -divePreparation, -0.195) *
          (1 - MathUtils.smoothstep(time, -0.195, 0))
        : 0;
    const brace = standby
      ? 1 + 0.042 * Math.sin(1.44 * time)
      : flying
        ? 1 + 2.14 * dip - MathUtils.smoothstep(time, 0, 0.18)
        : 0;
    const hipLoad = 0.154 * brace;
    const kneeLoad = 0.327 * brace;
    pelvis.position.copy(standing);
    if (brace) {
      const { knee, foot } = sides[0]!;
      pelvis.position
        .add(knee.position)
        .sub(segment.copy(knee.position).applyAxisAngle(lateral, hipLoad));
      pelvis.position
        .add(foot.position)
        .sub(segment.copy(foot.position).applyAxisAngle(lateral, hipLoad - kneeLoad));
    }
    const release = flying ? Math.sin(Math.PI * reach) : 0;
    const slip =
      phase === 'water'
        ? Math.sin(time * 5.6) *
          Math.exp(-1.45 * time) *
          entry *
          (1 - MathUtils.smoothstep(time, 2.68, 3.2))
        : 0;
    const tight = diveShape[form] === 'tuck',
      pike = diveShape[form] === 'pike';
    const fold = tight || pike ? compression : 0;
    const arch =
      breath +
      0.048 * release +
      0.084 * slip -
      0.54 * compression -
      (tight ? 0.429 : 0.375) * fold -
      0.178 * brace;
    spine.rotation.set(0.45 * arch, 0, 0);
    chest.rotation.set(0.55 * arch, 0, 0);
    const tuck =
      -0.094 - 0.053 * reach - 0.12 * release + 0.043 * slip - 0.21 * compression - 0.18 * brace;
    neck.rotation.set(tuck * 0.49, 0, 0);
    head.rotation.set(tuck * 0.51 + 0.038 * Math.sin(pitch), -0.027 * Math.sin(roll), 0);
    const recovery =
      phase === 'finish' ? 1 : phase === 'water' ? MathUtils.smoothstep(time, 0.52, 1.43) : 0;
    const sweep =
      phase === 'water'
        ? recovery * Math.sin((time - 1.43) * 4.8) * (1 - MathUtils.smoothstep(time, 2.62, 3.18))
        : 0;
    for (const side of sides) {
      side.upper.rotation.set(
        -0.23 * recovery - 0.126 * brace - (tight ? 1.003 : 0.882) * fold,
        side.sign * (2.26 * recovery + 0.19 * sweep + (tight ? 0.562 : 0.444) * fold),
        0,
        'YXZ',
      );
      side.elbow.rotation.z = 0;
      side.elbow.rotation.x =
        -1.28 * recovery - 0.14 * sweep - 0.065 * brace - (tight ? 1.156 : 0.829) * fold;
      side.elbow.rotation.y = -side.sign * (tight ? 0.611 : 0.521) * fold;
      side.cuff.quaternion.identity().slerp(side.elbow.quaternion, 0.51);
      side.wrist.rotation.set(-0.28 * recovery + 0.23 * sweep, 0, 0);
      const flex =
        0.1 * release + 0.086 * Math.abs(slip) + 0.38 * recovery + 0.14 * side.sign * sweep;
      side.hip.rotation.set(
        0.68 * flex + 0.095 * slip + 1.06 * compression + (tight ? 0.684 : 0.889) * fold + hipLoad,
        side.sign * (0.018 * reach - 0.1 * recovery),
        0,
      );
      side.fold.quaternion.identity().slerp(side.hip.quaternion, 0.55);
      side.knee.rotation.x = -flex - (tight ? 2.351 : pike ? 0.027 : 1.25) * compression - kneeLoad;
      side.cap.rotation.x = 0.5 * side.knee.rotation.x;
      side.foot.rotation.x = -1.1 * reach + 0.039 * slip + 0.57 * recovery + kneeLoad - hipLoad;
    }
    grip?.(fold, tight);
  };
}

const readyPose: DivePose = { phase: 'ready', time: 0, pitch: 0, roll: 0, entry: 0 };

export function diveRig(model: Model, wet: ReturnType<typeof fitSwimmer>, discipline: Discipline) {
  const origin = joint(model, 'Pelvis').position.clone();
  const pose = swimmer(model, wet, discipline);
  if (discipline === 'platform') pose(readyPose);
  const deck = discipline === 'platform' ? boardGait(model) : undefined;
  const recovery = deck && diveRecovery(model, origin);
  let diving = false,
    submerged = false;
  return {
    deck,
    walk() {
      if (diving) deck?.restore();
      if (submerged) recovery?.release();
      submerged = false;
      diving = false;
    },
    animate(frame: DivePose) {
      if (!diving) deck?.restore();
      diving = true;
      model.scene.position.set(0, -0.955, 0);
      if (recovery && (frame.phase === 'water' || frame.phase === 'finish')) {
        submerged = true;
        wet.value = frame.phase === 'finish' ? 1 : frame.entry;
        recovery(frame);
        return;
      }
      if (submerged) {
        recovery?.release();
        deck?.restore();
        submerged = false;
      }
      pose(frame);
    },
  };
}

export function createDiver(ctx: VehicleContext, discipline: Discipline = 'platform') {
  const root = new Group();
  root.name = 'Platform diver';
  let rig: ReturnType<typeof diveRig> | undefined;
  let walking = false;
  const movement: [number, number, number, number] = [0, 0, 0, 0];
  let failed = false;
  let current = readyPose;
  const sync = bindWaterCrew(
    ctx,
    root,
    discipline,
    (model, wet) => {
      rig = diveRig(model, wet, discipline);
      if (walking) rig.deck?.pose(...movement);
      else rig.animate(current);
    },
    (error) => {
      failed = error;
      rig = undefined;
    },
  );
  return {
    root,
    get ready() {
      sync();
      return !!rig;
    },
    get failed() {
      return failed;
    },
    onDeck(pace: number, cycles: number, reach: number, secs: number) {
      sync();
      rig?.walk();
      walking = true;
      movement[0] = pace;
      movement[1] = cycles;
      movement[2] = reach;
      movement[3] = secs;
      rig?.deck?.pose(...movement);
    },
    animate(pose: DivePose) {
      sync();
      walking = false;
      current = pose;
      rig?.animate(pose);
    },
  };
}
