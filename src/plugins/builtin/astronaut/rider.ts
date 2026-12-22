import type { RiderContext } from '@/plugins/sdk';
import { astride } from '@/plugins/sdk/astride';
import { dressCrew } from '@/plugins/sdk/surface';

export function createRider(context: RiderContext) {
  dressCrew(context, [0.952, 0.544, 0.148]);
  return astride(context, {
    seatHeight: 0.134,
    mobility: 0.61,
    headFreedom: 0,
    inertia: 1.37,
    grasp: {
      fingers: [
        [0.528, 0.707, 0.484],
        [0.669, 0.839, 0.84],
        [0.655, 1.174, 0.811],
        [0.512, 0.908, 0.794],
      ],
      thumb: [-0.121, 0.318, 0.58, -0.786, -0.44],
    },
  });
}
