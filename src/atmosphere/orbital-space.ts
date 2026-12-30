import {
  abs,
  clamp,
  dot,
  exp,
  float,
  floor,
  fract,
  If,
  max,
  mix,
  pow,
  smoothstep,
  vec3,
} from 'three/tsl';
import { MathUtils, type Vector3 } from 'three/webgpu';
import { RADIUS_KM, type Direction, type Scalar } from './orbital-field';

export function starVisibility(observer: Vector3, sun: Vector3) {
  const radius = observer.length();
  const ratio = Math.min(1, RADIUS_KM / radius);
  const horizon = -Math.sqrt(1 - ratio * ratio);
  const daylight = MathUtils.smoothstep(observer.dot(sun) / radius - horizon, -0.19, -0.05);
  const space = MathUtils.smoothstep(radius - RADIUS_KM, 32, 90);
  return 1 - daylight * (1 - space);
}

function stars(direction: Direction, pixelAngle: Scalar, bins: number, density: number) {
  const hemisphere = direction.y.greaterThan(0).select(float(1), float(-1));
  const projected = direction.xz.div(abs(direction.y).add(1).sqrt());
  const cell = projected
    .mul(bins)
    .add(hemisphere.mul(bins + 1))
    .toConst();
  const id = floor(cell);
  const seed = fract(vec3(id.x, id.y, id.x).mul(vec3(0.1031, 0.103, 0.0973))).toVar();
  seed.addAssign(dot(seed, seed.yzx.add(33.33)));
  const random = fract(seed.xxy.add(seed.yzz).mul(seed.zyx)).toConst();
  const offset = fract(cell).sub(random.xy.mul(0.66).add(0.17));
  const magnitude = clamp(random.z.sub(1 - density).div(density), float(0), float(1));
  const brilliance = pow(magnitude, float(5)).toConst();
  const width = max(float(0.00025), pixelAngle.mul(0.44)).mul(bins);
  const radius = width.mul(brilliance.mul(0.63).add(0.72));
  const spot = exp(dot(offset, offset).div(radius.mul(radius)).negate());
  const temperature = mix(vec3(0.46, 0.67, 1), vec3(1, 0.83, 0.66), random.y.mul(random.y));
  return temperature.mul(spot).mul(magnitude.mul(0.055).add(brilliance.mul(0.61)));
}

export function deepSpace(sky: Direction, sun: Direction, pixelAngle: Scalar, visibility: Scalar) {
  const distance = sky.sub(sun).length().toConst();
  const corona = exp(distance.mul(-17))
    .mul(0.047)
    .add(exp(distance.mul(-85)).mul(2.1));
  const edge = pixelAngle.mul(0.7);
  const disc = smoothstep(float(0.00465).sub(edge), float(0.00465).add(edge), distance).oneMinus();
  const glare = vec3(1, 0.93, 0.81).mul(corona.add(disc.mul(43)));
  const galactic = abs(dot(sky, vec3(-0.483, 0.456, 0.747)));
  const ribbon = exp(galactic.mul(-6)).mul(0.0045);
  const background = vec3(0.0021, 0.0038, 0.0085).add(vec3(0.42, 0.58, 1).mul(ribbon));
  const radiance = background.add(glare).toVar();
  If(visibility.greaterThan(0), () => {
    const field = stars(sky, pixelAngle, 117, 0.044).add(
      stars(sky.zxy, pixelAngle, 241, 0.028).mul(0.19),
    );
    radiance.addAssign(field.mul(smoothstep(float(0.06), float(0.54), distance)).mul(visibility));
  });
  return radiance;
}
