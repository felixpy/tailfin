import * as T from 'three/webgpu';
import {
  acos,
  float,
  mix,
  positionLocal,
  texture,
  texture3D,
  uniform,
  vec2,
  vec3,
} from 'three/tsl';
import type { VehicleContext } from '../index';
import { poolLightSources, windowSlopes } from './irradiance-sources';
import { poolWallLight } from './club-light';
import { cabinetLight, clubFixtures } from './irradiance-fixtures';
import { POOL_GI_VERSION, poolGrid, restoreProbes } from './irradiance-grid';

type V = T.Node<'vec3'>;
type F = T.Node<'float'>;
type Grid = ReturnType<typeof poolGrid>;
type Lighting = ReturnType<typeof createLighting>;
const fields = new WeakMap<VehicleContext, Lighting>();
const probeCaches = new WeakMap<VehicleContext['bag'], Map<boolean, ReturnType<typeof allocate>>>();

function allocate(ctx: VehicleContext) {
  const grid = poolGrid(ctx.id);
  const { nx, ny, nz, width, atlasRows } = grid;
  const values = new Uint8Array(nx * ny * nz * grid.planes * 4);
  const contacts = new Uint8Array(width * atlasRows * 2);
  const volume = ctx.bag.track(new T.Data3DTexture(values, nx, ny, nz * grid.planes));
  const floor = ctx.bag.track(new T.DataTexture(contacts, width, atlasRows, T.RGFormat));
  volume.name = 'Pool · diffuse transfer';
  floor.name = 'Pool · surface visibility';
  for (const map of [volume, floor]) {
    map.minFilter = map.magFilter = T.LinearFilter;
    map.needsUpdate = true;
  }
  const controller = new AbortController();
  ctx.bag.add(() => {
    controller.abort();
    probeCaches.delete(ctx.bag);
  });
  const ready = uniform(0);
  const enabled = uniform(import.meta.env['VITE_POOL_GI'] === '0' ? 0 : 1);
  let pending: Promise<boolean> | undefined;
  async function load() {
    const url =
      ctx.id === 'selene'
        ? new URL('./irradiance-orbit.bin', import.meta.url)
        : new URL('./irradiance-air.bin', import.meta.url);
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok || !response.body) return false;
    const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
    const data = new Uint8Array(await new Response(stream).arrayBuffer());
    if (
      ctx.bag.isDisposed ||
      data.length !== values.length + contacts.length + 8 ||
      ![84, 70, 71, 73, POOL_GI_VERSION, nx, ny, nz].every((v, i) => data[i] === v)
    )
      return false;
    values.set(data.subarray(8, 8 + values.length));
    restoreProbes(values, grid);
    contacts.set(data.subarray(8 + values.length));
    floor.needsUpdate = volume.needsUpdate = true;
    ready.value = 1;
    return true;
  }
  return {
    grid,
    enabled,
    ready,
    volume,
    floor,
    load: () => (pending ??= load().catch(() => false)),
  };
}

function createLighting(ctx: VehicleContext) {
  let cache = probeCaches.get(ctx.bag);
  if (!cache) {
    cache = new Map();
    probeCaches.set(ctx.bag, cache);
  }
  const station = ctx.id === 'selene';
  let shared = cache.get(station);
  if (!shared) {
    shared = allocate(ctx);
    cache.set(station, shared);
  }
  ctx.bag.add(() => fields.delete(ctx));
  const glassFloor = uniform(1);
  let room: T.Group | undefined;
  const load = shared.load;
  return {
    ...shared,
    ...poolLightSources(ctx, () => room),
    glassFloor,
    prepare(group: T.Group, glass: boolean) {
      room = group;
      glassFloor.value = glass ? 1 : 0;
      return load();
    },
  };
}

function field(ctx: VehicleContext) {
  let value = fields.get(ctx);
  if (!value) {
    value = createLighting(ctx);
    fields.set(ctx, value);
  }
  return value;
}

export function waterLight(ctx: VehicleContext) {
  const { sun, energy, skylight } = field(ctx);
  return { sun, energy, skylight };
}

export function setPoolIrradiance(ctx: VehicleContext, enabled: boolean) {
  if (ctx.bag.isDisposed) return false;
  const value = field(ctx).enabled;
  const previous = value.value === 1;
  value.value = enabled ? 1 : 0;
  return previous;
}

