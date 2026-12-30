import {
  cos,
  dot,
  exp,
  float,
  If,
  max,
  mix,
  normalize,
  sin,
  smoothstep,
  sqrt,
  texture,
  vec2,
  vec3,
} from 'three/tsl';
import {
  globeAt,
  RADIUS_KM,
  type Direction,
  type Maps,
  type Rotation,
  type Scalar,
} from './orbital-field';
import { DETAIL_MEAN } from './orbital-detail';

export const CLOUD_HEIGHT_KM = 8.8;
const lowerHeightKm = 2.45;

function shell(point: Direction, direction: Direction, heightKm: number) {
  const cosine = max(float(0), dot(point, direction)).toConst();
  const h = heightKm / RADIUS_KM;
  const offset = float(h * (2 + h));
  const t = offset.div(sqrt(cosine.mul(cosine).add(offset)).add(cosine));
  return normalize(point.add(direction.mul(t))).toConst();
}

function opticalDepth(density: Scalar, incidence: Scalar, extinction: number) {
  const path = max(float(0.28), incidence).toConst();
  return exp(density.mul(-extinction).div(path)).oneMinus().toConst();
}

function chart(point: Direction) {
  const rate = point.y.add(0.55).mul(2).clamp(0, 1).toConst();
  const extent = point.y.add(0.05).max(0).add(rate.pow2().mul(0.25)).add(0.7);
  const inv = float(1).div(extent).toConst();
  const uv = point.xz.mul(inv).toConst();
  return {
    km: uv.mul(2 * RADIUS_KM).toConst(),
    project(tangent: Direction) {
      return tangent.xz.sub(uv.mul(tangent.y.mul(rate))).mul(inv.mul(2));
    },
  };
}

const chartBlend = (point: Direction) =>
  point.y.smoothstep(-0.28, 0.28).mul(0.79).add(0.105).toConst();
const opposite = (point: Direction) => point.zyx.negate().toConst();

const airMassKm = 967;
const bankKm = 173;
const cellKm = 52;
const lightStepKm = 3.6;

function airMass(point: Direction, map: Maps['detail']) {
  const plane = chart(point);
  const sample = texture(map, plane.km.div(airMassKm)).toConst();
  return { plane, humidity: sample.b.sub(DETAIL_MEAN).toConst(), gradient: sample.rg.sub(0.5) };
}

function bank(
  { plane, humidity, gradient }: ReturnType<typeof airMass>,
  path: Direction,
  height: Scalar,
  map: Maps['detail'],
  shadow: boolean,
) {
  const km = plane.km.add(plane.project(path).mul(height)).toConst();
  const frequencies = (p: typeof km) =>
    p.yx.mul(vec2(0.011, 0.0077)).add(p.mul(vec2(0.003, 0.002)));
  const phase = frequencies(km).toConst();
  const bend = vec2(22.7, 31.4);
  const drift = vec2(18.6, -12.7);
  const flow = km.add(sin(phase).mul(bend)).add(humidity.mul(drift));
  const axis = vec2(0.78, 1.14);
  const front = flow.mul(axis).toConst();
  const sheet = texture(map, front.div(bankKm)).toConst();
  const broad = sheet.b.sub(DETAIL_MEAN).toConst();
  const curl = vec2(front.y.add(broad.mul(3.4)), humidity.mul(4.6).sub(front.x)).toConst();
  const sample = texture(map, curl.div(cellKm));
  const cell = (shadow ? sample.bias(float(0.88)) : sample).toConst();
  return {
    broad,
    cap: cell.b.sub(DETAIL_MEAN),
    fine: () => texture(map, curl.div(6.7)).b,
    light(tangent: Direction) {
      const along = plane.project(tangent).toConst();
      const moistureSlope = dot(gradient, along)
        .mul(64 / airMassKm)
        .toConst();
      const shear = cos(phase).mul(frequencies(along)).mul(bend);
      const step = along.add(shear).add(moistureSlope.mul(drift)).mul(axis).toConst();
      const ahead = texture(map, front.add(step.mul(lightStepKm)).div(bankKm));
      const slope = dot(sheet.rg.sub(0.5), step)
        .mul(64 / bankKm)
        .toConst();
      const curlStep = vec2(step.y.add(slope.mul(3.4)), moistureSlope.mul(4.6).sub(step.x));
      const small = dot(cell.rg.sub(0.5), curlStep).mul((64 * 1.24) / cellKm);
      return { face: slope.mul(4.7), small, rise: ahead.b.sub(sheet.b).mul(5.1) };
    },
  };
}

