import * as T from 'three/webgpu';
import { asin, atan, mix, positionLocal, texture, texture3D, uniform, vec2, vec3 } from 'three/tsl';
import type { ShipContext } from './spec';
import { grid, restoreField } from './suite-grid';

function source(id: ShipContext['id']) {
  if (id === 'sky-gate') return new URL('./sky-gate-quarters.bin', import.meta.url);
  if (id === 'corona') return new URL('./corona-quarters.bin', import.meta.url);
  return new URL('./nadir-quarters.bin', import.meta.url);
}

function probe(ctx: ShipContext) {
  const { nx, ny, nz, panorama } = grid;
  const ready = uniform(0);
  const values = new Uint8Array(nx * ny * nz * 4);
  const map = ctx.bag.track(new T.Data3DTexture(values, nx, ny, nz));
  map.name = 'Suite · ambient, daylight, practical visibility and first bounce';
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  const pixels = new Uint8Array(panorama * panorama * 2);
  const room = ctx.bag.track(new T.DataTexture(pixels, panorama, panorama / 2));
  room.name = 'Suite · room reflection and emitters';
  room.wrapS = T.RepeatWrapping;
  room.magFilter = T.LinearFilter;
  room.minFilter = T.LinearMipmapLinearFilter;
  room.generateMipmaps = true;
  room.needsUpdate = true;
  if (!import.meta.env.SSR) {
    const controller = new AbortController();
    ctx.bag.add(() => controller.abort());
    async function load() {
      const response = await fetch(source(ctx.id), { signal: controller.signal });
      if (!response.ok || !response.body) return;
      const data = new Uint8Array(
        await new Response(
          response.body.pipeThrough(new DecompressionStream('gzip')),
        ).arrayBuffer(),
      );
      if (ctx.bag.isDisposed || !restoreField(values, data, pixels)) return;
      map.needsUpdate = room.needsUpdate = true;
      ready.value = 1;
    }
    void load().catch(() => undefined);
  }
  return { map, room, ready };
}

const probes = new WeakMap<ShipContext, ReturnType<typeof probe>>();

export function roomProbe(ctx: ShipContext) {
  let lookup = probes.get(ctx);
  if (!lookup) {
    lookup = probe(ctx);
    probes.set(ctx, lookup);
  }
  return lookup;
}

export function roomVisibility(ctx: ShipContext, normal: T.Node<'vec3'>) {
  const { map, ready, room } = roomProbe(ctx);
  const { nx, ny, nz, pitch } = grid;
  const step = vec3(1 / (nx * pitch), 1 / (ny * pitch), 1 / (nz * pitch));
  const at = positionLocal
    .add(normal.mul(pitch * 1.09))
    .mul(step)
    .add(vec3(0.5, 0, 0.5));
  const field = texture3D(map, at);
  return {
    ao: mix(1, field.r.pow(1.18).mul(0.874).add(0.126), ready),
    exposure: mix(0.56, field.g.pow(1.62).mul(1.17).add(0.095), ready),
    visible: mix(1, field.b.mul(0.805).add(0.195), ready),
    bounce: mix(0.069, field.a.pow2().mul(0.315), ready),
    room,
  };
}

export function reflectedRoom(
  room: T.DataTexture,
  ray: T.Node<'vec3'>,
  rough: T.Node<'float'>,
  day: T.Node<'float'>,
  emission = 1,
) {
  const p = positionLocal.sub(vec3(0, 1.56, 0));
  const walls = vec3(3.36, 1.646, 3.065);
  const exit = walls.sub(p.sub(vec3(0, 0.084, 0)).mul(ray.sign())).div(ray.abs().max(0.0001));
  const to = exit.x.min(exit.y).min(exit.z).max(0.003);
  const unit = p.add(ray.mul(to)).normalize();
  const st = vec2(
    atan(unit.z, unit.x).mul(1 / (2 * Math.PI)),
    asin(unit.y.clamp(-1, 1)).mul(1 / Math.PI),
  ).add(0.5);
  const sample = texture(room, st).level(rough.mul(6.48).add(0.205));
  return sample.rgb
    .pow2()
    .mul(day.mul(0.508).add(0.714))
    .add(vec3(3.16, 1.92, 0.89).mul(sample.a.mul(emission)));
}