export function preparePoolIrradiance(ctx: VehicleContext, room: T.Group, glassFloor = true) {
  if (ctx.bag.isDisposed) return Promise.resolve(false);
  return field(ctx).prepare(room, glassFloor);
}

function probeUVW(g: Grid, normal: V, p: V) {
  const point = p.add(normal.mul(0.086)).toVar();
  const h = point.y.sub(g.floor);
  const below = h.lessThan(0);
  const height = below.select(float(g.floor - g.bed), float(g.roof - g.floor));
  const scale = below.select(float(-g.lower / Math.PI), float(g.upper / Math.PI));
  const level = acos(h.abs().div(height).clamp().mul(-2).add(1)).mul(scale).add(g.lower);
  const edge = (axis: F, extent: number, n: number) =>
    axis
      .div(2 * extent)
      .add(0.5)
      .clamp()
      .mul(n - 1)
      .add(0.5)
      .div(n);
  const x = point.x.sub(g.centreX).div(g.halfX).clamp(-1, 1);
  const projected = x.mul(2).div(x.abs().mul(-2.4).add(2.56).sqrt().add(1.6));
  const primary = projected
    .add(1)
    .mul((g.nx - g.extra - 1) * 0.5)
    .add(g.extra);
  const column = g.extra
    ? primary
        .add(
          point.x
            .add(g.halfX)
            .min(0)
            .mul(g.extra / (-g.left - 0.14 - g.halfX)),
        )
        .max(0)
    : primary;
  return vec3(
    column.add(0.5).div(g.nx),
    level.add(0.5).div(g.ny),
    edge(point.z.sub(g.centreZ), g.halfZ, g.nz).div(g.planes),
  ).toVar();
}

function incomingLight(lighting: Lighting, key: T.Node<'vec4'>, middle: F, end?: T.Node<'vec4'>) {
  const { sun, energy } = lighting;
  if (!end) return key.rgb.mul(key.rgb).mul(energy);
  const side = sun.x.negate().max(0);
  const forward = sun.z.negate().max(0);
  const { low, middle: centre, high, side: limit } = windowSlopes;
  const d = side.max(forward).max(0.012);
  const altitude = sun.y.div(d).toVar();
  const upper = altitude.greaterThan(centre);
  const band = altitude
    .sub(centre)
    .div(upper.select(float(high - centre), float(low - centre)))
    .clamp();
  const row = (root: F, flank: F, across: F, lowSun: F, highSun: F) => {
    const weight = across.abs().div(d.mul(limit)).clamp();
    const along = mix(root.pow2(), flank.pow2(), weight);
    return mix(along, upper.select(highSun, lowSun).pow2(), band);
  };
  const port = row(middle, sun.z.greaterThan(0).select(key.y, key.x), sun.z, key.z, key.w);
  const front = row(end.w, sun.x.greaterThan(0).select(end.x, key.x), sun.x, end.y, end.z);
  const join = forward.sub(side).div(d).smoothstep(-0.18, 0.18);
  const light = mix(port, front, join);
  const grazing = mix(side, forward, join).smoothstep(0.012, 0.57);
  const overhead = altitude.smoothstep(1.12, 3.75).oneMinus();
  return energy.mul(light).mul(grazing).mul(overhead).mul(sun.y.smoothstep(0, 0.068));
}

