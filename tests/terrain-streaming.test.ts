import { afterEach, describe, expect, it, vi } from 'vitest';
import { Color, Vector3 } from 'three/webgpu';
import { createTerrainWorld, type TerrainWorldOptions } from '@/world/terrain-world';
import { flightStart } from '@/app/flight-start';
import { DEFAULT_FLIGHT_SETTINGS } from '@/config/constants';
import { flightDefaults } from '@/config/fleet.catalog';
import { sharedFlyby } from '@/navigation/flyby-link';
import { overflight } from '@/navigation/overflight';
import * as cascades from '@/world/streaming/cascade-state';
import { RealEarthTileLoader } from '@/world/streaming/tile-streamer';
import { createGlobalGeoTransform, worldToTileFrac } from '@/world/geo-math';
import { detailProfile, tileLayout } from '@/world/streaming/tile-layout';
import { SURFACE_SIZE, type SurfaceTile } from '@/world/streaming/surface-tiles';

vi.mock('@/world/world-constants', async (original) => ({
  ...(await original<typeof import('@/world/world-constants')>()),
  BASE_DEM_SIZE: 16,
  MID_DEM_SIZE: 16,
  DETAIL_DEM_SIZE: 16,
  CLIPMAP_HALF_CELLS: 8,
  CLIPMAP_HOLE_HALF: 4,
  CLIPMAP_NUM_RINGS: 2,
}));

vi.mock('@/world/streaming/surface-tiles', async (original) => ({
  ...(await original<typeof import('@/world/streaming/surface-tiles')>()),
  SURFACE_SIZE: 16,
}));

const altitude = 380_000;
const target = { x: 24_000, z: -18_000, altitudeM: 12_000 };
const geo = createGlobalGeoTransform(43, 9);

function boot(options: TerrainWorldOptions) {
  vi.useFakeTimers({ toFake: ['setTimeout', 'performance'] });
  vi.stubGlobal('window', { setTimeout });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
  const post = vi.fn<(tiles: unknown[]) => void>();
  const workers: EventTarget[] = [];
  vi.stubGlobal(
    'Worker',
    class extends EventTarget {
      constructor() {
        super();
        workers.push(this);
      }
      postMessage = post;
      terminate() {}
    },
  );
  const loader = RealEarthTileLoader.prototype;
  const reset = vi.spyOn(loader, 'resetEpoch');
  const rebuild = vi.spyOn(cascades, 'rebuildCascadeSynchronously');
  const image = { width: 256, height: 256 } as HTMLCanvasElement;
  const color = vi.spyOn(loader, 'loadColorTile').mockResolvedValue(image);
  vi.spyOn(loader, 'loadDemTile').mockResolvedValue(new Float32Array([200]));
  const world = createTerrainWorld(options);
  return { world, post, reset, rebuild, color, workers };
}

function present(
  world: ReturnType<typeof createTerrainWorld>,
  pos: Vector3,
  direction = new Vector3(0, 0, -1),
) {
  world.update({
    aircraftPos: pos,
    cameraPos: pos,
    cameraDirection: direction,
    sunDirection: new Vector3(0, 1, 0),
    sunColor: new Color(),
    skyColor: new Color(),
    horizonColor: new Color(),
    horizonWarmColor: new Color(),
    lightningPos: new Vector3(),
    latitude: geo.latDeg,
    rainWetness: 0,
    lightningFlash: 0,
    windStrength: 0,
    lens: undefined,
    dt: 0,
    elapsed: 0,
  });
}

