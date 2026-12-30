import * as T from 'three/webgpu';

export const atlasWidth = 1536;
export const chartScale = 65535 / 16;

export function rigidPart(part: T.Object3D): part is T.Mesh<T.BufferGeometry, T.Material> {
  return part instanceof T.Mesh && part.material instanceof T.Material;
}

interface Panel {
  start: T.Vector3;
  du: T.Vector3;
  dv: T.Vector3;
  normal: T.Vector3;
  x: number;
  y: number;
  width: number;
  height: number;
}

const eye = new T.Vector3(0, 0, 0.43);
const zero = new T.Vector3();
const axes = [new T.Vector3(1, 0, 0), new T.Vector3(0, 1, 0), new T.Vector3(0, 0, 1)] as const;
type Axis = 0 | 1 | 2;

export function unwrapBridge(body: T.Group, visit?: (panel: Panel) => void) {
  let rows = 1;
  let stamp = 5;
  const panels: { height: number; width: number; pack(): void }[] = [];
  const shelves: { x: number; y: number }[] = [];
  function record(v: number) {
    stamp = (Math.imul(stamp, 16777619) ^ v) >>> 0;
  }
  function allocate(width: number, height: number) {
    let shelf = shelves.find((row) => row.x + width <= atlasWidth);
    if (!shelf) {
      shelf = { x: 0, y: rows };
      shelves.push(shelf);
      rows += height;
    }
    record(width + height * 65536);
    const x = shelf.x;
    shelf.x += width;
    return { x, y: shelf.y };
  }

  body.updateMatrixWorld(true);
  body.traverse((part) => {
    if (!rigidPart(part)) return;
    const g = part.geometry;
    const p = g.getAttribute('position');
    const tex = new T.BufferAttribute(new Uint16Array(p.count * 2), 2, true);
    g.setAttribute('bridgeUV', tex);
    const columns: unknown = g.userData['contourColumns'];
    const contours: unknown = g.userData['contours'];
    const matrix = part.matrixWorld;
    if (typeof columns === 'number' && typeof contours === 'number') {
      panels.push({
        height: contours + 1,
        width: columns,
        pack() {
          const corner = allocate(columns, contours + 1);
          const norm = g.getAttribute('normal');
          const basis = new T.Matrix3().getNormalMatrix(matrix);
          for (let i = 0; i < p.count; i++) {
            const cap = Math.floor((i - contours * columns) / columns);
            const u = i % columns;
            const x = corner.x + (cap < 0 ? u : cap);
            const y = corner.y + (cap < 0 ? Math.floor(i / columns) : contours);
            tex.setXY(i, x / chartScale, y / chartScale);
            if (!visit || (cap >= 0 && u !== 0)) continue;
            const start = new T.Vector3()
              .fromBufferAttribute(p, i)
              .applyMatrix4(matrix)
              .multiplyScalar(0.001);
            const normal = new T.Vector3().fromBufferAttribute(norm, i).applyNormalMatrix(basis);
            visit({ x, y, width: 1, height: 1, start, normal, du: zero, dv: zero });
          }
        },
      });
      return;
    }
    if (
      !(g instanceof T.BoxGeometry) ||
      (part.material instanceof T.MeshStandardMaterial && part.material.emissiveMap)
    )
      return;

    const { width, height, depth } = g.parameters;
    const size = [width, height, depth] as const;
    const radius =
      'radius' in g.parameters && typeof g.parameters.radius === 'number' ? g.parameters.radius : 0;
    const world = new T.Matrix3().setFromMatrix4(part.matrixWorld).multiplyScalar(0.001);
    const center = new T.Vector3().setFromMatrixPosition(part.matrixWorld).multiplyScalar(0.001);
    if (Math.abs(center.x) > 6.1 || center.z < -5.7) return;
    for (const axis of [center.x, center.y, center.z]) record(Math.round(axis * 1000 + 0.0001));
    const pitch = T.MathUtils.clamp(center.distanceTo(eye) * 0.009, 0.003, 0.045);
    const towardsEye = eye.clone().sub(center);
    const basis = axes.map((a) => a.clone().applyMatrix3(world));
    for (let i = 0; i < 6; i++) {
      const axis = Math.floor(i / 2) as Axis;
      const origin = basis[axis]!.clone().multiplyScalar((i % 2 ? -0.5 : 0.5) * size[axis]);
      const normal = origin.clone().normalize();
      if (normal.dot(towardsEye) < origin.length() - 0.19) continue;
      let u = ((axis + 1) % 3) as Axis;
      let v = ((axis + 2) % 3) as Axis;
      if (size[u] < size[v]) [u, v] = [v, u];
      const ru = size[u] - 2 * radius;
      const rv = size[v] - 2 * radius;
      const du = basis[u]!.clone().multiplyScalar(ru);
      const dv = basis[v]!.clone().multiplyScalar(rv);
      const w = Math.ceil(du.length() / pitch) + 1;
      const h = Math.ceil(dv.length() / pitch) + 1;
      if (w * h < 12) continue;
      panels.push({
        width: w,
        height: h,
        pack() {
          const { x, y } = allocate(w, h);
          const group = g.groups[i]!;
          for (let j = group.start; j < group.start + group.count; j++) {
            const k = g.index?.getX(j) ?? j;
            const tu = T.MathUtils.clamp(p.getComponent(k, u) / ru + 0.5, 0, 1);
            const tv = T.MathUtils.clamp(p.getComponent(k, v) / rv + 0.5, 0, 1);
            tex.setXY(k, (x + tu * (w - 1)) / chartScale, (y + tv * (h - 1)) / chartScale);
          }
          if (visit) {
            const start = origin.add(center).addScaledVector(du, -0.5).addScaledVector(dv, -0.5);
            visit({ start, du, dv, normal, x, y, width: w, height: h });
          }
        },
      });
    }
  });
  panels.sort((a, b) => b.height - a.height || b.width - a.width);
  for (const panel of panels) panel.pack();
  return { width: atlasWidth, height: rows, stamp };
}
