import { afterEach, describe, expect, it, vi } from 'vitest';
import { uniform } from 'three/tsl';
import { Vector4 } from 'three/webgpu';
import { mapCache } from '@/platform/storage/tiles';
import { createAtlasStreamer } from '@/world/streaming/atlas-streamer';
import { TILE_PX } from '@/world/world-constants';

vi.mock('@/world/world-constants', async (original) => ({
  ...(await original<typeof import('@/world/world-constants')>()),
  BASE_DEM_SIZE: 16,
  MID_DEM_SIZE: 16,
  DETAIL_DEM_SIZE: 16,
  COLOR_CACHE_MAX_ENTRIES: 3,
}));

class Bitmap implements ImageBitmap {
  width = TILE_PX;
  height = TILE_PX;
  close = vi.fn<() => void>();
}

function start() {
  vi.useFakeTimers();
  vi.stubGlobal('window', { setTimeout, clearTimeout });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
  vi.stubGlobal('ImageBitmap', Bitmap);
  const decode = vi.fn<typeof createImageBitmap>().mockImplementation(async () => new Bitmap());
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockImplementation(async () => new Response('png'));
  vi.stubGlobal('fetch', fetch);
  vi.stubGlobal('createImageBitmap', decode);
  const dayCache = vi.spyOn(mapCache, 'getBlob').mockResolvedValue(new Blob(['day']));
  const atlas = createAtlasStreamer({
    initialStreaming: false,
    initialRegion: 'swiss-alps',
    uBaseBounds: uniform(new Vector4()),
    uMidBounds: uniform(new Vector4()),
    uDetailBounds: uniform(new Vector4()),
  });
  return { atlas, load: atlas.orbitImagery, fetch, decode, dayCache };
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Orbital night imagery', () => {
  it('shares wrapped night requests, retains alpha and separates daytime tiles at identical coordinates', async () => {
    const { atlas, load, fetch, decode, dayCache } = start();
    const night = load(8, -181, 96, true);
    expect(load(8, 75, 96, true)).toBe(night);
    const day = load(8, 75, 96);
    const [a, b] = await Promise.all([night, day]);
    expect(a).toBeInstanceOf(Bitmap);
    expect(b).toBeInstanceOf(Bitmap);
    expect(a).not.toBe(b);
    expect(await load(8, 75, 96, false)).toBe(b);
    expect(await load(8, 75, 96, true)).toBe(a);
    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Night_Lights/default/2016-01-01/GoogleMapsCompatible_Level8/8/96/75.png',
      expect.objectContaining({ mode: 'cors', credentials: 'omit' }),
    );
    expect(dayCache).toHaveBeenCalledExactlyOnceWith('sat', 8, 75, 96);
    expect(decode).toHaveBeenCalledWith(
      expect.any(Blob),
      expect.objectContaining({ premultiplyAlpha: 'none' }),
    );
    expect(decode).toHaveBeenCalledWith(
      expect.any(Blob),
      expect.objectContaining({ premultiplyAlpha: 'premultiply' }),
    );
    atlas.dispose();
    expect((a as Bitmap).close).toHaveBeenCalledOnce();
    expect((b as Bitmap).close).toHaveBeenCalledOnce();
  });

  it('limits requests to valid rows at zooms 6 to 8 and closes evicted images', async () => {
    const { atlas, load, fetch } = start();
    for (const [z, x, y] of [
      [5, 0, 0],
      [9, 0, 0],
      [6, 0, 64],
      [7, 0, -1],
      [8, NaN, 1],
    ] as const)
      expect(await load(z, x, y, true)).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    const first = (await load(6, 0, 0, true)) as Bitmap;
    const second = (await load(7, 0, 0, true)) as Bitmap;
    await load(8, 0, 0, true);
    expect(await load(6, 0, 0, true)).toBe(first);
    await load(8, 1, 0, true);
    expect(second.close).toHaveBeenCalledOnce();
    expect(first.close).not.toHaveBeenCalled();
    atlas.dispose();
    expect(first.close).toHaveBeenCalledOnce();
    expect(second.close).toHaveBeenCalledOnce();
  });

  it('returns null on timeouts, missing or malformed tiles and retries without a daytime fallback', async () => {
    const { atlas, load, fetch, decode, dayCache } = start();
    fetch
      .mockImplementationOnce(
        (_url, options) =>
          new Promise((_, reject) => {
            options!.signal!.addEventListener('abort', () => reject(new Error('cancelled')));
          }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockRejectedValueOnce(new Error('offline'));
    const request = () => load(7, 11, 23, true);
    const timeout = request();
    await vi.advanceTimersByTimeAsync(4_400);
    expect(await timeout).toBeNull();
    expect(await request()).toBeNull();
    expect(await request()).toBeNull();
    const invalid = new Bitmap();
    invalid.width = TILE_PX / 2;
    decode.mockRejectedValueOnce(new Error('bad PNG')).mockResolvedValueOnce(invalid);
    expect(await request()).toBeNull();
    expect(await request()).toBeNull();
    expect(invalid.close).toHaveBeenCalledOnce();
    expect(await request()).toBeInstanceOf(Bitmap);
    expect(dayCache).not.toHaveBeenCalled();
    atlas.dispose();
  });

  it('aborts a stale request without losing the replacement for the same tile', async () => {
    const { atlas, load, fetch } = start();
    fetch.mockImplementationOnce(
      (_url, options) =>
        new Promise((_resolve, reject) => {
          options!.signal!.addEventListener('abort', () => reject(new Error('cancelled')));
        }),
    );
    const stale = load(7, 13, 49, true);
    atlas.setGlobalOrigin(42, 22);
    const replacement = load(7, 13, 49, true);
    expect(await stale).toBeNull();
    expect(await replacement).toBeInstanceOf(Bitmap);
    expect(await load(7, 13, 49, true)).toBe(await replacement);
    expect(fetch).toHaveBeenCalledTimes(2);
    atlas.dispose();
  });

  it('closes a bitmap which finishes decoding after disposal', async () => {
    const { atlas, load, decode } = start();
    const late = new Bitmap();
    decode.mockImplementationOnce(async () => {
      atlas.dispose();
      return late;
    });
    expect(await load(6, 1, 2, true)).toBeNull();
    expect(late.close).toHaveBeenCalledOnce();
    expect(await load(6, 1, 2, true)).toBeNull();
  });
});
