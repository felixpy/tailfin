import * as T from 'three/webgpu';
import {
  attribute,
  float,
  mix,
  normalLocal,
  normalMap,
  positionLocal,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
  vertexColor,
} from 'three/tsl';
import type { VehicleContext } from '../index';
import { centre, level } from './rescue-ring';
import type { Finish } from './shaft-parts';
import { poolIrradiance } from './irradiance';
import { roomGloss } from './shell-finish';
import { shellDimensions } from './shell-dimensions';
import { roomShade } from './shell-light';

function contacts(ctx: VehicleContext) {
  const mat = ctx.bag.track(
    new T.MeshBasicNodeMaterial({
      name: 'Pool · rescue contact',
      color: 0x180f09,
      transparent: true,
      depthWrite: false,
      blending: T.CustomBlending,
      blendSrc: T.SrcAlphaFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneFactor,
    }),
  );
  const p = positionLocal.xy;
  const local = p.sub(vec2(centre, level));
  const contact = (x: number, y: number, w: number, h: number, blur: number) => {
    const edge = p.sub(vec2(x, y)).abs().sub(vec2(w, h)).max(0);
    return edge.length().smoothstep(0, blur).oneMinus();
  };
  const hoop = local.length().sub(0.292).abs().smoothstep(0.032, 0.186).oneMinus();
  const bars = local
    .abs()
    .sub(vec2(0, 0.28))
    .abs()
    .sub(vec2(0.397, 0.039))
    .max(0)
    .length()
    .smoothstep(0, 0.087)
    .oneMinus();
  const bag = contact(-4.692, 0.925, 0.062, 0.175, 0.094);
  const pole = contact(-4.395, 1.191, 0.017, 0.871, 0.077);
  const label = contact(centre, 1.959, 0.111, 0.042, 0.049);
  mat.opacityNode = hoop
    .mul(0.47)
    .max(bars.mul(0.56))
    .max(label.mul(0.47))
    .max(bag.mul(0.39))
    .max(pole.mul(0.32));
  return mat;
}

function relief(ctx: VehicleContext, fiber: boolean) {
  const size = 96;
  const data = new Uint8ClampedArray(size * size * 4);
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = x + size * y;
      const a = (x * 2 * Math.PI) / size,
        b = (y * 2 * Math.PI) / size;
      const u = Math.cos(4 * (a + b)),
        v = Math.cos(4 * (a - b));
      const hair = (Math.imul(823 * x + 6131 * y, 1789333049) >>> 23) / 512 - 0.5;
      const strand = Math.sin(4 * a) * Math.sin(4 * b) > 0 ? u : v;
      const brushed =
        0.7 * Math.sin(31 * b + Math.sin(a)) + 0.3 * Math.sin(11 * b + Math.sin(4 * a));
      const h = fiber
        ? 0.245 * strand + 0.073 * Math.max(u, v) + 0.075 * hair
        : 0.035 * brushed + 0.034 * hair;
      heights[i] = h;
      data[i * 4] = (fiber ? 208 : 238) + 142 * h;
      data[i * 4 + 1] = 128 - 91 * h + 45 * hair + 32 * brushed;
    }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = x + size * y;
      const du =
        heights[y * size + ((x + size - 1) % size)]! - heights[y * size + ((x + 1) % size)]!;
      const dv =
        heights[((y + size - 1) % size) * size + x]! - heights[((y + 1) % size) * size + x]!;
      data[i * 4 + 2] = 128 + 109 * du;
      data[i * 4 + 3] = 128 + 109 * dv;
    }
  const map = ctx.bag.track(new T.DataTexture(new Uint8Array(data.buffer), size, size));
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

export function rescueFinish(ctx: VehicleContext, kind: Finish, shaft: boolean) {
  if (kind === 'liner') return contacts(ctx);
  const fiber = kind === 'tile';
  const mat = ctx.bag.track(
    new T.MeshStandardNodeMaterial({
      name: fiber ? 'Pool · rescue braid' : 'Pool · rescue equipment',
    }),
  );
  const day = uniform(1).onRenderUpdate(() =>
    T.MathUtils.smoothstep(ctx.lighting.sunElevation, -9, 19),
  );
  const n = normalLocal.normalize();
  const gi = poolIrradiance(ctx, n, day);
  const finish = attribute('finish', 'vec2');
  const metal = finish.y;
  const grain = texture(relief(ctx, fiber), fiber ? uv() : uv().mul(vec2(3, 4)));
  const rough = finish.x.add(grain.g.sub(0.5).mul(0.29)).clamp(0.179, 0.88).toVar();
  const color = vertexColor().rgb.mul(grain.r).toVar();
  const fallback = vec3(0.338, 0.412, 0.486)
    .mul(day)
    .mul(n.x.mul(-0.36).add(0.67))
    .add(vec3(0.085, 0.062, 0.046).mul(n.y.mul(0.41).add(0.68)));
  const bounce = gi.diffuse(fallback);
  const normal = normalMap(vec3(grain.ba, 1));
  const gloss = roomGloss(
    shaft ? 5.3 : shellDimensions(ctx).height,
    normal,
    rough,
    day,
    mix(vec3(0.039), color, metal),
  );
  const localAO = positionLocal.z.smoothstep(-9.692, -9.375).mul(0.31).add(0.69);
  mat.colorNode = color.mul(roomShade(ctx));
  mat.normalNode = normal;
  mat.roughnessNode = rough;
  mat.metalnessNode = metal;
  mat.aoNode = gi.occlusion.mul(localAO);
  mat.emissiveNode = color
    .mul(bounce)
    .mul(float(1).sub(metal.mul(0.58)))
    .add(gloss)
    .mul(localAO);
  return mat;
}