function cumulus(point: Direction, path: Direction, maps: Maps, approach: Scalar, shadow: boolean) {
  const weather = globeAt(point)(maps.clouds).r.toConst();
  const blend = chartBlend(point);
  const a = airMass(point, maps.detail);
  const b = airMass(opposite(point), maps.detail);
  const humidity = mix(b.humidity, a.humidity, blend).toConst();
  const moist = weather.smoothstep(0.02, 0.39).toConst();
  const lift = humidity.add(weather.sub(0.25).mul(0.22)).smoothstep(-0.18, 0.14).toConst();
  const storm = weather.add(humidity.mul(0.65)).smoothstep(0.51, 0.83);
  const crest = moist
    .mul(0.87)
    .add(lift.mul(moist.mul(1.4).add(0.5)))
    .add(storm.mul(1.65))
    .add(1.25);
  const incidence = dot(point, path).toConst();
  const tangent = path.sub(point.mul(incidence)).toConst();
  const offset = crest.sub(lowerHeightKm).div(incidence.max(0.2)).toConst();
  const north = bank(a, tangent, offset, maps.detail, shadow);
  const south = bank(b, opposite(tangent), offset, maps.detail, shadow);
  const sheet = mix(south.broad, north.broad, blend).toConst();
  const cap = mix(south.cap, north.cap, blend).toConst();

  const broken = lift.mul(0.26).add(0.18).toConst();
  const variation = humidity.mul(0.41).add(sheet.mul(0.6)).add(cap.mul(broken));
  const cover = weather
    .mul(0.978)
    .add(variation.mul(moist.mul(0.61).add(0.45)))
    .toVar();
  If(approach.greaterThan(0), () => {
    const detail = mix(south.fine(), north.fine(), blend).sub(DETAIL_MEAN);
    cover.addAssign(detail.mul(approach).mul(broken).mul(0.66));
  });
  const fill = cover.smoothstep(0.132, 0.672).mul(weather.smoothstep(0.01, 0.105)).toConst();
  const density = fill.mul(fill.mul(0.37).add(0.63)).toConst();
  return {
    density,
    light(sun: Direction) {
      const elevation = dot(point, sun).toConst();
      const along = sun.sub(point.mul(elevation)).toConst();
      const n = north.light(along);
      const s = south.light(opposite(along));
      const slope = mix(s.face, n.face, blend)
        .add(mix(s.small, n.small, blend).mul(lift.mul(0.52).add(0.46)))
        .toConst();
      const horizon = mix(s.rise, n.rise, blend).sub(elevation.mul(lightStepKm));
      const occulted = horizon.smoothstep(-0.45, 1.3);
      const crown = sheet.mul(0.58).add(cap.mul(broken)).add(fill.mul(0.175));
      const direct = crown.add(0.49).sub(slope.mul(0.81)).sub(occulted.mul(0.52)).clamp(0, 1);
      return mix(vec3(0.176, 0.266, 0.402), vec3(1.037, 1.019, 0.986), direct).toConst();
    },
  };
}

function filaments(point: Direction, map: Maps['detail']) {
  const km = chart(point).km;
  const shear = sin(km.yx.mul(0.0184).add(km.mul(0.0079)));
  const streak = km
    .add(shear.mul(26))
    .mul(vec2(1 / 365, 1 / 114))
    .toConst();
  return {
    broad: texture(map, streak).b,
    fine: () => texture(map, streak.mul(7.2)).b,
  };
}

