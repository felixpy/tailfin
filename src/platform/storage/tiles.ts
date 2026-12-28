import { storageCatalog } from './catalog';
const policy = storageCatalog.tiles;

export type TileCacheKind = 'dem' | 'sat';
type PruneReason = 'count' | 'quota';

function buildCacheUrl(kind: TileCacheKind, z: number, x: number, y: number): string {
  const layer = kind === 'sat' ? 'sat-native' : kind;
  return `${policy.origin}/${layer}/${z}/${x}/${y}`;
}

export class TileDiskCache {
  private cachePromise: Promise<Cache | null> | null = null;
  private disabled = false;
  private clearing: Promise<boolean> | null = null;
  private writesSincePrune = 0;
  private activePrune: PruneReason | null = null;
  private evictionVersion = 0;

  private async open(): Promise<Cache | null> {
    try {
      return await globalThis.caches.open(policy.name);
    } catch {
      this.disabled = true;
      return null;
    }
  }

  private getCache(): Promise<Cache | null> {
    if (this.disabled || this.clearing) return Promise.resolve(null);
    return (this.cachePromise ??= this.open());
  }

  async usage(signal: AbortSignal): Promise<{ count: number; bytes: number } | null> {
    try {
      const cache = await this.getCache();
      if (!cache || signal.aborted) return null;
      const keys = await cache.keys();
      let next = 0,
        bytes = 0,
        count = 0;
      async function scan(bucket: Cache) {
        while (!signal.aborted) {
          const key = keys[next++];
          if (!key) return;
          const response = await bucket.match(key);
          if (!response) continue;
          const size = Number(response.headers.get('X-Tailfin-Bytes'));
          bytes += Number.isSafeInteger(size) && size > 0 ? size : (await response.blob()).size;
          count++;
        }
      }
      await Promise.all(Array.from({ length: Math.min(keys.length, 8) }, () => scan(cache)));
      return signal.aborted ? null : { count, bytes };
    } catch {
      return null;
    }
  }

  clear(): Promise<boolean> {
    return (this.clearing ??= (async () => {
      try {
        await this.cachePromise;
        await globalThis.caches.delete(policy.name);
        this.cachePromise = null;
        this.disabled = false;
        this.writesSincePrune = 0;
        return true;
      } catch {
        return false;
      } finally {
        this.clearing = null;
      }
    })());
  }

  async getBlob(kind: TileCacheKind, z: number, x: number, y: number): Promise<Blob | null> {
    const cache = await this.getCache();
    if (!cache) return null;
    try {
      const response = await cache.match(buildCacheUrl(kind, z, x, y));
      if (!response) return null;
      return await response.blob();
    } catch {
      return null;
    }
  }

  putBlob(kind: TileCacheKind, z: number, x: number, y: number, blob: Blob): void {
    if (this.disabled || blob.size === 0) return;
    void this.writeAndMaybePrune(kind, z, x, y, blob);
  }

  private async writeAndMaybePrune(
    kind: TileCacheKind,
    z: number,
    x: number,
    y: number,
    blob: Blob,
  ): Promise<void> {
    const cache = await this.getCache();
    if (!cache) return;
    const url = buildCacheUrl(kind, z, x, y);
    const evictionVersion = this.evictionVersion;
    try {
      const response = new Response(blob, {
        headers: {
          'Content-Type': blob.type || 'application/octet-stream',
          'X-Tailfin-Bytes': String(blob.size),
        },
      });
      await cache.put(url, response);
      this.writesSincePrune += 1;
      if (this.writesSincePrune >= policy.pruneInterval && !this.activePrune) {
        this.writesSincePrune = 0;
        await this.pruneExcessEntries(cache, 'count');
      }
    } catch (error) {
      if (this.evictionVersion !== evictionVersion) return;
      if (!(error instanceof DOMException && error.name === 'QuotaExceededError')) return;
      if (this.activePrune) this.activePrune = 'quota';
      else await this.pruneExcessEntries(cache, 'quota');
    }
  }

  private async pruneExcessEntries(cache: Cache, reason: PruneReason): Promise<void> {
    this.activePrune = reason;
    let evicted = false;
    try {
      const keys = await cache.keys();
      if (this.activePrune !== 'quota' && keys.length <= policy.maxEntries) return;
      const targetSize = Math.floor(
        Math.min(keys.length, policy.maxEntries) * policy.retainFraction,
      );
      const removeCount = keys.length - targetSize;
      for (let i = 0; i < removeCount; i++) {
        const req = keys[i];
        if (req && (await cache.delete(req))) evicted = true;
      }
    } catch {
    } finally {
      if (evicted) this.evictionVersion++;
      this.activePrune = null;
    }
  }
}

export const mapCache = new TileDiskCache();
