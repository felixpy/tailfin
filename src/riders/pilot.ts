import type { RiderContext } from '@/plugins/sdk';
import { astride } from '@/plugins/sdk/astride';
import { dressCrew } from '@/plugins/sdk/surface';
import { oxygen } from './oxygen';

export function createRider(context: RiderContext) {
  dressCrew(context, [0.154, 0.183, 0.203]);
  return astride(
    context,
    {
      seatHeight: 0.111,
      mobility: 1,
      headFreedom: 1,
      inertia: 1,
      grasp: {
        fingers: [
          [0.575, 0.68, 0.548],
          [0.73, 0.9, 0.727],
          [0.747, 1.17, 0.8],
          [0.589, 0.952, 0.684],
        ],
        thumb: [-0.105, 0.299, 0.58, -0.794, -0.44],
      },
    },
    oxygen(context.model),
  );
}
