import {
  cameraPosition,
  float,
  mix,
  modelWorldMatrixInverse,
  normalWorld,
  positionLocal,
  positionWorld,
  reflect,
  texture,
  vec2,
  uv,
  vec3,
  vec4,
  vertexColor,
} from 'three/tsl';
import { verandaUV } from './nadir-salon';
import type { Node, Texture } from 'three/webgpu';
import { swell } from '@/plugins/sdk/pool/ripples';
import { reflection } from '@/plugins/sdk/surface';
import type { ShipContext } from './spec';
export function paneReflection({ reflectSky }: ShipContext) {
  const eye = cameraPosition.sub(positionWorld).normalize();
  const ray = modelWorldMatrixInverse
    .mul(vec4(reflect(eye.negate(), normalWorld), 0))
    .xyz.normalize();
  const at = positionLocal;
  const sky = reflection(reflectSky, [0.088, 0.124, 0.148], 'glazing');
  const run = float(751).sub(at.y).div(ray.y.max(0.008));
  const radius = at.xz.add(ray.xz.mul(run)).length();
  const covered = radius
    .smoothstep(738, 865)
    .oneMinus()
    .mul(ray.y.smoothstep(0.008, 0.05))
    .mul(at.y.smoothstep(723, 751).oneMinus());
  const exterior = sky.mul(mix(vec3(1), vec3(0.32, 0.285, 0.25), covered));
  const edge = ray.y.greaterThan(0).select(uv().y, uv().x);
  const reveal = edge.smoothstep(0, ray.y.abs().mul(2.45).add(0.84)).mul(0.45).add(0.55);
  return {
    sky,
    gallery: exterior,
    atrium: exterior.mul(reveal).mul(vertexColor().r),
  };
}

export function poolReflection(clock: Node<'float'>, wall: Texture) {
  const p = positionLocal;
  const distance = cameraPosition.sub(positionWorld).length();
  const eye = modelWorldMatrixInverse
    .mul(vec4(cameraPosition.sub(positionWorld), 0))
    .xyz.normalize();
  const near = distance.smoothstep(25, 84).oneMinus();
  const point = p.xz;
  let slope: Node<'vec2'> = vec2(0);
  for (const [a, w, h] of [
    ...swell,
    [2.2, 0.353, 0.000668] as const,
    [-1.72, 0.197, 0.000421] as const,
    [-2.81, 0.133, 0.000286] as const,
    [-0.72, 0.089, 0.000188] as const,
  ]) {
    const k = (2 * Math.PI) / w;
    const d = vec2(Math.cos(a) * k, Math.sin(a) * k);
    const phase = point
      .dot(d)
      .sub(clock.mul(Math.sqrt(9.81 * k)))
      .add(a * 5);
    slope = slope.add(
      d.mul(
        phase
          .cos()
          .mul(h)
          .mul(distance.smoothstep(w * 46, w * 122).oneMinus()),
      ),
    );
  }
  const wave = slope.mul(near);
  const n = vec3(wave.x.negate(), 1, wave.y.negate()).normalize();
  const ray = reflect(eye.negate(), n);
  const fresnel = eye.dot(n).clamp().oneMinus().pow(5).mul(0.949).add(0.041);
  const end = p.add(ray.mul(float(5.183).sub(p.x).div(ray.x.max(0.04))));
  const hit = end.z.abs().smoothstep(9.36, 9.87).oneMinus().mul(ray.x.smoothstep(0.04, 0.13));
  const light = end.y.sub(2.889).div(0.101).pow2().add(1).reciprocal().mul(hit);
  const roof = p.z.add(ray.z.mul(float(5.194).sub(p.y).div(ray.y.max(0.04))));
  const strip = roof.abs().sub(4.83).abs().sub(0.13).div(0.092).pow2().add(1).reciprocal();
  const downlight = strip.mul(end.y.smoothstep(5.19, 5.37)).mul(hit);
  const wash = end.y.smoothstep(2.42, 2.86).mul(hit).mul(0.065);
  const bars = light.mul(1.08).add(downlight.mul(0.68)).mul(near).add(wash);
  const lining = vec3(0.049, 0.057, 0.071).add(vec3(0.945, 0.665, 0.385).mul(bars));
  const scatter = vec3(0.009, 0.112, 0.127).mul(wave.y.mul(2.924).add(1));
  const rear = p.add(ray.mul(float(6.831).sub(p.x).div(ray.x.max(0.04))));
  const low = rear.y.smoothstep(0.97, 1.13).oneMinus();
  const inset = mix(end, rear, end.y.smoothstep(2.658, 2.791).oneMinus());
  const pointOnWall = mix(inset, mix(end, rear, 0.586), low);
  const local = pointOnWall.z.negate();
  const offset = local.add(2.35).mod(4.7).sub(2.35);
  const z = mix(local.clamp(-2.21, 2.21), offset, local.abs().smoothstep(2.27, 2.41).max(low));
  const [a, b] = verandaUV(0, 0),
    [c, d] = verandaUV(1, 1);
  const image = texture(
    wall,
    vec2(
      z.mul(c - a).add(a),
      pointOnWall.y
        .clamp(0.09, 5.18)
        .mul(d - b)
        .add(b),
    ),
  ).rgb;
  const mural = hit.mul(near).mul(end.y.smoothstep(5.06, 5.36).oneMinus());
  const reflectedWall = lining.add(image.mul(mural).mul(0.484));
  return mix(scatter, reflectedWall, fresnel);
}
