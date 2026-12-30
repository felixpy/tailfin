import {
  type BufferGeometry,
  type Camera,
  Group,
  InstancedMesh,
  InstancedBufferAttribute,
  LOD,
  type Material,
  Matrix4,
  PerspectiveCamera,
  Sphere,
  Vector3,
} from 'three/webgpu';
import type { ShipContext } from './spec';

const lens = Math.tan((25 * Math.PI) / 180);
const eye = new Vector3();
const center = new Vector3();

type Layer = { name: string; geometry: BufferGeometry; material: Material; order?: number };

export class CellPlacement extends Matrix4 {
  constructor(
    readonly column: number,
    readonly row: number,
  ) {
    super();
  }

  override clone() {
    return new CellPlacement(this.column, this.row).copy(this);
  }
}

class Fittings extends InstancedMesh {
  instanceCell: InstancedBufferAttribute | undefined;

  override copy(source: this, recursive = true) {
    super.copy(source, recursive);
    this.instanceCell = source.instanceCell;
    return this;
  }

  override raycast() {}
}

class DetailRange extends LOD {
  radius = 0;
  range = 0;

  override copy(source: this) {
    super.copy(source);
    this.range = source.range;
    this.radius = source.radius;
    const [primary, ...layers] = this.children as Fittings[];
    for (const layer of layers) layer.instanceMatrix = primary!.instanceMatrix;
    return this;
  }

  override update(camera: Camera) {
    const detail = this.children[0]!;
    const scale =
      camera instanceof PerspectiveCamera
        ? Math.abs(camera.projectionMatrix.elements[5]) * lens
        : 1;
    const distance = this.radius + this.range * scale * (detail.visible ? 1.045 : 1);
    eye.setFromMatrixPosition(camera.matrixWorld);
    center.setFromMatrixPosition(this.matrixWorld);
    const visible = eye.distanceToSquared(center) < distance * distance;
    if (visible !== detail.visible) for (const mesh of this.children) mesh.visible = visible;
  }
}

export function proximity(
  ctx: ShipContext,
  name: string,
  geometry: BufferGeometry,
  material: Material,
  placements: readonly Matrix4[],
  range: number,
  chunk = 16,
  ...layers: Layer[]
) {
  if (!Number.isInteger(chunk) || chunk < 1) throw new RangeError('Invalid instance group size');
  const group = new Group();
  group.name = name;
  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  const sphere = geometry.boundingSphere!.clone();
  for (const part of layers) {
    if (!part.geometry.boundingSphere) part.geometry.computeBoundingSphere();
    sphere.union(part.geometry.boundingSphere!);
  }
  const local = new Matrix4();
  const point = new Vector3();
  const anchor = new Vector3();
  for (let start = 0; start < placements.length;) {
    let count = 1;
    anchor.setFromMatrixPosition(placements[start]!);
    while (
      count < chunk &&
      start + count < placements.length &&
      point.setFromMatrixPosition(placements[start + count]!).distanceToSquared(anchor) <
        range * range * 1.44
    )
      count++;
    const bank = new DetailRange();
    for (let j = 0; j < count; j++) {
      bank.position.add(point.copy(sphere.center).applyMatrix4(placements[start + j]!));
    }
    bank.position.multiplyScalar(1 / count);
    bank.updateMatrix();
    bank.matrixAutoUpdate = false;
    const mesh = ctx.bag.track(new Fittings(geometry, material, count));
    mesh.name = name;
    mesh.receiveShadow = true;
    mesh.visible = false;
    mesh.matrixAutoUpdate = false;
    for (let j = 0; j < count; j++) {
      const placement = placements[start + j]!;
      if (placement instanceof CellPlacement) {
        mesh.instanceCell ??= ctx.bag.track(
          new InstancedBufferAttribute(new Float32Array(count * 2), 2),
        );
        mesh.instanceCell.setXY(j, placement.column, placement.row);
      }
      local.copy(placement);
      point.setFromMatrixPosition(local).sub(bank.position);
      local.setPosition(point);
      mesh.setMatrixAt(j, local);
      const radius = sphere.radius * local.getMaxScaleOnAxis();
      bank.radius = Math.max(
        bank.radius,
        point.copy(sphere.center).applyMatrix4(local).length() + radius,
      );
    }
    mesh.boundingSphere = new Sphere(new Vector3(), bank.radius);
    bank.range = range;
    start += count;
    bank.addLevel(mesh, 0);
    for (const layer of layers) {
      const companion = ctx.bag.track(new Fittings(layer.geometry, layer.material, count));
      companion.name = layer.name;
      companion.instanceMatrix = mesh.instanceMatrix;
      companion.renderOrder = layer.order ?? 0;
      companion.boundingSphere = mesh.boundingSphere;
      companion.visible = false;
      companion.receiveShadow = true;
      companion.matrixAutoUpdate = false;
      bank.addLevel(companion, 0);
    }
    group.add(bank);
  }
  return group;
}
