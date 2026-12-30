import type { VehicleContext } from '@/plugins/sdk';
import * as T from 'three/webgpu';
import { normalLocal, positionLocal, texture, vec2 } from 'three/tsl';
import { sheetY } from './furniture-restraints';

const w = 576,
  h = 208,
  deck = 0.814,
  pitch = 184;
function contactMap(ctx: VehicleContext, name: string) {
  const data = new Uint8Array(w * h);
  const map = ctx.bag.track(new T.DataTexture(data, w, h, T.RedFormat));
  map.name = name;
  map.minFilter = map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return { map, data };
}
export function benchContact(ctx: VehicleContext) {
  const { map, data } = contactMap(ctx, 'Selene · work light occlusion');
  const p = positionLocal;
  const uv = vec2(
    p.z
      .add(0.965)
      .mul(pitch / w)
      .add(0.5),
    p.x
      .negate()
      .add(3.369)
      .mul(pitch / h),
  );
  const receiver = p.y.sub(0.817).abs().smoothstep(0.004, 0.009).oneMinus();
  return {
    shade: texture(map, uv).r.mul(receiver).oneMinus(),
    develop: (root: T.Group) => developContacts(silhouettes(root), map, data, false),
  };
}

export function berthContact(ctx: VehicleContext) {
  const { map, data } = contactMap(ctx, 'Selene · reading light occlusion');
  const p = positionLocal;
  const uv = vec2(
    p.z
      .add(0.739)
      .mul(pitch / w)
      .add(0.5),
    p.x.add(3.34).mul(pitch / h),
  );
  const receiver = p.y
    .sub(sheetY)
    .abs()
    .smoothstep(0.002, 0.014)
    .oneMinus()
    .mul(normalLocal.y.smoothstep(0.69, 0.96));
  return {
    shade: texture(map, uv).r.mul(receiver).mul(0.83).oneMinus(),
    develop(bedding: T.BufferGeometry[]) {
      const mesh = new Float32Array(bedding.reduce((n, g) => n + g.index!.count, 0) * 3);
      let offset = 0;
      for (const g of bedding) {
        const position = g.getAttribute('position'),
          idx = g.index!;
        for (let i = 0; i < idx.count; i++) {
          const j = idx.getX(i);
          mesh[offset++] = position.getZ(j) + 0.739;
          mesh[offset++] = position.getX(j) + 3.34;
          mesh[offset++] = position.getY(j) - sheetY;
        }
      }
      developContacts(mesh, map, data, true);
    },
  };
}

type Point = readonly [number, number, number];
function silhouettes(root: T.Group) {
  const vertices: number[] = [];
  for (const child of root.children) {
    if (!(child instanceof T.Mesh)) continue;
    const { geometry: g, material } = child as T.Mesh;
    if (Array.isArray(material) || material.transparent) continue;
    const p = g.getAttribute('position'),
      idx = g.index;
    if (!idx) continue;
    for (let i = 0; i < idx.count; i += 3) {
      const a = idx.getX(i),
        b = idx.getX(i + 1),
        c = idx.getX(i + 2);
      const x = p.getX(a),
        y = p.getY(a),
        z = p.getZ(a);
      if (x < 2.27 || x > 3.256 || z < -2.45 || z > 0.53 || y < 0.82 || y > 1.68) continue;
      if (Math.max(y, p.getY(b), p.getY(c)) < 0.824 || Math.min(y, p.getY(b), p.getY(c)) < 0.811)
        continue;
      if (Math.max(y, p.getY(b), p.getY(c)) > 1.7) continue;
      for (const j of [a, b, c])
        vertices.push(p.getZ(j) + 0.965, 3.369 - p.getX(j), p.getY(j) - deck);
    }
  }
  return vertices;
}