function orbit() {
  return boot({
    initialStreaming: false,
    initialAltitudeMeters: altitude,
    initialLat: geo.latDeg,
    initialLon: geo.lonDeg,
  });
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Destination on the first frame', () => {
  const settings = DEFAULT_FLIGHT_SETTINGS;
  const link = (fields: string) => sharedFlyby({ search: '?flight=tf:version=1;' + fields });
  const view = 'shot=1;weather=golden-cumulus;cloud=0.37;sunEl=17;sunAz=261';

  it.each([undefined, null])(
    'keeps regional defaults for absent and invalid links (%s)',
    (shared) => {
      expect(flightStart(settings, shared)).toEqual({
        spawn: undefined,
        terrain: {
          initialRegion: settings.region,
          initialStreaming: true,
          initialAltitudeMeters: settings.targetAltitudeMeters,
        },
      });
    },
  );

  it('starts low-altitude ground requests on the shared approach and keeps them through restore', async () => {
    const start = flightStart(
      settings,
      link('lat=35.5;lon=139.75;alt=4000;actualAlt=525;hdg=90;aircraft=sr22t;' + view),
    );
    expect(start.spawn).toMatchObject({
      lat: 35.5,
      lon: 139.75,
      headingDeg: 90,
      altM: 525,
      exactAltitude: true,
    });
    const { world, color, reset, rebuild } = boot(start.terrain);
    const ready = world.readyPromise;
    await ready;
    const destination = createGlobalGeoTransform(35.5, 139.75);
    const expected = tileLayout(destination, detailProfile(525));
    const point = worldToTileFrac(destination, 0, 0, expected.detailColor);
    expect(
      color.mock.calls
        .slice(0, 12)
        .some(
          ([, z, x, y]) =>
            z === expected.detailColor && x === Math.floor(point.tx) && y === Math.floor(point.ty),
        ),
    ).toBe(true);
    const detail = rebuild.mock.calls.find(([slot]) => slot.id === 'detail')![0];
    expect(detail.targetCenterX).toBe(1000);
    expect(Math.abs(detail.targetCenterZ)).toBe(0);
    const requested = color.mock.calls.length;
    world.setGlobalOrigin(35.5, 139.75, 'Tokyo', 90);
    expect(world.readyPromise).toBe(ready);
    expect(reset).not.toHaveBeenCalled();
    expect(color).toHaveBeenCalledTimes(requested);
    world.dispose();
  });

  it('starts city requests on the first urban mask even if simulation time is paused for compilation', async () => {
    const { world, post, workers } = boot({
      initialLat: 40.714,
      initialLon: -74.006,
      initialAltitudeMeters: 365,
      initialYaw: 0,
    });
    expect(post).toHaveBeenCalledTimes(1);
    const center = post.mock.calls[0]![0][0] as SurfaceTile;
    expect(center.key).toMatch(/^12\//);
    await world.readyPromise;
    const stationary = new Vector3(0, 365, 0);
    const cityRequests = () =>
      post.mock.calls.filter(([tiles]) =>
        tiles.some(
          (tile) =>
            typeof tile === 'object' && tile && 'key' in tile && String(tile.key).startsWith('14/'),
        ),
      );
    present(world, stationary);
    expect(cityRequests()).toHaveLength(0);
    workers[0]!.dispatchEvent(
      new MessageEvent('message', {
        data: { tile: center, pixels: new Uint8ClampedArray(SURFACE_SIZE ** 2 * 4), urban: true },
      }),
    );
    present(world, stationary);
    expect(cityRequests()).toHaveLength(1);
    world.setGlobalOrigin(40.714, -74.006, 'New York', 0);
    present(world, stationary);
    expect(cityRequests()).toHaveLength(1);
    world.dispose();
  });

  it('prepares the actual approach for a landmark and preserves a carrier’s selected cruise level', () => {
    const shared = link('landmark=paris-seine');
    if (shared?.kind !== 'place') throw new Error('Missing test destination');
    const start = flightStart(
      { ...settings, ...flightDefaults('sky-gate'), targetAltitudeMeters: 12000 },
      shared,
    );
    const destination = overflight(shared.place, 7);
    expect(start.terrain.initialLat).toBe(destination.lat);
    expect(start.terrain.initialLon).toBe(destination.lon);
    expect(start.terrain.initialLat).not.toBe(shared.place.lat);
    expect(start.spawn).toMatchObject({
      headingDeg: destination.headingDeg,
      altM: 12000,
      target: destination.target,
    });
  });

  it('respects a due-north view on the date line and leaves orbital streaming disabled', () => {
    const shared = link('lat=0;lon=180;alt=12000;hdg=0;aircraft=sky-gate;' + view);
    const carrier = flightStart({ ...settings, ...flightDefaults('sky-gate') }, shared);
    expect(carrier.terrain.initialLat).toBe(0);
    expect(carrier.terrain.initialLon).toBe(-180);
    expect(Math.abs(carrier.terrain.initialYaw!)).toBe(0);
    const orbital = flightStart(
      { ...settings, ...flightDefaults('selene') },
      link('landmark=paris-seine'),
    );
    expect(orbital.spawn).toBeUndefined();
    expect(orbital.terrain.initialStreaming).toBe(false);
  });
});

