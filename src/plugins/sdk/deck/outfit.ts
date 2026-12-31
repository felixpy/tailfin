import { Color } from 'three/webgpu';
import { uniform } from 'three/tsl';
import { defaultOutfit, type Outfit } from '@/plugins/sdk';
import type { VehicleContext } from '../index';

export function pigment(part: keyof Outfit) {
  let previous = defaultOutfit[part];
  const color = uniform(new Color(previous));
  function refresh(outfit: Outfit | undefined) {
    const value = outfit?.[part] ?? defaultOutfit[part];
    if (previous === value) return;
    previous = value;
    color.value.set(value);
  }
  return { dye: color.rgb.max(0.003), refresh };
}

export type Dye = ReturnType<typeof pigment>['dye'];

export function clothing(ctx: VehicleContext) {
  const suit = pigment('suit');
  const pack = pigment('pack');
  const shell = pigment('helmet');
  function update() {
    const outfit = ctx.outfit?.();
    suit.refresh(outfit);
    pack.refresh(outfit);
    shell.refresh(outfit);
  }
  update();
  return { suit: suit.dye, pack: pack.dye, shell: shell.dye, update };
}

export type Clothing = ReturnType<typeof clothing>;
