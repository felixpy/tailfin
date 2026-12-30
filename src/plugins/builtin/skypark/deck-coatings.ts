import * as T from 'three/webgpu';
import { normalLocal, normalWorld, positionLocal, texture, uniform, vec2, vec3 } from 'three/tsl';
import { underwaterMetal } from '@/plugins/sdk/pool/underwater-metal';
import { paintedColor, proceduralBumpNormal, reflection } from '@/plugins/sdk/surface';
import type { ShipContext } from './spec';

type Role = 'padding' | 'steel' | 'enamel' | 'frame';
const textures = new WeakMap<ShipContext, T.DataTexture>();

export function surfaceStock(ctx: ShipContext) {
  const existing = textures.get(ctx);
  if (existing) return existing;
  const size = 256;
  const data = new Uint8ClampedArray(size * size * 4);
  let seed = 1293;
  const draw = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296 - 0.5;
  const buff = Float32Array.from({ length: size }, draw);
  const grit = Float32Array.from({ length: size * size }, draw);
  const at = (x: number, y: number) => grit[(x & 255) + ((y & 255) << 8)]!;
  const haze = (x: number, y: number, pitch: number) => {
    const u = Math.floor(x / pitch) * pitch;
    const v = Math.floor(y / pitch) * pitch;
    const a = T.MathUtils.smoothstep(x - u, 0, pitch);
    const b = T.MathUtils.smoothstep(y - v, 0, pitch);
    const { lerp } = T.MathUtils;
    return lerp(
      lerp(at(u, v), at(u + pitch, v), a),
      lerp(at(u, v + pitch), at(u + pitch, v + pitch), a),
      b,
    );
  };
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const index = (x + size * y) * 4;
      const n = at(x, y);
      const coarse = 0.25 * (at(x - 1, y) + at(x + 1, y) + at(x, y + 1) + at(x, y - 1));
      const tow = Math.cos((x * Math.PI) / 2) * Math.cos((y * Math.PI) / 2) * 0.18;
      data[index] = 127 + 174 * n + 58 * coarse;
      data[index + 1] = 127 + 140 * buff[y]! + 68 * n;
      data[index + 2] = 127 + 123 * coarse + 112 * n + 147 * tow;
      data[index + 3] =
        127 + 42 * n + 63 * haze(x, y, 4) + 93 * haze(x, y, 16) + 79 * haze(x, y, 32);
    }
  const map = ctx.bag.track(new T.DataTexture(new Uint8Array(data.buffer), size, size));
  map.name = 'Airside · grit, tooling, canvas, patina';
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = map.needsUpdate = true;
  map.anisotropy = 4;
  textures.set(ctx, map);
  return map;
}

export function coat(
  ctx: ShipContext,
  material: T.MeshStandardNodeMaterial,
  role: Role,
  print?: T.Node<'vec3'>,
) {
  const alloy = role === 'steel';
  const pad = role === 'padding';
  const rough = { steel: 0.337, padding: 0.668, enamel: 0.346, frame: 0.526 }[role];
  const day = uniform(1).onRenderUpdate(() =>
    T.MathUtils.smoothstep(ctx.lighting.sunElevation, -8, 16),
  );
  const stock = surfaceStock(ctx);
  const p = positionLocal;
  const basis = vec2(p.z.add(p.x.mul(0.757)), p.y.add(p.x.mul(0.619)));
  const wear = texture(stock, basis.div(1.681)).a.sub(0.5);
  const distance = texture(stock, basis.div(7.427)).a.sub(0.5);
  const film = wear.add(distance.mul(0.47));
  const q = p.div(alloy ? 0.514 : pad ? 0.382 : 0.347);
  const w = normalLocal.mul(normalLocal);
  const grain = texture(stock, q.zy)
    .mul(w.x)
    .add(texture(stock, q.zx).mul(w.y))
    .add(texture(stock, q.xy).mul(w.z));
  const tooth = (alloy ? grain.g : pad ? grain.b : grain.r).sub(0.5);
  const brush = alloy ? underwaterMetal(ctx, basis) : undefined;
  const cut = brush ? brush.g.sub(0.427).mul(0.75).add(tooth) : tooth;
  const finish = film.mul(pad ? 0.169 : 0.232).add(cut.mul(alloy ? 0.29 : 0.191));
  const tint = cut
    .mul(pad ? 0.29 : 0.175)
    .add(film.mul(pad ? 0.19 : 0.132))
    .add(1);
  const grainTint = vec3(brush ? tint.mul(brush.r.add(0.137)) : tint);
  const albedo = print ?? paintedColor.rgb;
  material.roughness = rough;
  material.metalness = { steel: 0.825, padding: 0.008, enamel: 0.056, frame: 0.198 }[role];
  const roughnessNode = finish.add(rough).clamp(0.212, 0.9);
  const normalNode = proceduralBumpNormal(
    cut.add(film.mul(0.57)),
    pad ? 0.00094 : alloy ? 0.00039 : 0.00048,
  );
  const colorNode = print ? print.mul(grainTint) : grainTint;
  const edge = reflection(
    ctx.reflectSky,
    alloy ? [0.253, 0.271, 0.294] : [0.048, 0.054, 0.063],
  ).mul(alloy ? 0.62 : pad ? 0.038 : role === 'enamel' ? 0.22 : 0.136);
  const bounce = vec3(0.096, 0.136, 0.17)
    .mul(normalWorld.y.mul(0.31).add(0.687))
    .mul(day.mul(0.916).add(0.084))
    .mul(albedo);
  const emissiveNode = edge.mul(finish.mul(-0.91).add(1)).add(bounce);
  const nodes = { roughnessNode, normalNode, colorNode, emissiveNode };
  Object.assign(material, nodes);
  return nodes;
}