describe('Terrain during an orbital transfer', () => {
  it('warms the destination without rendering or restarting when the flight becomes visible', async () => {
    const { world, reset, color, post } = orbit();
    expect(color).not.toHaveBeenCalled();
    world.setStreaming(false, altitude, target);
    const ready = world.readyPromise;
    for (let i = 0; i < 8; i++) world.setStreaming(false, altitude, { ...target });
    expect(world.terrainGroup.visible).toBe(false);
    expect(post).toHaveBeenCalledTimes(1);
    expect(reset).toHaveBeenCalledTimes(1);
    const zoom = tileLayout(geo, detailProfile(target.altitudeM)).detailColor;
    const { tx, ty } = worldToTileFrac(geo, target.x, target.z, zoom);
    expect(
      color.mock.calls.some(
        ([, z, x, y]) => z === zoom && x === Math.floor(tx) && y === Math.floor(ty),
      ),
    ).toBe(true);
    await ready;
    const map = world.getSatelliteMapSource()!;
    expect((map.minX + map.maxX) / 2).toBe(target.x);
    expect((map.minZ + map.maxZ) / 2).toBe(target.z);
    world.setStreaming(true, target.altitudeM);
    expect(world.terrainGroup.visible).toBe(true);
    expect(world.readyPromise).toBe(ready);
    expect(reset).toHaveBeenCalledTimes(1);
    world.dispose();
  });

  it('keeps overlapping ground registered during a local link jump and hides it on a distant jump', async () => {
    const { world, rebuild } = orbit();
    world.setStreaming(true, target.altitudeM);
    await world.readyPromise;
    const base = rebuild.mock.calls.find(([slot]) => slot.id === 'far')![0];
    const map = world.getSatelliteMapSource()!;
    const nw = world.getGeoAtWorld(map.minX, map.minZ);
    const se = world.getGeoAtWorld(map.maxX, map.maxZ);
    const previous = base.uBounds.value.z;
    world.setGlobalOrigin(geo.latDeg + 0.005, geo.lonDeg + 0.01, 'arrival', 341);
    expect(base.ready).toBe(true);
    expect(base.uBounds.value.w).toBe(1);
    expect(base.uBounds.value.z).not.toEqual(previous);
    expect(base.uBounds.value.z).toBeCloseTo(1 / (map.maxX - map.minX), 13);
    expect(base.uBounds.value.x).toBe(map.minX);
    expect(base.uBounds.value.y).toBe(map.minZ);
    const a = world.getGeoAtWorld(map.minX, map.minZ);
    const b = world.getGeoAtWorld(map.maxX, map.maxZ);
    expect(a.lat).toBeCloseTo(nw.lat, 8);
    expect(a.lon).toBeCloseTo(nw.lon, 8);
    expect(b.lat).toBeCloseTo(se.lat, 8);
    expect(b.lon).toBeCloseTo(se.lon, 8);
    await world.readyPromise;
    expect(base.uBounds.value.z).toBe(1 / base.windowMeters);
    world.setGlobalOrigin(34, 139);
    expect(base.ready).toBe(false);
    expect(base.uBounds.value.w).toBe(0);
    await world.readyPromise;
    world.dispose();
  });

  it('composites in the new frame when a rebase happens with requests in flight', async () => {
    const { world, rebuild, reset } = orbit();
    world.setStreaming(false, altitude, target);
    const before = world.getGeoAtWorld(target.x, target.z);
    const delta = world.rebaseOrigin(33_000, -24_000)!;
    const point = delta.reproject(target.x, target.z);
    world.setStreaming(false, altitude, { ...point, altitudeM: target.altitudeM });
    await world.readyPromise;
    const after = world.getGeoAtWorld(point.x, point.z);
    expect(after.lat).toBeCloseTo(before.lat, 7);
    expect(after.lon).toBeCloseTo(before.lon, 7);
    expect(rebuild.mock.calls[0]![2].latDeg).toBeCloseTo(delta.originLat, 7);
    expect(rebuild.mock.calls[0]![2].lonDeg).toBeCloseTo(delta.originLon, 7);
    expect(reset).toHaveBeenCalledTimes(1);
    world.dispose();
  });

  it('keeps overlapping imagery visible and begins a new scale without the repaint delay', async () => {
    const { world } = orbit();
    const begin = vi.spyOn(cascades, 'beginCascadeStagingTask');
    world.setCityBudget(0);
    world.setStreaming(false, altitude, target);
    await world.readyPromise;
    world.setStreaming(true, target.altitudeM);
    const pos = new Vector3(target.x, target.altitudeM, target.z);
    const step = () => present(world, pos);
    for (let i = 0; i < 6; i++) step();
    const detail = begin.mock.calls.find(([slot]) => slot.id === 'detail')![0];
    expect(detail.ready).toBe(true);
    expect(detail.uBounds.value.z).toBe(1 / detailProfile(target.altitudeM).window);
    begin.mockClear();
    pos.y = 500;
    step();
    expect(detail.uBounds.value.w).toBe(1);
    expect(begin.mock.calls[0]?.[0]).toBe(detail);
    step();
    expect(detail.uBounds.value.z).toBe(1 / detailProfile(pos.y).window);
    world.dispose();
  });

  it('cancels hidden terrain and surface requests and ignores their late results', async () => {
    const { world, post, rebuild, reset } = orbit();
    world.setStreaming(false, altitude, target);
    const cancelled = world.readyPromise;
    world.setStreaming(false, altitude);
    world.setStreaming(false, altitude);
    await cancelled;
    expect(rebuild).not.toHaveBeenCalled();
    expect(reset).toHaveBeenCalledTimes(2);
    expect(post.mock.calls.at(-1)?.[0]).toEqual([]);
    expect(world.getTileStats().detailTilesPending).toBe(0);
    world.setStreaming(false, altitude, target);
    await world.readyPromise;
    expect(post.mock.calls.at(-1)?.[0]).not.toEqual([]);
    expect(rebuild).toHaveBeenCalled();
    expect(world.terrainGroup.visible).toBe(false);
    world.dispose();
  });
});
