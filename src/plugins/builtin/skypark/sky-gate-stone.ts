import {
  DataTexture,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshStandardNodeMaterial,
  type Node,
  RepeatWrapping,
} from 'three/webgpu';
import {
  fwidth,
  mix,
  normalLocal,
  normalViewGeometry,
  positionLocal,
  positionViewDirection,
  texture,
  transformNormalToView,
  uniform,
  uv,
  vec2,
  vec3,
  vertexColor,
} from 'three/tsl';
import { proceduralBumpNormal, reflection } from '@/plugins/sdk/surface';
import type { ShipContext } from './spec';
import { leaves, spray } from './sky-gate-botany';
import { canalReflection } from './sky-gate-canal';
import { sconceGlow } from './sky-gate-avenue-light';
import { promenadePaint } from './sky-gate-promenade';

function weather(ctx: ShipContext) {
  const size = 512;
  const data = new Uint8Array(size * size * 4);
  const noise = (x: number, y: number) => {
    let h = Math.imul(x, 0x1f1f1f1f) ^ Math.imul(y, 0x41c64e6d);
    h = Math.imul(h ^ (h >>> 13), 0x45d9f3b);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const field = (u: number, v: number, s: number, t: number) => {
    const x = Math.floor(u / s),
      y = Math.floor(v / t);
    const k = (i: number, j: number) => noise((i + x) % (size / s), (y + j) % (size / t));
    const f = (a: number) => a * a * (3 - 2 * a);
    const m = f(u / s - x),
      n = f(v / t - y);
    return (k(0, 0) * (1 - m) + k(1, 0) * m) * (1 - n) + (k(0, 1) * (1 - m) + k(1, 1) * m) * n;
  };
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const v = y % 32;
      const row = y >> 5;
      const tileX = (x + (row % 2) * 32) % size;
      const u = tileX % 64;
      const mineral = noise(tileX >> 6, row + 23);
      const grains = noise(x, y);
      const aggregate =
        field(x, y, 32, 32) * 0.46 + field(x, y, 8, 8) * 0.31 + field(x, y, 2, 2) * 0.23;
      const drip =
        field(x, y, 8, 128) * 0.53 + field(x, y, 2, 32) * 0.24 + field(x, y, 32, 128) * 0.23;
      const seam = Math.min(u, 64 - u, v, 32 - v);
      const dirt = Math.max(0, 1 - seam / 5) * (1.2 - 0.7 * grains);
      data[i] = Math.max(
        0,
        Math.min(
          255,
          188 +
            38 * mineral +
            64 * (aggregate - 0.5) +
            15 * grains -
            48 * dirt -
            (seam === 0 ? 49 : 0),
        ),
      );
      data[i + 1] = Math.min(255, 51 + 116 * aggregate + 67 * mineral + 19 * grains);
      data[i + 2] = Math.max(0, Math.min(255, drip * 238 + 17 * grains));
      data[i + 3] = Math.max(
        0,
        Math.min(
          255,
          132 + (grains - 0.5) * 48 + (aggregate - 0.5) * 25 - 33 * dirt - (seam === 0 ? 36 : 0),
        ),
      );
    }
  const sheet = ctx.bag.track(new DataTexture(data, size, size));
  sheet.wrapS = sheet.wrapT = RepeatWrapping;
  sheet.minFilter = LinearMipmapLinearFilter;
  sheet.magFilter = LinearFilter;
  sheet.anisotropy = 4;
  sheet.generateMipmaps = true;
  sheet.needsUpdate = true;
  return sheet;
}

