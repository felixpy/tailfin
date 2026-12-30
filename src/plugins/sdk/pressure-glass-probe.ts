import * as T from 'three/webgpu';
import { select, texture, vec2 } from 'three/tsl';
import type { VehicleContext } from './index';
import type { GlassRoom } from './pressure-glass';

const size = 128;
const stride = 3 * size;
const count = 2 * size * stride;

function staticMesh(node: T.Object3D): node is T.Mesh {
  return (
    node instanceof T.Mesh && !(node instanceof T.InstancedMesh || node instanceof T.SkinnedMesh)
  );
}

export function bakePressureProbe(
  ctx: Pick<VehicleContext, 'bag'>,
  room: GlassRoom,
  roots: readonly T.Object3D[],
) {
  const pixels = new Uint8ClampedArray(count * 4);
  const depth = new Float32Array(count).fill(Infinity);
  const lower = new T.Vector3(...room.min);
  const upper = new T.Vector3(...room.max);
  const center = lower.clone().lerp(upper, 0.5);
  const scale = new T.Vector3(2, 2, 2).divide(upper.sub(lower));
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3();
  const m = new T.Vector3();
  const pigment = new T.Color();
  const matrix = new T.Matrix4();

  function raster(axis: number, direction: number, gain: number) {
    const u = (axis + 1) % 3;
    const v = (axis + 2) % 3;
    const ax = (a.getComponent(u) + 1) * (size / 2) - 0.5;
    const ay = (a.getComponent(v) + 1) * (size / 2) - 0.5;
    const bx = (b.getComponent(u) - a.getComponent(u)) * (size / 2);
    const by = (b.getComponent(v) - a.getComponent(v)) * (size / 2);
    const cx = (c.getComponent(u) - a.getComponent(u)) * (size / 2);
    const cy = (c.getComponent(v) - a.getComponent(v)) * (size / 2);
    const det = bx * cy - by * cx;
    if (Math.abs(det) < 0.18) return;
    const fromX = Math.max(0, Math.ceil(ax + Math.min(0, bx, cx)));
    const fromY = Math.max(0, Math.ceil(ay + Math.min(0, by, cy)));
    const toX = Math.min(size - 1, Math.floor(ax + Math.max(0, bx, cx)));
    const toY = Math.min(size - 1, Math.floor(ay + Math.max(0, by, cy)));
    const origin = axis * size + (direction > 0 ? stride * size : 0);
    const az = a.getComponent(axis) * direction;
    const bz = b.getComponent(axis) * direction - az;
    const cz = c.getComponent(axis) * direction - az;
    for (let y = fromY; y <= toY; y++) {
      for (let x = fromX; x <= toX; x++) {
        const q = ((x - ax) * cy - (y - ay) * cx) / det;
        const t = ((y - ay) * bx - (x - ax) * by) / det;
        if (q < 0 || t < 0 || q + t > 1) continue;
        const z = az + bz * q + cz * t;
        const index = origin + y * stride + x;
        if (z <= 0 || z > 1.08 || z >= depth[index]!) continue;
        depth[index] = z;
        const offset = index * 4;
        pixels[offset] = pigment.r * gain;
        pixels[offset + 1] = pigment.g * gain;
        pixels[offset + 2] = pigment.b * gain;
        pixels[offset + 3] = 255;
      }
    }
  }

  function capture(object: T.Object3D) {
    if (!staticMesh(object)) return;
    const { geometry, material } = object;
    const paint = geometry.getAttribute('color');
    const position = geometry.getAttribute('position');
    if (!position || !paint || Array.isArray(material) || material.transparent) return;
    const luminous = material instanceof T.MeshBasicMaterial;
    const indices = geometry.index;
    const length = indices?.count ?? position.count;
    for (let i = 0; i < length; i += 3) {
      const j = indices?.getX(i) ?? i;
      a.fromBufferAttribute(position, j).applyMatrix4(matrix).sub(center).multiply(scale);
      b.fromBufferAttribute(position, indices?.getX(i + 1) ?? i + 1)
        .applyMatrix4(matrix)
        .sub(center)
        .multiply(scale);
      c.fromBufferAttribute(position, indices?.getX(i + 2) ?? i + 2)
        .applyMatrix4(matrix)
        .sub(center)
        .multiply(scale);
      m.copy(a).add(b).add(c);
      const x = Math.abs(m.x),
        y = Math.abs(m.y),
        z = Math.abs(m.z);
      const axis = x > y && x > z ? 0 : y > z ? 1 : 2;
      const direction = Math.sign(m.getComponent(axis));
      pigment.setRGB(paint.getX(j), paint.getY(j), paint.getZ(j));
      raster(axis, direction, luminous ? 90 : axis === 1 ? (direction < 0 ? 184 : 82) : 134);
    }
  }
  for (const root of roots) {
    root.updateWorldMatrix(true, true);
    const inverse = root.matrixWorld.clone().invert();
    root.traverseVisible((object) => {
      matrix.multiplyMatrices(inverse, object.matrixWorld);
      capture(object);
    });
  }
  const atlas = ctx.bag.track(new T.DataTexture(new Uint8Array(pixels.buffer), stride, 2 * size));
  atlas.name = 'Pressure glazing · static room return';
  atlas.generateMipmaps = true;
  atlas.magFilter = T.LinearFilter;
  atlas.minFilter = T.LinearMipmapLinearFilter;
  atlas.needsUpdate = true;
  return atlas;
}

export function sampleProbe(atlas: T.DataTexture, hit: T.Node<'vec3'>, cone: T.Node<'float'>) {
  const x = hit.x.abs();
  const y = hit.y.abs();
  const z = hit.z.abs();
  const right = x.greaterThan(y.max(z));
  const upper = y.greaterThan(z);
  const sign = select(right, hit.x, select(upper, hit.y, hit.z));
  const face = vec2(select(right, 0, select(upper, 1, 2)), select(sign.greaterThan(0), 1, 0));
  const coord = select(right, hit.yz, select(upper, hit.zx, hit.xy))
    .mul(0.5)
    .add(0.5);
  const lod = cone.mul(size).max(coord.fwidth().length().mul(size)).max(1).log2().clamp(0.65, 3);
  const inset = lod.exp2().div(size);
  const uv = coord.clamp(inset, inset.oneMinus()).add(face).div(vec2(3, 2));
  return texture(atlas, uv).level(lod);
}
