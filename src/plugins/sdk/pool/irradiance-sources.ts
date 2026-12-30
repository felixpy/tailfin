import * as T from 'three/webgpu';
import { uniform } from 'three/tsl';
import type { VehicleContext } from '../index';

export const orbitalKey = [3, 3.8, -10] as const;
export const barShelf = {
  x: -10.203,
  z: 3.966,
  length: 1.935,
  lower: 8.983,
  upper: 9.473,
  width: 0.052,
  gain: 1.46,
  jarX: -10.344,
  first: 3.205,
  pitch: 0.373,
} as const;
export const windowSlopes = { low: 0.09, middle: 0.41, high: 1.12, side: 0.85 } as const;

export function poolLightSources(
  ctx: Pick<VehicleContext, 'lighting'>,
  getRoom: () => T.Group | undefined,
) {
  let key: T.DirectionalLight | undefined;
  let hemisphere: T.HemisphereLight | undefined;
  const tint = new T.Color();
  const fit = (v: number, reference: number) => 0.58 + 0.42 * Math.min(1.8, v / reference);
  const skylight = uniform(tint).onRenderUpdate(({ scene }) => {
    if (!hemisphere?.parent) {
      const source = scene?.getObjectByProperty('isHemisphereLight', true);
      hemisphere = source instanceof T.HemisphereLight ? source : undefined;
    }
    if (!hemisphere) return tint.setRGB(1, 1, 1);
    tint
      .copy(hemisphere.color)
      .lerp(hemisphere.groundColor, 0.5)
      .multiplyScalar(hemisphere.intensity);
    return tint.setRGB(fit(tint.r, 0.0635), fit(tint.g, 0.0933), fit(tint.b, 0.157));
  });
  function directional(scene: T.Scene | null) {
    if (!key?.parent) {
      const source =
        getRoom()?.children.find((light) => light instanceof T.DirectionalLight) ??
        scene?.getObjectByProperty('isDirectionalLight', true);
      key = source instanceof T.DirectionalLight ? source : undefined;
    }
    return key;
  }
  const local = new T.Quaternion();
  const axis = new T.Vector3();
  const target = new T.Vector3();
  const sun = uniform(axis).onRenderUpdate(({ scene }) => {
    const light = directional(scene);
    if (light) light.getWorldPosition(axis).sub(light.target.getWorldPosition(target)).normalize();
    else {
      const az = (ctx.lighting.sunAzimuth * Math.PI) / 180;
      const el = (ctx.lighting.sunElevation * Math.PI) / 180;
      axis.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
    }
    const room = getRoom();
    if (room) axis.applyQuaternion(room.getWorldQuaternion(local).invert());
    return axis;
  });
  const power = new T.Color();
  const energy = uniform(power).onRenderUpdate(({ scene }) => {
    const light = directional(scene);
    if (light) return power.copy(light.color).multiplyScalar(light.intensity / Math.PI);
    return power
      .setRGB(1, 0.96, 0.93)
      .multiplyScalar(T.MathUtils.smoothstep(ctx.lighting.sunElevation, -5, 14));
  });

  return { skylight, sun, energy };
}
