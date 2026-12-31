import * as T from 'three/webgpu';
import { attribute, mix, normalLocal, positionLocal, uniform, varying, vec3 } from 'three/tsl';
import { decodedPaint } from '../surface';
import type { VehicleContext } from '../index';
import { poolIrradiance } from './irradiance';
import { waterLevel } from './surface';
import { mountings } from './lane-fittings';
import { count, laneAxis } from './lane-axis';
import { rollerGeometry } from './lane-roller';
import { laneMotion } from './lane-motion';

function stock(ctx: VehicleContext, rotating: boolean) {
  const mat = ctx.bag.track(
    new T.MeshStandardNodeMaterial({
      name: rotating ? 'Lane · wave discs' : 'Lane · reel and anchors',
    }),
  );
  const property = varying(attribute('finish', 'vec2')).setInterpolation('perspective', 'centroid');
  const steel = property.y.lessThan(0);
  const tint = rotating
    ? mix(attribute('resin', 'vec3'), vec3(0.47, 0.49, 0.5), steel.select(1, 0)).mul(property.x)
    : decodedPaint;
  const metal = rotating ? steel.select(0.8, 0.025) : property.y;
  const day = uniform(1).onRenderUpdate(() =>
    T.MathUtils.smoothstep(ctx.lighting.sunElevation, -8, 15),
  );
  const normal = normalLocal.normalize();
  const light = poolIrradiance(ctx, normal, day);
  const dry = positionLocal.y.smoothstep(waterLevel - 0.028, waterLevel + 0.018);
  const wet = tint.mul(mix(vec3(0.65, 0.86, 0.9), vec3(1), dry));
  mat.colorNode = wet;
  mat.metalnessNode = metal;
  mat.roughnessNode = (rotating ? property.y.abs() : property.x).mul(dry.mul(0.35).add(0.66));
  mat.aoNode = light.occlusion;
  const bounce = light.diffuse(
    vec3(0.13, 0.161, 0.187)
      .mul(day)
      .add(vec3(0.06, 0.044, 0.031)),
  );
  mat.emissiveNode = wet.mul(bounce).mul(metal.mul(-0.65).add(1));
  return mat;
}

export function createTrainingLane(ctx: VehicleContext) {
  const root = mountings(ctx, stock(ctx, false));
  const geometry = ctx.bag.track(rollerGeometry());
  const rollers = ctx.bag.track(new T.InstancedMesh(geometry, stock(ctx, true), count));
  rollers.name = 'Lane · dampers';
  rollers.instanceMatrix.setUsage(T.DynamicDrawUsage);
  rollers.castShadow = rollers.receiveShadow = true;
  root.add(rollers);
  const animate = laneMotion(rollers, laneAxis(ctx));
  rollers.computeBoundingSphere();
  if (rollers.boundingSphere) rollers.boundingSphere.radius += 0.12;
  return { root, animate };
}
