import * as T from 'three/webgpu';
import { attribute, texture, uniform, vec2 } from 'three/tsl';
import type { ShipContext, ShipId } from './spec';
import { chartScale, type unwrapBridge } from './bridge-atlas';

type Atlas = ReturnType<typeof unwrapBridge>;

function source(id: ShipId) {
  if (id === 'sky-gate') return new URL('./bridge-sky-gate.bin', import.meta.url);
  if (id === 'nadir') return new URL('./bridge-nadir.bin', import.meta.url);
  return new URL('./bridge-corona.bin', import.meta.url);
}

export function restoreBridge(data: Uint8Array, atlas: Atlas, out: Uint8Array) {
  const { width, height, stamp } = atlas;
  const size = width * height;
  if (data.byteLength !== 16 + 4 * size || out.length !== size * 4) return false;
  const header = new DataView(data.buffer, data.byteOffset, 16);
  if (![0x52424654, width, height, stamp].every((v, i) => header.getUint32(i * 4, true) === v))
    return false;
  const d = data.subarray(16);
  for (let i = 0; i < size; i++) {
    out[4 * i] = Math.round(d[i]! * (255 / 31));
    out[4 * i + 1] = Math.round(d[i + size]! * (255 / 31));
    out[4 * i + 2] = Math.round(d[i + 2 * size]! * (255 / 63));
    out[4 * i + 3] = d[i + 3 * size]! * 17;
  }
  return true;
}

export function bridgeTransfer(ctx: ShipContext, atlas: Atlas) {
  const { width, height } = atlas;
  const pixels = new Uint8Array(width * height * 4);
  const map = ctx.bag.track(new T.DataTexture(pixels, width, height));
  map.name = 'Bridge · ambient, aperture, luminaire and display transfer';
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  const ready = uniform(0);
  if (!import.meta.env.SSR) {
    const controller = new AbortController();
    ctx.bag.add(() => controller.abort());
    async function load() {
      const response = await fetch(source(ctx.id), { signal: controller.signal });
      if (!response.ok || !response.body) return;
      const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
      const result = new Uint8Array(await new Response(stream).arrayBuffer());
      if (ctx.bag.isDisposed || !restoreBridge(result, atlas, pixels)) return;
      map.needsUpdate = true;
      ready.value = 1;
    }
    void load().catch(() => undefined);
  }
  const uv = attribute('bridgeUV', 'vec2').mul(chartScale).add(0.5).div(vec2(width, height));
  const t = texture(map, uv);
  return {
    ready: ready.mul(t.r.smoothstep(0.01, 0.18)),
    clear: t.r,
    sky: t.g.pow2().div(1.8),
    lamp: t.b.pow2().div(3),
    display: t.a.pow2().div(2),
  };
}
