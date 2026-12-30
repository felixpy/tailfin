import { board } from '@/plugins/sdk/deck/floor';
import { block } from '@/plugins/sdk/deck/plan';
import { furniture, windowZ } from './suite-plan';
import type { ShipId } from './spec';

export function suiteWalk(id: ShipId) {
  const obstacles = furniture(id);
  obstacles.push(block(-1.65, -0.318, 0.08, 0.55, 0.04));
  if (id === 'sky-gate') obstacles.push(block(0, windowZ + 0.342, 5.77, 0.012, 0.004));
  if (id === 'nadir') obstacles.push(block(2.065, -1.583, 0.11, 0.11, 0.055));
  return board(false, obstacles);
}
