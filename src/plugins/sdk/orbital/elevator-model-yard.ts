import * as T from 'three/webgpu';
import { normalLocal, vec3 } from 'three/tsl';
import type { VehicleContext } from '@/plugins/sdk';
import { panelFinish } from './capsule-model-coating';
import { type Parts, type Paint, type V, gun, zinc } from './room-parts';

export const railX = 2.92;
export const railZ = 1.913;
export const railFace = 0.0665;
export const skirtRadius = 2.42;
export const skirtSegments = 96;
export const bufferStroke = 0.098;
export const guideLight: Paint = [0xffc889, -1.4, 0];
export const wheelRadius = 0.372;
export const rollerLevels = [0.406, 2.474] as const;
export const guidePort = { x: -1.691, z: -2.56, lower: 0.508, upper: 2.399 };
export const ceramic: Paint = [0xdedfd7, 0.51, 0.13];
export const anodized: Paint = [0xb69b76, 0.35, 0.68];
export const hardChrome: Paint = [0xb6bfc5, 0.28, 0.71];
export const cast: Paint = [0x535d67, 0.53, 0.38];
export const carbon: Paint = [0x272e35, 0.75, 0.14];
export const tau = Math.PI * 2;

export function structure(ctx: VehicleContext, limb?: T.Node<'vec2'>) {
  const { mat, paint, metal, earth } = panelFinish(ctx, 'Selene · brushed steel and baked enamel');
  mat.side = T.DoubleSide;
  const bounce = normalLocal.y.mul(-0.067).add(0.165).mul(metal.mul(-0.55).add(1));
  const diffuse = paint.mul(vec3(0.75, 0.88, 1)).mul(bounce);
  mat.emissiveNode = limb ? diffuse.add(earth(limb)) : diffuse;
  return mat;
}
export function mount(
  ctx: VehicleContext,
  parent: T.Group,
  name: string,
  p: Parts,
  finish: T.Material,
) {
  const [opaque, lit] = p.meshes(ctx);
  opaque!.material = finish;
  opaque!.castShadow = opaque!.receiveShadow = true;
  opaque!.name = 'Selene · ' + name;
  parent.add(opaque!);
  if (lit!.geometry.index!.count) {
    lit!.name = opaque!.name + ' lamps';
    parent.add(lit!);
  }
}

export function piston(p: Parts, a: V, b: V, r: number, paint: Paint = cast) {
  const along = (t: number): V => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
  p.rod(paint, a, along(0.58), r, 24);
  p.rod(gun, along(0.54), along(0.64), r * 1.09, 24);
  p.rod(zinc, along(0.59), along(0.61), r * 1.105, 24);
  p.rod(hardChrome, along(0.637), b, r * 0.56, 24);
  p.rod(gun, along(0.94), b, r * 0.79, 24);
}
