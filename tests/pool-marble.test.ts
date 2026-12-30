import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { DisposableBag } from '@engine/core/disposable';
import { Group, RepeatWrapping } from 'three/webgpu';
import { expect, it, onTestFinished, vi } from 'vitest';
import type { Model, VehicleContext } from '@/plugins/sdk';
import {
  cutMap,
  preparePoolMarble,
  preparePoolVeneer,
  setPoolMarble,
} from '@/plugins/sdk/pool/shell-texture';

const packed = readFileSync('src/plugins/sdk/pool/marble.bin');
const walnut = readFileSync('src/plugins/sdk/pool/walnut.bin');
const planes = gunzipSync(packed);
const side = 768;
const area = side * side;

function room(): VehicleContext {
  const bag = new DisposableBag();
  onTestFinished(() => {
    bag.dispose();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
  return {
    id: 'nadir',
    bag,
    lighting: { sunElevation: 24, sunAzimuth: 34 },
    sampleElevation: () => 0,
    reduceFlashes: () => false,
    model: {
      scene: new Group(),
      animations: [],
      gltf: {} as Model['gltf'],
      byName: new Map(),
      getNode: () => undefined,
    },
  };
}

it('retains varying pore detail without a line of grout in any channel or at the repeat', () => {
  expect(packed.length).toBeLessThan(850_000);
  expect(planes.toString('ascii', 0, 4)).toBe('TFM1');
  expect(planes.readUInt16LE(4)).toBe(side);
  expect(planes.readUInt16LE(6)).toBe(side);
  expect(planes.length).toBe(8 + area * 4);
  for (const [channel, center, variation, maxStep] of [
    [0, 220, 8, 13],
    [1, 128, 3, 4],
    [2, 128, 0.5, 1.5],
    [3, 128, 0.5, 1.5],
  ] as const) {
    const data = planes.subarray(8 + channel * area, 8 + (channel + 1) * area);
    let sum = 0,
      square = 0;
    const columns = new Float64Array(side);
    const rows = new Float64Array(side);
    for (let y = 0; y < side; y++)
      for (let x = 0; x < side; x++) {
        const v = data[y * side + x]!;
        sum += v;
        square += v * v;
        columns[x] = columns[x]! + Math.abs(v - data[y * side + ((x + 1) % side)]!);
        rows[y] = rows[y]! + Math.abs(v - data[((y + 1) % side) * side + x]!);
      }
    expect(Math.abs(sum / area - center)).toBeLessThan(1);
    expect(Math.sqrt(square / area - (sum / area) ** 2)).toBeGreaterThan(variation);
    expect(Math.max(...rows, ...columns) / side).toBeLessThan(maxStep);
  }
});

it('unpacks the shipped maps independently once per room and reuses the decoded sample', async () => {
  const ctx = room();
  const request = vi.fn<(url: URL) => Promise<Response>>((url) =>
    Promise.resolve(
      new Response(new Uint8Array(url.pathname.endsWith('marble.bin') ? packed : walnut)),
    ),
  );
  vi.stubGlobal('fetch', request);
  const marble = cutMap(ctx, 'stone');
  const base = marble.image;
  const wood = cutMap(ctx, 'wood');
  expect(request).not.toHaveBeenCalled();
  expect(cutMap(ctx, 'stone')).toBe(marble);
  const release = vi.fn<() => void>();
  marble.addEventListener('dispose', release);
  marble.onUpdate?.(marble);
  const fetchMarble = preparePoolMarble(ctx);
  expect(preparePoolMarble(ctx)).toBe(fetchMarble);
  expect(await fetchMarble).toBe(true);
  expect(release).toHaveBeenCalledTimes(1);
  expect(await preparePoolVeneer(ctx)).toBe(true);
  expect(wood.image.width).toBe(444);
  expect(wood.image.height).toBe(2048);
  const decoded = marble.image;
  expect([decoded.width, decoded.height]).toEqual([side, side]);
  expect([marble.wrapS, marble.wrapT]).toEqual([RepeatWrapping, RepeatWrapping]);
  for (const i of [0, 281, 56871, area - 1])
    for (let c = 0; c < 4; c++) expect(decoded.data?.[i * 4 + c]).toBe(planes[8 + area * c + i]);
  expect(setPoolMarble(ctx, false)).toBe(true);
  expect(marble.image).toBe(base);
  expect(setPoolMarble(ctx, true)).toBe(false);
  expect(marble.image).toBe(decoded);
  expect(request).toHaveBeenCalledTimes(2);
  expect(wood.image.width).toBe(444);
});

it('keeps a neutral honed surface when disabled or given a different packed material', async () => {
  const ctx = room();
  vi.stubEnv('VITE_POOL_MARBLE', '0');
  const request = vi
    .fn<() => Promise<Response>>()
    .mockResolvedValueOnce(new Response(new Uint8Array(walnut)))
    .mockResolvedValueOnce(new Response(new Uint8Array(packed)));
  vi.stubGlobal('fetch', request);
  const marble = cutMap(ctx, 'stone');
  marble.onUpdate?.(marble);
  expect(await preparePoolMarble(ctx)).toBe(false);
  expect(request).not.toHaveBeenCalled();
  setPoolMarble(ctx, true);
  expect(await preparePoolMarble(ctx)).toBe(false);
  expect(marble.image.data).toEqual(new Uint8Array([220, 128, 128, 128]));
  expect(await preparePoolMarble(ctx)).toBe(true);
  expect(marble.image.width).toBe(side);
});

it('aborts a pending marble upload when the pool closes', async () => {
  const ctx = room();
  const request = vi.fn<(url: URL, init: RequestInit) => Promise<Response>>(() =>
    Promise.resolve(new Response(new Uint8Array(packed))),
  );
  vi.stubGlobal('fetch', request);
  const map = cutMap(ctx, 'stone');
  const fallback = map.image;
  const upload = preparePoolMarble(ctx);
  ctx.bag.dispose();
  expect(request.mock.calls[0]![1].signal?.aborted).toBe(true);
  expect(await upload).toBe(false);
  expect(map.image).toBe(fallback);
  expect(await preparePoolMarble(ctx)).toBe(false);
  expect(request).toHaveBeenCalledTimes(1);
});
