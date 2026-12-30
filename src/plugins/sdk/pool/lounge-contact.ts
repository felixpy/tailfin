import { Vector3, type Matrix4, type Skeleton } from 'three/webgpu';
import { Fn, If, float, positionLocal, uniform } from 'three/tsl';
import type { VehicleContext } from '../index';

const shadowFields = new WeakMap<VehicleContext, ReturnType<typeof createField>>();
type Point = ReturnType<typeof anchor>;

function anchor() {
  return uniform(new Vector3());
}

function createField() {
  const anchors = new Map<string, Point>();
  const occupied = uniform(0);
  function joint(name: string) {
    let entry = anchors.get(name);
    if (!entry) {
      entry = anchor();
      anchors.set(name, entry);
    }
    return entry;
  }
  const pelvis = joint('Pelvis');
  const limbs: { start: Point; end: Point; r0: number; r1: number }[] = [];
  function limb(a: string, b: string, r0: number, r1: number) {
    limbs.push({ start: joint(a), end: joint(b), r0, r1 });
  }
  limb('HipL', 'HipR', 0.129, 0.129);
  limb('Pelvis', 'Nape', 0.124, 0.144);
  limb('ArmL', 'ArmR', 0.112, 0.112);
  for (const side of ['L', 'R']) {
    limb('Hip' + side, 'Knee' + side, 0.117, 0.076);
    limb('Knee' + side, 'Ankle' + side, 0.078, 0.057);
    limb('Heel' + side, 'Heel' + side, 0.042, 0.042);
    limb('Arm' + side, 'Elbow' + side, 0.06, 0.053);
    limb('Elbow' + side, 'Wrist' + side, 0.046, 0.034);
    limb('Wrist' + side, 'Middle2' + side, 0.035, 0.028);
    limb('Wrist' + side, 'Little1' + side, 0.032, 0.019);
    limb('Little1' + side, 'Little3' + side, 0.017, 0.013);
  }
  const visibility = Fn(() => {
    const shade = float(0).toVar();
    const offset = positionLocal.sub(pelvis);
    If(occupied.greaterThan(0).and(offset.dot(offset).lessThan(1.7)), () => {
      for (const { start, end, r0, r1 } of limbs) {
        const from = positionLocal.sub(start);
        const axis = end.sub(start);
        const t = from.dot(axis).div(axis.dot(axis).max(0.00001)).clamp();
        const d = start === end ? from : from.sub(axis.mul(t));
        const r = r0 === r1 ? float(r0) : t.mul(r1 - r0).add(r0);
        const distance = d.dot(d).div(r.pow2());
        const core = distance.smoothstep(0.94, 1.89).oneMinus();
        const penumbra = distance.smoothstep(1.02, 5.5).oneMinus();
        shade.assign(shade.max(core.mul(0.516).add(penumbra.mul(0.358))));
      }
    });
    return shade.oneMinus();
  })();
  return {
    visibility,
    clear() {
      occupied.value = 0;
    },
    bind(skeleton: Skeleton) {
      const joints = Array.from(anchors, ([name, slot]) => {
        const heel = name.startsWith('Heel');
        const offset = new Vector3();
        if (heel) offset.set(name.endsWith('R') ? -0.009 : 0.009, -0.021, -0.018);
        return {
          bone: skeleton.getBoneByName(heel ? name.replace('Heel', 'Ankle') : name),
          point: slot.value,
          offset,
        };
      });
      return (worldToRoom: Matrix4) => {
        for (const { bone, point, offset } of joints) {
          if (!bone) {
            occupied.value = 0;
            return;
          }
          point.copy(offset).applyMatrix4(bone.matrixWorld).applyMatrix4(worldToRoom);
        }
        occupied.value = 1;
      };
    },
  };
}

export function loungeContact(ctx: VehicleContext) {
  let field = shadowFields.get(ctx);
  if (!field) {
    field = createField();
    shadowFields.set(ctx, field);
    ctx.bag.add(() => shadowFields.delete(ctx));
  }
  return field;
}
