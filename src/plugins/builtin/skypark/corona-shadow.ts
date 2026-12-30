import {
  DataTexture,
  type BufferGeometry,
  type Object3D,
  type Group,
  Mesh,
  InstancedMesh,
  LinearFilter,
  LinearMipMapLinearFilter,
  RedFormat,
} from 'three/webgpu';
import { positionLocal, texture } from 'three/tsl';
import type { ShipContext } from './spec';
import type { Finishes } from './corona-finishes';

const size = 640;
const stride = 5.6;
const centre = (size - 1) / 2;

function footprint(depth: Uint8Array, g: BufferGeometry) {
  const index = g.index?.array;
  const p = g.getAttribute('position').array;
  if (!index) return;
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i]! * 3,
      b = index[i + 1]! * 3,
      c = index[i + 2]! * 3;
    const ha = -p[a + 1]!,
      hb = -p[b + 1]!,
      hc = -p[c + 1]!;
    if (Math.max(ha, hb, hc) < 11) continue;
    const x = p[a]! / stride + centre,
      z = p[a + 2]! / stride + centre;
    const u = (p[b]! - p[a]!) / stride,
      v = (p[b + 2]! - p[a + 2]!) / stride;
    const r = (p[c]! - p[a]!) / stride,
      t = (p[c + 2]! - p[a + 2]!) / stride;
    const det = u * t - v * r;
    if (det < 0.016) continue;
    const x1 = Math.ceil(x + Math.min(0, u, r)),
      x2 = Math.floor(x + Math.max(0, u, r));
    const z1 = Math.ceil(z + Math.min(0, v, t)),
      z2 = Math.floor(z + Math.max(0, v, t));
    for (let j = z1; j <= z2; j++) {
      for (let k = x1; k <= x2; k++) {
        const m = ((k - x) * t - (j - z) * r) / det;
        const n = ((j - z) * u - (k - x) * v) / det;
        if (m < 0 || n < 0 || m + n > 1) continue;
        const h = ha + (hb - ha) * m + (hc - ha) * n;
        const slot = j * size + k;
        depth[slot] = Math.max(depth[slot]!, Math.round(3.75 * h));
      }
    }
  }
}

function horizon(depth: Uint8Array, i: number, step: number, scale: number) {
  const d = depth[i]! + 3;
  const grade =
    Math.max(
      depth[i + step]! - d,
      (depth[i + 2 * step]! - d) * 0.5,
      (depth[i + 4 * step]! - d) * 0.25,
      (depth[i + 8 * step]! - d) * 0.125,
      (depth[i + 16 * step]! - d) * 0.0625,
    ) * scale;
  return (grade * Math.abs(grade)) / (1 + grade * grade);
}

function visibility(depth: Uint8Array) {
  const data = new Uint8Array(depth.length);
  const axes = [1, size - 1, size, size + 1];
  const scale = axes.map((d) =>
    d === 1 || d === size ? 1 / (3.75 * stride) : Math.SQRT1_2 / (3.75 * stride),
  );
  for (let i = 0; i < data.length; i++) {
    if (depth[i]! < 40) continue;
    let sum = 0;
    for (let k = 0; k < 4; k++) {
      const d = axes[k]!,
        s = scale[k]!;
      sum += Math.max(0, horizon(depth, i, d, s) + horizon(depth, i, -d, s));
    }
    data[i] = Math.min(198, Math.round(sum * 41));
  }
  return data;
}

function fixedMesh(node: Object3D): node is Mesh {
  return node instanceof Mesh && !(node instanceof InstancedMesh) && node.castShadow;
}

export function bakeShadows(ctx: ShipContext, root: Group, m: Finishes) {
  const depth = new Uint8Array(size * size);
  for (const node of root.children) {
    if (fixedMesh(node)) footprint(depth, node.geometry);
  }
  const map = ctx.bag.track(new DataTexture(visibility(depth), size, size, RedFormat));
  map.name = 'Corona · keel occlusion';
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipMapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  const occluded = texture(map, positionLocal.xz.div(size * stride).add(0.5)).r;
  const ao = occluded.mul(positionLocal.y.negate().smoothstep(11, 22)).oneMinus();
  for (const part of [m.ceramic, m.paint, m.alloy, m.carbon]) part.aoNode = ao;
}
