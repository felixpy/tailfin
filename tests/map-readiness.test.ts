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
import { takeProfile, tileLayout } from '@/world/streaming/tile-layout';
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
  it('releases failed background work and retries the tile on the next pass', async () => {
    const { frame } = atlas();
    const loader = frame.tileLoader;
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
    vi.spyOn(loader, 'peekDemCached').mockReturnValue(new Float32Array([0]));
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
