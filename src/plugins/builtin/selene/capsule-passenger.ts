import { Euler, Group, MathUtils, Quaternion, Vector3 } from 'three/webgpu';
import type { Model, VehicleContext } from '@/plugins/sdk';
import { biped } from '@/plugins/sdk/articulation';
import { distributeTwist } from '@/plugins/sdk/limb';
import { joint, loadCompressedGLB, prepareSkin } from '@/plugins/sdk/model';
import { dressCrew } from '@/plugins/sdk/surface';

export function seatPassenger(model: Model, ctx: VehicleContext) {
  const rig = biped(model);
  const root = model.scene;
  root.name = 'Selene · return passenger';
  root.position.set(0, -1.442, -0.915);
  prepareSkin(root);
  dressCrew({ model, ...(ctx.reflectSky && { reflectSky: ctx.reflectSky }) }, [0.82, 0.46, 0.156]);
  const visor = model.getNode('Visor');
  const limbs = rig.sides.map((side) => {
    const bone = (name: string) => joint(model, name + side.side);
    const sign = side.sign;
    const heel = new Vector3(sign * 0.183, 0.713, 0.48);
    const orientation = new Quaternion().setFromEuler(new Euler(0.013, 0, -sign * 0.098));
    side.knee.x = sign * 0.125;
    side.leg.reach(heel, orientation, side.knee);
    bone('SeatFold').quaternion.identity().slerp(bone('Hip').quaternion, 0.57);
    bone('Kneecap').quaternion.identity().slerp(bone('Knee').quaternion, 0.51);
    const wrist = new Vector3(0.334 * sign, 0.211, 1.157);
    const palm = new Quaternion().setFromEuler(new Euler(1.47, -sign * 0.093, sign * 0.091, 'ZXY'));
    return {
      side,
      wrist,
      palm,
      twist: distributeTwist(bone('Forearm'), bone('Wrist'), 0.62),
      cuff: bone('ElbowFold'),
      elbow: bone('Elbow'),
    };
  });
  const animate = (t: number, load: number, inside: boolean) => {
    if (visor) visor.visible = !inside;
    const breath = 0.004 * Math.sin(t * 1.87);
    rig.spine.rotation.x = 0.138 + breath;
    rig.chest.rotation.x = 0.158 - breath * 0.65;
    rig.nape.rotation.x = -0.143 - 0.021 * load;
    rig.helmet.rotation.x = -0.158;
    for (const { side, wrist, palm, twist, cuff, elbow } of limbs) {
      side.clavicle.quaternion.identity();
      side.arm.reach(wrist, palm, side.elbow);
      twist();
      side.grasp(undefined, 0.16 - 0.13 * load);
      cuff.quaternion.identity().slerp(elbow.quaternion, 0.5);
    }
  };
  animate(0, 0, false);
  return { root, animate };
}

export function createPassenger(ctx: VehicleContext, body: Group) {
  let loading = false;
  let seated: ReturnType<typeof seatPassenger> | undefined;
  let inside = false;
  function board() {
    if (loading || seated || ctx.bag.isDisposed) return;
    loading = true;
    void loadCompressedGLB('assets/plugins/astronaut/astronaut.glb', ctx.bag)
      .then((model) => {
        if (ctx.bag.isDisposed) return;
        seated = seatPassenger(model, ctx);
        seated.animate(0, 0, inside);
        body.add(seated.root);
      })
      .catch(() => {
        loading = false;
      });
  }
  return {
    board,
    animate(t: number, heat: number, chute: number, first: boolean) {
      inside = first;
      const opening = 4 * chute * (1 - chute);
      seated?.animate(t, MathUtils.clamp(heat + opening, 0, 1), inside);
    },
  };
}
