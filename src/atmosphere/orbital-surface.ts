import { clamp, dot, exp, float, length, max, mix, pow, smoothstep, vec3 } from 'three/tsl';
import {
  globeAt,
  region,
  type Direction,
  type Maps,
  type Rotation,
  type Scalar,
} from './orbital-field';
import type { OrbitalImagery } from './orbital-imagery';
import { cloudLayers } from './orbital-weather';

export { CLOUD_HEIGHT_KM } from './orbital-weather';

function seaLight(
  normal: Direction,
  sun: Direction,
  ray: Direction,
  swell: Scalar,
  ripples: Scalar,
  coast: Scalar,
) {
  const halfway = sun.sub(ray).toConst();
  const cosine = dot(normal, halfway)
    .div(max(float(0.0001), length(halfway)))
    .toConst();
  const square = cosine.mul(cosine).toConst();
  const tangent2 = max(float(0), square.oneMinus()).div(max(float(0.05), square));
  const variance = swell.mul(0.024).add(0.012).toConst();
  const facets = exp(tangent2.negate().div(variance)).div(variance).toConst();
  const incidence = clamp(dot(normal, ray).negate(), float(0), float(1)).toConst();
  const edge = pow(incidence.oneMinus(), float(5)).toConst();
  const silver = facets.mul(edge.mul(0.092).add(0.029)).mul(ripples.mul(0.46).add(0.77));
  const body = mix(vec3(0.004, 0.022, 0.039), vec3(0.013, 0.078, 0.089), coast).mul(
    swell.mul(0.48).add(0.76),
  );
  return body.add(vec3(0.105, 0.174, 0.278).mul(edge)).add(vec3(1, 0.956, 0.88).mul(silver));
}

export function visibleEarth(
  normal: Direction,
  top: Direction,
  sun: Direction,
  ray: Direction,
  wind: Rotation,
  maps: Maps,
  imagery: OrbitalImagery,
  altitudeKm: Scalar,
) {
  const elevation = dot(normal, sun).toConst();
  const day = elevation.smoothstep(-0.084, 0.106).toConst();
  const incidence = elevation.add(elevation.pow2().add(0.00058).sqrt()).mul(0.5);
  const light = incidence.sqrt().mul(1.13).add(0.061).mul(day);
  const tint = mix(
    vec3(1.37, 0.53, 0.23),
    vec3(1.0, 0.98, 0.96),
    smoothstep(float(-0.01), float(0.25), elevation),
  );
  const at = globeAt(normal);
  const albedo = at(maps.day).rgb.toConst();
  const night = at(maps.night).rgb.toConst();
  const nearby = at(maps.day, 1.4).rgb.toConst();
  const dark = (color: Direction) =>
    color.r.add(color.g.mul(0.5)).smoothstep(0.0038, 0.0105).oneMinus();
  const offshore = dark(nearby).toConst();
  const globalSea = dark(albedo).toConst();
  const tile = imagery.sample(normal, elevation);
  const detail = tile.color.rgb;
  const weight = tile.weight.mul(elevation.smoothstep(0, 0.092)).toConst();
  const blue = detail.b.sub(detail.r).div(detail.r.add(detail.b).add(0.014));
  const blueWater = blue.smoothstep(0.22, 0.49).mul(detail.r.smoothstep(0.055, 0.15).oneMinus());
  const chart = offshore
    .mul(blue.smoothstep(0.01, 0.22))
    .mul(detail.r.smoothstep(0.049, 0.14).oneMinus());
  const water = max(blueWater, chart);
  const ocean = mix(globalSea, water, weight).toConst();
  const coast = smoothstep(float(0.005), float(0.054), nearby.r.add(nearby.g)).mul(0.26);
  const local = region(normal, maps.detail);
  const hills = local(172);
  const fine = local(19.4);
  const ridges = hills.field();
  const grain = fine.field();
  const sea = seaLight(normal, sun, ray, ridges, grain, coast);

  const contrast = length(albedo.sub(nearby)).toConst();
  const relief = smoothstep(float(0.012), float(0.13), contrast).toConst();
  const approach = smoothstep(float(30), float(540), altitudeKm).oneMinus();
  const roughness = relief.mul(0.6).add(0.38).mul(approach.mul(0.35).add(0.74));
  const slope = hills.slope(sun).mul(0.64).add(fine.slope(sun).mul(0.46));
  const grainLight = ridges.sub(0.5).mul(0.78).add(grain.sub(0.5).mul(0.44));
  const variation = clamp(grainLight.sub(slope).mul(roughness).add(1), float(0.5), float(1.56));
  const fallback = max(vec3(0), albedo.add(albedo.sub(nearby).mul(0.1)))
    .mul(1.75)
    .mul(variation);
  const luminance = dot(detail, vec3(0.299, 0.587, 0.114)).toConst();
  const bright = luminance.smoothstep(0.09, 0.58);
  const land = mix(detail, vec3(luminance), float(0.065))
    .mul(vec3(1.11, 1.12, 1.16))
    .mul(bright.mul(-0.41).add(1));
  const terrain = mix(fallback, land, weight);
  const shore = detail.g.sub(detail.b.mul(0.87)).smoothstep(0.003, 0.08).mul(offshore.oneMinus());
  const waterbody = mix(sea, detail, weight.mul(shore).mul(0.59));
  const surface = mix(terrain, waterbody, ocean).mul(light).mul(tint);

  const towns = max(float(0), night.r.sub(night.b.mul(0.53)).sub(0.006));
  const measured = tile.color.a.smoothstep(0.045, 1).toConst();
  const lights = tile.weight.mul(elevation.smoothstep(-0.06, 0).oneMinus());
  const radiance = measured.pow2().mul(detail.r.mul(0.68).add(0.32));
  const signal = mix(towns, radiance, lights).toConst();
  const district = hills.streets().mul(0.3).add(fine.streets().mul(0.55));
  const lit = signal.mul(district.add(0.53)).mul(day.oneMinus());
  const amber = mix(
    vec3(1, 0.395, 0.126),
    vec3(1, 0.79, 0.58),
    signal.smoothstep(0.22, 0.93).mul(0.82),
  );
  const city = amber.mul(lit).add(night.mul(0.029).mul(day.oneMinus())).toConst();
  const ambient = vec3(0.005, 0.011, 0.02).mul(albedo.mul(0.95).add(0.5)).mul(day.oneMinus());
  const clouds = cloudLayers(normal, top, sun, ray, wind, maps, altitudeKm);
  const air = vec3(0.208, 0.297, 0.39).mul(light).mul(tint);
  const veil = dot(normal, ray).negate().smoothstep(0.12, 0.96).oneMinus().mul(0.028).add(0.018);
  const ground = mix(surface.mul(clouds.shadow), air, veil);
  return clouds.composite(ground.add(ambient), city);
}
