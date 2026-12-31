import * as T from 'three/webgpu';
import { attribute, mix, normalLocal, texture, uv, vec3 } from 'three/tsl';
import type { VehicleContext } from '@/plugins/sdk';
import { handhold } from './elevator-model-grip';
import { observationPort } from './elevator-model-trim';

const tiles = new WeakMap<VehicleContext, T.DataTexture>();

function stock(ctx: VehicleContext) {
  const original = tiles.get(ctx);
  if (original) return original;
  const size = 256;
  let seed = 779;
  const noise = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296 - 0.5;
  };
  const data = new Uint8ClampedArray(size * size * 4);
  const tau = Math.PI * 2;
  for (let j = 0; j < size; j++) {
    const polish = noise() * 64 + Math.sin((tau * j) / 64) * 9;
    for (let i = 0; i < size; i++) {
      const k = 4 * (j * size + i);
      const turn = Math.abs((i % 64) - 32);
      const twist = Math.cos(((j + turn) * tau) / 8);
      const warp = Math.cos(((j - turn) * tau) / 4);
      const nap = (i % 64 < 32 ? 1 : -1) * 11;
      data[k] = 128 + twist * 26 + warp * 19 + noise() * 88 + nap;
      const u = ((i + 8 * (Math.floor((j + 8) / 16) % 2) + 8) % 16) - 8;
      const v = ((j + 8) % 16) - 8;
      const d = Math.hypot(u, v);
      const knurl = d < 3.7 ? (v - 0.45 * u) * 18 + 14 : d < 4.8 ? -54 : 0;
      data[k + 1] = 126 + knurl + noise() * 26;
      data[k + 2] = 130 + noise() * 106 + Math.cos((i * tau) / 8 + j * 0.935) * 15;
      data[k + 3] = 128 + polish + noise() * 52;
    }
  }
  const map = ctx.bag.track(new T.DataTexture(new Uint8Array(data.buffer), size, size));
  map.generateMipmaps = true;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 4;
  map.needsUpdate = true;
  tiles.set(ctx, map);
  return map;
}

type V = T.Node<'vec3'>;
export function cabinStock(ctx: VehicleContext, p: V, base: V) {
  const finish = attribute('finish', 'vec2');
  const weave = texture(stock(ctx), uv().mul(1 / 0.3328)).sub(0.5);
  const mat = finish.x.smoothstep(0.595, 0.672).mul(finish.y.smoothstep(0.092, 0.137).oneMinus());
  const floor = p.y
    .abs()
    .smoothstep(0.002, 0.007)
    .oneMinus()
    .mul(normalLocal.y.smoothstep(0.88, 0.987));
  const tread = finish.y.sub(0.42).abs().smoothstep(0.004, 0.035).oneMinus();
  const shoe = mix(weave.g.mul(tread).mul(0.67), weave.r.mul(0.91), mat).mul(floor);
  const knurl = finish.x.sub(0.62).abs().smoothstep(0.004, 0.016).oneMinus();
  const seam = p.z.sub(observationPort.z).abs().sub(handhold.offset).add(0.008);
  const width = seam.fwidth().mul(0.63).add(0.0006);
  const seamTone = seam
    .abs()
    .div(width)
    .smoothstep(0.1, 1.8)
    .oneMinus()
    .mul(width.smoothstep(0.001, 0.004).oneMinus());
  const cord = p.y.mul(134);
  const stitch = cord
    .fract()
    .sub(0.5)
    .abs()
    .smoothstep(0.203, 0.36)
    .oneMinus()
    .mul(cord.fwidth().smoothstep(0.14, 0.76).oneMinus());
  const seamColor = mix(vec3(0.012, 0.008, 0.006), vec3(0.248, 0.134, 0.057), stitch);
  const leather = base.mul(weave.b.mul(0.724).add(1));
  const brush = weave.a.mul(finish.y.smoothstep(0.325, 0.68)).mul(0.32);
  const surface = base.mul(brush.add(shoe).add(1));
  return mix(surface, mix(leather, seamColor, seamTone), knurl).toVar();
}
