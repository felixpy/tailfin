import * as T from 'three/webgpu';
import type { ShipContext } from './spec';
import { suites } from './suite-plan';
import { loadLinen } from '@/plugins/sdk/deck/linen';
import { Joinery } from './suite-kit';
import { bedding } from './suite-linen';
import { frames } from './suite-frames';
import { shell } from './suite-shell';
import { writingDesk } from './suite-desk';
import { berth } from './suite-berth';
import { collection } from './suite-collection';

export function furnishings(ctx: ShipContext, material: T.Material) {
  const suite = suites[ctx.id];
  const room = new T.Group();
  room.name = 'Suite · ' + suite.room;
  const k = new Joinery();
  shell(k, suite);
  writingDesk(k, suite);
  berth(k, suite);
  collection(k, suite);
  frames(k, suite);
  k.bake(ctx, room, material, room.name + ' furnishings');
  loadLinen(ctx, (panels) => bedding(ctx, panels, room, material));
  return room;
}
