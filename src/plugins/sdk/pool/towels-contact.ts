import * as T from 'three/webgpu';
import { attribute, mix, texture, uv } from 'three/tsl';
import type { VehicleContext } from '../index';
import { benchTop } from './gallery-plan';
import { poolPrecision } from './precision';
import type { TowelAssets, TowelPlacement } from './towels-data';

export function towelContacts(
  ctx: VehicleContext,
  assets: TowelAssets,
  placements: readonly TowelPlacement[],
) {
  const data = new Uint8Array(192 * 192 * 2);
  for (let i = 0; i < data.length / 2; i++) {
    data[2 * i] = assets.drape.contact[i]!;
    data[2 * i + 1] = assets.stack.contact[i]!;
  }
  const stamps = ctx.bag.track(new T.DataTexture(data, 192, 192, T.RGFormat));
  stamps.name = 'Pool · terry occlusion';
  stamps.minFilter = stamps.magFilter = T.LinearFilter;
  stamps.needsUpdate = true;
  const material = ctx.bag.track(
    new T.MeshBasicNodeMaterial({
      name: 'Pool · towel contact',
      color: 0x1c1210,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      blending: T.CustomBlending,
      blendSrc: T.SrcAlphaFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneFactor,
    }),
  );
  material.contextNode = poolPrecision();
  const mask = texture(stamps, uv());
  material.opacityNode = mix(mask.r, mask.g, attribute('folded', 'float'));
  const points: number[] = [],
    coords: number[] = [],
    folded: number[] = [],
    indices: number[] = [];
  for (const item of placements) {
    const { x, y, z, yaw = 0, kind } = item;
    const hung = kind === 'drape';
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    const seat = item.seat ?? (hung ? 'gallery' : x < 0 ? 'window' : 'flat');
    function segment(x0: number, y0: number, x1: number, y1: number) {
      const base = folded.length;
      for (const v of [-0.43, 0.43]) {
        for (const edge of [0, 1]) {
          const xx = edge ? x1 : x0,
            yy = edge ? y1 : y0;
          const along = hung ? xx : c * xx + s * v;
          const across = hung ? v : c * v - s * xx;
          const dx = hung ? c * xx - s * v : xx;
          const dz = hung ? -s * xx - c * v : -v;
          points.push(x + dx, y + yy, z + dz);
          if (hung) coords.push((along + yy + 0.095) / 0.9, (across + 0.289) / 0.7);
          else coords.push((along + 0.263) / 0.526, (across + 0.221) / 0.442);
          folded.push(hung ? 0 : 1);
        }
      }
      indices.push(base, base + 1, base + 3, base, base + 3, base + 2);
    }
    if (seat === 'flat') {
      segment(hung ? 0 : -0.38, 0, hung ? 0.805 : 0.38, 0);
      continue;
    }
    const gallery = seat === 'gallery';
    const origin = hung ? 0 : (gallery ? benchTop.x : -7.007) - x;
    const radius = 0.005,
      corner = radius * (1 - Math.SQRT1_2);
    for (let i = 0; i < (gallery ? benchTop.count : 7); i++) {
      const a = origin + i * (gallery ? benchTop.pitch : 0.134),
        b = a + (gallery ? benchTop.width : 0.128);
      if (hung ? a > 0.805 : a > 0.36 || b < -0.36) continue;
      segment(a, -radius, a + corner, -corner);
      segment(a + corner, -corner, a + radius, 0);
      segment(a + radius, 0, b - radius, 0);
      segment(b - radius, 0, b - corner, -corner);
      segment(b - corner, -corner, b, -radius);
    }
    if (hung) segment(0, -0.05, 0, -0.005);
  }
  const geometry = ctx.bag.track(new T.BufferGeometry());
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(coords, 2));
  geometry.setAttribute('folded', new T.Float32BufferAttribute(folded, 1));
  geometry.setIndex(indices);
  const mesh = new T.Mesh(geometry, material);
  mesh.name = material.name;
  return mesh;
}
