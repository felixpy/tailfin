import * as T from 'three/webgpu';
import { Fn, positionLocal, texture3D, uniform, vec3 } from 'three/tsl';
import { sampleProbe } from '../pressure-glass-probe';
import type { GlassRoom } from '../pressure-glass';
import type { VehicleContext } from '@/plugins/sdk';
import { gridBytes, restoreRoomGrid, roomGrid } from './room-grid';

function createField(ctx: VehicleContext, url: URL) {
  const { nx, ny, nz } = roomGrid;
  const data = new Uint8Array(gridBytes);
  const volume = ctx.bag.track(new T.Data3DTexture(data, nx, ny, 2 * nz));
  volume.name = 'Selene · reflected daylight and cabin practicals';
  volume.minFilter = volume.magFilter = T.LinearFilter;
  volume.needsUpdate = true;
  const controller = new AbortController();
  const ready = uniform(0);
  let elapsed = -1;
  ctx.bag.add(() => {
    controller.abort();
    fields.delete(ctx);
  });
  async function read() {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok || !response.body) return;
    const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
    const raw = await new Response(stream).arrayBuffer();
    if (ctx.bag.isDisposed) return;
    const restored = restoreRoomGrid(new Uint8Array(raw));
    if (!restored) return;
    data.set(restored);
    volume.needsUpdate = true;
    elapsed = 0;
  }
  void read().catch(() => undefined);
  function advance(dt: number) {
    if (elapsed < 0 || ready.value === 1) return;
    elapsed += Math.max(0, dt);
    ready.value = T.MathUtils.smoothstep(elapsed, 0, 0.25);
  }
  return { volume, ready, advance, room: undefined as GlassRoom | undefined };
}

const fields = new WeakMap<VehicleContext, ReturnType<typeof createField>>();

export function prepareBerthLight(ctx: VehicleContext, url: URL) {
  const cached = fields.get(ctx);
  if (cached) return cached.advance;
  const field = createField(ctx, url);
  fields.set(ctx, field);
  return field.advance;
}

export function linkBerthProbe(ctx: VehicleContext, room: GlassRoom) {
  const field = fields.get(ctx);
  if (field) field.room = room;
}

export function hasBerthField(ctx: VehicleContext) {
  return fields.has(ctx);
}

export function reflectedCabin(ctx: VehicleContext, ray: T.Node<'vec3'>, rough: T.Node<'float'>) {
  return Fn(() => {
    const room = fields.get(ctx)?.room;
    if (!room?.probe) return vec3(0);
    const lo = vec3(...room.min),
      hi = vec3(...room.max);
    const half = hi.sub(lo).mul(0.5);
    const at = positionLocal.sub(lo.add(half));
    const run = half.sub(at.mul(ray.sign())).max(0).div(ray.abs().max(0.0001));
    const distance = run.x.min(run.y).min(run.z);
    const hit = at.add(ray.mul(distance)).div(half);
    return sampleProbe(room.probe, hit, rough.pow2().mul(0.82)).rgb;
  })();
}

export function sampleBerth(ctx: VehicleContext, n: T.Node<'vec3'>) {
  const field = fields.get(ctx);
  if (!field) return;
  const { nx, ny, nz, firstY, pitch } = roomGrid;
  const p = positionLocal
    .sub(vec3(0, firstY, 0))
    .div(pitch)
    .add(n.mul(0.76))
    .add(vec3(nx * 0.5, 0.5, nz * 0.5))
    .clamp(vec3(0.5), vec3(nx - 0.5, ny - 0.5, nz - 0.5))
    .div(vec3(nx, ny, nz * 2));
  const sky = texture3D(field.volume, p).mul(255 / 252);
  const cabin = texture3D(field.volume, p.add(vec3(0, 0, 0.5))).mul(255 / 252);
  return {
    ready: field.ready,
    sky: sky.rgb.pow2().div(0.74),
    practicals: cabin.rgb.pow2().div(0.74),
    exposure: sky.a,
    clearance: cabin.a,
  };
}
