import type { DataTexture } from 'three/webgpu';
import type { VehicleContext } from '../index';

type Finish = 'wood' | 'stone';
const finishes = {
  wood: new WeakMap<VehicleContext['bag'], ReturnType<typeof makeFinish>>(),
  stone: new WeakMap<VehicleContext['bag'], ReturnType<typeof makeFinish>>(),
};

function decodeMarble(bytes: Uint8Array) {
  const side = 768;
  const pixels = side * side;
  const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (
    bytes.length !== 8 + pixels * 4 ||
    header.getUint32(0) !== 0x54464d31 ||
    header.getUint16(4, true) !== side ||
    header.getUint16(6, true) !== side
  )
    throw new Error('Invalid marble texture');
  const data = new Uint8Array(4 * pixels);
  for (let c = 0; c < 4; c++) {
    for (let i = 0; i < pixels; i++) data[4 * i + c] = bytes[8 + c * pixels + i]!;
  }
  return { data, width: side, height: side };
}

function decodeVeneer(bytes: Uint8Array) {
  const width = 444;
  const height = 1024;
  const pixels = width * height;
  const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (
    bytes.length !== 8 + pixels * 4 ||
    header.getUint32(0) !== 0x54465731 ||
    header.getUint16(4, true) !== width ||
    header.getUint16(6, true) !== height
  )
    throw new Error('Invalid walnut texture');

  const data = new Uint8Array(pixels * 8);
  for (let c = 0; c < 4; c++) {
    for (let i = 0; i < pixels; i++) {
      const at = i * 4 + c;
      data[at] = bytes[8 + c * pixels + i]! + (i < width ? 0 : data[at - width * 4]!);
    }
  }
  data.copyWithin(pixels * 4, 0, pixels * 4);
  return { data, width, height: height * 2 };
}

function makeFinish(ctx: VehicleContext, kind: Finish, map: DataTexture) {
  const fallback = map.image;
  const controller = new AbortController();
  const timber = kind === 'wood';
  let enabled =
    (timber ? import.meta.env['VITE_POOL_VENEER'] : import.meta.env['VITE_POOL_MARBLE']) !== '0';
  let uploaded = false;
  let measured: ReturnType<typeof decodeVeneer> | undefined;
  let pending: Promise<boolean> | undefined;

  function apply() {
    const image = enabled && measured ? measured : fallback;
    if (map.image === image || ctx.bag.isDisposed) return;
    map.dispose();
    map.image = image;
    map.needsUpdate = true;
  }

  async function load() {
    const url = timber
      ? new URL('./walnut.bin', import.meta.url)
      : new URL('./marble.bin', import.meta.url);
    const response = await fetch(url, {
      signal: controller.signal,
    });
    if (!response.ok || !response.body || ctx.bag.isDisposed) return false;
    const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
    const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    if (ctx.bag.isDisposed) return false;
    measured = timber ? decodeVeneer(bytes) : decodeMarble(bytes);
    apply();
    return true;
  }

  function prepare() {
    if (!enabled || ctx.bag.isDisposed) return Promise.resolve(false);
    if (measured) return Promise.resolve(true);
    return (pending ??= load()
      .catch(() => false)
      .finally(() => {
        pending = undefined;
      }));
  }

  map.onUpdate = () => {
    map.onUpdate = null;
    uploaded = true;
    void prepare();
  };
  ctx.bag.add(() => {
    controller.abort();
    map.onUpdate = null;
    finishes[kind].delete(ctx.bag);
  });
  return {
    map,
    prepare,
    toggle(value: boolean) {
      const previous = enabled;
      enabled = value;
      if (enabled && uploaded) void prepare();
      apply();
      return previous;
    },
  };
}

function sharedMap(ctx: VehicleContext, kind: Finish, fallback: () => DataTexture) {
  const current = finishes[kind].get(ctx.bag);
  if (current) return current.map;
  const finish = makeFinish(ctx, kind, fallback());
  finishes[kind].set(ctx.bag, finish);
  return finish.map;
}

export function woodMap(ctx: VehicleContext, fallback: () => DataTexture) {
  return sharedMap(ctx, 'wood', fallback);
}

export function marbleMap(ctx: VehicleContext, fallback: () => DataTexture) {
  return sharedMap(ctx, 'stone', fallback);
}

export function setPoolVeneer(ctx: VehicleContext, enabled: boolean) {
  return finishes.wood.get(ctx.bag)?.toggle(enabled) ?? false;
}

export function preparePoolVeneer(ctx: VehicleContext) {
  return finishes.wood.get(ctx.bag)?.prepare() ?? Promise.resolve(false);
}

export function setPoolMarble(ctx: VehicleContext, enabled: boolean) {
  return finishes.stone.get(ctx.bag)?.toggle(enabled) ?? false;
}

export function preparePoolMarble(ctx: VehicleContext) {
  return finishes.stone.get(ctx.bag)?.prepare() ?? Promise.resolve(false);
}