export function civicPaint(ctx: ShipContext, relief: DataTexture, day: Node<'float'>) {
  const sheet = weather(ctx);
  const p = positionLocal;
  const v = vertexColor().rgb;
  const top = normalLocal.y.abs().greaterThan(0.64);
  const u = top.select(p.x, normalLocal.x.abs().greaterThan(0.65).select(p.z, p.x));
  const coords = vec2(u, top.select(p.z, p.y));
  const bark = uv().y.lessThan(-20);
  const height = uv().y.negate().sub(21);
  const broad = texture(sheet, bark.select(p.xy.mul(vec2(2.69, 4.12)), coords.div(vec2(63, 176))));
  const haze = texture(sheet, bark.select(p.zy.mul(vec2(3.48, 5.77)), coords.div(vec2(235, 329))));
  const scale = mix(broad.b, haze.b, normalLocal.x.pow2().mul(0.69).add(0.15));
  const barkUV = vec2(
    uv().x.mul(4.06).add(scale.mul(0.043)),
    height.mul(1.34).add(scale.mul(0.073)),
  );
  const ashlar = texture(sheet, bark.select(barkUV, coords.div(23)));
  const damp = broad.b.mul(0.63).add(haze.g.mul(0.55)).smoothstep(0.29, 0.89);
  const base = { vertexColors: true, side: DoubleSide } as const;
  const stone = ctx.bag.track(new MeshStandardNodeMaterial({ ...base, metalness: 0.041 }));
  const patination = mix(vec3(1.13, 1.09, 1.02), vec3(0.68, 0.67, 0.61), damp)
    .mul(ashlar.r)
    .mul(ashlar.g.mul(0.25).add(0.85));
  const root = height.smoothstep(0.038, 0.38).mul(0.63).add(0.37);
  const plates = ashlar.b.mul(0.55).add(scale.mul(0.64));
  const ridges = plates.smoothstep(0.254, 0.932).mul(1.27).add(0.31).mul(root);
  const hemisphere = normalLocal
    .dot(vec3(-0.52, 0.73, -0.42))
    .mul(0.36)
    .add(0.91);
  stone.colorNode = bark.select(vec3(ridges), patination);
  stone.roughnessNode = bark.select(0.93, ashlar.g.mul(0.34).add(0.56).sub(damp.mul(0.16)));
  stone.normalNode = proceduralBumpNormal(bark.select(plates.mul(0.56), ashlar.a), 0.012);
  stone.aoNode = bark.select(root, ashlar.r.mul(0.76).add(0.32).min(1));
  stone.emissiveNode = v.mul(
    bark.select(
      vec3(ridges.mul(hemisphere).mul(day.mul(0.33).add(0.117))),
      ashlar.r.mul(sconceGlow(day)),
    ),
  );
  const copper = ctx.bag.track(new MeshStandardNodeMaterial({ ...base }));
  const oxides = broad.b
    .mul(0.47)
    .add(ashlar.g.mul(0.22))
    .add(haze.g.mul(0.38))
    .smoothstep(0.4, 0.75);
  const fitting = uv().y.lessThan(-40);
  const coated = uv().y.lessThan(-41.5);
  const scales = texture(sheet, coords.div(fitting.select(vec2(1.43, 0.29), vec2(14, 46))));
  const grain = scales.b;
  copper.metalnessNode = fitting.select(coated.select(0.15, 0.54), mix(0.64, 0.21, oxides));
  copper.roughnessNode = fitting.select(grain.mul(0.21).add(0.255), mix(0.335, 0.66, oxides));
  const patina = mix(vec3(1.11, 0.65, 0.56), vec3(0.96, 1.21, 1.2), oxides).mul(scales.r);
  copper.colorNode = fitting.select(
    vec3(grain.mul(coated.select(0.075, 0.22)).add(coated.select(0.97, 0.88))),
    patina,
  );
  copper.normalNode = proceduralBumpNormal(
    fitting.select(grain.mul(coated.select(0.002, 0.006)), scales.a),
    0.21,
  );
  const rim = normalViewGeometry.dot(positionViewDirection).abs().oneMinus().pow2();
  const fill = mix(vec3(0.116, 0.062, 0.027), vec3(0.23, 0.238, 0.241), day);
  copper.emissiveNode = fitting.select(v.mul(fill).mul(rim.mul(0.65).add(0.73)), vec3(0));

  const cutout = ctx.bag.track(spray());
  const basin = ctx.bag.track(
    new MeshStandardNodeMaterial({
      ...base,
      roughness: 0.186,
      metalness: 0.018,
      envMapIntensity: 0.12,
    }),
  );
  const t = uniform(0);
  const wave = texture(relief, p.xz.div(vec2(63, 37)).add(vec2(t.mul(0.006), t.mul(0.009))));
  const chop = texture(relief, p.zx.div(vec2(17, 26)).sub(vec2(t.mul(0.014), t.mul(0.021))));
  const slope = wave.xy.add(chop.yx.mul(0.53)).sub(0.765);
  const ripple = vec3(slope.x, 0, slope.y);
  const normal = vec3(0, 1, 0).add(ripple.mul(0.048)).normalize();
  const sky = reflection(ctx.reflectSky, [0.083, 0.135, 0.141]);
  const reflected = canalReflection(ctx, cutout, day, normal, sky);
  basin.normalNode = transformNormalToView(normal);
  const shore = wave.r.add(chop.g.mul(0.42)).smoothstep(0.38, 1.12);
  const stain = haze.b.mul(broad.b).mul(0.79).add(0.5);
  const bottom = mix(vec3(0.038, 0.225, 0.184), vec3(0.026, 0.139, 0.128), shore).mul(stain);
  basin.colorNode = bottom.mul(reflected.inside.select(reflected.through, 1));
  const foam = wave.z.mul(chop.z).mul(fwidth(p.xz).length().smoothstep(0.11, 5).oneMinus());
  const pool = sky
    .mul(0.17)
    .add(vec3(0.013, 0.059, 0.032).mul(foam))
    .mul(v);
  basin.emissiveNode = reflected.inside.select(
    reflected.light.add(bottom.mul(reflected.through).mul(0.23)),
    pool,
  );
  return {
    stone,
    copper,
    basin: Object.assign(basin, { flow: t }),
    foliage: leaves(ctx, cutout),
    ...promenadePaint(ctx, sheet, day),
  };
}
