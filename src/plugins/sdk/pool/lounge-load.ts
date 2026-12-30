import { Matrix4, Vector3, type Group, type SkinnedMesh } from 'three/webgpu';
import type { Lounger } from './lounge-plan';

export function seatLoad(mesh: SkinnedMesh, root: Group) {
  const original = mesh.geometry;
  let active: Lounger | undefined;
  function restore() {
    if (!active) return;
    const loaded = mesh.geometry;
    mesh.geometry = original;
    active = undefined;
    loaded.dispose();
  }
  function press(c: Lounger) {
    if (active === c) return;
    restore();
    root.parent?.updateWorldMatrix(true, false);
    root.updateMatrixWorld(true);
    mesh.skeleton.update();
    const shape = original.clone();
    const positions = shape.getAttribute('position');
    const normals = shape.getAttribute('normal');
    const frame = root.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
    const origin = new Vector3(),
      p = new Vector3();
    const axis = new Vector3(),
      normal = new Vector3(),
      plane = new Vector3();
    const x = new Vector3(),
      y = new Vector3(),
      z = new Vector3();
    const basis = new Matrix4();
    for (let i = 0; i < positions.count; i++) {
      const h = positions.getY(i);
      if (h > 1.1 && positions.getX(i) < 0.755) continue;
      mesh.getVertexPosition(i, p).applyMatrix4(frame);
      const gap = p.y - c.top;
      const radius = h > 0.68 && h < 1.1 ? 0.015 : 0.003;
      if (gap >= radius) continue;
      mesh.applyBoneTransform(i, origin.set(0, 0, 0)).applyMatrix4(frame);
      mesh
        .applyBoneTransform(i, x.set(1, 0, 0))
        .applyMatrix4(frame)
        .sub(origin);
      mesh
        .applyBoneTransform(i, y.set(0, 1, 0))
        .applyMatrix4(frame)
        .sub(origin);
      mesh
        .applyBoneTransform(i, z.set(0, 0, 1))
        .applyMatrix4(frame)
        .sub(origin);
      plane.set(x.y, y.y, z.y);
      axis.set(0, 1, 0).applyMatrix4(basis.makeBasis(x, y, z).invert());
      const slope = Math.max(0, (gap + radius) / (2 * radius));
      const lift = radius * slope * slope - gap;
      p.fromBufferAttribute(positions, i).addScaledVector(axis, lift);
      positions.setXYZ(i, p.x, p.y, p.z);
      normal.fromBufferAttribute(normals, i);
      normal.addScaledVector(plane, normal.dot(axis) * (1 / Math.max(0.06, slope) - 1)).normalize();
      normals.setXYZ(i, normal.x, normal.y, normal.z);
    }
    active = c;
    mesh.geometry = shape;
  }
  return { press, restore };
}
