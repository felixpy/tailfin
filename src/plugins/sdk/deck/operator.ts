import { Group, MathUtils, MeshStandardNodeMaterial, SkinnedMesh, Vector3 } from 'three/webgpu';
import type { Model, VehicleContext } from '../index';
import { joint, loadCompressedGLB, prepareSkin } from '../model';
import { dressCrew } from '../surface';
import { biped } from '../articulation';
import { runLift, runSpeed } from './running';
import { armCycle, freeArm } from './arm-cycle';
import { clothing } from './outfit';
import { flightGear } from './suit';
import { copyJumper } from './rig';
import type { CrewSteps } from './locomotion';
import type { Navigation } from './navigation';
const { clamp } = MathUtils;
type CrewFrame = Pick<Navigation, 'x' | 'z' | 'yaw' | 'pitch'>;

function animate(model: Model) {
  const { sides, pelvis, standing, chest, nape, spine, helmet: visor } = biped(model);
  const limbs = sides.map((side) => {
    const bone = (name: string) => joint(model, name + side.side);
    const span = side.measure.thigh + side.measure.shin - 0.00094;
    return {
      side,
      span,
      socket: bone('Foot').position,
      hip: bone('Hip'),
      arm: freeArm(model, side),
    };
  });
  const ankle = new Vector3(),
    center = new Vector3();
  let time = 0;
  return (dt: number, steps: CrewSteps, nav: CrewFrame) => {
    const { run, walk, forward, lateral } = steps;
    const phase = steps.torso * 2 * Math.PI;
    time += dt;
    const breath = 0.007 * Math.sin(time * 2.45);
    const shift = Math.sin(phase) * walk,
      counter = Math.cos(phase - 0.31) * walk * forward;
    const right = armCycle(phase, 1, steps.speed);
    const left = armCycle(phase, -1, steps.speed);
    const opposition = right.shoulder * walk * forward - 0.091 * counter;
    const mid = 0.5 - 0.5 * Math.cos(phase * 2 - 0.72);
    const relaxed =
      standing.z + 0.0042 - (0.0122 + 0.028 * (1 - mid)) * walk - run * (0.032 + 0.083 * mid);
    const height = MathUtils.lerp(
      relaxed,
      standing.z + runLift(phase, runSpeed(steps.speed)) + 0.007 * (1 + Math.cos(2 * phase + 0.96)),
      run * walk * Math.max(0, forward),
    );
    pelvis.position.set(standing.x + shift * 0.026, standing.y - 0.019 * run, height);
    pelvis.rotation.set(0, -shift * 0.033, 0.091 * counter);
    for (const { side, hip, span, socket } of limbs) {
      const boot = side.sign > 0 ? steps.right : steps.left;
      ankle.copy(boot.goal).sub(center.copy(socket).applyQuaternion(boot.orientation));
      center.copy(hip.position).applyQuaternion(pelvis.quaternion);
      const x = ankle.x - center.x - pelvis.position.x,
        y = ankle.y - center.y - pelvis.position.y;
      const limit = ankle.z - center.z + Math.sqrt(Math.max(0, span * span - x * x - y * y));
      pelvis.position.z = Math.min(pelvis.position.z, Math.max(standing.z * 0.863, limit));
    }
    const tilt = -0.049 - 0.18 * run + clamp(nav.pitch, -1.2, 1) * 0.29;
    spine.rotation.set(
      tilt * 0.51 + breath,
      0.063 * lateral * walk + shift * 0.014,
      0.56 * opposition - 0.109 * steps.bearing,
    );
    chest.rotation.set(tilt * 0.49, shift * 0.017, 0.44 * opposition - 0.127 * steps.bearing);
    nape.rotation.set(0.319 * nav.pitch - tilt * 0.32, 0, -0.128 * steps.bearing);
    visor.rotation.set(
      0.375 * nav.pitch - tilt * 0.61,
      0,
      -right.shoulder * walk * forward * 0.77 - 0.398 * steps.bearing,
    );
    for (const { side, arm } of limbs) {
      const boot = side.sign > 0 ? steps.right : steps.left;
      side.leg.reach(boot.goal, boot.orientation, boot.pole);
      side.finishLeg();
      arm(side.sign > 0 ? right : left, walk, walk * forward);
    }
  };
}
export function operator(ctx: VehicleContext, parent: Group) {
  const root = new Group();
  root.name = 'Crew';
  parent.add(root);
  const paint = clothing(ctx);
  let update: ReturnType<typeof animate> | undefined;
  let requested = false;
  function prepare(model: Model) {
    model.scene.traverse((node) => {
      if (node instanceof SkinnedMesh && node.material instanceof MeshStandardNodeMaterial)
        node.material.maskNode = null;
    });
    model.scene.position.set(0, 0, 0);
    root.add(model.scene);
    update = animate(model);
  }
  function load() {
    if (ctx.model.getNode('Pelvis') && ctx.model.getNode('Gasket')) {
      prepare(copyJumper(ctx, paint));
    } else if (typeof window !== 'undefined') {
      void loadCompressedGLB('assets/plugins/skypark/jumper.glb', ctx.bag)
        .then((model) => {
          if (ctx.bag.isDisposed) return;
          dressCrew(
            { model, ...(ctx.reflectSky && { reflectSky: ctx.reflectSky }) },
            [0.088, 0.17, 0.25],
          );
          flightGear({ ...ctx, model }, paint);
          prepareSkin(model.scene);
          prepare(model);
        })
        .catch(() => {
          requested = false;
        });
    }
  }
  return (dt: number, steps: CrewSteps, nav: CrewFrame, third: boolean) => {
    root.visible = third;
    if (!third) return false;
    if (!requested) {
      requested = true;
      load();
    }
    paint.update();
    root.rotation.y = nav.yaw + steps.bearing;
    root.position.set(nav.x, 0, nav.z);
    update?.(dt, steps, nav);
    return !!update;
  };
}
