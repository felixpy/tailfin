import type { VehicleContext } from '@/plugins/sdk';
import { berth } from './furniture-berth';
import { desk } from './furniture-desk';
import { prints } from './furniture-graphics';
import { Kit } from './furniture-kit';
import { lockers } from './furniture-lockers';
import { gear } from './furniture-tools';

export function createFurniture(ctx: VehicleContext) {
  const k = new Kit(ctx);
  const mark = prints(k);
  berth(k, mark);
  lockers(k, mark);
  desk(k, mark);
  gear(k, mark);
  const root = k.finish();
  root.name = 'Selene · crew berth & radio workshop';
  return { root };
}
