import { afterEach, describe, expect, it, vi } from 'vitest';
import { CanvasTexture, DataTexture } from 'three/webgpu';
import {
  prepareAtlasSnapshot,
  resolveCoverage,
  waitForLayer,
} from '@/world/streaming/capture-coverage';
import * as cascades from '@/world/streaming/cascade-state';
import { createGlobalGeoTransform } from '@/world/geo-math';
import { createCascadePumper } from '@/world/streaming/cascade-pump';
import { MISSING_RETRY_MS } from '@/world/streaming/tile-retry';
import { RealEarthTileLoader } from '@/world/streaming/tile-streamer';
import { collectDetailTileJobs } from '@/world/streaming/tile-scheduler';
import { detailProfile, takeProfile, tileLayout } from '@/world/streaming/tile-layout';
import { MAX_CONCURRENT_REQUESTS } from '@/world/world-constants';
import { mapCache } from '@/platform/storage/tiles';
import type { AtlasBackingBuffers } from '@/world/streaming/atlas-buffers';

const geo = createGlobalGeoTransform(44.525, -110.838);
const layout = tileLayout(geo, takeProfile(3450));

function clock() {
  vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout', 'Date'] });
  vi.stubGlobal('window', { setTimeout, clearTimeout });
}

function network() {
  clock();
  const ctx = {
    clearRect() {},
    drawImage() {},
    getImageData: () => ({ data: new Uint8ClampedArray(256 * 256 * 4) }),
  };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
  vi.stubGlobal('createImageBitmap', async () => ({ close() {} }));
  const fetchTile = vi.fn<typeof fetch>(async () => new Response('tile'));
  vi.stubGlobal('fetch', fetchTile);
  return { loader: new RealEarthTileLoader(), fetchTile };
}

