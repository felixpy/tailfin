import { Bone, Color, DoubleSide, MeshStandardNodeMaterial, type Object3D } from 'three/webgpu';
import { uniform, vec3 } from 'three/tsl';
import { defaultOutfit, type VehicleContext } from '@/plugins/sdk';
import { fin, laminate } from './dive-gear-fins';
import { faceMask } from './dive-gear-mask';

function tint(value: string) {
  let current = value;
  const color = uniform(new Color(value));
  return {
    node: color.rgb.max(0.003),
    set(next: string) {
      if (next === current) return;
      current = next;
      color.value.set(next);
    },
  };
}
export type GearContext = Pick<VehicleContext, 'outfit' | 'bag' | 'reflectSky'>;
export type GearColor = ReturnType<typeof tint>['node'];

export function createDiveGear(ctx: GearContext, root: Object3D) {
  const joint = (name: string) => {
    const node = root.getObjectByName(name);
    if (!(node instanceof Bone)) throw new Error('Missing freediver joint ' + name);
    return node;
  };
  const fins = tint(defaultOutfit.fins);
  const mask = tint(defaultOutfit.mask);
  const original = [root.getObjectByName('Seal'), root.getObjectByName('Swim_goggles')];
  const rubber = ctx.bag.track(
    new MeshStandardNodeMaterial({
      name: 'Silicone and vulcanised rubber',
      vertexColors: true,
      roughness: 0.485,
      side: DoubleSide,
    }),
  );
  rubber.emissiveNode = vec3(0.0014, 0.0031, 0.0045);
  const face = faceMask(ctx, joint('Helmet'), rubber, mask.node);
  const plate = laminate(ctx, fins.node);
  const left = fin(ctx, joint('AnkleL'), -1, rubber, plate);
  const right = fin(ctx, joint('AnkleR'), 1, rubber, plate);
  function update(time: number, kickLeft: number, kickRight: number, firstPerson: boolean) {
    const profile = ctx.outfit?.();
    fins.set(profile?.fins ?? defaultOutfit.fins);
    mask.set(profile?.mask ?? defaultOutfit.mask);
    for (const cover of original) if (cover) cover.visible = false;
    face.visible = !firstPerson;
    left(time, kickLeft);
    right(time, kickRight);
  }
  update(0, 0, 0, false);
  return { update };
}
