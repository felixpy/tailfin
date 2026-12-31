import type { Node } from 'three/webgpu';
import {
  Fn,
  If,
  abs,
  cameraProjectionMatrix,
  clamp,
  dot,
  float,
  max,
  min,
  mix,
  modelViewMatrix,
  normalize,
  positionLocal,
  positionViewDirection,
  reflect,
  refract,
  screenUV,
  smoothstep,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { stairwell, waterDatum } from './pool-entry';
import { hallEnd, hallWidth } from './gallery-plan';
import { waterIndex } from './shell-laminate';
import { rmsSlope } from './ripples';

type V = Node<'vec3'>;
type Pair = Node<'vec2'>;
type F = Node<'float'>;

export function waterProjection(point: V, tolerance: number | F) {
  const clip = cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(point, 1)));
  const uv = clip.xy.mul(vec2(0.5, -0.5)).div(clip.w.max(0.01)).add(0.5);
  const delta = uv.sub(screenUV);
  const edge = screenUV.min(screenUV.oneMinus());
  const limit = edge.mul(0.884).min(tolerance).max(0.00001);
  const q = delta.div(limit);
  const bounded = delta.div(q.mul(q).add(1).sqrt());
  return clamp(screenUV.add(bounded), 0.0004, 0.9996);
}

function boxDistance(half: Pair, ray: Pair) {
  const remaining = half.sub(positionLocal.xy.mul(ray.sign())).max(0.001);
  const t = remaining.div(ray.abs().max(0.0001));
  return min(t.x, t.y);
}

function stairIntersection(ray: V, wall: F) {
  const { x, z, half, going, steps, rise } = stairwell;
  const centre = -1.5 - z;
  return Fn(() => {
    const closest = wall.toVar();
    If(
      positionLocal.x
        .greaterThan(x - steps * going - 2.17)
        .and(
          positionLocal.y
            .sub(centre)
            .abs()
            .lessThan(half + 2.17),
        )
        .and(ray.z.lessThan(-0.01)),
      () => {
        const inv = ray
          .abs()
          .max(0.00001)
          .reciprocal()
          .mul(
            vec3(
              ray.x.lessThan(0).select(float(-1), float(1)),
              ray.y.lessThan(0).select(float(-1), float(1)),
              float(-1),
            ),
          )
          .toVar();
        const low = positionLocal.y
          .negate()
          .add(centre - half)
          .mul(inv.y);
        const high = positionLocal.y
          .negate()
          .add(centre + half)
          .mul(inv.y);
        const enter = low.min(high).max(0).toVar(),
          exit = low.max(high).toVar();
        const top = positionLocal.z.add(waterDatum);
        for (let i = 1; i <= steps; i++) {
          const a = positionLocal.x
            .negate()
            .add(x - going * i)
            .mul(inv.x);
          const b = a.add(inv.x.mul(going));
          const start = a
            .min(b)
            .max(enter)
            .max(
              top
                .add(rise * i)
                .negate()
                .mul(inv.z),
            );
          const end = a.max(b).min(exit);
          closest.assign(start.lessThan(end).select(closest.min(start), closest));
        }
      },
    );
    return closest;
  })();
}

function unpolarized(cosI: F, cosT: F, eta: F) {
  const a = eta.mul(cosI);
  const b = eta.mul(cosT);
  const s = a.sub(cosT).div(a.add(cosT).max(0.0001));
  const p = b.sub(cosI).div(b.add(cosI).max(0.0001));
  return s.mul(s).add(p.mul(p)).mul(0.5).clamp(0, 1);
}

function floorExit(passed: V, incoming: F) {
  const q = passed.xy
    .dot(passed.xy)
    .mul(waterIndex ** 2)
    .oneMinus();
  const w = q.fwidth().mul(0.57).clamp(0.001, 0.028);
  const rise = q.add(w).max(0).div(w.mul(4)).clamp(0, 0.5);
  const cosine = q.sub(w).max(0).add(rise.pow2().mul(w).mul(4)).sqrt();
  const back = unpolarized(passed.z.abs(), cosine, float(waterIndex));
  const returned = back.sub(incoming).div(incoming.oneMinus().max(0.001)).clamp();
  const ray = normalize(vec3(passed.xy.mul(waterIndex), cosine.negate()));
  return { returned, ray };
}

