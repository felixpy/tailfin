import {
  ArrayCamera,
  Box3,
  type BufferGeometry,
  type Camera,
  Frustum,
  InstancedMesh,
  type Intersection,
  Matrix4,
  Mesh,
  type Object3D,
  Ray,
  type Raycaster,
  Sphere,
  Vector3,
} from 'three/webgpu';
import { distantProfile } from './hull-profiles';
import { foldMarker } from './sky-gate-cabins';

const step = 256 * 3;
const box = new Box3();
const point = new Vector3();
const matrix = new Matrix4();
const frustum = new Frustum();
const localRay = new Ray();
const raySphere = new Sphere();

function writeBox(dst: Float32Array, k: number) {
  box.min.toArray(dst, k);
  box.max.toArray(dst, k + 3);
}

function tree(geometry: BufferGeometry, folding: boolean) {
  const positions = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  const index = geometry.index!.array;
  let layer = new Float32Array(Math.ceil(index.length / step) * 6);
  const levels = [layer];
  for (let i = 0; i < index.length; i += step) {
    box.makeEmpty();
    const end = Math.min(i + step, index.length);
    for (let j = i; j < end; j++) {
      const vertex = index[j]!;
      box.expandByPoint(point.fromBufferAttribute(positions, vertex));
      if (folding && uv) {
        const delta = uv.getX(vertex) - foldMarker;
        if (Math.abs(delta) < 0.5) {
          point.x += 16 * delta;
          point.z += uv.getY(vertex);
          box.expandByPoint(point);
        }
      }
    }
    box.expandByScalar(0.04);
    writeBox(layer, (i / step) * 6);
  }
  while (layer.length > 6) {
    const parent = new Float32Array(Math.ceil(layer.length / 12) * 6);
    for (let k = 0; k < layer.length; k += 12) {
      box.min.fromArray(layer, k);
      box.max.fromArray(layer, k + 3);
      if (k + 6 < layer.length) {
        box.min.min(point.fromArray(layer, k + 6));
        box.max.max(point.fromArray(layer, k + 9));
      }
      writeBox(parent, k / 2);
    }
    layer = parent;
    levels.push(parent);
  }
  return levels;
}

function edge(levels: Float32Array[], level: number, cell: number, back: number): number {
  const row = levels[level]!;
  const offset = cell * 6;
  if (offset >= row.length) return -1;
  box.min.fromArray(row, offset);
  box.max.fromArray(row, offset + 3);
  if (!frustum.intersectsBox(box)) return -1;
  if (!level) return cell;
  const child = cell * 2 + back;
  const hit = edge(levels, level - 1, child, back);
  return hit < 0 ? edge(levels, level - 1, child ^ 1, back) : hit;
}

type Range = BufferGeometry['drawRange'];

function clip(camera: Camera, mesh: Mesh, levels: Float32Array[], drawRange: Range, result: Range) {
  const { index } = mesh.geometry;
  matrix
    .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    .multiply(mesh.matrixWorld);
  frustum.setFromProjectionMatrix(matrix, camera.coordinateSystem, camera.reversedDepth);
  const first = edge(levels, levels.length - 1, 0, 0);
  if (first < 0) {
    result.start = drawRange.start;
    result.count = drawRange.count;
    return;
  }
  const last = edge(levels, levels.length - 1, 0, 1);
  result.start = Math.max(drawRange.start, first * step);
  const end = Math.min(index!.count, drawRange.start + drawRange.count, (last + 1) * step);
  if (end <= result.start) {
    result.start = drawRange.start;
    result.count = drawRange.count;
  } else result.count = end - result.start;
}

