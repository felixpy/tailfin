import { Group } from 'three/webgpu';
import type { DeckFrame } from './deck-frame';
import type { ShipContext } from './spec';

export const colors = {
  ivory: 0xe4e6df,
  blue: 0x2f4356,
  carbon: 0x192832,
  shadow: 0x0a1117,
  silver: 0xc0cbd2,
  zinc: 0x82939f,
  honey: 0xe79d59,
};
export const bands = { 'sky-gate': 0xe05b24, corona: 0xc08a42, nadir: 0xc7452c };

export function assemble(
  ctx: ShipContext,
  name: string,
  f: DeckFrame,
  ...extras: ('lights' | 'glass')[]
) {
  const group = new Group();
  group.name = name;
  f.painted.bake(ctx, group);
  f.graphite.bake(ctx, group);
  f.steel.bake(ctx, group);
  for (const type of extras) f[type].bake(ctx, group, false);
  return group;
}