function cloudDetail(eye: V, passed: V, exit: V) {
  const detailAngle = 0.024;
  const cosOut = eye.z.sub(exit.z).mul(0.5).max(0.025);
  const angular = passed.z
    .negate()
    .mul(waterIndex)
    .div(cosOut)
    .sub(1)
    .mul(rmsSlope * 0.547);
  const error = exit.add(eye);
  const variance = angular.pow2().add(error.dot(error).mul(0.25));
  return variance
    .div(detailAngle ** 2)
    .pow2()
    .add(1)
    .reciprocal();
}

export function waterPaths(
  slope: Pair,
  inside: F,
  depth: number,
  ceiling: number,
  shaft: boolean,
  lift?: F,
) {
  const eye = normalize(vec4(positionViewDirection, 0).mul(modelViewMatrix).xyz).toConst();
  const normal = normalize(vec3(slope.x.negate(), slope.y, 1)).toConst();
  const sign = inside.mul(-2).add(1);
  const incident = eye.negate();
  const facing = abs(dot(eye, normal)).clamp(0.0001, 1);
  const eta = mix(float(1 / waterIndex), float(waterIndex), inside);
  const cosT = eta.pow2().mul(facing.pow2().oneMinus()).oneMinus().max(0).sqrt();
  const F = unpolarized(facing, cosT, eta).toConst();
  const passed = refract(incident, normal.mul(sign), eta).toConst();
  const hitFloor = float(depth).add(positionLocal.z).div(passed.z.negate().max(0.0001));
  const orbit = ceiling > 10;
  const end = boxDistance(vec2(3.8, 7.5), passed.xy);
  const wall = orbit ? end : stairIntersection(passed, end);
  const along = min(wall, hitFloor).toConst();
  const hit = positionLocal.add(passed.mul(along));
  const wallUv = waterProjection(hit, 0.192);
  const bed = floorExit(passed, F);
  const exit = bed.ray.toConst();
  const world = waterProjection(hit.add(exit.mul(420)), 0.047);
  const glass = smoothstep(float(-0.07), float(0.07), wall.sub(hitFloor));
  const returnLight = bed.returned.mul(glass);
  const through = shaft ? wallUv : mix(wallUv, world, glass);
  const refracted = mix(through, waterProjection(positionLocal.add(passed.mul(5)), 0.164), inside);
  const reflected = reflect(incident, normal).toConst();
  const half = orbit ? vec2(10.205, 10) : vec2((hallWidth + 7.16) * 0.5, (10 - hallEnd) * 0.5);
  const origin = orbit
    ? vec2(3.005, 1.5)
    : vec2((7.16 - hallWidth) * 0.5, 1.5 + (10 + hallEnd) * 0.5);
  const room = boxDistance(half.sub(origin.mul(reflected.xy.sign())), reflected.xy);
  const coping = boxDistance(vec2(3.8, 7.5), reflected.xy);
  const edge = positionLocal.add(reflected.mul(coping));
  const rim = edge.z
    .smoothstep(0.061, 0.073)
    .oneMinus()
    .mul(reflected.z.smoothstep(-0.009, 0.012))
    .mul(inside.oneMinus());
  const rimUv = waterProjection(vec3(edge.xy, edge.z.clamp(0.004, 0.069)), 0.28);
  const roof = float(orbit ? 14.451 : 6.478)
    .sub(positionLocal.z)
    .div(reflected.z.max(0.01));
  const distance = mix(
    min(room, roof),
    min(coping, float(depth).div(reflected.z.negate().max(0.01))),
    inside,
  );
  const virtual = positionLocal.add(reflected.mul(distance)).mul(vec3(1, 1, -1));
  const bounce = virtual.z.pow2().add(distance.mul(0.005).pow2()).sqrt();
  const z = mix(virtual.z, bounce, inside);
  const source = vec3(virtual.xy, lift ? z.add(lift.mul(2)) : z);
  const reflection = waterProjection(source, 0.172).flipX();
  const hidden = shaft ? float(0) : returnLight.mul(inside.oneMinus());
  const path = shaft
    ? along.add(hit.xy.length().smoothstep(3.3, 3.5).oneMinus().mul(glass).mul(4.3))
    : along;
  return {
    normal,
    eye,
    passed,
    hit,
    exit,
    wallUv,
    refracted,
    reflection,
    reflected,
    rim,
    rimUv,
    hidden,
    roomReturn: wall.sub(hitFloor.mul(2)).smoothstep(-0.12, 0.12),
    cloud: glass.mul(cloudDetail(eye, passed, exit)),
    path: mix(path.min(20), float(0), inside),
    reflectance: max(F, inside.mul(smoothstep(float(0.647), float(0.665), facing).oneMinus())),
  };
}
