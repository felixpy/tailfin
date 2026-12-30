import * as T from 'three/webgpu';

function fill(g: T.BufferGeometry, matrix: T.Matrix4, n: number, depths: Float32Array) {
  const position = g.getAttribute('position');
  const points = new Float32Array(position.count * 3);
  const p = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i).applyMatrix4(matrix);
    points[3 * i] = n * p.x - 0.5;
    points[3 * i + 1] = n * p.y - 0.5;
    points[3 * i + 2] = p.z;
  }
  const index = g.index?.array;
  const count = index?.length ?? position.count;
  for (let i = 0; i < count; i += 3) {
    let a = (index?.[i] ?? i) * 3;
    let b = (index?.[i + 1] ?? i + 1) * 3;
    let c = (index?.[i + 2] ?? i + 2) * 3;
    if (points[a + 1]! > points[b + 1]!) [a, b] = [b, a];
    if (points[b + 1]! > points[c + 1]!) [b, c] = [c, b];
    if (points[a + 1]! > points[b + 1]!) [a, b] = [b, a];
    const ax = points[a]!,
      ay = points[a + 1]!,
      az = points[a + 2]!;
    const bx = points[b]!,
      by = points[b + 1]!;
    const cx = points[c]!,
      cy = points[c + 1]!;
    const top = Math.max(0, Math.ceil(ay));
    const bottom = Math.min(n - 1, Math.floor(cy));
    if (top > bottom) continue;
    const ex = bx - ax,
      ey = by - ay,
      ez = points[b + 2]! - az;
    const fx = cx - ax,
      fy = cy - ay,
      fz = points[c + 2]! - az;
    const det = ex * fy - ey * fx;
    if (Math.abs(det) < 1e-8) continue;
    const dx = (ez * fy - fz * ey) / det;
    const dy = (ex * fz - fx * ez) / det;
    const ac = fx / fy;
    const ab = ey > 0 ? ex / ey : 0;
    const bc = cy > by ? (cx - bx) / (cy - by) : 0;
    for (let y = top; y <= bottom; y++) {
      const s = ax + (y - ay) * ac;
      const t = y < by ? ax + (y - ay) * ab : bx + (y - by) * bc;
      const left = Math.max(0, Math.ceil(Math.min(s, t)));
      const right = Math.min(n - 1, Math.floor(Math.max(s, t)));
      let d = az + (left - ax) * dx + (y - ay) * dy;
      for (let x = left; x <= right; x++) {
        const j = y * n + x;
        depths[j] = Math.max(depths[j]!, d);
        d += dx;
      }
    }
  }
}

function caster(object: T.Object3D): object is T.Mesh {
  return (
    object.castShadow &&
    object instanceof T.Mesh &&
    !(object instanceof T.SkinnedMesh) &&
    !(object instanceof T.InstancedMesh)
  );
}

export function bakeDepth(room: T.Group, projection: T.Matrix4, n: number, target: Uint16Array) {
  room.updateWorldMatrix(true, true);
  const local = new T.Matrix4().copy(room.matrixWorld).invert().premultiply(projection);
  const atlas = new Float32Array(n * n).fill(-32);
  const matrix = new T.Matrix4();
  room.traverse((object) => {
    if (!caster(object) || Array.isArray(object.material) || object.material.transparent) return;
    fill(object.geometry, matrix.multiplyMatrices(local, object.matrixWorld), n, atlas);
  });
  for (let i = 0; i < atlas.length; i++) target[i] = T.DataUtils.toHalfFloat(atlas[i]!);
}
