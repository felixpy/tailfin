import type { DisposableBag } from '@engine/core/disposable';
import type { Object3D } from 'three/webgpu';
import { isMesh } from '../../mesh';

const statusParts = new Set(['Grip', 'Scope', 'Graphite', 'Switch', 'Console', 'Legend']);

export function fitStatusDisplays(panel: Object3D, bag: DisposableBag) {
  for (const mesh of panel.children) {
    if (!isMesh(mesh) || Array.isArray(mesh.material) || !statusParts.has(mesh.material.name))
      continue;
    const shape = bag.track(mesh.geometry.clone());
    const p = shape.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      if (Math.abs(Math.abs(p.getX(i)) - 0.423) > 0.07 || Math.abs(p.getY(i) - 1.206) > 0.091)
        continue;
      const station = p.getZ(i) + 26.5;
      const front = station > 3.102 && station < 3.149;
      if (!front && (station < 2.931 || station > 2.946)) continue;
      p.setY(i, p.getY(i) + 0.075);
      if (front) p.setZ(i, p.getZ(i) - 0.02);
    }
    shape.computeBoundingBox();
    shape.computeBoundingSphere();
    mesh.geometry = shape;
  }
}
