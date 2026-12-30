import * as THREE from 'three/webgpu';
import { PLANES } from './canopy-atlas';

export function buildSections(geometry: THREE.BufferGeometry, distant: boolean) {
  const vertices: number[] = [],
    coords: number[] = [],
    faces: number[] = [];
  for (let row = 0; row < PLANES; row++) {
    if (distant && row % 3 !== 1) continue;
    const d = ((row % 3) - 1) * 0.217;
    for (const [x, y] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ] as const) {
      if (row < 3) vertices.push(x - 0.5, y, d);
      else if (row < 6) vertices.push(d, y, x - 0.5);
      else vertices.push(x - 0.5, 0.62 + d, y - 0.5);
      coords.push(x, (y + row) / PLANES);
    }
    const i = vertices.length / 3 - 4;
    faces.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('aSection', new THREE.Float32BufferAttribute(coords, 2));
  geometry.setIndex(faces);
}
