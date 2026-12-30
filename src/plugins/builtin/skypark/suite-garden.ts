import { plant } from '@/plugins/sdk/deck/garden';
import { type Joinery, brass, pearl, enamel } from './suite-kit';
export { plant } from '@/plugins/sdk/deck/garden';
export function pottingBench(k: Joinery) {
  k.block(enamel, [2.916, 0.406, -2.412], [0.724, 0.812, 0.656], 0.062);
  k.block(pearl, [2.911, 0.826, -2.426], [0.818, 0.085, 0.734], 0.026);
  plant(k, [2.781, 0.869, -2.436], 0.78, pearl);
  for (const side of [-1, 1]) {
    const post = side * 0.563;
    k.pin(brass, [-2.996, 2.066, post], [-2.996, 3.05, post], 0.011);
  }
  plant(k, [-3.119, 2.066, 1.068], 0.635, pearl);
}
