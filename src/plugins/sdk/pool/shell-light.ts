import * as T from 'three/webgpu';
import { float, normalLocal, positionLocal, texture, uniform, vec2, vec4 } from 'three/tsl';
import type { VehicleContext } from '../index';
import { portShadow } from './orbit-port-light';
import { bakeDepth } from './shell-depth';

const size = 2048;
const extent = 27;
const scenes = new WeakMap<VehicleContext, ReturnType<typeof makeAtlas>>();

function makeAtlas(ctx: VehicleContext) {
  const pixels = new Uint16Array(size * size).fill(T.DataUtils.toHalfFloat(-32));
  const depth = ctx.bag.track(new T.DataTexture(pixels, size, size, T.RedFormat, T.HalfFloatType));
  depth.name = 'Pool · window light';
  depth.minFilter = depth.magFilter = T.NearestFilter;
  depth.needsUpdate = true;
  ctx.bag.add(() => scenes.delete(ctx));
  return { depth, pixels, map: uniform(new T.Matrix4()) };
}

function lighting(ctx: VehicleContext) {
  let atlas = scenes.get(ctx);
  if (!atlas) {
    atlas = makeAtlas(ctx);
    scenes.set(ctx, atlas);
  }
  return atlas;
}

export function prepareShellLighting(ctx: VehicleContext, room: T.Group) {
  if (ctx.id !== 'selene') return;
  const light = room.children.find(
    (item): item is T.DirectionalLight => item instanceof T.DirectionalLight,
  );
  if (!light) return;
  const { map, depth, pixels } = lighting(ctx);
  const ray = new T.Vector3().subVectors(light.position, light.target.position).normalize();
  const u = new T.Vector3(ray.z, 0, -ray.x).normalize().divideScalar(extent);
  const v = new T.Vector3().crossVectors(ray, u);
  const centre = new T.Vector3(-3, 4.875, 0);
  const transform = map.value.set(
    u.x,
    u.y,
    u.z,
    0.5 - u.dot(centre),
    v.x,
    v.y,
    v.z,
    0.5 - v.dot(centre),
    ray.x,
    ray.y,
    ray.z,
    0,
    0,
    0,
    0,
    1,
  );
  bakeDepth(room, transform, size, pixels);
  depth.needsUpdate = true;
}

function weight(f: T.Node<'float'>, step: number) {
  return step ? f.mul(step).add(0.5).pow2().mul(0.5) : float(0.75).sub(f.pow2());
}

export function roomShade(
  ctx: VehicleContext,
  pointLocal: T.Node<'vec3'> = positionLocal,
): T.Node<'float'> {
  if (ctx.id !== 'selene') return float(1);
  const { map, depth } = lighting(ctx);
  const point = map.mul(vec4(pointLocal, 1)).xyz.toVar();
  const texel = point.xy.mul(size);
  const cell = texel.floor().add(0.5).toVar();
  const offset = texel.sub(cell).toVar();
  const plane = map.mul(vec4(normalLocal, 0)).xyz.toVar();
  const inverse = plane.z.div(plane.z.pow2().max(0.012));
  const slope = plane.xy
    .mul((extent * extent) / size)
    .mul(inverse)
    .toVar();
  const bias = float(0.004).div(plane.z.abs().max(0.12)).add(0.009);
  const port = portShadow(pointLocal, point.z);
  let blocked = port.coverage;
  for (let y = -1; y <= 1; y++) {
    const row = weight(offset.y, y);
    for (let x = -1; x <= 1; x++) {
      const tap = vec2(x, y);
      const sample = texture(depth, cell.add(tap).div(size)).level(float(0)).r;
      const planeDepth = point.z.sub(tap.sub(offset).dot(slope));
      const occlusion = sample.sub(planeDepth).sub(bias).smoothstep(0, 0.04);
      const keep = sample.greaterThan(port.limit).select(port.keep, float(1));
      blocked = blocked.add(occlusion.mul(keep).mul(weight(offset.x, x)).mul(row));
    }
  }
  return blocked.min(1).mul(0.892).oneMinus();
}
