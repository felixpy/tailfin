import * as T from 'three/webgpu';
import {
  float,
  modelViewMatrix,
  modelWorldMatrix,
  normalLocal,
  positionViewDirection,
  positionWorld,
  reflect,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import type { VehicleContext } from '@/plugins/sdk';

function silicon(ctx: VehicleContext) {
  const width = 768;
  const height = 256;
  const pixels = new Uint8ClampedArray(width * height * 4);
  let seed = 4711;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296 - 0.5;
  };
  const wafer = Array.from({ length: 24 * 8 }, random);
  const rack = Array.from({ length: 6 * 2 }, random);
  const edge = (i: number, pitch: number) => Math.min(i % pitch, pitch - 1 - (i % pitch));
  for (let y = 0; y < height; y++) {
    const dy = edge(y, 32);
    const grain = random() * 0.036;
    for (let x = 0; x < width; x++) {
      const dx = edge(x, 32);
      const cell = wafer[(x >> 5) + 24 * (y >> 5)]!;
      const module = rack[(x >> 7) + 6 * (y >> 7)]!;
      const film = 1 + 0.23 * cell + 0.32 * module + grain;
      const border = Math.min(edge(x, 128), edge(y, 128));
      const gap = !dx || !dy || dx + dy < 6;
      const bridge = dy === 7 || dy === 8;
      const current = bridge ? (dx < 3 ? 0.165 : 0.049) : x % 4 === 1 ? 0.012 : 0;
      const silver = border < 2 ? 0.41 : gap ? 0 : current;
      const blue = gap || border <= 3 ? 0.16 : film;
      const i = (x + y * width) * 4;
      pixels[i] = 3.5 * blue + 208 * silver;
      pixels[i + 1] = 9.25 * blue + 160 * silver;
      pixels[i + 2] = 24 * blue + 92 * silver;
      pixels[i + 3] = (gap && !silver ? 135 : 82) + cell * 19 + module * 34;
    }
  }
  const map = ctx.bag.track(new T.DataTexture(new Uint8Array(pixels.buffer), width, height));
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 8;
  map.needsUpdate = true;
  return map;
}

export function solarCellFinish(ctx: VehicleContext) {
  const material = ctx.bag.track(
    new T.MeshPhysicalNodeMaterial({
      name: 'Selene · bifacial silicon collectors',
      anisotropy: 0.43,
      metalness: 0.025,
      ior: 1.46,
      specularIntensity: 0.39,
    }),
  );
  const map = silicon(ctx);
  const bank = uv().mul(vec2(8, 2));
  const cover = texture(map, bank.mul(vec2(1 / 3, 1)));
  const strings = texture(map, bank.mul(vec2(4, 5)));
  const siliconTint = cover.a.sub(0.32).mul(0.73);
  const pigment = cover.rgb
    .mul(vec3(1, 1, 1).add(vec3(0.48, 0.07, -0.65).mul(siliconTint)))
    .add(strings.rgb.sub(vec3(0.024, 0.046, 0.105)).mul(0.315))
    .max(0.001);
  const warp = uv().sub(0.5).mul(vec2(0.052, 0.083));
  const crown = bank.fract().sub(0.5).mul(vec2(0.034, 0.061));
  const normal = normalLocal.add(vec3(warp.x.add(crown.x), 0, warp.y.add(crown.y))).normalize();
  const eye = vec4(positionViewDirection, 0).mul(modelViewMatrix).xyz.normalize();
  const ray = reflect(eye.negate(), normal);
  const ratio = float(6371000).div(positionWorld.y.max(250000).add(6371000));
  const horizon = modelWorldMatrix.mul(vec4(ray, 0)).y.add(ratio.mul(ratio).oneMinus().sqrt());
  const limb = horizon.div(0.136).pow2().negate().exp();
  const sea = horizon.smoothstep(-0.19, 0.204).oneMinus();
  const fresnel = eye.dot(normal).abs().clamp().oneMinus().pow(4);
  const reflection = vec3(0.022, 0.039, 0.067)
    .mul(sea)
    .add(vec3(0.014, 0.025, 0.049).mul(limb));
  material.normalNode = modelViewMatrix.mul(vec4(normal, 0)).xyz.normalize();
  const day = uniform(1).onRenderUpdate(
    () => 0.13 + 0.87 * T.MathUtils.smoothstep(ctx.lighting.sunElevation, -15, 12),
  );
  material.emissiveNode = reflection
    .mul(day)
    .mul(fresnel.mul(0.68).add(0.35))
    .mul(cover.a.mul(-1.03).add(1));
  material.specularColorNode = cover.rgb.mul(1.83).add(vec3(0.087, 0.121, 0.192));
  material.colorNode = pigment;
  material.roughnessNode = cover.a.add(strings.a.sub(0.32).mul(0.29)).clamp(0.24, 0.68);
  return material;
}
