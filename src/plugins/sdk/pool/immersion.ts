import {
  Matrix3,
  Matrix4,
  Quaternion,
  Vector3,
  Vector4,
  type PerspectiveCamera,
} from 'three/webgpu';
import type { WaterVolume } from '@/contracts';
import type { VehicleContext } from '../index';
import { updatePortLight } from './submerged-light';
import { waterLevel } from './surface';
import { axis, bed, wetFace, shoulder, pitch, frame } from './shaft-parts';
import { shellDimensions } from './shell-dimensions';
import { waterLight } from './irradiance';

export function createImmersion(ctx: VehicleContext, shaft = false) {
  const floor = shaft ? bed : shellDimensions(ctx).bottom;
  const pose = new Quaternion();
  const matrix = new Matrix4();
  const light = shaft || ctx.id === 'selene' ? undefined : waterLight(ctx);
  const volume: WaterVolume = {
    ...(light ? { daylight: { sun: light.sun.value, energy: light.energy.value } } : {}),
    eye: new Vector3(),
    bounds: new Vector3(3.8, waterLevel - floor, 7.5),
    ...(shaft ? { ports: new Vector4(waterLevel - shoulder, pitch, frame, frame) } : {}),
    viewToWater: new Matrix3(),
    radius: shaft ? wetFace : 0,
    turbidity: shaft ? 1 : 0,
    clock: 0,
    wet: 0,
  };
  return {
    volume,
    animate(dt: number, eye: Vector3, world: Quaternion, camera: PerspectiveCamera) {
      volume.clock += dt;
      if (shaft) updatePortLight(ctx, world);
      volume.wet = Math.min(1, Math.max(0, (waterLevel - eye.y + 0.032) / 0.064));
      const elevation = eye.y - waterLevel;
      volume.eye.set(
        eye.x,
        shaft && volume.wet ? Math.min(-0.0001, elevation) : elevation,
        eye.z - axis,
      );
      pose.copy(world).invert().multiply(camera.quaternion);
      volume.viewToWater.setFromMatrix4(matrix.makeRotationFromQuaternion(pose));
    },
  };
}
