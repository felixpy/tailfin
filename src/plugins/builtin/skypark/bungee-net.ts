import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Mesh,
  Sphere,
  Vector3,
} from 'three/webgpu';
import { type Bed, center, half, rim, span, wall } from './bungee-bed';
import { webbing } from './bungee-weave';
import type { ShipContext } from './spec';

export function trampoline(ctx: ShipContext) {
  const nx = 128,
    nz = 144,
    stride = nx + 1;
  const n = stride * (nz + 1);
  const vertices = new Float32Array(3 * n),
    normals = new Float32Array(3 * n);
  const uv = new Float32Array(2 * n);
  const indices = new Uint16Array(nx * nz * 6);
  let index = 0;
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const k = j * stride + i;
      vertices[3 * k] = 2 * half * (i / nx - 0.5);
      vertices[3 * k + 2] = wall - (span * j) / nz;
      uv[k * 2] = i / nx;
      uv[k * 2 + 1] = j / nz;
      if (i < nx && j < nz) {
        indices[index++] = k;
        indices[index++] = k + 1;
        indices[index++] = k + stride;
        indices[index++] = k + 1;
        indices[index++] = k + stride + 1;
        indices[index++] = k + stride;
      }
    }
  const geometry = ctx.bag.track(new BufferGeometry());
  const position = new BufferAttribute(vertices, 3).setUsage(DynamicDrawUsage);
  const normal = new BufferAttribute(normals, 3).setUsage(DynamicDrawUsage);
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', normal);
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
  geometry.setIndex(new BufferAttribute(indices, 1));
  geometry.boundingSphere = new Sphere(
    new Vector3(0, rim - 2, center),
    Math.hypot(half, span / 2, 5),
  );
  const net = new Mesh(geometry, webbing(ctx));
  net.name = 'Skybound · elastic bed';
  net.receiveShadow = true;
  let flat = false;
  function update(cloth: Bed) {
    if (flat && !cloth.moving) return;
    flat = !cloth.moving;
    for (let i = 0; i < vertices.length; i += 3) {
      vertices[i + 1] = cloth.height(vertices[i]!, vertices[i + 2]!);
    }
    const scale = (2 * span) / nz;
    for (let j = 0; j <= nz; j++)
      for (let i = 0; i <= nx; i++) {
        const k = (j * stride + i) * 3 + 1;
        const x = vertices[i ? k - 3 : k]! - vertices[i < nx ? k + 3 : k]!;
        const z = vertices[j < nz ? k + 3 * stride : k]! - vertices[j ? k - 3 * stride : k]!;
        const inv = 1 / Math.sqrt(scale * scale + x * x + z * z);
        normals[k - 1] = x * inv;
        normals[k] = scale * inv;
        normals[k + 1] = z * inv;
      }
    normal.needsUpdate = position.needsUpdate = true;
  }
  return { net, update };
}
