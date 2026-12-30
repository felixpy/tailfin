import * as T from 'three/webgpu';
import {
  attribute,
  convert,
  materialColor,
  materialRoughness,
  normalLocal,
  positionLocal,
  texture,
  vec3,
} from 'three/tsl';
import { proceduralBumpNormal, reflection } from '@/plugins/sdk/surface';
import type { ShipContext } from './spec';

function stock(ctx: ShipContext) {
  const n = 256,
    data = new Uint8ClampedArray(n * n * 4);
  let seed = 7863;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let y = 0; y < n; y++) {
    let streak = random();
    for (let x = 0; x < n; x++) {
      const i = 4 * (x + y * n);
      data[i] = 255 * random();
      data[i + 1] = 128;
      streak = 0.91 * streak + 0.09 * random();
      data[i + 2] = 128 + 327 * (streak - 0.5);
    }
  }
  for (let k = 0; k < 1820; k++) {
    const score = k < 110;
    const x = n * random(),
      y = n * random();
    const len = score ? 2 + random() * 22 : 2 + random() ** 3 * 29;
    const breadth = score ? 0.65 + random() * 0.65 : len * (0.25 + 0.75 * random());
    const a = score ? random() * Math.PI : random() * 0.33 - 0.16;
    const co = Math.cos(a),
      si = Math.sin(a);
    const intensity = score ? 50 + random() * 136 : (random() - 0.5) * 43;
    for (let dx = -Math.ceil(len); dx <= Math.ceil(len); dx++) {
      for (let dy = -Math.ceil(len); dy <= Math.ceil(len); dy++) {
        const u = (dx * co + dy * si) / len,
          v = (dy * co - dx * si) / breadth;
        const f = 1 - u * u - v * v;
        if (f <= 0) continue;
        const p =
          4 * ((Math.floor(y + dy) & 255) * n + (Math.floor(x + dx) & 255)) + (score ? 3 : 1);
        data[p] = data[p]! + f * f * intensity;
      }
    }
  }
  const map = ctx.bag.track(new T.DataTexture(new Uint8Array(data.buffer), n, n));
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.name = 'Bridge · finish relief and directional polish';
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

function upholstery(ctx: ShipContext) {
  const size = 128;
  const data = new Uint8Array(size * size);
  const wave = (Math.PI * 2) / size;
  let seed = 5973;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const over = Math.abs((x % 64) - 31.5);
      const warp = Math.sin((2 * x - 3 * y) * wave) * 0.19;
      const cord = (y + over * 0.8) * wave * 12 + warp;
      const nap = Math.sin(wave * 2 * x) * 9 + (seed / 4294967296 - 0.5) * 63;
      const yarn = Math.cos(2 * cord + x * 6 * wave) * 18;
      data[x + y * size] = 126 + 52 * Math.cos(cord) + nap + yarn;
    }
  }
  const tile = ctx.bag.track(new T.DataTexture(data, size, size, T.RedFormat));
  tile.name = 'Bridge · seat twill';
  tile.wrapS = tile.wrapT = T.RepeatWrapping;
  tile.generateMipmaps = true;
  tile.minFilter = T.LinearMipmapLinearFilter;
  tile.magFilter = T.LinearFilter;
  tile.anisotropy = 2;
  tile.needsUpdate = true;
  const p = positionLocal.mul(1 / (ctx.id === 'corona' ? 0.056 : 0.047));
  const weights = normalLocal.pow2().pow2();
  const yarn = vec3(texture(tile, p.zy).r, texture(tile, p.xz).r, texture(tile, p.xy).r);
  return yarn.dot(weights).div(weights.x.add(weights.y).add(weights.z)).sub(0.495);
}