function cirrus(point: Direction, maps: Maps, approach: Scalar) {
  const eddy = sin(point.yzx.mul(43).add(point.zxy.mul(31))).mul(0.0051);
  const flow = normalize(point.add(eddy)).toConst();
  const weather = globeAt(flow)(maps.clouds, 1).r.toConst();
  const blend = chartBlend(flow);
  const n = filaments(flow, maps.detail);
  const s = filaments(opposite(flow), maps.detail);
  const threads = mix(s.broad, n.broad, blend).sub(DETAIL_MEAN);
  const cover = weather.mul(0.76).add(threads.mul(0.65)).toVar();
  If(approach.greaterThan(0), () => {
    const wisps = mix(s.fine(), n.fine(), blend).sub(DETAIL_MEAN);
    cover.addAssign(wisps.mul(approach).mul(0.19));
  });
  return cover.smoothstep(0.112, 0.713).mul(weather.smoothstep(0.01, 0.14)).toConst();
}

function radiance(point: Direction, sun: Direction, extent: number) {
  const elevation = dot(point, sun).toConst();
  const light = smoothstep(float(-extent), float(0.025), elevation).toConst();
  const tint = mix(
    vec3(1.6, 0.51, 0.23),
    vec3(1.0, 0.98, 0.97),
    smoothstep(float(-extent * 0.25), float(0.26), elevation),
  );
  const energy = sqrt(max(float(0), elevation.add(extent)))
    .mul(0.984)
    .add(0.159)
    .mul(light);
  return tint
    .mul(energy)
    .add(vec3(0.005, 0.008, 0.018))
    .toConst();
}

export function cloudLayers(
  normal: Direction,
  top: Direction,
  sun: Direction,
  ray: Direction,
  wind: Rotation,
  maps: Maps,
  altitudeKm: Scalar,
) {
  const approach = smoothstep(float(24), float(140), altitudeKm).oneMinus().toConst();
  const low = shell(normal, ray.negate(), lowerHeightKm);
  const light = wind.mul(sun).toConst();
  const lower = cumulus(
    wind.mul(low).toConst(),
    wind.mul(ray.negate()).toConst(),
    maps,
    approach,
    false,
  );
  const shear = (point: Direction) => wind.mul(wind.mul(point)).toConst();
  const upper = cirrus(shear(top), maps, approach);
  const attenuation = dot(normal, sun).toConst();
  const nearMask = opticalDepth(lower.density, dot(low, ray).negate(), 2.65);
  const farMask = opticalDepth(upper, dot(top, ray).negate(), 0.243);
  const toLower = shell(normal, sun, lowerHeightKm);
  const toUpper = shell(normal, sun, CLOUD_HEIGHT_KM);
  const baseShadow = cumulus(wind.mul(toLower).toConst(), light, maps, approach, true);
  const highShadow = cirrus(shear(toUpper), maps, approach);
  const blocked = opticalDepth(baseShadow.density, attenuation, 1.94);
  const upperShadow = opticalDepth(highShadow, attenuation, 0.245);
  const tint = vec3(0.718, 0.662, 0.565).mul(blocked);
  const shadow = tint.oneMinus().mul(upperShadow.mul(0.55).oneMinus()).toConst();
  const overhead = mix(highShadow, upper, float(lowerHeightKm / CLOUD_HEIGHT_KM));
  const canopy = opticalDepth(overhead, dot(low, sun), 0.245);
  const diffuse = radiance(low, sun, 0.046)
    .mul(lower.light(light))
    .mul(canopy.mul(0.63).oneMinus())
    .toConst();
  const forward = dot(sun, ray).smoothstep(0.31, 0.98);
  const veil = radiance(top, sun, 0.067).mul(forward.mul(0.36).add(0.83));
  return {
    shadow,
    composite(ground: Direction, lamps: Direction) {
      const cityGlow = lamps.mul(0.085);
      const under = mix(ground.add(lamps), diffuse.add(cityGlow), nearMask);
      return mix(under, veil, farMask);
    },
  };
}