function localContact(lighting: Lighting, normal: V, p: V) {
  const { floor, grid: g } = lighting;
  const height = g.height;
  const n = normal.abs();
  const horizontal = n.y.greaterThanEqual(n.x.max(n.z));
  const side = n.x.greaterThan(n.z);
  const roof = p.y.greaterThan(height * 0.5);
  const acrossX = p.x.sub(g.left).div(g.span);
  const wall = side.select(p.x, p.z);
  const across = side.select(p.z.sub(g.front).div(10 - g.front), acrossX);
  const uv = vec2(acrossX, p.z.sub(g.front).div(10 - g.front));
  const u = horizontal
    .select(uv.x, across.mul(0.5))
    .max(0.5 / g.width)
    .min(horizontal.select(float(1), float(0.5)).sub(0.5 / g.width))
    .add(horizontal.select(float(0), wall.greaterThan(0).select(float(0.5), float(0))));
  const v = horizontal
    .select(roof.select(uv.y.mul(0.5), uv.y), p.y.div(2 * height))
    .max(0.5 / g.depth)
    .min(
      horizontal
        .and(roof.not())
        .select(float(1), float(0.5))
        .sub(0.5 / g.depth),
    )
    .add(horizontal.select(roof.select(float(1), float(0)), side.select(float(1.5), float(2))));
  let chart: T.Node<'vec2'> = vec2(u, v);
  let distance = horizontal.select(
    roof.select(float(height).sub(p.y), p.y),
    side
      .select(
        p.x.lessThan(0).select(float(-g.left), float(g.right)),
        p.z.lessThan(0).select(float(-g.front), float(10)),
      )
      .sub(wall.abs()),
  );
  if (g.extra) {
    const canopy = horizontal
      .and(p.y.greaterThan(3.4))
      .and(p.y.lessThan(6.55))
      .and(normal.y.lessThan(0));
    chart = canopy.select(
      vec2(uv.x.clamp(0.003, 0.997), uv.y.mul(0.5).clamp(0.002, 0.498).add(2.5)),
      chart,
    );
    distance = canopy.select(float(6.55).sub(p.y), distance);
  }
  const atlas = texture(floor, chart.mul(vec2(1, g.depth / g.atlasRows)))
    .level(float(0))
    .rg.toVar();
  const aligned = atlas.g.mul(3.2).sub(0.16).sub(distance).abs().smoothstep(0.039, 0.16).oneMinus();
  const facing = n.x.max(n.y).max(n.z).smoothstep(0.62, 0.92);
  const chair = p.z.lessThan(-4).and(p.x.greaterThan(5.1));
  const ladder = p.x.sub(4).abs().lessThan(0.38).and(p.z.sub(4).abs().lessThan(0.58));
  const shared = chair
    .or(ladder)
    .and(horizontal)
    .and(roof.not())
    .select(lighting.glassFloor, float(1));
  return atlas.r.mul(aligned).mul(facing).mul(shared).mul(0.93).oneMinus().toVar();
}

export function poolIrradiance(ctx: VehicleContext, normal: V, day: F, p: V = positionLocal) {
  const lighting = field(ctx);
  const { grid, ready, enabled, volume } = lighting;
  const station = ctx.id === 'selene';
  const coord = probeUVW(grid, normal, p);
  const tap = (layer: number) =>
    texture3D(volume, coord.add(vec3(0, 0, layer / grid.planes)))
      .level(float(0))
      .toVar();
  const sky = tap(0);
  const lamps = tap(1);
  const incident = tap(2);
  const walls = tap(3);
  const key = tap(4);
  const facing = normal
    .dot(incident.rgb.sub(128 / 255))
    .mul(3.53)
    .add(1)
    .clamp(0.12, 1.93);
  const contact = localContact(lighting, normal, p);
  const aperture = walls.a
    .mul(walls.a)
    .add(normal.dot(walls.rgb.sub(128 / 255)).mul(2 / 1.96))
    .max(0);
  const glass = lamps.a
    .mul(lamps.a)
    .mul(normal.y.mul(-1.76).add(1).max(0))
    .mul(lighting.glassFloor);
  const visibility = aperture.add(glass).clamp().mul(contact);
  const occlusion = mix(float(1), visibility, ready).toVar();
  const illumination = station
    ? vec3(day.mul(1.08).add(0.21))
    : lighting.skylight.mul(day.mul(2.32)).add(0.063);
  const under = vec3(0.58, 1.09, 1.36).mul(incident.a.mul(incident.a)).mul(lighting.glassFloor);
  const lampScale = station ? mix(sky.a.pow2(), float(1), enabled) : enabled;
  const lampLight = lamps.rgb.mul(lamps.rgb).mul(lampScale.mul(2.65));
  const reflected = sky.rgb
    .mul(sky.rgb)
    .add(under)
    .mul(illumination)
    .add(incomingLight(lighting, key, sky.a, station ? undefined : tap(5)))
    .mul(enabled)
    .add(lampLight)
    .mul(facing)
    .mul(contact);
  return {
    occlusion,
    diffuse(analytic: V, fixtures: V = vec3(0)) {
      const spill = fixtures.mul(contact);
      const diffuse = mix(analytic, spill.add(reflected), ready);
      const direct = station
        ? cabinetLight(p, normal)
        : clubFixtures(normal, ctx.id, lighting.floor, grid, lighting.glassFloor, p);
      const indirect = diffuse.add(direct.mul(contact));
      return station
        ? indirect
        : indirect.add(poolWallLight(p, normal).mul(contact.mul(0.83).add(0.17)));
    },
  };
}
