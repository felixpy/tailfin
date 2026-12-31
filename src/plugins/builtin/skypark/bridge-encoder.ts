import * as T from 'three/webgpu';
import { box, disc, frame, type Finishes } from './cockpit-hardware';
import { handled } from './bridge-handling';
import type { Point } from './spec';

export function encoder(parent: T.Group, m: Finishes, at: Point, r: number, angle: number) {
  const g = frame(parent, at, 0, 0, angle);
  disc(g, m.rubber, [0, 0, 2], r + 5, 5, 36, r + 4);
  disc(g, m.satin, [0, 0, 5], r + 3, 3, 36, r + 1);
  disc(g, m.liner, [0, 0, 7], r, 3, 36);
  const teeth = Math.round(r * 1.06);
  const metal = new T.CylinderGeometry(r, r, 14, teeth * 3, 1, true);
  const v = metal.getAttribute('position');
  for (let i = 0; i < v.count; i++) {
    if ((i % (3 * teeth + 1)) % 3 !== 1) continue;
    const inward = (r - 2.05) / r;
    v.setX(i, v.getX(i) * inward);
    v.setZ(i, v.getZ(i) * inward);
  }
  const wall = metal.toNonIndexed();
  wall.computeVertexNormals();
  metal.dispose();
  const ring = new T.Mesh(wall.rotateX(Math.PI / 2), m.satin);
  ring.position.z = 15;
  g.add(ring);
  disc(g, m.satin, [0, 0, 23], r, 3.3, 40, r - 1.8);
  disc(g, m.carbon, [0, 0, 25], r - 2.1, 1.9, 40, r - 2.6);
  const cap = disc(g, m.edge, [0, 0, 26], r - 3.8, 2, 36, r - 4.6);
  handled(cap, [-r * 0.39, -r * 0.17, 1], [r * 0.5, r * 0.74, 4], 0.68);
  box(g, m.rubber, [0, r * 0.47, 27.1], [3.1, r * 0.67, 0.62], 0.3);
}
