import { setImmediate as settleWrites } from 'node:timers/promises';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { factoryFinish } from '@/aircraft/finish';
import { deviceStorage } from '@/platform/storage/usage';
import { storageCatalog } from '@/platform/storage/catalog';
import { preferences, rememberDestination } from '@/platform/storage/preferences';
import { TileDiskCache } from '@/platform/storage/tiles';
import { albumTransaction } from '@/platform/storage/album';
import { readOriginal } from '@/capture/flight-album';
import { coordinatePlace, parseCoordinates } from '@/navigation/global-geocoder';
import { deferred } from './deferred';

afterEach(() => vi.unstubAllGlobals());

function device() {
  const data = new Map<string, string>();
  const store = {
    getItem: (name: string) => data.get(name) ?? null,
    removeItem: (name: string) => data.delete(name),
    setItem: vi.fn<Storage['setItem']>((name: string, value: string) => {
      data.set(name, value);
    }),
  };
  vi.stubGlobal('localStorage', store);
  return { data, store };
}

describe('Device settings', () => {
  it('stores encounter density separately and falls back for invalid levels', () => {
    const { data } = device();
    const [key] = storageCatalog.settings.traffic;
    expect(preferences.traffic.read()).toBe('normal');
    for (const level of ['off', 'low', 'normal', 'high'] as const) {
      preferences.traffic.write(level);
      expect(data.get(key)).toBe(JSON.stringify(level));
      expect(preferences.traffic.read()).toBe(level);
    }
    data.set(key, JSON.stringify('loud'));
    expect(preferences.traffic.read()).toBe('normal');
  });

  it('isolates finish drafts by model and preserves session changes if storage fills up', () => {
    const { data, store } = device();
    const local = preferences.finish('sr22t');
    const other = preferences.finish('a350-1000');
    const custom = {
      ...factoryFinish('sr22t'),
      airline: { text: 'Cloud Coast', visible: true },
      notes: 'private',
    };
    expect(local.write(custom)).toBe(true);
    expect(data.get('tailfin:finish:v1:sr22t')).not.toContain('private');
    expect(other.read()).toEqual(factoryFinish('a350-1000'));
    store.setItem.mockImplementationOnce(() => {
      throw new DOMException('Full', 'QuotaExceededError');
    });
    expect(local.write({ ...custom, livery: 'meridian' })).toBe(false);
    custom.airline.text = 'Later change';
    expect(preferences.finish('sr22t').read()).toMatchObject({
      livery: 'meridian',
      airline: { text: 'Cloud Coast' },
    });
    expect(local.write(factoryFinish('sr22t'))).toBe(true);
    expect(local.read()).toEqual(factoryFinish('sr22t'));
  });
  it('preserves A350 markings and visibility across a saved branded livery', () => {
    device();
    const id = 'a350-1000';
    const slot = preferences.finish(id);
    const custom = {
      livery: 'glacier',
      airline: { text: 'Cloud Coast', visible: true },
      github: { text: 'sky-region', visible: false },
      x: { text: 'sky_watch', visible: true },
    };
    expect(slot.write(custom)).toBe(true);
    expect(slot.write({ ...slot.read(), livery: 'cathay-pacific' })).toBe(true);
    const restored = preferences.finish(id).read();
    expect(restored).toEqual({ ...custom, livery: 'cathay-pacific' });
    expect(slot.write({ ...restored, livery: custom.livery })).toBe(true);
    expect(slot.read()).toEqual(custom);
  });
  it('deduplicates and limits recent visits independently of bookmarks', () => {
    device();
    const site = coordinatePlace(parseCoordinates('48.88,2.29')!);
    preferences.saved.write([site]);
    for (let index = 1; index < 36; index++) rememberDestination({ ...site, id: String(index) });
    rememberDestination({ ...site, id: '19' });
    const ids = preferences.recent.read().map((entry) => entry.id);
    expect(ids).toHaveLength(24);
    expect(ids.slice(0, 2)).toEqual(['19', '35']);
    expect(new Set(ids).size).toBe(ids.length);
    expect(preferences.saved.read()).toEqual([site]);
  });
});

