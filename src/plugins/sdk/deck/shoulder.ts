import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { slidingWalls, type Footprint } from './plan';
import type { Navigation } from './navigation';

export function clearFraction(
  x: number,
  z: number,
  dx: number,
  dz: number,
  edges: readonly Footprint[],
) {
  const ix = 1 / (dx || 1e-10),
    iz = 1 / (dz || 1e-10);
  let t = 1;
  for (const b of edges) {
    const x0 = (b.x - x) * ix,
      z0 = (b.z - z) * iz;
    const w = (b.w / 2 + 0.137) * Math.abs(ix),
      d = (b.d / 2 + 0.137) * Math.abs(iz);
    const near = Math.max(x0 - w, z0 - d);
    if (near > t || Math.min(x0 + w, z0 + d) < Math.max(0, near)) continue;
    t = Math.max(near, 0);
  }
  return t;
}
export function followShoulder() {
  const delta = new Vector3(),
    target = new Vector3(),
    up = new Vector3(0, 1, 0),
    basis = new Matrix4();
  let reach = 1;
  return (nav: Navigation, dt: number, position: Vector3, look: Quaternion) => {
    if (!nav.third || nav.scope) return false;
    delta.set(0.39, 0.308, 2.53).applyQuaternion(look);
    const { x, y, z } = position;
    let range = Math.min(
      clearFraction(x, z, delta.x, delta.z, nav.board.edges),
      clearFraction(x, z, delta.x, delta.z, slidingWalls(nav.doors, nav.home)),
    );
    if (delta.y > 0) range = Math.min(range, (2.314 - y) / delta.y);
    if (delta.y < 0) range = Math.min(range, (0.32 - y) / delta.y);
    reach = nav.cut || range < reach ? range : MathUtils.damp(reach, range, 13.7, dt);
    if (reach < 0.26) return false;
    target.set(0, 0, -5.5).applyQuaternion(look).add(position);
    position.addScaledVector(delta, reach);
    look.setFromRotationMatrix(basis.lookAt(position, target, up));
    return true;
  };
}
