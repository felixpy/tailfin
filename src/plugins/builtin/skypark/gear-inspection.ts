import { Group, MathUtils, Vector3 } from 'three/webgpu';
import type { GearFactory, GearFrame } from '@/plugins/sdk/gear-view';
import { createCanopy } from './canopy';
import { createJumper } from './poses';
import { layout } from './sky-gate-layout';
import type { JumpPose, ShipContext } from './spec';

const views = {
  suit: {
    target: new Vector3(-0.08, 0.02, -0.07),
    yaw: 2.65,
    pitch: -0.115,
    width: 2.08,
    height: 2.015,
  },
  canopy: { target: new Vector3(0, 3.02, 0), yaw: -0.36, pitch: 0.55, width: 8.5, height: 7.18 },
  helmet: {
    target: new Vector3(-0.024, 0.66, -0.174),
    yaw: -2.38,
    pitch: 0.08,
    pitchRange: [-0.64, 1.48],
    width: 0.4,
    height: 0.416,
  },
  pack: {
    target: new Vector3(-0.074, 0.281, 0.164),
    yaw: 0.26,
    pitch: 0.32,
    width: 0.57,
    height: 0.684,
  },
} satisfies Record<string, GearFrame>;

export const flightGear: GearFactory = (ctx) => {
  const stage: ShipContext = { ...ctx, id: 'sky-gate', layout };
  const jumper = createJumper(stage);
  const canopy = createCanopy(stage);
  const root = new Group();
  root.name = 'Flight equipment';
  root.add(jumper.root, canopy.root);

  let previous = 0;
  const pose: JumpPose = {
    phase: 'flight',
    deployment: 0,
    wingsuit: true,
    pitch: 0,
    time: 4,
    dt: 0,
    turn: 0,
    brake: 0,
  };

  function update(seconds: number) {
    pose.dt = MathUtils.clamp((seconds - previous) * 0.38, 0, 0.09);
    previous = seconds;
    pose.time = 4 + seconds * 0.38;
    jumper.animate(pose);
    canopy.animate(pose, jumper.risers, jumper.toggles);
  }
  const focus: ReturnType<GearFactory>['focus'] = (part) => {
    const selected = part === 'canopy' || part === 'helmet' || part === 'pack' ? part : 'suit';
    pose.wingsuit = selected === 'suit';
    pose.deployment = selected === 'canopy' ? 1 : 0;
    pose.phase = pose.wingsuit ? 'flight' : pose.deployment ? 'canopy' : 'deck';
    jumper.root.rotation.set(pose.wingsuit ? 0.645 : 0, 0, pose.wingsuit ? -0.241 : 0);
    update(previous);
    const view = views[selected];
    return { ...view, target: view.target.clone() };
  };
  focus('suit');
  return { root, focus, update };
};
