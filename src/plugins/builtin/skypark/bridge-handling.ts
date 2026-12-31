import * as T from 'three/webgpu';
import type { Point } from './spec';

export function handled(mesh: T.Mesh, centre: Point, radii: Point, weight = 1) {
  const p = mesh.geometry.getAttribute('position');
  const mask = new Uint8ClampedArray(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    for (const axis of [0, 1, 2] as const) {
      const value = (p.getComponent(i, axis) - centre[axis]) / radii[axis];
      mask[i * 4 + axis] = 128 + value * 16;
    }
    mask[i * 4 + 3] = 255 * weight;
  }
  mesh.geometry.setAttribute(
    'handPressure',
    new T.BufferAttribute(new Uint8Array(mask.buffer), 4, true),
  );
  return mesh;
}

const touched = new WeakSet<T.Material>();

export function matchContactChannels(material: T.Material, batch: T.BufferGeometry[]) {
  if (batch.some((g) => g.hasAttribute('handPressure'))) touched.add(material);
  if (!touched.has(material)) return false;
  for (const g of batch) {
    if (!g.hasAttribute('handPressure')) {
      g.setAttribute(
        'handPressure',
        new T.BufferAttribute(new Uint8Array(g.getAttribute('position').count * 4), 4, true),
      );
    }
  }
  return true;
}
