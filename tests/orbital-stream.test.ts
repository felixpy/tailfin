import { DisposableBag } from '@engine/core/disposable';
import { Matrix3, PerspectiveCamera, Vector3 } from 'three/webgpu';
import { expect, it, onTestFinished, vi } from 'vitest';
import { RADIUS_KM } from '@/atmosphere/orbital-field';
import { createOrbitPages, pageKey } from '@/atmosphere/orbital-pages';
import { createOrbitStream } from '@/atmosphere/orbital-stream';
import type { OrbitImagerySource } from '@/contracts';
import { TILE_PX } from '@/world/world-constants';
import { deferred } from './deferred';

const image = { width: TILE_PX, height: TILE_PX } as HTMLCanvasElement;

function scene(altitude = 380) {
  vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout'] });
  const bag = new DisposableBag();
  onTestFinished(() => {
    bag.dispose();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const data = new Uint8ClampedArray(TILE_PX * TILE_PX * 4).fill(255);
  const drawImage = vi.fn<CanvasRenderingContext2D['drawImage']>();
  vi.stubGlobal('document', {
    createElement: () => ({
      getContext() {
        return { canvas: this, clearRect() {}, drawImage, getImageData: () => ({ data }) };
      },
    }),
  });

  const camera = new PerspectiveCamera(30, 1.5);
  const observer = new Vector3(0, 0, RADIUS_KM + altitude);
  const frame = new Matrix3();
  const sun = new Vector3(0, 0, 1);
  const pages = createOrbitPages();
  const stream = createOrbitStream(bag, pages);
  const load = vi.fn<OrbitImagerySource>().mockResolvedValue(image);
  function update(yaw = 0.8) {
    camera.rotation.y = yaw;
    stream.update(camera, observer, frame, sun, 1080, load);
    return pages.pending;
  }
  return { bag, stream, pages, load, update, data, drawImage, sun };
}

it.each([
  [12, 1],
  [120, 3],
  [380, 6],
])('limits requests at %i km to %i and refills only a released slot', async (height, limit) => {
  const { load, update, stream } = scene(height);
  const first = deferred<HTMLCanvasElement>();
  const rest = deferred<HTMLCanvasElement>();
  load.mockReturnValueOnce(first.promise).mockReturnValue(rest.promise);
  const tiles = update();
  expect(tiles.length).toBeGreaterThan(limit);
  vi.advanceTimersByTime(250);
  update();
  expect(load).toHaveBeenCalledTimes(limit);
  first.resolve(image);
  await vi.advanceTimersByTimeAsync(0);
  expect(load).toHaveBeenCalledTimes(limit + 1);
  rest.resolve(image);
  expect((await stream.prepare(false)).surface).toBe(tiles.length);
  expect(load).toHaveBeenCalledTimes(tiles.length);
});

it.each([5, 250])('discards obsolete images when the camera turns after %i ms', async (delay) => {
  const { load, update, stream, pages, drawImage } = scene();
  const late = deferred<HTMLCanvasElement>();
  load.mockReturnValue(late.promise);
  const old = update().map(pageKey);
  vi.advanceTimersByTime(delay);
  load.mockResolvedValue(image);
  update(-0.8);
  const capture = stream.prepare(false);
  const current = pages.pending;
  expect(old.some(pages.wanted)).toBe(false);
  expect(current.length).toBeGreaterThan(0);
  late.resolve(image);
  expect((await capture).surface).toBe(current.length);
  expect(old.some(pages.has)).toBe(false);
  expect(drawImage).toHaveBeenCalledTimes(current.length);
});

it('falls back to global maps on missing and rejected images, then retries after 12 s', async () => {
  const { load, update, stream, drawImage } = scene();
  load.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(null);
  const tiles = update();
  expect(await stream.prepare(false)).toEqual({ surface: 0, detailZoom: 0, lights: 0 });
  expect(drawImage).not.toHaveBeenCalled();
  expect(load).toHaveBeenCalledTimes(tiles.length);
  load.mockResolvedValue(image);
  vi.advanceTimersByTime(11_750);
  update();
  expect(load).toHaveBeenCalledTimes(tiles.length);
  vi.advanceTimersByTime(250);
  update();
  expect(await stream.prepare(false)).toEqual({
    surface: tiles.length,
    lights: 0,
    detailZoom: Math.max(...tiles.map(({ z }) => z)),
  });
  expect(load).toHaveBeenCalledTimes(tiles.length * 2);
});

it('keeps incomplete images out of the atlas', async () => {
  const { stream, update, data, drawImage } = scene();
  data[data.length - 1] = 0;
  const version = stream.atlas.version;
  update();
  expect(await stream.prepare(false)).toEqual({ surface: 0, detailZoom: 0, lights: 0 });
  expect(drawImage).toHaveBeenCalled();
  expect(stream.atlas.version).toBe(version);
});

it('freezes a partial capture at the deadline and ignores arrivals and turns until unlock', async () => {
  const { load, update, stream, pages } = scene();
  const late = deferred<HTMLCanvasElement>();
  load.mockReturnValueOnce(late.promise);
  const tiles = update();
  const capture = stream.prepare(true);
  await vi.advanceTimersByTimeAsync(4000);
  expect((await capture).surface).toBe(tiles.length - 1);
  const version = stream.atlas.version;
  late.resolve(image);
  await vi.advanceTimersByTimeAsync(0);
  update(-0.8);
  expect(stream.atlas.version).toBe(version);
  expect(pages.ready).toBe(tiles.length - 1);
  expect(load).toHaveBeenCalledTimes(tiles.length);
  stream.unlock();
  update(-0.8);
  expect((await stream.prepare(false)).surface).toBeGreaterThan(0);
  expect(stream.atlas.version).toBeGreaterThan(version);
});

it('cancels a waiting capture on unlock and never relocks on a late result', async () => {
  const { load, update, stream } = scene();
  const late = deferred<HTMLCanvasElement>();
  load.mockReturnValue(late.promise);
  update();
  const capture = stream.prepare(true);
  stream.unlock();
  await expect(capture).rejects.toThrow(/cancelled/i);
  load.mockResolvedValue(image);
  late.resolve(image);
  await vi.advanceTimersByTimeAsync(4000);
  const count = load.mock.calls.length;
  update(-0.8);
  expect(load.mock.calls.length).toBeGreaterThan(count);
  expect((await stream.prepare(false)).surface).toBeGreaterThan(0);
});

it('drops in-flight work and stops scheduling after disposal', async () => {
  const { bag, stream, pages, update, load, drawImage } = scene();
  const late = deferred<HTMLCanvasElement>();
  load.mockReturnValue(late.promise);
  update();
  const count = load.mock.calls.length;
  const version = stream.atlas.version;
  const capture = stream.prepare(true);
  bag.dispose();
  await expect(capture).rejects.toThrow(/closed/i);
  late.resolve(image);
  await vi.advanceTimersByTimeAsync(500);
  update(-0.8);
  expect(load).toHaveBeenCalledTimes(count);
  expect(drawImage).not.toHaveBeenCalled();
  expect(pages.ready).toBe(0);
  expect(stream.atlas.version).toBe(version);
});

it('streams transparent VIIRS tiles without substituting day images in the same view', async () => {
  const { stream, update, sun, data, load } = scene();
  const day = update();
  const first = await stream.prepare(false);
  expect(first.surface).toBe(day.length);
  data.fill(0);
  sun.negate();
  vi.advanceTimersByTime(220);
  const dark = update();
  expect(dark.length).toBeGreaterThan(0);
  const coverage = await stream.prepare(false);
  expect(coverage.surface).toBe(0);
  expect(coverage.lights).toBe(dark.length);
  expect(coverage.detailZoom).toBeLessThanOrEqual(8);
  expect(load.mock.calls.slice(day.length).every(([, , , night]) => night)).toBe(true);
});

it('protects the active wait callback against overlapping recording requests', async () => {
  const { stream, update, load } = scene();
  const delayed = deferred<HTMLCanvasElement>();
  load.mockReturnValue(delayed.promise);
  update();
  const first = stream.prepare(true);
  await expect(stream.prepare(false)).rejects.toThrow(/in progress/i);
  delayed.resolve(image);
  expect((await first).surface).toBeGreaterThan(0);
});
