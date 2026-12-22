import type { RiderContext } from '@/plugins/sdk';
import { astride } from '@/plugins/sdk/astride';
import { dressCrew } from '@/plugins/sdk/surface';

export function createRider(context: RiderContext) {
  dressCrew(context, [0.092, 0.147, 0.184]);
  return astride(context, {
    seatHeight: 0.104,
    mobility: 0.81,
    headFreedom: 1,
    inertia: 0.78,
    grasp: {
      fingers: [
        [0.65, 0.92, 0.65],
        [0.74, 1.03, 0.82],
        [0.8, 1.088, 0.77],
        [0.65, 0.88, 0.74],
      ],
      thumb: [-0.133, 0.289, 0.595, -0.79, -0.44],
    },
  });
}
