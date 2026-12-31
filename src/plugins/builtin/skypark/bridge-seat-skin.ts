import * as THREE from 'three/webgpu';

type Section = readonly [
  height: number,
  halfWidth: number,
  front: number,
  back: number,
  wrap: number,
];
type Group = THREE.Group;

export function shell(
  parent: Group,
  material: THREE.Material,
  profile: readonly Section[],
  count = 28,
  binding?: THREE.Material,
  closedWelt = false,
) {
  const rows: Section[] = [];
  for (const [i, b] of profile.entries()) {
    rows.push(b);
    if (i + 1 >= profile.length) break;
    const a = profile[i - 1] ?? b;
    const c = profile[i + 1]!;
    const d = profile[i + 2] ?? c;
    const middle = (k: number) =>
      THREE.MathUtils.clamp(
        (9 * (b[k]! + c[k]!) - a[k]! - d[k]!) / 16,
        Math.min(b[k]!, c[k]!),
        Math.max(b[k]!, c[k]!),
      );
    rows.push([middle(0), middle(1), middle(2), middle(3), middle(4)]);
  }
  const columns = count + 1;
  const xyz: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  const curve = (n: number) => Math.sign(n) * Math.abs(n) ** 0.55;
  for (const [j, [h, w, a, b, c]] of rows.entries()) {
    for (let i = 0; i <= count; i++) {
      const angle = (2 * Math.PI * (i % count)) / count;
      const u = curve(Math.cos(angle)),
        v = curve(Math.sin(angle));
      xyz.push(u * w, h, (a + b) / 2 + (v * (b - a)) / 2 - c * u * u);
      uv.push(i / count, j / (rows.length - 1));
      if (j === 0 || i === count) continue;
      const bottom = (j - 1) * columns + i,
        next = bottom + 1;
      indices.push(bottom, bottom + columns, next, next, bottom + columns, next + columns);
    }
  }
  for (const end of [0, rows.length - 1]) {
    const cap = xyz.length / 3;
    const [h, , a, b] = rows[end]!;
    xyz.push(0, h, (a + b) / 2);
    uv.push(0.5, 0.5);
    for (let i = 0; i < count; i++) {
      const p = 3 * (end * columns + i);
      xyz.push(xyz[p]!, h, xyz[p + 2]!);
      uv.push(i / count, 0.5);
      const q = cap + 1 + i,
        r = cap + 1 + ((i + 1) % count);
      if (end === 0) indices.push(cap, q, r);
      else indices.push(cap, r, q);
    }
  }

  if (binding) {
    const point = (j: number, i: number) =>
      new THREE.Vector3().fromArray(xyz, 3 * (j * columns + i));
    const margin = closedWelt ? Math.round(count * 0.098) : 1;
    for (const angle of [margin, count / 2 - margin]) {
      const points = rows.map((_, j) => point(j, angle));
      if (closedWelt) {
        for (let j = rows.length - 1; j >= 0; j--) points.push(point(j, count - angle));
      }
      const line = new THREE.CatmullRomCurve3(points, closedWelt);
      parent.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(line, points.length * 3, closedWelt ? 2.15 : 3.1, 7, closedWelt),
          binding,
        ),
      );
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  const normals = g.getAttribute('normal');
  const seam = new THREE.Vector3(),
    opposite = new THREE.Vector3();
  for (let j = 0; j < rows.length; j++) {
    const start = j * columns;
    seam
      .fromBufferAttribute(normals, start)
      .add(opposite.fromBufferAttribute(normals, start + count))
      .normalize();
    normals.setXYZ(start, seam.x, seam.y, seam.z);
    normals.setXYZ(start + count, seam.x, seam.y, seam.z);
  }
  g.userData['contourColumns'] = columns;
  g.userData['contours'] = rows.length;
  parent.add(new THREE.Mesh(g, material));
}