export function instrumentStock(ctx: ShipContext) {
  const map = stock(ctx);
  const p = positionLocal.mul(1 / 0.512);
  const q = normalLocal.mul(normalLocal);
  const field = texture(map, p.zy)
    .mul(q.x)
    .add(texture(map, p.xz).mul(q.y))
    .add(texture(map, p.xy).mul(q.z));
  const tooth = field.r.sub(0.5),
    binder = field.g.sub(0.5),
    direction = field.b.sub(0.5),
    scuff = field.a;
  function coat(mat: T.MeshStandardNodeMaterial, touched: boolean) {
    const brushed = mat.metalness > 0.55;
    const fabric = mat instanceof T.MeshPhysicalNodeMaterial && mat.sheen > 0;
    if (mat instanceof T.MeshPhysicalNodeMaterial && mat.clearcoat > 0) return;
    const gloss = binder
      .mul(0.46)
      .add(tooth.mul(0.136))
      .add(direction.mul(brushed ? 0.59 : 0.055));
    const base = convert(mat.colorNode ?? materialColor, 'vec3') as T.Node<'vec3'>;
    const tint = tooth
      .mul(fabric ? 0.21 : 0.092)
      .add(binder.mul(0.17))
      .add(1);
    let lacquer = base.mul(tint).add(
      vec3(0.022, 0.023, 0.021)
        .mul(scuff)
        .mul(fabric ? 0.1 : 1),
    );
    if (mat.roughnessMap && mat.aoMap?.userData['bridgePress'] === 'footwell') {
      lacquer = lacquer.mul(texture(mat.roughnessMap).b);
    }
    if (fabric) {
      mat.sheen = 0.39;
      mat.sheenColor.set('#aba394');
      const weave = upholstery(ctx);
      lacquer = lacquer.mul(weave.mul(0.72).add(0.59));
      mat.normalNode = proceduralBumpNormal(weave.add(tooth.mul(0.36)), 0.00044);
    }
    const finish = convert(mat.roughnessNode ?? materialRoughness, 'float') as T.Node<'float'>;
    const ground = finish.add(gloss).sub(scuff.mul(0.24));
    let pressure: T.Node<'float'> | undefined;
    if (touched) {
      const hand = attribute('handPressure', 'vec4') as T.Node<'vec4'>;
      const d = hand.xyz.mul(255 / 16).sub(8);
      pressure = d.dot(d).smoothstep(0.044, 1.2).oneMinus().mul(hand.w);
    } else if (mat.aoMap?.userData['bridgePress']) {
      pressure = texture(mat.aoMap).a;
    }
    if (pressure) {
      const amount = pressure.mul(binder.mul(1.36).add(tooth.mul(0.15)).add(1)).clamp();
      if (mat.aoMap?.userData['bridgePress'] === 'tread') {
        const high = base.g.div(mat.color.g).smoothstep(0.707, 0.86);
        const heel = amount.mul(high);
        mat.colorNode = lacquer.add(vec3(0.089, 0.084, 0.071).mul(heel));
        mat.roughnessNode = ground.sub(heel.mul(0.33)).clamp(0.17, 0.98);
      } else {
        const paint = mat.color.r > 0.27 || mat.color.g > 0.27;
        mat.colorNode = lacquer
          .mul(amount.mul(fabric ? -0.19 : paint ? -0.12 : 0).add(1))
          .add(vec3(0.027, 0.025, 0.022).mul(amount.mul(fabric ? 0.04 : 1)));
        mat.roughnessNode = ground.sub(amount.mul(0.235)).clamp(0.17, 0.98);
      }
    } else {
      mat.colorNode = lacquer;
      mat.roughnessNode = ground.clamp(0.17, 0.98);
    }
    if (!mat.normalNode && !mat.bumpMap) {
      const relief = tooth
        .mul(0.64)
        .add(binder)
        .sub(scuff)
        .add(direction.mul(brushed ? 1.25 : 0.11));
      mat.normalNode = proceduralBumpNormal(relief, 0.000137);
    }
  }
  return { coat, map };
}

export function cabinMetal(ctx: ShipContext, tint: string) {
  return ctx.bag.track(
    new T.MeshStandardNodeMaterial({
      name: 'Bridge · satin fittings',
      color: tint,
      metalness: 0.77,
      roughness: 0.319,
      envMapIntensity: 0.17,
    }),
  );
}

export function weatherMetal(ctx: ShipContext, tint: string) {
  const satin = ctx.bag.track(
    new T.MeshStandardNodeMaterial({
      name: 'Bridge · exposed rail stock',
      color: tint,
      metalness: 0.65,
      roughness: 0.437,
      envMapIntensity: 0.43,
    }),
  );
  if (ctx.reflectSky) {
    const light = reflection(ctx.reflectSky, [0.12, 0.137, 0.156]);
    satin.emissiveNode = light.mul(0.27).min(0.18);
  }
  return satin;
}

export function displayGlass(ctx: ShipContext, panel: T.CanvasTexture) {
  return ctx.bag.track(
    new T.MeshPhysicalMaterial({
      name: 'Bridge · bonded display',
      color: '#070e16',
      emissive: 0xffffff,
      emissiveMap: panel,
      roughness: 0.43,
      specularIntensity: 0.18,
      envMapIntensity: 0.08,
    }),
  );
}
