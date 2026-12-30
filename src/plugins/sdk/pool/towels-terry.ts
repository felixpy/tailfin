import * as T from 'three/webgpu';
import {
  attribute,
  mix,
  normalLocal,
  normalMap,
  normalView,
  positionViewDirection,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
} from 'three/tsl';
import type { VehicleContext } from '../index';
import { poolIrradiance } from './irradiance';
import { roomShade } from './shell-light';
import { loungeContact } from './lounge-contact';
import { poolPrecision } from './precision';
import { weaveSize } from './towels-data';

function clothTexture(
  ctx: VehicleContext,
  name: string,
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
) {
  const map = ctx.bag.track(new T.DataTexture(new Uint8Array(pixels.buffer), width, height));
  map.name = name;
  map.generateMipmaps = true;
  map.anisotropy = 8;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  if (height > 1) map.wrapS = map.wrapT = T.RepeatWrapping;
  map.needsUpdate = true;
  return map;
}

function pile(ctx: VehicleContext, loops: Uint8Array) {
  const n = weaveSize;
  const field = new Uint8ClampedArray(n * n * 4);
  const tau = (Math.PI * 2) / n;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const dx = loops[y * n + ((x + n - 1) % n)]! - loops[y * n + ((x + 1) % n)]!;
      const dy = loops[x + ((y + n - 1) % n) * n]! - loops[x + ((y + 1) % n) * n]!;
      const warp = Math.cos(tau * x * 49),
        weft = Math.cos(tau * y * 73);
      field[4 * i] = 112 + loops[i]! * 0.726;
      field[4 * i + 1] = 213 + warp * 14 + weft * 16 + warp * weft * 10;
      field[4 * i + 2] = 127.5 + dx * 0.62;
      field[4 * i + 3] = 127.5 + dy * 0.62;
    }
  return clothTexture(ctx, 'Pool · terry loops', field, n, n);
}

function dobby(ctx: VehicleContext) {
  const n = 1024;
  const data = new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i++) {
    const mm = ((i + 0.5) * 128) / n;
    const stripe = Math.abs(mm - 55) < 3.1 || Math.abs(mm - 68) < 1.565;
    const border = Math.abs(mm - 62) < 17;
    const hem = mm < 9;
    const stitches = Math.abs(mm - 7) < 0.38 || Math.abs(mm - 4) < 0.35;
    const rib = border ? (Math.cos(mm * 2.8) + 1) * 0.028 : 0;
    data[4 * i] = stripe ? 255 : 0;
    data[4 * i + 1] = border || hem ? 255 : 0;
    data[4 * i + 2] = 255 * ((hem ? 0.91 : border ? 0.967 : 1) - rib - (stitches ? 0.18 : 0));
    data[4 * i + 3] = Math.abs(mm - 48) < 0.89 || Math.abs(mm - 76) < 0.89 ? 255 : 0;
  }
  return clothTexture(ctx, 'Pool · dobby weave', data, n, 1);
}

export function terryMaterial(ctx: VehicleContext, loops: Uint8Array) {
  const material = ctx.bag.track(
    new T.MeshPhysicalNodeMaterial({
      name: 'Pool · cotton terry',
      roughness: 0.89,
      sheen: 0.25,
      sheenColor: 0xfff8ef,
      sheenRoughness: 0.89,
    }),
  );
  material.contextNode = poolPrecision();
  const nap = attribute('nap', 'vec4');
  const ao = nap.x.mul(loungeContact(ctx).visibility);
  const water = nap.y;
  const uvM = uv();
  const end = uvM.x.min(uvM.x.negate().add(1.04)).abs();
  const drape = nap.z;
  const side = uvM.y.min(uvM.y.negate().add(drape.mul(0.288).add(0.272))).abs();
  const header = texture(dobby(ctx), vec2(end.div(0.128), 0.5));
  const sample = pile(ctx, loops);
  const weave = texture(sample, uvM.mul(25));
  const clump = texture(
    sample,
    vec2(uvM.x.mul(4.73).add(uvM.y.mul(1.3)), uvM.y.mul(5.29).sub(uvM.x.mul(0.58))),
  );
  const binding = side.smoothstep(0.007, 0.009).oneMinus();
  const flat = header.g.max(binding);
  const relief = flat.mul(-0.79).add(1).mul(water.mul(-0.32).add(1));
  const bloom = clump.r.sub(0.83).mul(0.782).mul(relief).add(1);
  const fibres = mix(weave.r, weave.g, flat).mul(bloom);
  const ivory = vec3(0.86, 0.842, 0.799);
  const dye = mix(ivory, vec3(0.975, 0.844, 0.641), drape);
  const trim = mix(vec3(0.105, 0.235, 0.249), vec3(0.047, 0.147, 0.165), drape);
  const accent = mix(vec3(0.076, 0.183, 0.19), vec3(0.58, 0.287, 0.092), drape);
  const thread = mix(mix(dye, trim, header.r), accent, header.a);
  const color = thread
    .mul(header.b)
    .mul(fibres)
    .mul(binding.mul(-0.097).add(1))
    .mul(mix(vec3(1), vec3(0.724, 0.798, 0.823), water))
    .toVar();
  const day = uniform(1).onRenderUpdate(() =>
    T.MathUtils.smoothstep(ctx.lighting.sunElevation, -8, 15),
  );
  const gi = poolIrradiance(ctx, normalLocal.normalize(), day);
  const window = normalLocal.x.mul(-0.34).add(0.75);
  const indirect = gi.diffuse(
    vec3(0.25, 0.342, 0.421)
      .mul(window)
      .mul(day)
      .add(vec3(0.125, 0.078, 0.048).mul(normalLocal.y.mul(0.39).add(0.61))),
  );
  const slope = weave.ba.add(clump.ba.sub(0.5).mul(0.29));
  material.normalNode = normalMap(vec3(mix(vec2(0.5), slope, relief).clamp(0.12, 0.88), 1));
  material.roughnessNode = fibres.mul(-0.099).add(0.997).sub(water.mul(0.19)).sub(flat.mul(0.081));
  material.aoNode = gi.occlusion.mul(ao);
  material.colorNode = color.mul(roomShade(ctx)).mul(ao.sqrt());
  const grazing = normalView.dot(positionViewDirection).abs().clamp().oneMinus().pow2();
  const lint = vec3(0.253, 0.227, 0.194).mul(grazing).mul(relief).mul(fibres);
  material.emissiveNode = color.add(lint).mul(indirect).mul(ao);
  return material;
}
