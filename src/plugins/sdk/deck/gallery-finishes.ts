import type { DataArrayTexture } from 'three/webgpu';
import type { VehicleContext } from '../index';
import { galleryData } from './gallery-transfer';

const installed = new WeakSet<DataArrayTexture>();
const layers = [1, 3, 5];

export function restoreFinishes(map: DataArrayTexture, data: Uint8Array) {
  const { data: destination, width, height, depth } = map.image;
  const bytes = width * height * 4;
  if (
    !destination ||
    data.byteLength !== bytes * layers.length + 8 ||
    width !== height ||
    depth <= 5
  )
    return false;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (
    view.getUint32(0) !== 0x54464732 ||
    view.getUint16(4, true) !== width ||
    view.getUint16(6, true) !== layers.length
  )
    return false;
  for (const [i, layer] of layers.entries()) {
    const at = 8 + i * bytes;
    destination.set(data.subarray(at, at + bytes), layer * bytes);
  }
  map.needsUpdate = true;
  return true;
}

export function galleryFinishes(ctx: VehicleContext, map: DataArrayTexture) {
  if (import.meta.env.SSR || typeof document === 'undefined' || installed.has(map)) return;
  galleryData(ctx, new URL('./gallery-finishes.bin', import.meta.url), (data) => {
    if (restoreFinishes(map, data)) installed.add(map);
  });
}
