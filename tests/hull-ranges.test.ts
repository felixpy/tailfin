import {
  ArrayCamera,
  BackSide,
  BoxGeometry,
  BufferGeometry,
  Float32BufferAttribute,
  Frustum,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Vector3,
  WebGPUCoordinateSystem,
  type Camera,
} from 'three/webgpu';
import { expect, it, vi } from 'vitest';
import { Profiles } from '@/plugins/builtin/skypark/hull-profiles';
import { trimHullDraws } from '@/plugins/builtin/skypark/hull-ranges';
import { foldMarker } from '@/plugins/builtin/skypark/sky-gate-cabins';

const stride = 256 * 3;
const material = new MeshBasicMaterial();
const scene = new Scene();
const layer = new Group();

function strips(fold = false) {
  const geometry = new BufferGeometry();
  const pos: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  for (let i = 0; i < 19; i++) {
    const x = (i - 9) * 10;
    const start = pos.length / 3;
    pos.push(x - 1, -1, 0, x + 1, -1, 0, x, 1, 0);
    for (let j = 0; j < 3; j++) uv.push(fold ? foldMarker + 0.3125 : 0, 0);
    for (let j = 0; j < (i === 18 ? 13 : 256); j++) index.push(start, start + 1, start + 2);
  }
  geometry.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return new Mesh(geometry, material);
}

function eye(x: number, ortho = false) {
  const camera = ortho
    ? new OrthographicCamera(-1.5, 1.5, 1.5, -1.5, 1, 15)
    : new PerspectiveCamera(15, 1, 1, 30);
  camera.coordinateSystem = WebGPUCoordinateSystem;
  camera.position.set(x, 0, 10);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  return camera;
}
function visible(m: Mesh, c: Camera) {
  return m.intersectsFrustum(
    new Frustum().setFromProjectionMatrix(
      new Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse),
      c.coordinateSystem,
    ),
  );
}
function draw(m: Mesh, c: Camera, check: () => void) {
  const renderer = { getRenderTarget: () => ({ height: 1 }) } as never;
  m.onBeforeRender(renderer, scene, c, m.geometry, material, layer);
  try {
    check();
  } finally {
    m.onAfterRender(renderer, scene, c, m.geometry, material, layer);
  }
}

it('trims a single contiguous range for each mirrored pass and restores the full index for raycasting', () => {
  const right = strips();
  const left = right.clone();
  left.scale.x = -1;
  left.position.x = 20;
  const hull = new Group().add(right, left);
  hull.updateMatrixWorld();
  trimHullDraws(hull, false);
  const g = right.geometry;
  const all = g.drawRange;
  const c = eye(-70);
  expect(visible(right, c)).toBe(true);
  expect(visible(right, eye(-65))).toBe(false);
  draw(right, c, () => {
    expect(g.drawRange).toEqual({ start: 2 * stride, count: stride });
    expect(visible(left, c)).toBe(true);
    draw(left, eye(-70, true), () =>
      expect(g.drawRange).toEqual({ start: 18 * stride, count: 39 }),
    );
    expect(g.drawRange).toEqual({ start: 2 * stride, count: stride });
    draw(right, new ArrayCamera(), () => expect(g.drawRange).toBe(all));
  });
  expect(g.drawRange).toBe(all);
  g.setDrawRange(2 * stride + 3, 12);
  draw(right, c, () => expect(g.drawRange).toEqual({ start: 2 * stride + 3, count: 12 }));
  expect(g.drawRange).toBe(all);
});

it('honours the displaced ends of balcony runs and leaves unrelated geometry and instancing alone', () => {
  const plain = strips();
  const folded = strips(true);
  const small = new Mesh(new BoxGeometry(), material);
  const instanced = new InstancedMesh(folded.geometry, material, 2);
  const before = instanced.onBeforeRender;
  const hull = new Group().add(folded, plain, small, instanced);
  hull.updateMatrixWorld();
  trimHullDraws(hull, true);
  const c = eye(5);
  expect(visible(plain, c)).toBe(false);
  expect(visible(folded, c)).toBe(true);
  draw(folded, c, () =>
    expect(folded.geometry.drawRange).toEqual({ start: 9 * stride, count: stride }),
  );
  expect(small.onBeforeRender).toBe(before);
  expect(instanced.onBeforeRender).toBe(before);
});