function ranges(geometry: BufferGeometry, folding: boolean) {
  const profile = distantProfile(geometry);
  const levels = tree(geometry, folding);
  const fullCount = profile ? geometry.drawRange.count : geometry.index!.count;
  const pending: Range[] = [];
  const reusable: Range[] = [];
  return {
    raycast(this: Mesh, caster: Raycaster, hits: Intersection[]) {
      if (this.geometry !== geometry) return Mesh.prototype.raycast.call(this, caster, hits);
      const saved = geometry.drawRange;
      const sphere = geometry.boundingSphere;
      const full = pending[0] ?? saved;
      const start = Math.max(0, full.start);
      const end = Math.min(fullCount, full.start + full.count);
      if (start >= end) return;
      const top = levels.length - 1;
      matrix.copy(this.matrixWorld).invert();
      localRay.copy(caster.ray).recast(caster.near).applyMatrix4(matrix);
      const limit = Number.isFinite(caster.far)
        ? caster.ray.at(caster.far, point).applyMatrix4(matrix).distanceToSquared(localRay.origin)
        : Infinity;
      const range = { start: 0, count: 0 };
      const visit = (level: number, cell: number, span: number) => {
        const from = cell * span;
        if (from >= end || from + span <= start) return;
        const row = levels[level]!;
        const offset = cell * 6;
        box.min.fromArray(row, offset);
        box.max.fromArray(row, offset + 3);
        if (
          !box.containsPoint(localRay.origin) &&
          (!localRay.intersectBox(box, point) || point.distanceToSquared(localRay.origin) > limit)
        )
          return;
        if (level === top && !sphere) geometry.boundingSphere = box.getBoundingSphere(raySphere);
        if (level) {
          visit(level - 1, cell * 2, span / 2);
          visit(level - 1, cell * 2 + 1, span / 2);
          return;
        }
        range.start = Math.max(start, from);
        range.count = Math.min(end, from + span) - range.start;
        geometry.drawRange = range;
        Mesh.prototype.raycast.call(this, caster, hits);
      };
      try {
        if (start % 3) {
          range.start = start;
          range.count = Math.min(end - start, 3 * Math.floor((fullCount - start) / 3));
          geometry.drawRange = range;
          return Mesh.prototype.raycast.call(this, caster, hits);
        }
        visit(top, 0, step * 2 ** top);
      } finally {
        geometry.drawRange = saved;
        geometry.boundingSphere = sphere;
      }
    },
    intersects(view: Frustum, mesh: Mesh) {
      for (let i = 0; i < 6; i++) {
        const { normal, constant } = view.planes[i]!;
        const local = frustum.planes[i]!;
        const e = mesh.matrixWorld.elements;
        const { x, y, z } = normal;
        local.setComponents(
          e[0] * x + e[1] * y + e[2] * z,
          e[4] * x + e[5] * y + e[6] * z,
          e[8] * x + e[9] * y + e[10] * z,
          e[12] * x + e[13] * y + e[14] * z + constant,
        );
      }
      return edge(levels, levels.length - 1, 0, 0) >= 0;
    },
    begin(renderer: Parameters<Mesh['onBeforeRender']>[0], camera: Camera, mesh: Mesh) {
      const depth = pending.length;
      pending.push(geometry.drawRange);
      if (camera instanceof ArrayCamera) {
        geometry.drawRange = pending[0]!;
        return;
      }
      const range = (reusable[depth] ??= { start: 0, count: 0 });
      const full = pending[0]!;
      const draw = profile?.(renderer, camera, mesh, full) ?? full;
      clip(camera, mesh, levels, draw, range);
      geometry.drawRange = range;
    },
    end() {
      geometry.drawRange = pending.pop()!;
    },
  };
}

function isHullMesh(object: Object3D): object is Mesh {
  return object instanceof Mesh && !(object instanceof InstancedMesh);
}

export function trimHullDraws(root: Object3D, folding: boolean) {
  const trees = new Map<BufferGeometry, ReturnType<typeof ranges>>();
  root.traverse((mesh) => {
    if (!isHullMesh(mesh)) return;
    const geometry = mesh.geometry;
    if (!geometry.index || geometry.index.count < step * 16 || geometry.groups.length) return;
    let bounds = trees.get(geometry);
    if (!bounds) {
      bounds = ranges(geometry, folding);
      trees.set(geometry, bounds);
    }
    if (
      mesh.raycast === Mesh.prototype.raycast &&
      mesh.getVertexPosition === Mesh.prototype.getVertexPosition &&
      !geometry.morphAttributes.position
    )
      mesh.raycast = bounds.raycast;
    const test = mesh.intersectsFrustum;
    mesh.intersectsFrustum = (view) =>
      test.call(mesh, view) && (!(view instanceof Frustum) || bounds.intersects(view, mesh));
    const before = mesh.onBeforeRender;
    const after = mesh.onAfterRender;
    mesh.onBeforeRender = function (...args) {
      before.apply(this, args);
      bounds.begin(args[0], args[2], mesh);
    };
    mesh.onAfterRender = function (...args) {
      bounds.end();
      after.apply(this, args);
    };
  });
}
