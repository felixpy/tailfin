import type { DisposableBag } from '@engine/core/disposable';
import type { OrbitImagerySource } from '@/contracts';
import * as T from 'three/webgpu';
import { TILE_PX as side } from '@/world/world-constants';
import { RADIUS_KM } from './orbital-field';
import { orbitalFootprint } from './orbital-footprint';
import { type createOrbitPages, type OrbitalTile, PAGE_COUNT, pageKey } from './orbital-pages';

const stride = side * side * 4;
const parallel = 6;
const refreshMs = 210;
type Pages = ReturnType<typeof createOrbitPages>;

function emptyAtlas(bytes: Uint8Array, layers: number) {
  const map = new T.DataArrayTexture(bytes, side, side, layers);
  map.name = 'Orbital imagery';
  map.colorSpace = T.SRGBColorSpace;
  map.magFilter = map.minFilter = T.LinearFilter;
  map.generateMipmaps = false;
  map.addLayerUpdate(0);
  map.needsUpdate = true;
  return map;
}

export function createOrbitStream(bag: DisposableBag, pages: Pages) {
  const bytes = new Uint8Array(PAGE_COUNT * stride);
  const atlas = bag.track(emptyAtlas(bytes, PAGE_COUNT));
  const fetching = new Map<number, Promise<void>>();
  const retry = new Map<number, number>();
  let nextView = 0;
  let limit = parallel;
  let source: OrbitImagerySource | undefined;
  let scratch: CanvasRenderingContext2D | null | undefined;
  let locked = false;
  let revision = 0;
  let wake: (() => void) | undefined;
  let latest: Parameters<typeof orbitalFootprint> | undefined;

  function unlock() {
    revision++;
    locked = false;
    nextView = 0;
    wake?.();
  }

  bag.add(() => {
    unlock();
    latest = undefined;
    pages.reset();
    source = undefined;
    if (scratch) scratch.canvas.width = scratch.canvas.height = 1;
    scratch = null;
  });

  function store(tile: OrbitalTile, img: ImageBitmap | HTMLCanvasElement) {
    if (scratch === undefined) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = side;
      scratch = canvas.getContext('2d', { willReadFrequently: true });
    }
    if (!scratch || img.width !== side || img.height !== side) return false;
    scratch.clearRect(0, 0, side, side);
    scratch.drawImage(img, 0, 0);
    const pixels = scratch.getImageData(0, 0, side, side).data;
    if (!tile.night && (pixels[3] !== 255 || pixels[stride - 1] !== 255)) return false;
    const layer = pages.reserve(tile);
    if (layer < 0) return false;
    bytes.set(pixels, layer * stride);
    atlas.addLayerUpdate(layer);
    atlas.needsUpdate = true;
    return true;
  }

  function pump() {
    if (!source || bag.isDisposed || locked || scratch === null) return;
    const now = performance.now();
    for (const tile of pages.pending) {
      if (fetching.size >= limit) return;
      const k = pageKey(tile);
      if (fetching.has(k) || pages.has(k) || (retry.get(k) ?? 0) > now) continue;
      const fail = () => retry.set(k, performance.now() + 12000);
      const request = source(tile.z, tile.x, tile.y, tile.night)
        .then((img) => {
          if (!bag.isDisposed && !locked && pages.wanted(k) && (!img || !store(tile, img))) fail();
        })
        .catch(() => {
          fail();
        })
        .finally(() => {
          fetching.delete(k);
          pump();
          if (!fetching.size) wake?.();
        });
      fetching.set(k, request);
    }
  }

  function select(now: number) {
    if (!latest) return;
    nextView = now + refreshMs;
    const altitude = latest[1].length() - RADIUS_KM;
    limit = altitude < 80 ? 1 : altitude < 180 ? 3 : parallel;
    pages.select(orbitalFootprint(...latest));
    for (const [key, due] of retry) if (due <= now || !pages.wanted(key)) retry.delete(key);
    pump();
  }

  return {
    atlas,
    update(
      camera: T.PerspectiveCamera,
      observer: T.Vector3,
      frame: T.Matrix3,
      sun: T.Vector3,
      height: number,
      load?: OrbitImagerySource,
    ) {
      if (locked || bag.isDisposed || !load) return;
      source = load;
      const now = performance.now();
      latest = [camera, observer, frame, sun, height];
      if (now >= nextView) select(now);
      pages.update(now);
    },
    async prepare(freeze: boolean) {
      if (wake) throw new Error('Orbital capture already in progress');
      if (!locked) {
        const token = revision;
        select(performance.now());
        if (!bag.isDisposed && fetching.size) {
          await new Promise<void>((resolve) => {
            const timeout = setTimeout(finish, 3600);
            function finish() {
              clearTimeout(timeout);
              wake = undefined;
              resolve();
            }
            wake = finish;
          });
        }
        if (bag.isDisposed) throw new Error('Orbital view closed');
        if (token !== revision) throw new Error('Orbital capture cancelled');
        pages.update(performance.now(), true);
        locked = freeze;
      }
      return { surface: pages.ready - pages.lights, detailZoom: pages.zoom, lights: pages.lights };
    },
    unlock,
  };
}
