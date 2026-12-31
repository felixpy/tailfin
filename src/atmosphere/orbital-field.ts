import {
  abs,
  atan,
  dFdx,
  dFdy,
  dot,
  float,
  If,
  length,
  mix,
  round,
  smoothstep,
  texture,
  vec2,
  vec3,
} from 'three/tsl';
import type * as THREE from 'three/webgpu';
import { EARTH_RADIUS_M } from './atmosphere-uniforms';

export type Direction = THREE.Node<'vec3'>;
export type Rotation = THREE.Node<'mat3'>;
export type Scalar = THREE.Node<'float'>;
type GlobeMap = THREE.Texture | THREE.TextureNode;
export type Maps = Record<'day' | 'night' | 'clouds' | 'detail', GlobeMap>;
export const RADIUS_KM = EARTH_RADIUS_M * 0.001;

export function globeAt(point: Direction) {
  const radial = length(point.xz).toConst();
  const longitude = atan(point.x, radial.lessThan(1e-7).select(float(1), point.z));
  const latitude = atan(point.y, radial);
  const uv = vec2(longitude, latitude)
    .mul(vec2(0.5 / Math.PI, -1 / Math.PI))
    .add(0.5)
    .toConst();
  const gradient = (delta: THREE.Node<'vec2'>) =>
    vec2(delta.x.sub(round(delta.x)), delta.y).toConst();
  const dx = gradient(dFdx(uv));
  const dy = gradient(dFdy(uv));
  return (map: GlobeMap, level?: number) => {
    const value = (
      level === undefined ? texture(map, uv).grad(dx, dy) : texture(map, uv).level(float(level))
    ).toVar();
    If(radial.lessThan(0.1), () => {
      const pole = vec2(0.5, point.y.greaterThan(0).select(float(0), float(1)));
      const cap = texture(map, pole).level(float(4));
      value.assign(mix(cap, value, smoothstep(float(0.009), float(0.1), radial)));
    });
    return value;
  };
}

export function region(point: Direction, map: GlobeMap) {
  const axes = abs(point).toConst();
  const square = axes.mul(axes).toConst();
  const fourth = square.mul(square).toConst();
  const w = fourth.div(dot(fourth, vec3(1))).toConst();
  return (widthKm: number, position = point) => {
    const p = position.mul(RADIUS_KM / widthKm).toConst();
    const x = texture(map, p.yz).toConst();
    const y = texture(map, p.zx).toConst();
    const z = texture(map, p.xy).toConst();
    const blend = (a: Scalar, b: Scalar, c: Scalar) => dot(w, vec3(a, b, c)).toConst();
    return {
      field: () => blend(x.b, y.b, z.b),
      streets: () => blend(x.a, y.a, z.a),
      slope: (sun: Direction) => {
        const tangent = sun.sub(point.mul(dot(sun, point))).toConst();
        const project = (v: THREE.Node<'vec2'>, light: THREE.Node<'vec2'>) =>
          dot(v.sub(0.5), light).mul(2);
        return blend(
          project(x.rg, tangent.yz),
          project(y.rg, tangent.zx),
          project(z.rg, tangent.xy),
        );
      },
    };
  };
}
