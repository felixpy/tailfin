import {
  BufferAttribute,
  type BufferGeometry,
  Matrix4,
  type Mesh,
  OrthographicCamera,
  PerspectiveCamera,
  Vector2,
} from 'three/webgpu';

export type DistantProfile = { rows?: readonly number[]; columns?: readonly number[] } | 'folded';

const authored = new WeakMap<BufferGeometry, Profiles>();

export class Profiles {
  readonly coarse: number[] = [];
  private readonly spans: number[] = [];

  add(start: number, end: number, folded: boolean) {
    this.spans.push(start, end, folded ? 1 : 0);
  }

  register(geometry: BufferGeometry) {
    if (this.spans.length) authored.set(geometry, this);
  }

  install(geometry: BufferGeometry) {
    const full = geometry.index!.array;
    const { spans, coarse } = this;
    let replaced = 0,
      folded = 0;
    for (let i = 0; i < spans.length; i += 3) {
      const size = spans[i + 1]! - spans[i]!;
      if (spans[i + 2]) folded += size;
      else replaced += size;
    }
    if (folded === full.length) return;
    const packed =
      full instanceof Uint16Array
        ? new Uint16Array(full.length + coarse.length)
        : new Uint32Array(full.length + coarse.length);
    let src = 0,
      detail = 0,
      rails = replaced,
      common = replaced + folded;
    for (let i = 0; i < spans.length; i += 3) {
      const from = spans[i]!,
        end = spans[i + 1]!;
      packed.set(full.subarray(src, from), common);
      common += from - src;
      packed.set(full.subarray(from, end), spans[i + 2] ? rails : detail);
      if (spans[i + 2]) rails += end - from;
      else detail += end - from;
      src = end;
    }
    packed.set(full.subarray(src), common);
    packed.set(coarse, full.length);
    geometry.setIndex(new BufferAttribute(packed, 1));
    geometry.setDrawRange(0, full.length);
    return {
      sun: { start: replaced, count: packed.length - replaced },
      flight: { start: replaced + folded, count: packed.length - replaced - folded },
      full: full.length,
    };
  }
}

const view = new Matrix4();
const size = new Vector2();
type Draw = Parameters<Mesh['onBeforeRender']>;

export function distantProfile(geometry: BufferGeometry) {
  const profiles = authored.get(geometry);
  if (!profiles) return;
  authored.delete(geometry);
  const ranges = profiles.install(geometry);
  if (!ranges) return;
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  const distant = new WeakMap<Mesh, WeakSet<Draw[2]>>();
  return (renderer: Draw[0], camera: Draw[2], mesh: Mesh, full: BufferGeometry['drawRange']) => {
    if (full.start !== 0 || full.count !== ranges.full) return full;
    const perspective = camera instanceof PerspectiveCamera;
    if (!perspective && !(camera instanceof OrthographicCamera)) return full;
    let depth = 1;
    if (perspective) {
      const e = view.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld).elements;
      depth =
        -e[14] -
        Math.max(e[2] * min.x, e[2] * max.x) -
        Math.max(e[6] * min.y, e[6] * max.y) -
        Math.max(e[10] * min.z, e[10] * max.z);
    }
    const height = renderer.getRenderTarget()?.height ?? renderer.getDrawingBufferSize(size).y;
    const pixel =
      (2 * depth) /
      (Math.abs(camera.projectionMatrix.elements[5]) *
        height *
        mesh.matrixWorld.getMaxScaleOnAxis());
    let last = distant.get(mesh);
    if (pixel > (last?.has(camera) ? 1.1 : 1.3)) {
      if (!last) distant.set(mesh, (last = new WeakSet()));
      last.add(camera);
      return perspective ? ranges.flight : ranges.sun;
    }
    last?.delete(camera);
    return full;
  };
}
