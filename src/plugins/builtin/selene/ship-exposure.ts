import {
  BufferAttribute,
  InterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
  type BufferGeometry,
  type Object3D,
} from 'three/webgpu';
import type { VehicleContext } from '@/plugins/sdk';

export const formatTag = 0x53454c02;

function paintedMesh(node: Object3D): node is Mesh {
  return node instanceof Mesh && node.castShadow;
}

export function hullPaint(g: BufferGeometry, colors: number[]) {
  const values = new Uint16Array((colors.length / 3) * 4);
  for (let i = 0, j = 0; i < colors.length; i += 3, j += 4) {
    for (let k = 0; k < 3; k++)
      values[j + k] = Math.round(65535 * Math.min(1, Math.max(0, colors[i + k]!)));
    values[j + 3] = 65535;
  }
  g.setAttribute('color', new BufferAttribute(values, 4, true));
  const irradiance = new Uint16Array(values.length);
  for (let i = 0; i < irradiance.length; i += 4) irradiance[i] = 65535;
  const data = new InterleavedBuffer(irradiance, 4);
  g.setAttribute('uv1', new InterleavedBufferAttribute(data, 2, 0, true));
  g.setAttribute('uv2', new InterleavedBufferAttribute(data, 2, 2, true));
}

export function partitions(root: Object3D) {
  const parts = new Map<BufferGeometry, number>();
  root.traverse((node) => {
    if (!paintedMesh(node)) return;
    const g: BufferGeometry = node.geometry;
    if (
      parts.has(g) ||
      g.getAttribute('color')?.itemSize !== 4 ||
      !g.hasAttribute('uv1') ||
      !g.hasAttribute('uv2')
    )
      return;
    const p = g.getAttribute('position');
    let tag = (g.index?.count ?? 0) ^ p.count;
    for (let i = 0; i < 32; i++) {
      const at = Math.floor(((p.count - 1) * i) / 31);
      for (const n of [p.getX(at), p.getY(at), p.getZ(at)])
        tag = Math.imul(tag ^ Math.round(n * 8), 16777619);
    }
    parts.set(g, tag >>> 0);
  });
  return parts;
}

export function exposePanels(parts: ReturnType<typeof partitions>, packed: Uint8Array) {
  const view = new DataView(packed.buffer, packed.byteOffset, packed.byteLength);
  if (
    packed.length < 8 ||
    view.getUint32(0, true) !== formatTag ||
    view.getUint32(4, true) !== parts.size
  )
    return false;
  let offset = 8;
  const channels = [];
  for (const [g, tag] of parts) {
    const visibility = g.getAttribute('uv1');
    if (
      offset + 8 > packed.length ||
      view.getUint32(offset, true) !== tag ||
      view.getUint32(offset + 4, true) !== visibility.count
    )
      return false;
    channels.push({ visibility, chroma: g.getAttribute('uv2'), start: offset + 8 });
    offset += 8 + visibility.count * 2;
  }
  if (offset !== packed.length) return false;
  for (const { visibility, chroma, start } of channels) {
    for (let i = 0; i < visibility.count; i++) {
      const pair = start + 2 * i;
      const a = packed[pair]!;
      const b = packed[pair + 1]!;
      visibility.setXY(i, (a & 15) / 15, (a >> 4) / 15);
      chroma.setXY(i, (b & 15) / 15, (b >> 4) / 15);
    }
    visibility.needsUpdate = true;
  }
  return true;
}

export function attachExposure({ bag }: VehicleContext, exterior: Object3D) {
  if (import.meta.env.SSR) return;
  const parts = partitions(exterior);
  const controller = new AbortController();
  bag.add(() => controller.abort());
  async function load() {
    const response = await fetch(new URL('./ship-exposure.bin', import.meta.url), {
      signal: controller.signal,
    });
    if (!response.ok || !response.body) return;
    const decoded = response.body.pipeThrough(new DecompressionStream('gzip'));
    const data = new Uint8Array(await new Response(decoded).arrayBuffer());
    if (!bag.isDisposed) exposePanels(parts, data);
  }
  void load().catch(() => undefined);
}
