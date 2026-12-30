import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  type Node,
} from 'three/webgpu';
import { texture, vec2 } from 'three/tsl';
import type { VehicleContext } from '../index';

const stock = new WeakMap<VehicleContext, DataTexture>();
const size = 512;
const pixels = size * size;

export function decodeSteel(source: Uint8Array) {
  if (source.length !== pixels * 2) throw new Error('Invalid steel map size');
  const packed = new Uint8ClampedArray(pixels * 4);
  for (let i = 0; i < pixels; i++) {
    const visible = source[i]!;
    const slope = source[i + pixels]!;
    packed[4 * i] = 220 + ((visible & 15) - 7.5) * 4;
    packed[4 * i + 1] = 109 + ((visible >> 4) - 7.5) * 7;
    packed[4 * i + 2] = 128 + ((slope & 15) - 7.5) * 1.6;
    packed[4 * i + 3] = 128 + ((slope >> 4) - 7.5) * 1.6;
  }
  return new Uint8Array(packed.buffer);
}

function brushedSteel(ctx: VehicleContext) {
  const data = new Uint8Array(pixels * 4);
  for (let i = 0; i < pixels; i++) {
    data[4 * i] = 220;
    data[4 * i + 1] = 109;
    data[4 * i + 2] = data[4 * i + 3] = 128;
  }
  const rough = ctx.bag.track(new DataTexture(data, size, size));
  rough.wrapS = rough.wrapT = RepeatWrapping;
  rough.generateMipmaps = true;
  rough.anisotropy = 4;
  rough.minFilter = LinearMipmapLinearFilter;
  rough.magFilter = LinearFilter;
  rough.needsUpdate = true;
  stock.set(ctx, rough);
  const controller = new AbortController();
  ctx.bag.add(() => {
    controller.abort();
    stock.delete(ctx);
  });
  async function load() {
    const response = await fetch(new URL('./brushed-steel.bin', import.meta.url), {
      signal: controller.signal,
    });
    if (!response.ok || !response.body) return;
    const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
    const bytes = await new Response(stream).arrayBuffer();
    if (ctx.bag.isDisposed) return;
    data.set(decodeSteel(new Uint8Array(bytes)));
    rough.needsUpdate = true;
  }
  void load().catch(() => undefined);
  return rough;
}

export function underwaterMetal(ctx: VehicleContext, metricUV: Node<'vec2'>): Node<'vec4'> {
  const map = stock.get(ctx) ?? brushedSteel(ctx);
  return texture(map, metricUV.div(vec2(0.92, 0.92)));
}
