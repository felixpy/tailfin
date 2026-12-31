import { Mesh, type BufferGeometry, type Object3D } from 'three/webgpu';

function mesh(object: Object3D): object is Mesh {
  return object instanceof Mesh;
}

export function hullOccluder(object: Object3D): object is Mesh {
  return mesh(object) && object.castShadow && castsWholeFaces(object);
}

function castsWholeFaces({ material }: Mesh) {
  return Array.isArray(material)
    ? material.every((m) => m.alphaTest === 0)
    : material.alphaTest === 0;
}

export function hullSections(root: Object3D) {
  const parts = new Map<BufferGeometry, number>();
  root.traverse((o) => {
    if (!hullOccluder(o) || parts.has(o.geometry)) return;
    const g: BufferGeometry = o.geometry;
    if (!g.hasAttribute('color') || !g.hasAttribute('normal')) return;
    const p = g.getAttribute('position');
    if (p.count < 1200) return;
    let tag = (p.count * 31) ^ (g.index?.count ?? 0);
    for (let i = 0; i <= 40; i++) {
      const k = Math.floor((i * (p.count - 1)) / 40);
      for (const n of [p.getX(k), p.getY(k), p.getZ(k)])
        tag = Math.imul(tag ^ Math.round(n * 4), 16777619);
    }
    parts.set(g, tag >>> 0);
  });
  return parts;
}

export const fileId = 0x534b5901;

export function exposeHull(root: Object3D, packed: Uint8Array) {
  if (packed.byteLength < 8) return false;
  const v = new DataView(packed.buffer, packed.byteOffset, packed.byteLength);
  const parts = hullSections(root);
  if (v.getUint32(0, true) !== fileId || v.getUint32(4, true) !== parts.size) return false;
  let offset = 8;
  for (const [g, tag] of parts) {
    if (
      offset + 8 > packed.byteLength ||
      v.getUint32(offset, true) !== tag ||
      v.getUint32(offset + 4, true) !== g.getAttribute('position').count
    )
      return false;
    offset += 8 + Math.ceil(g.getAttribute('position').count / 2);
  }
  if (offset !== packed.byteLength) return false;
  offset = 8;
  for (const g of parts.keys()) {
    offset += 8;
    const tint = g.getAttribute('color');
    const sqrtEncoded = tint.itemSize === 4 && tint.normalized;
    for (let i = 0; i < tint.count; i++) {
      const value = packed[offset + (i >> 1)]!;
      const visibility = (i % 2 ? value >> 4 : value & 15) / 15;
      const blocked = (1 - visibility) ** 1.14;
      const cavity = sqrtEncoded ? blocked / (1 + Math.sqrt(1 - 0.79 * blocked)) : blocked;
      tint.setXYZ(
        i,
        tint.getX(i) * (1 - 0.76 * cavity),
        tint.getY(i) * (1 - 0.79 * cavity),
        tint.getZ(i) * (1 - 0.81 * cavity),
      );
    }
    tint.needsUpdate = true;
    offset += Math.ceil(tint.count / 2);
  }
  return true;
}