function footprint(mask: Uint8Array, vertices: ArrayLike<number>, source: Point | null) {
  mask.fill(0);
  const xy = new Float32Array(6);
  for (let i = 0; i < vertices.length; i += 9) {
    if (!source && Math.min(vertices[i + 2]!, vertices[i + 5]!, vertices[i + 8]!) > 0.036) continue;
    for (let j = 0; j < 3; j++) {
      const at = i + j * 3;
      const x = vertices[at]!,
        y = vertices[at + 1]!,
        z = vertices[at + 2]!;
      const project = source ? z / (source[2] - z) : 0;
      xy[j * 2] = (x + (x - (source?.[0] ?? 0)) * project) * pitch + w / 2;
      xy[j * 2 + 1] = (y + (y - (source?.[1] ?? 0)) * project) * pitch;
    }
    const a = xy[1]!,
      b = xy[3]!,
      c = xy[5]!;
    const end = Math.min(h - 1, Math.max(a, b, c) - 0.5);
    for (let y = Math.max(0, Math.ceil(Math.min(a, b, c) - 0.5)); y <= end; y++) {
      let left = w,
        right = 0;
      for (let j = 0; j < 6; j += 2) {
        const next = (j + 2) % 6;
        const u = xy[j + 1]!,
          v = xy[next + 1]!;
        if (u > y + 0.5 === v > y + 0.5) continue;
        const x = xy[j]! + ((xy[next]! - xy[j]!) * (y + 0.5 - u)) / (v - u);
        left = Math.min(x, left);
        right = Math.max(x, right);
      }
      const start = Math.max(1, Math.ceil(left - 0.5)),
        stop = Math.min(w - 1, Math.floor(right + 0.5));
      if (start < stop) mask.fill(1, y * w + start, y * w + stop);
    }
  }
}

function blur(src: Float32Array, dst: Float32Array, radius: number, axis: number) {
  const cols = axis === 1 ? w : h,
    rows = axis === 1 ? h : w;
  for (let i = 0; i < rows; i++) {
    const at = axis === 1 ? i * w : i;
    let sum = 0;
    for (let j = -radius; j < cols; j++) {
      if (j + radius < cols) sum += src[at + (j + radius) * axis]!;
      if (j > radius) sum -= src[at + (j - radius - 1) * axis]!;
      if (j >= 0) dst[at + j * axis] = sum / (radius * 2 + 1);
    }
  }
}

function developContacts(
  mesh: ArrayLike<number>,
  map: T.DataTexture,
  data: Uint8Array,
  berth: boolean,
) {
  const mask = new Uint8Array(w * h),
    density = new Float32Array(w * h),
    tmp = new Float32Array(w * h);
  const composite = (weight: number, radius: number) => {
    for (let i = 0; i < 2; i++) {
      blur(density, tmp, radius, 1);
      blur(tmp, density, radius, w);
    }
    for (let i = 0; i < data.length; i++) data[i] = Math.min(201, data[i]! + weight * density[i]!);
    density.fill(0);
  };
  const exposure = (sources: (Point | null)[], weight: number, radius: number) => {
    for (const lamp of sources) {
      footprint(mask, mesh, lamp);
      for (let i = 0; i < mask.length; i++) density[i] = density[i]! + mask[i]! / sources.length;
    }
    composite(weight, radius);
  };
  exposure([null], 108, 2);
  if (berth) {
    exposure([[-0.754, 0.385, 1.276 - sheetY]], 106, 2);
    exposure([[0, 0.52, 8]], 48, 7);
  } else {
    exposure(
      [-0.36, -0.18, 0, 0.18, 0.36].map((dx) => [0.356 + dx, 0.496, 0.942]),
      93,
      3,
    );
    exposure(
      [0.38, 0.89, 1.6].map((direction) => [-direction * 8, 3.9, 8]),
      52,
      6,
    );
  }
  for (let y = 0; y < h; y++) {
    data[y * w] = 0;
    data[y * w + w - 1] = 0;
  }
  data.fill(0, 0, w);
  data.fill(0, -w);
  map.needsUpdate = true;
}