function cacheDevice() {
  const records = new Map<string, Response>();
  const cache = {
    match: vi.fn<(key: string) => Promise<Response | undefined>>(async (key: string) =>
      records.get(key)?.clone(),
    ),
    put: vi.fn<(key: string, value: Response) => Promise<void>>(
      async (key: string, value: Response) => {
        records.set(key, value);
      },
    ),
    keys: vi.fn<() => Promise<string[]>>(async () => Array.from(records.keys())),
    delete: vi.fn<(key: string) => Promise<boolean>>(async (key: string) => records.delete(key)),
  };
  const caches = {
    open: vi.fn<() => Promise<typeof cache>>(async () => cache),
    delete: vi.fn<(key: string) => Promise<boolean>>(async (name: string) => {
      expect(name).toBe('tailfin-earth-tiles-v1');
      records.clear();
      return true;
    }),
  };
  vi.stubGlobal('caches', caches);
  return { records, caches, cache };
}
describe('Tile cache ownership', () => {
  it('clears only the map cache and reopens it on demand', async () => {
    const { caches, records, cache } = cacheDevice();
    const tiles = new TileDiskCache();
    device();
    vi.stubGlobal('indexedDB', new IDBFactory());
    await albumTransaction(true, (_, originals) => originals.put(new Blob(['flight']), 'picture'));
    preferences.finish('a350-1000').write({ ...factoryFinish('a350-1000'), livery: 'glacier' });
    expect(await tiles.getBlob('dem', 13, 1, 2)).toBeNull();
    tiles.putBlob('dem', 13, 1, 2, new Blob([]));
    tiles.putBlob('sat', 13, 1, 2, new Blob(['a'], { type: 'image/webp' }));
    tiles.putBlob('dem', 13, 1, 2, new Blob(['b']));
    await vi.waitFor(() => expect(cache.put).toHaveBeenCalledTimes(2));
    expect(await tiles.usage(new AbortController().signal)).toEqual({ count: 2, bytes: 2 });
    expect(await (await tiles.getBlob('sat', 13, 1, 2))?.text()).toBe('a');
    expect(await (await tiles.getBlob('dem', 13, 1, 2))?.text()).toBe('b');
    const first = tiles.clear();
    expect(tiles.clear()).toBe(first);
    tiles.putBlob('sat', 13, 1, 2, new Blob(['during clear']));
    expect(await first).toBe(true);
    expect(caches.delete).toHaveBeenCalledOnce();
    expect(records.size).toBe(0);
    expect(await tiles.usage(new AbortController().signal)).toEqual({ count: 0, bytes: 0 });
    expect(caches.open).toHaveBeenCalledTimes(2);
    expect(preferences.finish('a350-1000').read().livery).toBe('glacier');
    expect(await (await readOriginal('picture')).text()).toBe('flight');
  });
  it('prunes oldest entries down to a low watermark after a write batch', async () => {
    const { records, cache } = cacheDevice();
    const { maxEntries, pruneInterval, retainFraction } = storageCatalog.tiles;
    const tiles = new TileDiskCache();
    const response = new Response();
    for (let index = 0; index < maxEntries; index++) records.set(String(index), response);
    for (let i = 0; i < pruneInterval; i++) tiles.putBlob('sat', 13, i, 0, new Blob(['map']));
    await vi.waitFor(() => expect(cache.delete).toHaveBeenCalled());
    expect(records.size).toBe(Math.floor(maxEntries * retainFraction));
    expect(records.has('0')).toBe(false);
    expect(await (await tiles.getBlob('sat', 13, pruneInterval - 1, 0))?.text()).toBe('map');
  });
  it('makes room once for concurrent quota failures below the entry limit', async () => {
    const { records, cache } = cacheDevice();
    const tiles = new TileDiskCache();
    const response = new Response();
    for (let i = 0; i < 20; i++) records.set(String(i), response);
    const error = new DOMException('Full', 'QuotaExceededError');
    cache.put.mockRejectedValueOnce(error).mockRejectedValueOnce(error);
    tiles.putBlob('sat', 13, 1, 0, new Blob(['a']));
    tiles.putBlob('dem', 13, 2, 0, new Blob(['b']));

    await vi.waitFor(() => expect(cache.delete).toHaveBeenCalled());
    expect(cache.keys).toHaveBeenCalledOnce();
    expect(records.size).toBe(Math.floor(20 * storageCatalog.tiles.retainFraction));
    expect(records.has('0')).toBe(false);
    expect(records.has('19')).toBe(true);

    tiles.putBlob('sat', 13, 3, 0, new Blob(['new']));
    await vi.waitFor(() => expect(cache.put).toHaveBeenCalledTimes(3));
    expect(await (await tiles.getBlob('sat', 13, 3, 0))?.text()).toBe('new');
  });
  it('does not evict twice when a concurrent quota failure arrives after pruning', async () => {
    const { records, cache } = cacheDevice();
    const tiles = new TileDiskCache();
    for (let i = 0; i < 20; i++) records.set(String(i), new Response());
    const error = new DOMException('Full', 'QuotaExceededError');
    const late = deferred<void>();
    cache.put.mockRejectedValueOnce(error).mockReturnValueOnce(late.promise);
    tiles.putBlob('sat', 13, 1, 0, new Blob(['a']));
    tiles.putBlob('dem', 13, 2, 0, new Blob(['b']));
    await settleWrites();
    expect(cache.delete).toHaveBeenCalled();
    late.reject(error);
    await settleWrites();
    expect(cache.keys).toHaveBeenCalledOnce();
    expect(records.size).toBe(Math.floor(20 * storageCatalog.tiles.retainFraction));
  });
  it('uses a pending entry count to make room when a write hits the quota', async () => {
    const { records, cache } = cacheDevice();
    const { pruneInterval, retainFraction } = storageCatalog.tiles;
    const tiles = new TileDiskCache();
    const pending = deferred<string[]>();
    cache.keys.mockReturnValueOnce(pending.promise);
    const blob = new Blob(['map']);
    for (let i = 0; i < pruneInterval; i++) tiles.putBlob('sat', 13, i, 0, blob);
    await settleWrites();
    expect(cache.keys).toHaveBeenCalledOnce();

    cache.put.mockRejectedValueOnce(new DOMException('Full', 'QuotaExceededError'));
    tiles.putBlob('dem', 13, 0, 0, blob);
    await settleWrites();
    pending.resolve([...records.keys()]);
    await settleWrites();
    expect(cache.keys).toHaveBeenCalledOnce();
    expect(records.size).toBe(Math.floor(pruneInterval * retainFraction));
  });
  it('ignores a late quota error after the entry limit already triggered eviction', async () => {
    const { records, cache } = cacheDevice();
    const { maxEntries, pruneInterval, retainFraction } = storageCatalog.tiles;
    const tiles = new TileDiskCache();
    const response = new Response();
    for (let i = 0; i < maxEntries; i++) records.set(String(i), response);
    const late = deferred<void>();
    cache.put.mockReturnValueOnce(late.promise);
    const blob = new Blob(['map']);
    tiles.putBlob('dem', 13, 0, 0, blob);
    for (let i = 0; i < pruneInterval; i++) tiles.putBlob('sat', 13, i, 0, blob);
    await settleWrites();
    expect(records.size).toBe(Math.floor(maxEntries * retainFraction));

    late.reject(new DOMException('Full', 'QuotaExceededError'));
    await settleWrites();
    expect(cache.keys).toHaveBeenCalledOnce();
    expect(records.size).toBe(Math.floor(maxEntries * retainFraction));
  });
  it('keeps cached tiles on unrelated write failures', async () => {
    const { records, cache } = cacheDevice();
    records.set('existing', new Response());
    cache.put.mockRejectedValueOnce(new DOMException('Denied', 'SecurityError'));
    new TileDiskCache().putBlob('dem', 10, 9, 8, new Blob(['x']));
    await vi.waitFor(() => expect(cache.put).toHaveBeenCalledOnce());
    expect(cache.keys).not.toHaveBeenCalled();
    expect(records.has('existing')).toBe(true);
  });
  it('survives a quota error, a cache read failure or a locked-down browser', async () => {
    const { caches, cache } = cacheDevice();
    const tiles = new TileDiskCache();
    cache.put.mockRejectedValueOnce(new Error('quota'));
    cache.match.mockRejectedValueOnce(new Error('denied'));
    cache.keys.mockRejectedValueOnce(new Error('denied'));
    caches.delete.mockRejectedValueOnce(new Error('denied'));
    tiles.putBlob('dem', 10, 9, 8, new Blob(['x']));
    expect(await tiles.getBlob('dem', 10, 9, 8)).toBeNull();
    expect(await tiles.usage(new AbortController().signal)).toBeNull();
    expect(await tiles.clear()).toBe(false);
    vi.stubGlobal('caches', undefined);
    const unavailable = new TileDiskCache();
    expect(await unavailable.usage(new AbortController().signal)).toBeNull();
    expect(await unavailable.getBlob('dem', 10, 9, 8)).toBeNull();
    unavailable.putBlob('dem', 10, 9, 8, new Blob(['x']));
  });
});
describe('Album compatibility', () => {
  it('works when database enumeration is denied and rejects a newer incompatible schema', async () => {
    const db = new IDBFactory();
    vi.stubGlobal('indexedDB', db);
    vi.spyOn(indexedDB, 'databases').mockRejectedValue(new Error('Restricted'));
    await albumTransaction(true, (_, store) => store.add(new Blob(['original']), 'id'));
    expect(await (await readOriginal('id')).text()).toBe('original');
    const newer = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('tailfin-photos', 2);
      request.addEventListener('success', () => resolve(request.result));
      request.addEventListener('error', () => reject(new Error('upgrade failed')));
    });
    newer.close();
    await expect(readOriginal('id')).rejects.toMatchObject({ name: 'VersionError' });
  });
  it('reports an upgrade blocked by another tab and closes any late connection', async () => {
    const request = new EventTarget();
    const close = vi.fn<() => void>();
    vi.stubGlobal('indexedDB', {
      open: () => {
        queueMicrotask(() => request.dispatchEvent(new Event('blocked')));
        return Object.assign(request, { result: { close } });
      },
    });
    await expect(readOriginal('test')).rejects.toThrow('Album is busy');
    request.dispatchEvent(new Event('success'));
    expect(close).toHaveBeenCalledOnce();
  });
});
describe('On-demand storage measurements', () => {
  it('excludes unrelated keys, counts older entries and only forgets recent locations', () => {
    const { data } = device();
    data.set('unrelated', 'y'.repeat(4000));
    expect(deviceStorage.settings()).toEqual({ settings: 0, recent: 0, visits: 0 });
    data.set('skyborne-atlas:language', '"fr"');
    const named = coordinatePlace(parseCoordinates('-23,44')!);
    rememberDestination(named);
    data.set('skyborne-atlas:recent', '[]');
    const before = deviceStorage.settings();
    expect(before.settings).toEqual(2 * ('skyborne-atlas:language'.length + 4));
    expect(before.recent).toBeGreaterThan(40);
    expect(before.visits).toBe(1);
    expect(deviceStorage.clearRecent()).toBe(true);
    expect(deviceStorage.settings()).toEqual({ settings: before.settings, recent: 0, visits: 0 });
    expect(data.has('unrelated')).toBe(true);
    vi.stubGlobal('localStorage', undefined);
    expect(deviceStorage.settings()).toMatchObject({ recent: null, settings: null });
    expect(deviceStorage.clearRecent()).toBe(false);
  });
  it('retains history if a browser refuses removal and does not clear unrelated records', () => {
    const { data, store } = device();
    const place = coordinatePlace(parseCoordinates('63.42,10.39')!);
    rememberDestination(place);
    preferences.saved.write([place]);
    const before = new Map(data);
    vi.spyOn(store, 'removeItem').mockImplementation(() => {
      throw new DOMException('Denied', 'SecurityError');
    });
    expect(deviceStorage.clearRecent()).toBe(false);
    expect(preferences.recent.read()).toEqual([place]);
    expect(data).toEqual(before);
  });
  it('reports original and thumbnail bytes without loading an image and handles a denied database', async () => {
    vi.stubGlobal('indexedDB', new IDBFactory());
    const controller = new AbortController();
    await albumTransaction(true, (photos, originals) => {
      photos.add({ id: 'a', thumbnail: new Blob(['abc']) });
      photos.add({ id: 'without-thumbnail' });
      return originals.add(new Blob(['12345']), 'a');
    });
    expect(await deviceStorage.album(controller.signal)).toEqual({ bytes: 8, count: 1 });
    controller.abort();
    expect(await deviceStorage.album(controller.signal)).toBeNull();
    vi.stubGlobal('indexedDB', undefined);
    expect(await deviceStorage.album(new AbortController().signal)).toBeNull();
  });
  it('includes legacy map bodies, supports cancellation and honors cache ownership', async () => {
    const { records } = cacheDevice();
    const controller = new AbortController();
    records.set('legacy', new Response('older tile'));
    expect(await deviceStorage.tiles(controller.signal)).toEqual({ bytes: 10, count: 1 });
    controller.abort();
    expect(await deviceStorage.tiles(controller.signal)).toBeNull();
    expect(await deviceStorage.clearTiles()).toBe(true);
  });
});
