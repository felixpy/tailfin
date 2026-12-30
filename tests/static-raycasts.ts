import {
  Box3,
  Matrix4,
  Mesh,
  Ray,
  Vector3,
  type BufferGeometry,
  type Object3D,
} from 'three/webgpu';

const stride = 3 * 64;
const isMesh = (object: Object3D): object is Mesh => object instanceof Mesh;

function triangleBounds(geometry: BufferGeometry, count: number) {
  const position = geometry.getAttribute('position');
  const index = geometry.index;
  const point = new Vector3();
  const boxes: Box3[] = [];
  for (let start = 0; start < count; start += stride) {
    const box = new Box3();
    const end = Math.min(start + stride, count);
    for (let i = start; i < end; i++)
      box.expandByPoint(point.fromBufferAttribute(position, index ? index.getX(i) : i));
    boxes.push(box.expandByScalar(1e-6));
  }
  return boxes;
}

export function indexStaticRaycasts(root: Object3D) {
  const shared = new Map<BufferGeometry, Box3[]>();
  root.traverse((mesh) => {
    if (!isMesh(mesh)) return;
    const geometry = mesh.geometry;
    const { start, count } = geometry.drawRange;
    const size = geometry.index?.count ?? geometry.getAttribute('position')?.count ?? 0;
    if (
      mesh.raycast !== Mesh.prototype.raycast ||
      mesh.getVertexPosition !== Mesh.prototype.getVertexPosition ||
      geometry.morphAttributes.position ||
      Array.isArray(mesh.material) ||
      start !== 0 ||
      count < size ||
      size < stride * 4 ||
      size % 3 !== 0
    )
      return;

    const boxes = shared.get(geometry) ?? triangleBounds(geometry, size);
    shared.set(geometry, boxes);
    const inverse = new Matrix4();
    const local = new Ray();
    const cast = mesh.raycast.bind(mesh);
    mesh.raycast = (caster, hits) => {
      local.copy(caster.ray).applyMatrix4(inverse.copy(mesh.matrixWorld).invert());
      try {
        for (let i = 0; i < boxes.length; i++) {
          if (!local.intersectsBox(boxes[i]!)) continue;
          geometry.setDrawRange(i * stride, stride);
          cast(caster, hits);
        }
      } finally {
        geometry.setDrawRange(start, count);
      }
    };
  });
}