it('keeps native hit details on a banked, mirrored half with non-uniform scale', () => {
  const right = strips();
  const left = right.clone();
  left.material = material.clone();
  left.scale.set(-2, 0.5, 3);
  left.rotation.set(0.17, -0.8, 0.4);
  left.position.set(333, -59, 134);
  const hull = new Group().add(right, left);
  hull.updateMatrixWorld();
  left.geometry.computeVertexNormals();
  const origin = left.localToWorld(new Vector3(90, 0, 10));
  const direction = left
    .localToWorld(new Vector3(90, 0, 0))
    .sub(origin)
    .normalize();
  const caster = new Raycaster(origin, direction, 29.9, 30.1);
  const expected = caster.intersectObject(left);
  expect(expected).toHaveLength(13);
  trimHullDraws(hull, false);
  const index = vi.spyOn(left.geometry.index!, 'getX');
  expect(caster.intersectObject(left)).toEqual(expected);
  expect(index).toHaveBeenCalledTimes(39);
  index.mockClear();
  caster.far = 29.8;
  caster.near = 0;
  expect(caster.intersectObject(left)).toEqual([]);
  expect(index).not.toHaveBeenCalled();
  caster.far = Infinity;
  caster.near = 30.2;
  expect(caster.intersectObject(left)).toEqual([]);
  expect(index).not.toHaveBeenCalled();
  caster.near = 0;
  left.material.side = BackSide;
  expect(caster.intersectObject(left)).toEqual([]);
  caster.ray.origin.addScaledVector(direction, 60);
  caster.ray.direction.negate();
  expect(caster.intersectObject(left)).toHaveLength(13);
});

it('skips intervening leaves while preserving manual range ends and nearest-hit order', () => {
  const mesh = strips();
  const g = mesh.geometry;
  const pos = g.getAttribute('position');
  for (let i = 0; i < 3; i++) pos.setXYZ(i, pos.getX(i + 54), pos.getY(i), -2);
  trimHullDraws(mesh, false);
  g.setDrawRange(stride - 3, 17 * stride + 9);
  const range = g.drawRange;
  const index = vi.spyOn(g.index!, 'getX');
  const caster = new Raycaster(new Vector3(90, 0, 5), new Vector3(0, 0, -1));
  const hits = caster.intersectObject(mesh);
  expect(hits.map((h) => [h.distance, h.faceIndex])).toEqual([
    [5, 18 * 256],
    [5, 18 * 256 + 1],
    [7, 255],
  ]);
  expect(index).toHaveBeenCalledTimes(9);
  expect(g.drawRange).toBe(range);
  expect(g.boundingSphere).toBeNull();
  index.mockImplementationOnce(() => {
    throw new Error('unavailable index');
  });
  expect(() => caster.intersectObject(mesh)).toThrow('unavailable index');
  expect(g.drawRange).toBe(range);
  expect(g.boundingSphere).toBeNull();
});

it('picks only the detailed profile even during a distant draw of the other half', () => {
  const right = strips();
  const left = right.clone();
  left.scale.x = -1;
  const hull = new Group().add(right, left);
  hull.updateMatrixWorld();
  const g = right.geometry;
  const profiles = new Profiles();
  const count = g.index!.count;
  profiles.add(18 * stride, count, false);
  profiles.coarse.push(54, 55, 56);
  profiles.register(g);
  trimHullDraws(hull, false);
  const full = g.drawRange;
  const caster = new Raycaster(new Vector3(-90, 0, 5), new Vector3(0, 0, -1));
  draw(right, eye(90, true), () => {
    const distant = g.drawRange;
    expect(distant).toEqual({ start: 13 * 3, count: 18 * stride + 3 });
    expect(caster.intersectObject(left)).toHaveLength(13);
    expect(g.drawRange).toBe(distant);
  });
  expect(g.drawRange).toBe(full);
  g.setDrawRange(0, Infinity);
  expect(caster.intersectObject(left)).toHaveLength(13);
  g.setDrawRange(6, 3);
  expect(caster.intersectObject(left).map((h) => h.faceIndex)).toEqual([2]);
  g.setDrawRange(1, 6);
  expect(caster.intersectObject(left).map((h) => h.faceIndex)).toEqual([0, 1]);
  g.setDrawRange(count - 2, Infinity);
  const index = vi.spyOn(g.index!, 'getX');
  expect(caster.intersectObject(left)).toEqual([]);
  expect(index).not.toHaveBeenCalled();
});

it('preserves opt-outs and custom vertex deformation', () => {
  const excluded = strips();
  const cast = vi.fn<Mesh['raycast']>();
  excluded.raycast = cast;
  const custom = strips();
  custom.getVertexPosition = custom.getVertexPosition.bind(custom);
  const morph = strips();
  morph.geometry.morphAttributes.position = [morph.geometry.getAttribute('position').clone()];
  const root = new Group().add(excluded, custom, morph);
  trimHullDraws(root, false);
  expect(excluded.raycast).toBe(cast);
  expect(custom.raycast).toBe(Mesh.prototype.raycast);
  expect(morph.raycast).toBe(Mesh.prototype.raycast);
});
