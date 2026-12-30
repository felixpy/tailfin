import * as T from 'three/webgpu';
import { attribute, mix, texture, uv, vec2, vec3 } from 'three/tsl';
import type { VehicleContext } from '@/plugins/sdk';

function broadcloth(ctx: VehicleContext) {
  const n = 448;
  const data = new Uint8ClampedArray(n * n * 4);
  const shades = [0x162831, 0x374d58, 0x48606a, 0xc4ae88, 0xa94c2a, 0x753328, 0xd0bb97].map(
    (c) => new T.Color(c),
  );
  const dye = Array.from({ length: n }, (_, i) => {
    const d = Math.abs(i - n / 2);
    if (d < 5) return 5;
    if (d < 15) return 4;
    if (d < 19) return 1;
    if (d < 28) return 6;
    if (d < 35) return 1;
    if (d < 39) return 4;
    if (d < 68) return 2;
    if (d < 70) return 0;
    if (d < 76) return 3;
    if (d < 78) return 0;
    if (d < 138) return 1;
    if (d < 144) return 0;
    if (d < 147) return 2;
    if (d < 205) return 0;
    if (d < 209) return 4;
    return d < 219 ? 0 : 1;
  });
  const tint = new T.Color();
  for (let y = 0; y < n; y++) {
    const a = shades[dye[y]!]!;
    for (let x = 0; x < n; x++) {
      const b = shades[dye[x]!]!;
      const i = 4 * (x + n * y);
      const thread = (x + y) & 3;
      tint.copy(a).lerp(b, thread < 2 ? 0.91 : 0.09);
      data[i] = tint.r * 348;
      data[i + 1] = tint.g * 348;
      data[i + 2] = tint.b * 348;
      data[i + 3] = thread & 1 ? 146 : 114;
    }
  }
  const map = ctx.bag.track(new T.DataTexture(new Uint8Array(data.buffer), n, n));
  map.name = 'Selene · wool overcheck';
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 4;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return texture(map, uv().mul(vec2(1.084, 1.019)));
}

function harness(ctx: VehicleContext, cross: T.Node<'float'>) {
  const n = 192;
  const data = new Uint8ClampedArray(n * n * 4);
  for (let y = 0; y < n; y++) {
    const d = Math.min(y, n - 1 - y);
    for (let x = 0; x < n; x++) {
      const i = 4 * (x + y * n);
      const fillet = (x + (y >> 2)) % 13;
      const rib = (y % 6) / 6;
      const band = d < 6 ? 0.65 : d < 18 ? 1.52 : d < 21 ? 0.66 : d < 24 ? 1.34 : 1;
      const line = Math.abs(d - 12.5);
      const stitch = line < 2.35 && x % 16 < 11;
      const valley = line < 2.8;
      const shade = band * (0.87 + 0.23 * rib + (0.21 * fillet) / 13);
      data[i] = stitch ? 224 : valley ? 23 : 91 * shade;
      data[i + 1] = stitch ? 181 : valley ? 29 : 102 * shade;
      data[i + 2] = stitch ? 135 : valley ? 38 : 113 * shade;
      data[i + 3] = stitch ? 193 : valley ? 77 : 85 + 76 * rib;
    }
  }
  const map = ctx.bag.track(new T.DataTexture(new Uint8Array(data.buffer), n, n));
  map.name = 'Selene · restraint selvedge';
  map.wrapS = T.RepeatWrapping;
  map.anisotropy = 4;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return texture(map, vec2(uv().x.mul(3.44), cross));
}

export function fibres(ctx: VehicleContext, weave: T.DataTexture) {
  const cloth = attribute('cloth', 'vec2');
  const plaid = cloth.x.clamp();
  const binding = cloth.x.negate().clamp();
  const wool = broadcloth(ctx);
  const nylon = harness(ctx, cloth.y);
  const sample = texture(weave);
  const hem = cloth.y.smoothstep(1.84, 1.946);
  const thread = cloth.y.sub(1.462).abs().smoothstep(0.043, 0.123).oneMinus();
  const stripe = mix(vec3(0.038, 0.051, 0.056), vec3(0.544, 0.362, 0.171), thread);
  const pattern = mix(stripe, wool.rgb, hem).div(vec3(0.1301, 0.1301, 0.1413));
  const dyed = mix(mix(vec3(1), pattern, plaid), nylon.rgb.mul(2.45), binding);
  const pigment = dyed.mul(sample.r);
  const fold = wool.a.sub(0.5).mul(plaid).add(nylon.a.sub(0.5).mul(binding));
  const relief = sample.ba.add(vec2(fold.mul(0.48), fold.mul(0.81)));
  const roughness = sample.g.mul(0.29).add(0.7).sub(binding.mul(0.19));
  return { pigment, relief, roughness };
}
