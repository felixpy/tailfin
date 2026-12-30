import * as T from 'three/webgpu';
import { float, positionLocal, texture, uv, vec2, vec3 } from 'three/tsl';
import type { VehicleContext } from '../index';
import { orbitalKey } from './irradiance-sources';
import { bakeDepth } from './shell-depth';
import { poolPrecision } from './precision';
import type { Point } from './club-kit-parts';

export const table: Point = [-8.45, 1.612, -6.02];
const size = 320,
  span = 0.738;
const sx = orbitalKey[0] / orbitalKey[1],
  sz = orbitalKey[2] / orbitalKey[1];
const h = 0.095;

export function tableShadow(ctx: VehicleContext, solid: T.Mesh) {
  const frame = new T.Group();
  frame.add(solid);
  solid.castShadow = true;
  const heights = new Uint16Array(size * size);
  const pixels = new Uint8ClampedArray(size * size * 2);
  const project = (x: number, z: number, sign: number) =>
    new T.Matrix4().set(
      1 / span,
      -x / span,
      0,
      0.5,
      0,
      -z / span,
      1 / span,
      0.5,
      0,
      sign,
      0,
      0,
      0,
      0,
      0,
      1,
    );
  bakeDepth(frame, project(sx, sz, 1), size, heights);
  for (let i = 0; i < heights.length; i++)
    pixels[2 * i] = (T.DataUtils.fromHalfFloat(heights[i]!) * 255) / h;
  bakeDepth(frame, project(0, 0, -1), size, heights);
  for (let i = 0; i < heights.length; i++) {
    const gap = -T.DataUtils.fromHalfFloat(heights[i]!);
    pixels[2 * i + 1] = gap < 0.065 ? 255 * Math.exp(-gap * 88) : 0;
  }
  solid.castShadow = false;
  frame.remove(solid);
  const map = ctx.bag.track(
    new T.DataTexture(new Uint8Array(pixels.buffer), size, size, T.RGFormat),
  );
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  map.name = 'Selene · desk visibility';
  return map;
}

export function tabletopVisibility(map: T.DataTexture) {
  const p = positionLocal.sub(vec3(...table));
  const pixel = p.xz.sub(vec2(sx, sz).mul(p.y)).div(span).add(0.5);
  let dark: T.Node<'float'> = float(0);
  for (const [u, v] of [
    [-0.71, -0.28],
    [0.28, -0.71],
    [0.71, 0.28],
    [-0.28, 0.71],
  ] as const) {
    const hit = texture(map, pixel.add(vec2(u / size, v / size)))
      .level(float(0))
      .r.mul(h);
    dark = dark.add(hit.sub(p.y).smoothstep(0.0035, 0.0095));
  }
  return dark.mul(0.193).oneMinus();
}

export function shadowPlane(ctx: VehicleContext, map: T.DataTexture) {
  const m = ctx.bag.track(
    new T.MeshBasicNodeMaterial({
      name: 'Selene · tabletop contact',
      color: 0x19151a,
      transparent: true,
      depthWrite: false,
      blending: T.CustomBlending,
      blendSrc: T.SrcAlphaFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneFactor,
    }),
  );
  m.contextNode = poolPrecision();
  const coord = vec2(uv().x, uv().y.oneMinus());
  let shade: T.Node<'float'> = float(0);
  for (const [u, v] of [
    [-0.86, -0.4],
    [0.4, -0.86],
    [0.86, 0.4],
    [-0.4, 0.86],
  ] as const) {
    const hit = texture(map, coord.add(vec2(u / size, v / size))).rg;
    shade = shade.add(hit.r.smoothstep(0.01, 0.13).mul(0.48).add(hit.g.mul(0.69)));
  }
  m.opacityNode = shade.mul(0.25).clamp(0, 0.83);
  const [dx, dy, dz] = table;
  const g = ctx.bag.track(
    new T.CircleGeometry(span / 2, 48).rotateX(-Math.PI / 2).translate(dx, dy + 0.00023, dz),
  );
  const mesh = new T.Mesh(g, m);
  mesh.name = m.name;
  return mesh;
}
