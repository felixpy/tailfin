import * as THREE from 'three/webgpu';
import {
  cameraPosition,
  float,
  fwidth,
  mix,
  modelWorldMatrixInverse,
  normalLocal,
  normalMap,
  positionLocal,
  positionWorld,
  reflect,
  refract,
  uv,
  uniform,
  vec2,
  vec3,
  vec4,
  vertexColor,
} from 'three/tsl';
import { reflection } from '@/plugins/sdk/surface';
import { finishMap, minRoughness } from './corona-texel';
import type { ShipContext } from './spec';

export function horizonPools(ctx: ShipContext, seconds: THREE.Node<'float'>) {
  const map = finishMap(ctx, 256, 256, (x, y) => {
    const u = (x * Math.PI) / 128;
    const v = (y * Math.PI) / 128;
    const k = Math.sin(4 * u - 2 * v) + 0.6 * Math.sin(5 * v + 3 * u);
    const d =
      Math.sin(7 * u + 2 * v + k) +
      Math.cos(9 * v - 3 * u) +
      0.48 * Math.cos(14 * u - 7 * v - 0.4 * k);
    const f = Math.sin(5 * v + 1.2 * d) + Math.cos(3 * u - 7 * v + k);
    const dx = d * 0.036;
    const dy = f * 0.049;
    const n = 0.5 / Math.sqrt(1 + dx * dx + dy * dy);
    return [0.5 + dx * n, 0.5 + dy * n, 0.5 + n, Math.exp(-17 * (d + f) ** 2)];
  });
  const material = ctx.bag.track(
    new THREE.MeshStandardNodeMaterial({
      name: 'Corona · horizon pools',
      metalness: 0.012,
      envMapIntensity: 0.54,
    }),
  );
  const sunlight = uniform(1).onRenderUpdate(() =>
    THREE.MathUtils.smoothstep(ctx.lighting.sunElevation, -6, 18),
  );
  const pod = uv().x.lessThan(0);
  const entry = vec3(pod.select(uv().x.negate().sub(1), uv().x), uv().y.min(0), uv().y.max(0));
  const bounds = pod.select(vec3(15, 1.45, 7.7), vec3(54, 3.64, 13.06));
  const upper = normalLocal.y.smoothstep(0.84, 0.99);
  const ripple = map.sample(
    uv()
      .mul(0.13)
      .add(seconds.mul(vec2(0.024, -0.014))),
  );
  const swell = map.sample(
    uv()
      .yx.mul(0.27)
      .add(seconds.mul(vec2(0.037, 0.042))),
  );
  const slope = ripple.rg.add(swell.gr.mul(0.69)).sub(0.845).mul(upper);
  material.normalNode = normalMap(vec3(slope.add(0.5), 1));
  const eye = modelWorldMatrixInverse
    .mul(vec4(positionWorld.sub(cameraPosition), 0))
    .xyz.normalize();
  const bearing = pod.select(vec2(1, 0), positionLocal.xz).normalize();
  const ray = vec3(eye.z.mul(bearing.x).sub(eye.x.mul(bearing.y)), eye.y, eye.xz.dot(bearing));
  const n = mix(vec3(0, 0, -1), vec3(slope.x.mul(2), 1, slope.y.mul(2)), upper).normalize();
  const through = refract(ray, n, 1 / 1.333);
  const limits = mix(
    vec3(0, bounds.y.negate(), 0),
    vec3(bounds.x, 0, bounds.z),
    through.sign().mul(0.5).add(0.5),
  );
  const section = limits.sub(entry).abs().div(through.abs().max(0.0001));
  const path = section.x.min(section.y).min(section.z);
  const hit = entry.add(through.mul(path));
  const h = section.y.lessThanEqual(path).select(1, 0);
  const side = section.x.lessThanEqual(path).select(1, 0);
  const wall = mix(hit.xy, hit.zy, side);
  const tile = mix(wall, hit.xz, h);
  const joints = tile.mul(3);
  const pixel = fwidth(joints).max(0.0001);
  const border = joints.fract().sub(0.5).abs();
  const grout = border.sub(0.482).div(pixel).smoothstep(-0.5, 0.5);
  const visible = pixel.length().smoothstep(0.092, 0.49).oneMinus();
  const groutLine = grout.x.max(grout.y).mul(visible);
  const caustic = map.sample(tile.mul(0.179).sub(seconds.mul(vec2(-0.011, 0.023))));
  const caustic2 = map.sample(tile.yx.mul(0.26).add(seconds.mul(vec2(0.017, 0.018))));
  const depth = hit.y.negate().clamp(0, 3.64);
  const shine = caustic.a.add(caustic2.a).mul(0.56).add(0.82).mul(depth.mul(-0.23).exp());
  const jointOcclusion = bounds.z.sub(hit.z).min(hit.z).min(hit.x).min(bounds.x.sub(hit.x));
  const bounce = mix(vec3(0.106, 0.31, 0.34), vec3(0.267, 0.612, 0.579), h)
    .mul(shine)
    .mul(jointOcclusion.smoothstep(-0.2, 0.84).mul(h.mul(0.35)).add(0.62))
    .mul(groutLine.mul(-0.39).add(1));
  const span = bounds.x.mul(0.25);
  const fixtures = hit.x.div(span).fract().sub(0.5).mul(span);
  const factor = fixtures
    .pow2()
    .add(hit.y.add(pod.select(0.848, 1.53)).pow2())
    .add(hit.z.sub(bounds.z).pow2());
  const lamp = vec3(0.78, 0.935, 1).div(factor.mul(3.9).add(0.76));
  const lining = bounce.mul(sunlight.mul(0.82).add(0.18)).add(lamp);
  const clarity = vec3(-0.46, -0.127, -0.094).mul(path).exp();
  const volume = vec3(0.011, 0.145, 0.179).mul(sunlight.mul(0.69).add(0.31));
  const body = mix(volume, lining, clarity);
  const glancing = n.dot(ray.negate()).clamp().oneMinus().pow(5);
  const reflected = reflect(ray, n);
  const turn = reflected.xz
    .mul(float(7.7).sub(positionLocal.y).div(reflected.y.max(0.08)))
    .add(entry.xz);
  const stripe = turn.y.sub(2.32).abs().min(turn.y.sub(8.95).abs());
  const lights = stripe.smoothstep(0.04, 0.22).oneMinus().mul(visible);
  const ceiling = vec3(0.061, 0.068, 0.076).add(vec3(1, 0.58, 0.24).mul(lights));
  const top = mix(body, ceiling, glancing.mul(0.91).add(0.044));
  const front = body.add(reflection(ctx.reflectSky, [0.029, 0.042, 0.046]).mul(0.63));
  const line = entry.y.abs().smoothstep(0, 0.18).oneMinus().mul(upper.oneMinus());
  const light = mix(front, top, upper).add(vec3(0.12, 0.29, 0.28).mul(line));
  const tint = vertexColor().rgb.clamp(0.4, 1.28);
  material.roughnessNode = minRoughness.max(0.153);
  material.colorNode = tint.mul(vec3(0.012, 0.047, 0.061));
  material.emissiveNode = light.mul(tint.mul(0.63).add(0.37));
  return material;
}