function atlas() {
  const image = { width: 256, height: 256 } as HTMLCanvasElement;
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
  const tileLoader = new RealEarthTileLoader();
  vi.spyOn(tileLoader, 'getDemCached').mockReturnValue(new Float32Array([1024]));
  vi.spyOn(tileLoader, 'getColorCached').mockReturnValue(image);
  const slot = (id: cascades.CascadeId, windowMeters: number) =>
    ({
      id,
      windowMeters,
      targetCenterX: 0,
      targetCenterZ: 0,
      generation: 9,
      ready: true,
      dirty: false,
      colorDirty: false,
      stagingRequested: false,
      demTex: new DataTexture(),
      colorTex: new CanvasTexture(image),
    }) as cascades.CascadeSlot;
  const rebuild = vi.spyOn(cascades, 'rebuildCascadeSynchronously').mockImplementation((layer) => {
    layer.demTex.needsUpdate = true;
    layer.colorTex.needsUpdate = true;
  });
  const frame = {
    geo,
    layout,
    tileLoader,
    buffers: {} as AtlasBackingBuffers,
    farSlot: slot('far', 26000),
    midSlot: slot('mid', 12000),
    detailSlot: slot('detail', 3450),
    current: () => true,
    pending: () => 0,
  };
  return { frame, rebuild };
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Map readiness before the shutter opens', () => {
  it('keeps clean layers and commits dirty and staged layers before recording the versions', async () => {
    const { frame, rebuild } = atlas();
    const initial = await prepareAtlasSnapshot(frame);
    expect(rebuild).not.toHaveBeenCalled();
    expect(initial.detailZoom).toBe(layout.detailColor);
    frame.midSlot.colorDirty = true;
    const captured = await prepareAtlasSnapshot({ ...frame, staging: frame.detailSlot });
    expect(rebuild.mock.calls.map(([layer]) => layer.id)).toEqual(['mid', 'detail']);
    expect(captured.atlasVersion.split('/')[0]).toBe(initial.atlasVersion.split('/')[0]);
    expect(captured.atlasVersion.split('/').slice(1)).not.toEqual(
      initial.atlasVersion.split('/').slice(1),
    );
  });
  it('discards a late generation change or a newly queued tile before committing', async () => {
    const { frame, rebuild } = atlas();
    frame.detailSlot.ready = false;
    const capture = prepareAtlasSnapshot(frame);
    frame.detailSlot.generation++;
    await expect(capture).rejects.toThrow('Flight moved');
    await expect(prepareAtlasSnapshot({ ...frame, pending: () => 1 })).rejects.toThrow(
      'Map changed before render',
    );
    expect(rebuild).not.toHaveBeenCalled();
  });
  it('rebuilds all three resolutions together when one tile was repaired', async () => {
    const { frame, rebuild } = atlas();
    vi.mocked(frame.tileLoader.getColorCached).mockReturnValueOnce(undefined);
    const load = vi.spyOn(frame.tileLoader, 'loadColorTile').mockResolvedValue(null);
    const result = await prepareAtlasSnapshot(frame);
    expect(load).toHaveBeenCalledOnce();
    expect(rebuild.mock.calls.map(([layer]) => layer.id)).toEqual(['far', 'mid', 'detail']);
    expect(result.imagery).toBeGreaterThan(0);
  });
  it('stops after three failed repairs and blocks a late retry after a move', async () => {
    clock();
    const { frame } = atlas();
    const { farSlot, midSlot, detailSlot, tileLoader } = frame;
    const color = vi.mocked(tileLoader.getColorCached);
    const load = vi.spyOn(tileLoader, 'loadColorTile').mockImplementation(async () => {
      color.mockReturnValueOnce(undefined);
      return null;
    });
    color.mockReturnValueOnce(undefined);
    const repair = (valid: () => boolean) =>
      resolveCoverage(geo, layout, farSlot, midSlot, detailSlot, tileLoader, valid);
    await Promise.all([
      expect(repair(() => true)).rejects.toThrow(
        /Incomplete map at \d+\/\d+\/\d+ \(0 DEM, 1 imagery\)/,
      ),
      vi.advanceTimersByTimeAsync(1100),
    ]);
    expect(load).toHaveBeenCalledTimes(3);
    color.mockReturnValueOnce(undefined);
    const current = vi.fn<() => boolean>().mockReturnValueOnce(true).mockReturnValue(false);
    await expect(repair(current)).rejects.toThrow('Capture cancelled');
    expect(load).toHaveBeenCalledTimes(3);
  });
  it('releases the cruise view after one network wave while later tiles are still loading', async () => {
    clock();
    const { frame, rebuild } = atlas();
    const { farSlot, detailSlot, tileLoader } = frame;
    vi.mocked(tileLoader.getColorCached).mockReturnValue(undefined);
    vi.mocked(tileLoader.getDemCached).mockReturnValue(undefined);
    const profile = detailProfile(12_000);
    const cruise = tileLayout(geo, profile);
    farSlot.windowMeters = 220_000;
    detailSlot.windowMeters = profile.window;
    const pump = createCascadePumper({
      ...frame,
      getGeo: () => geo,
      getActiveEpoch: () => 1,
      isDisposed: () => false,
      getLayout: () => cruise,
      cancelStagingForSlot: () => {},
    });
    let count = 0;
    const later = new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 100));
    const delay = <T>(result: T): Promise<T | null> =>
      ++count <= MAX_CONCURRENT_REQUESTS ? Promise.resolve(result) : later;
    const image = { width: 256, height: 256 } as HTMLCanvasElement;
    const imagery = vi.spyOn(tileLoader, 'loadColorTile').mockImplementation(() => delay(image));
    const elevations = vi
      .spyOn(tileLoader, 'loadDemTile')
      .mockImplementation(() => delay(new Float32Array([400])));
    const ready = vi.fn<() => void>();
    const preload = pump.preloadOriginAsync(1, 0, -1).then(ready);
    await vi.advanceTimersByTimeAsync(1);
    expect(ready).toHaveBeenCalledOnce();
    const first = imagery.mock.calls.slice(0, MAX_CONCURRENT_REQUESTS / 2).map(([, z]) => z);
    expect(first.filter((z) => z === cruise.far - 1)).toHaveLength(9);
    expect(first.filter((z) => z === cruise.far)).toHaveLength(3);
    expect(imagery.mock.calls[12]?.[1]).toBe(cruise.mid);
    const middle = (calls: typeof imagery.mock.calls) =>
      calls
        .filter(([, z]) => z === cruise.mid)
        .map(([, , x, y]) => `${x}/${y}`)
        .toSorted();
    expect(middle(elevations.mock.calls)).toEqual(middle(imagery.mock.calls));
    const fringe = imagery.mock.calls.findIndex(([, z]) => z === cruise.mid - 1);
    expect(fringe).toBeGreaterThanOrEqual(first.length + 4);
    expect(fringe).toBeLessThan(MAX_CONCURRENT_REQUESTS);
    expect(rebuild.mock.calls.map(([slot]) => slot.id)).toEqual(['far', 'mid']);
    expect(pump.stats.farTilesPending).toBeGreaterThan(0);
    expect(pump.stats.detailTilesPending).toBeGreaterThan(0);
    await preload;
    await vi.advanceTimersByTimeAsync(100);
    expect(pump.stats.farTilesPending + pump.stats.detailTilesPending).toBe(0);
    pump.dispose();
  });

  it('starts near-ground imagery and the horizon together and reuses a cached approach', async () => {
    clock();
    const { frame, rebuild } = atlas();
    const { detailSlot, tileLoader } = frame;
    vi.mocked(tileLoader.getColorCached).mockReturnValue(undefined);
    vi.mocked(tileLoader.getDemCached).mockReturnValue(undefined);
    const profile = detailProfile(525);
    const approach = tileLayout(geo, profile);
    detailSlot.windowMeters = profile.window;
    detailSlot.targetCenterZ = -profile.bias;
    const pump = createCascadePumper({
      ...frame,
      getGeo: () => geo,
      getActiveEpoch: () => 1,
      isDisposed: () => false,
      getLayout: () => approach,
      cancelStagingForSlot: () => {},
    });
    const image = { width: 256, height: 256 } as HTMLCanvasElement;
    const requests: number[] = [];
    vi.spyOn(tileLoader, 'loadColorTile').mockImplementation(async (_, zoom) => {
      requests.push(zoom);
      return image;
    });
    vi.spyOn(tileLoader, 'loadDemTile').mockImplementation(async () => {
      requests.push(0);
      return new Float32Array([400]);
    });
    await pump.preloadOriginAsync(1, 0, -1);
    const initial = requests.slice(0, MAX_CONCURRENT_REQUESTS);
    expect(initial).toContain(approach.detailColor);
    expect(initial).toContain(approach.far - 1);
    expect(rebuild.mock.calls.map(([slot]) => slot.id)).toContain('detail');
    vi.mocked(tileLoader.getColorCached).mockReturnValue(image);
    vi.mocked(tileLoader.getDemCached).mockReturnValue(new Float32Array([400]));
    requests.length = 0;
    rebuild.mockClear();
    detailSlot.colorDirty = false;
    await pump.preloadOriginAsync(1, 0, -1);
    expect(requests).toEqual([]);
    expect(rebuild.mock.calls.map(([slot]) => slot.id)).toEqual(['far', 'mid', 'detail']);
    pump.dispose();
  });

  it('defers fine imagery until the in-flight bathymetry lands without occupying a download slot', async () => {
    const bytes = new Uint8ClampedArray(256 * 256 * 4);
    for (let i = 0; i < bytes.length; i += 4) bytes[i] = 116;
    const mock = { clearRect() {}, drawImage() {}, getImageData: () => ({ data: bytes }) };
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => mock }) });
    vi.stubGlobal('createImageBitmap', async () => ({ close() {} }));
    const source = vi.spyOn(mapCache, 'getBlob').mockResolvedValue(new Blob(['tile']));
    const loader = new RealEarthTileLoader();
    const dem = loader.loadDemTile(geo, 10, 118, 320, 1000);
    const fetcher = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetcher);
    source.mockResolvedValue(null);
    const image = loader.loadColorTile(geo, 14, 1896, 5126, 1000);
    expect(source).toHaveBeenCalledTimes(1);
    expect((await dem)?.[0]).toBe(-3072);
    expect(await image).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
    loader.dispose();
  });

  it('keeps parent imagery over deep water without suppressing coasts or explicit captures', async () => {
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
    vi.stubGlobal('createImageBitmap', async () => ({ close() {} }));
    const loader = new RealEarthTileLoader();
    const sea = new Float32Array(256 * 256).fill(-3200);
    const coast = sea.slice();
    coast[0] = 1;
    const height = vi
      .spyOn(loader, 'peekDemCached')
      .mockImplementation((z) => (z === 10 ? sea : undefined));
    const disk = vi.spyOn(mapCache, 'getBlob').mockResolvedValue(null);
    expect(loader.isDeepWater(14, 1896, 5126)).toBe(true);
    expect(height).toHaveBeenCalledWith(10, 118, 320);
    expect(loader.isDeepWater(13, 948, 2563)).toBe(false);
    await expect(loader.loadColorTile(geo, 14, 1896, 5126, 1000)).resolves.toBeNull();
    disk.mockResolvedValue(new Blob(['tile']));
    await expect(
      loader.loadColorTile(geo, 14, 1896, 5126, 1000, false, true),
    ).resolves.toBeTruthy();
    height.mockReturnValue(coast);
    expect(loader.isDeepWater(14, 1896, 5126)).toBe(false);
    height.mockReturnValue(undefined);
    expect(loader.isDeepWater(14, 1896, 5126)).toBe(false);
    height.mockReturnValue(sea);
    vi.spyOn(loader, 'isFallbackDem').mockReturnValue(true);
    expect(loader.isDeepWater(14, 1896, 5126)).toBe(false);
    loader.dispose();
  });

  it('reprioritizes a camera cut without restarting in-flight work or starving the earlier queue', async () => {
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
    vi.stubGlobal('createImageBitmap', async () => ({ close() {} }));
    const disk = vi.spyOn(mapCache, 'getBlob').mockResolvedValue(new Blob(['tile']));
    const loader = new RealEarthTileLoader();
    const count = MAX_CONCURRENT_REQUESTS + 14;
    const image = (x: number) => loader.loadColorTile(geo, 11, x, 11, 1000);
    const requests = Array.from({ length: count }, (_, x) => image(x));
    expect(disk).toHaveBeenCalledTimes(MAX_CONCURRENT_REQUESTS);
    expect(image(count - 1)).toBe(requests.at(-1));
    loader.prioritize(Array.from({ length: 10 }, (_, i) => ({ z: 11, x: count - 1 - i, y: 11 })));
    await Promise.all(requests);
    const order = disk.mock.calls.map(([, , x]) => x);
    expect(order).toHaveLength(count);
    expect(order.slice(0, MAX_CONCURRENT_REQUESTS)).toEqual(
      Array.from({ length: MAX_CONCURRENT_REQUESTS }, (_, i) => i),
    );
    const moved = Math.floor(MAX_CONCURRENT_REQUESTS / 4);
    expect(order.slice(MAX_CONCURRENT_REQUESTS)).toEqual([
      ...Array.from({ length: moved }, (_, i) => count - 1 - i),
      ...Array.from({ length: 14 - moved }, (_, i) => MAX_CONCURRENT_REQUESTS + i),
    ]);
    loader.dispose();
  });

  it('reprioritizes queued tiles after recentering while regular passes skip pending downloads', async () => {
    const { frame } = atlas();
    const { loader } = network();
    const slot = frame.detailSlot;
    slot.activeCenterX = slot.activeCenterZ = 0;
    slot.activeRect = cascades.createRectFromCenter(0, 0, slot.windowMeters);
    const pump = createCascadePumper({
      ...frame,
      tileLoader: loader,
      getGeo: () => geo,
      getActiveEpoch: () => 1,
      isDisposed: () => false,
      getLayout: () => layout,
      cancelStagingForSlot: () => {},
    });
    const prioritize = vi.spyOn(loader, 'prioritize');
    const jobs = () => collectDetailTileJobs(geo, 0, 0, 1, 0, slot.windowMeters, loader, layout);
    const first = jobs();
    pump.pumpCascade(slot, 0, 0, 1, 0, 1, false);
    const pending = pump.stats.detailTilesPending;
    expect(jobs()).not.toContainEqual(first[0]);
    pump.pumpCascade(slot, 0, 0, 1, 0, 1, true);
    expect(prioritize).toHaveBeenCalledExactlyOnceWith(first);
    expect(pump.stats.detailTilesPending).toBe(pending);
    await loader.drain();
    pump.dispose();
    loader.dispose();
  });

  it('releases failed background work and retries the tile on the next pass', async () => {
    const { frame } = atlas();
    const loader = frame.tileLoader;
    vi.mocked(loader.getColorCached).mockReturnValue(undefined);
    vi.mocked(loader.getDemCached).mockReturnValue(undefined);
    const pump = createCascadePumper({
      ...frame,
      getGeo: () => geo,
      getActiveEpoch: () => 1,
      isDisposed: () => false,
      getLayout: () => layout,
      cancelStagingForSlot: () => {},
    });
    const failure = new Error('Image unavailable');
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const image = { width: 256, height: 256 } as HTMLCanvasElement;
    const fetchTile = vi
      .spyOn(loader, 'loadColorTile')
      .mockRejectedValueOnce(failure)
      .mockResolvedValue(image);
    vi.spyOn(loader, 'loadDemTile').mockResolvedValue(null);
    const schedule = () => pump.pumpCascade(frame.detailSlot, 0, 0, 1, 0, 0.5, false);
    schedule();
    const count = fetchTile.mock.calls.length;
    expect(count).toBeGreaterThan(0);
    schedule();
    expect(fetchTile).toHaveBeenCalledTimes(count);
    await vi.waitFor(() => expect(pump.stats.detailTilesPending).toBe(0));
    expect(errors).toHaveBeenCalledExactlyOnceWith('Terrain tile batch failed', failure);
    schedule();
    await vi.waitFor(() => expect(pump.stats.detailTilesPending).toBe(0));
    expect(fetchTile).toHaveBeenCalledTimes(count * 2);
    expect(pump.stats.detailTilesLoaded).toBe(count * 2 - 1);
    pump.dispose();
  });

  it('retries a detail tile after a transient failure and caches the recovered image', async () => {
    const { loader, fetchTile } = network();
    fetchTile.mockResolvedValueOnce(new Response(null, { status: 503 }));
    const z = layout.detailColor;
    const load = () => loader.loadColorTile(geo, z, 10, 20, 6500);
    expect(await load()).toBeNull();
    vi.advanceTimersByTime(MISSING_RETRY_MS - 1);
    expect(await load()).toBeNull();
    expect(fetchTile).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(1);
    const image = await load();
    expect(image).not.toBeNull();
    expect(await load()).toBe(image);
    expect(fetchTile).toHaveBeenCalledTimes(2);
    loader.dispose();
  });

  it('backs off both failed elevation sources and decodes the next successful response', async () => {
    const { loader, fetchTile } = network();
    const load = () => loader.loadDemTile(geo, layout.detail, 10, 20, 6500);
    fetchTile.mockImplementation(async () => new Response(null, { status: 503 }));
    expect(await load()).toBeNull();
    vi.advanceTimersByTime(MISSING_RETRY_MS);
    expect(await load()).toBeNull();
    expect(fetchTile).toHaveBeenCalledTimes(4);
    fetchTile.mockImplementation(async () => new Response('tile'));
    vi.advanceTimersByTime(2 * MISSING_RETRY_MS - 1);
    expect(await load()).toBeNull();
    vi.advanceTimersByTime(1);
    const heights = await load();
    expect(heights).toBeInstanceOf(Float32Array);
    expect(await load()).toBe(heights);
    expect(fetchTile).toHaveBeenCalledTimes(5);
    loader.dispose();
  });

  it.each([
    [429, '120', 120_000],
    [503, new Date('2026-01-01T00:02:00Z').toUTCString(), 120_000],
    [404, '', 300_000],
  ] as const)(
    'respects the cooldown for HTTP %i even when the alternate host fails',
    async (status, retryAfter, delay) => {
      const { loader, fetchTile } = network();
      vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
      fetchTile
        .mockResolvedValueOnce(
          new Response(null, { status, headers: { 'Retry-After': retryAfter } }),
        )
        .mockRejectedValueOnce(new Error('Offline'));
      const load = () => loader.loadColorTile(geo, 14, 10, 20, 6500);
      expect(await load()).toBeNull();
      vi.advanceTimersByTime(delay - 1);
      expect(await load()).toBeNull();
      expect(fetchTile).toHaveBeenCalledTimes(2);
      vi.advanceTimersByTime(1);
      expect(await load()).not.toBeNull();
      loader.dispose();
    },
  );

  it('lets capture repair a transient failure but still observes a server cooldown', async () => {
    const { loader, fetchTile } = network();
    fetchTile
      .mockRejectedValueOnce(new Error('Offline'))
      .mockResolvedValueOnce(
        new Response(null, { status: 429, headers: { 'Retry-After': '120' } }),
      );
    const load = (force: boolean) =>
      loader.loadColorTile(geo, layout.detailColor, 10, 20, 6500, false, force);
    expect(await load(false)).toBeNull();
    expect(await load(true)).toBeNull();
    expect(await load(true)).toBeNull();
    expect(fetchTile).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(120_000);
    expect(await load(true)).not.toBeNull();
    expect(fetchTile).toHaveBeenCalledTimes(3);
    loader.dispose();
  });

  it('allows first attempts and retries to progress together when nearby imagery stays down', async () => {
    const { loader, fetchTile } = network();
    vi.spyOn(loader, 'getDemCached').mockReturnValue(new Float32Array([0]));
    const jobs = () => collectDetailTileJobs(geo, 0, 0, 1, 0, 3450, loader, layout);
    const first = jobs();
    fetchTile.mockImplementation(async () => new Response(null, { status: 503 }));
    await Promise.all(first.map(({ z, x, y }) => loader.loadColorTile(geo, z, x, y, 6500)));
    vi.advanceTimersByTime(MISSING_RETRY_MS);
    const next = jobs();
    const retries = next.filter((job) =>
      first.some((prev) => prev.z === job.z && prev.x === job.x && prev.y === job.y),
    );
    expect(next).toHaveLength(first.length);
    expect(retries.length).toBeGreaterThan(0);
    expect(retries.length).toBeLessThan(next.length);
    loader.dispose();
  });

  it('waits for a retried layer and reports the exact missing count on timeout', async () => {
    clock();
    let missing = 1;
    const repair = vi.fn<() => void>(() => {
      missing = 0;
    });
    const ready = waitForLayer('building', () => missing, repair);
    await vi.advanceTimersByTimeAsync(4100);
    await ready;
    expect(repair).toHaveBeenCalledOnce();
    const retry = vi.fn<() => void>();
    await Promise.all([
      expect(waitForLayer('surface', () => 2, retry)).rejects.toThrow('Missing 2 surface tile(s)'),
      vi.advanceTimersByTimeAsync(30100),
    ]);
    expect(retry).toHaveBeenCalledTimes(3);
  });
});
