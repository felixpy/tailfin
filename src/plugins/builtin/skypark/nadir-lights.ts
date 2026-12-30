import { MathUtils, Mesh, type Group } from 'three/webgpu';
import type { VehiclePose } from '@/plugins/sdk';
import type { Frame } from './nadir-frame';
import type { ShipContext } from './spec';

export function lights(ctx: ShipContext, frame: Frame, exterior: Group) {
  const { signal, warm, cool, service, tide, salon, glazing, pressureGlass } = frame.paint;
  exterior.traverse((part) => {
    if (part instanceof Mesh && (part.material === glazing || part.material === pressureGlass))
      part.castShadow = false;
  });
  const emitter = signal.color.clone();
  const amber = warm.color.clone();
  const white = cool.color.clone();
  return ({ elapsed }: VehiclePose) => {
    const dark = 1 - MathUtils.smoothstep(ctx.lighting.sunElevation, -6, 19);
    tide.value = elapsed;
    const phase = 0.5 + 0.5 * Math.cos(elapsed * 3.55);
    const pulse = ctx.reduceFlashes() ? 0.23 : phase ** 4;
    signal.color.copy(emitter).multiplyScalar(1.1 + pulse * 1.5);
    warm.color.copy(amber).multiplyScalar(0.69 + dark * 0.26);
    cool.color.copy(white).multiplyScalar(0.79 + dark * 0.27);
    salon.color.setScalar(0.833 + dark * 0.25);
    service.value = 0.46 + dark * 0.44;
  };
}
