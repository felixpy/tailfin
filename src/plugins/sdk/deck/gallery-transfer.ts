import { Mesh, type BufferGeometry, type Group, type Material } from 'three/webgpu';
import type { VehicleContext } from '../index';

export type GalleryKind = 'concourse' | 'promenade';

export function fixedPanels(room: Group, kind: GalleryKind) {
  return room.children.filter((o): o is Mesh<BufferGeometry, Material> => {
    if (!(o instanceof Mesh)) return false;
    const mesh = o as Mesh<BufferGeometry, Material>;
    return (
      mesh.geometry.hasAttribute(kind === 'concourse' ? 'coat' : 'joinery') &&
      !mesh.material.transparent
    );
  });
}

export function panelKey(g: BufferGeometry) {
  const p = g.getAttribute('position');
  let key = g.getIndex()!.count;
  for (let i = 0; i < p.count; i += 97) {
    key = Math.imul(key ^ Math.round(p.getX(i) * 100), 16777619);
    key = Math.imul(key ^ Math.round(p.getY(i) * 100), 16777619);
    key = Math.imul(key ^ Math.round(p.getZ(i) * 100), 16777619);
  }
  return key >>> 0;
}

export function restoreContacts(geometry: BufferGeometry[], data: Uint8Array) {
  if (data.byteLength < geometry.length * 8 + 4) return false;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (view.getUint32(0) !== 0x54464731) return false;
  let at = geometry.length * 8 + 4;
  for (const [i, g] of geometry.entries()) {
    const c = g.getAttribute('color');
    if (
      !c ||
      c.itemSize !== 4 ||
      view.getUint32(4 + i * 8, true) !== c.count ||
      view.getUint32(8 + i * 8, true) !== panelKey(g)
    )
      return false;
    at += c.count;
  }
  if (at !== data.byteLength) return false;
  at = geometry.length * 8 + 4;
  for (const g of geometry) {
    const color = g.getAttribute('color');
    for (let i = 0; i < color.count; i++) color.setW(i, data[at++]! / 255);
    color.needsUpdate = true;
  }
  return true;
}

export function galleryTransfer(
  ctx: Pick<VehicleContext, 'bag' | 'id'>,
  room: Group,
  kind: GalleryKind,
) {
  if (import.meta.env.SSR || typeof document === 'undefined') return;
  const panels = fixedPanels(room, kind).map((m) => m.geometry);
  const url =
    kind === 'concourse'
      ? ctx.id === 'selene'
        ? new URL('./gallery-orbit.bin', import.meta.url)
        : new URL('./gallery-light.bin', import.meta.url)
      : new URL('./gallery-promenade.bin', import.meta.url);
  galleryData(ctx, url, (bytes) => restoreContacts(panels, bytes));
}

export function galleryData(
  ctx: Pick<VehicleContext, 'bag'>,
  url: URL,
  apply: (bytes: Uint8Array) => void,
) {
  const load = new AbortController();
  ctx.bag.add(() => load.abort());
  async function transfer() {
    const response = await fetch(url, { signal: load.signal });
    if (!response.ok || !response.body || ctx.bag.isDisposed) return;
    const decoded = response.body.pipeThrough(new DecompressionStream('gzip'));
    const bytes = new Uint8Array(await new Response(decoded).arrayBuffer());
    if (!ctx.bag.isDisposed) apply(bytes);
  }
  void transfer().catch(() => undefined);
}
