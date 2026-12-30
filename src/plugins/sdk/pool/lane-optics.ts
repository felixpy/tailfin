import type { Node } from 'three/webgpu';
import {
  cameraProjectionMatrix,
  cameraProjectionMatrixInverse,
  cameraNear,
  float,
  Fn,
  If,
  getViewPosition,
  mix,
  modelViewMatrix,
  positionLocal,
  positionView,
  screenSize,
  texture,
  uniformArray,
  vec2,
  vec3,
  vec4,
  viewportSharedTexture,
} from 'three/tsl';
import type { VehicleContext } from '../index';
import { knots, spanLength, rimRadius, x, laneAxis } from './lane-axis';
import type { waterPaths } from './optics';

type V = Node<'vec3'>;
type Pair = Node<'vec2'>;
type F = Node<'float'>;

function project(p: V) {
  const clip = cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(p, 1)));
  return clip.xy.mul(vec2(0.5, -0.5)).div(clip.w.max(0.001)).add(0.5);
}

export function laneOptics(
  ctx: VehicleContext,
  paths: ReturnType<typeof waterPaths>,
  uv: Pair,
  onDeck: F,
  mirror: V,
) {
  const origin = positionLocal.add(paths.eye.mul(positionView.length())).toConst();
  const view = getViewPosition(uv, float(0.5), cameraProjectionMatrixInverse);
  const ray = vec4(view, 0).mul(modelViewMatrix).xyz.normalize().toConst();
  if (ctx.id !== 'nadir') {
    const capture = viewportSharedTexture(uv);
    return {
      capture,
      returned: float(0),
      through: capture,
      path: paths.path,
      reflection: mirror,
      cover: float(0),
      origin,
      ray,
    };
  }
  const axis = uniformArray<'vec4'>(laneAxis(ctx), 'vec4');
  function cable(y: F) {
    const u = y
      .div(-spanLength)
      .add(knots * 0.5)
      .clamp(0, knots);
    const i = u.floor().min(knots - 1);
    const span = axis.element(i.toUint()).toConst();
    const centre = mix(span.xy, span.zw, u.sub(i)).add(vec2(x, 0));
    const delta = span.xy.sub(span.zw);
    const tangent = vec3(delta.x, spanLength, delta.y).normalize().toConst();
    const normal = (v: V) => v.sub(tangent.mul(tangent.dot(v)));
    return { centre: vec3(centre.x, y, centre.y).toConst(), tangent, normal };
  }
  const radial = ray.xz;
  const foot = origin.xz.sub(vec2(x, 0));
  const seed = foot.dot(radial).negate().div(radial.dot(radial).max(0.00001));
  const approximate = origin.add(ray.mul(seed)).toConst();
  const first = cable(approximate.y);
  const approach = first.normal(ray).toConst();
  const correction = first.centre
    .sub(approximate)
    .dot(approach)
    .div(approach.dot(approach).max(0.00001))
    .clamp(-1.6, 1.6);
  const t = seed.add(correction).toConst();
  const hit = origin.add(ray.mul(t)).toConst();
  const span = cable(hit.y);
  const offset = hit.sub(span.centre);
  const lateral = ray.cross(span.tangent);
  const across = lateral.div(lateral.length().max(0.0001));
  const side = across.dot(offset).toConst();
  const focalScale = cameraProjectionMatrix.mul(vec4(0, 1, 0, 0)).y;
  const pixel = t.mul(2).div(focalScale.mul(screenSize.y));
  const guard = pixel
    .mul(1.5)
    .clamp(0.004, 0.034)
    .add(rimRadius + 0.003);
  const occluded = hit.y
    .abs()
    .lessThan(7.57)
    .and(t.greaterThan(cameraNear))
    .and(side.abs().lessThan(guard))
    .and(onDeck.lessThan(0.5));
  function outsideRim(sign: number) {
    const shift = across.mul(guard.mul(sign).sub(side));
    return project(hit.add(shift));
  }
  function margin(at: Pair) {
    const space = at.min(at.oneMinus()).mul(screenSize);
    return space.x.min(space.y);
  }
  const taps = Fn(() => {
    const result = vec3(uv, 0).toVar();
    If(occluded, () => {
      const left = outsideRim(-1);
      const right = outsideRim(1);
      const a = margin(left);
      const b = margin(right);
      const fallback = b.greaterThan(a).select(float(1), float(0));
      const fraction = side.div(guard).mul(0.5).add(0.5).clamp();
      const blend = mix(fallback, fraction, a.min(b).smoothstep(0.6, 4));
      result.assign(blend.greaterThanEqual(1).select(vec3(right, 0), vec3(left, blend)));
    });
    return result;
  })();
  const background = taps.xy;
  const local = cable(positionLocal.y);
  const relative = local.normal(positionLocal.sub(local.centre)).toConst();
  const afloat = onDeck.oneMinus().mul(positionLocal.y.abs().smoothstep(7.49, 7.51).oneMinus());
  function contact(direction: V) {
    const slope = local.normal(direction);
    const speed = slope.dot(slope).max(0.0001);
    const distance = relative.dot(slope).negate().div(speed).clamp(0, 0.21);
    const miss = relative.add(slope.mul(distance)).length();
    const radius = mix(float(0.043), float(0.016), positionLocal.y.abs().smoothstep(7.19, 7.21));
    const cover = miss.sub(radius).smoothstep(-0.008, 0.006).oneMinus().mul(afloat);
    const cut = radius.pow2().sub(miss.pow2()).max(0).div(speed).sqrt();
    const along = distance.sub(cut).max(0);
    return { cover, along };
  }
  const near = contact(paths.passed);
  const returned = contact(paths.reflected);
  const wetSide = project(positionLocal.add(paths.passed.mul(near.along)));
  const front = near.cover.greaterThan(0);
  const wet = front.select(float(1), float(0));
  const capture = viewportSharedTexture(mix(background, wetSide, wet));
  const weight = mix(taps.z, near.cover.oneMinus(), wet).toConst();
  const neighbour = Fn(() => {
    const color = vec4(0).toVar();
    If(weight.greaterThan(0), () => {
      const at = front.select(background, outsideRim(1));
      color.assign(texture(capture.value, at).level(float(0)));
    });
    return color;
  })();
  const through = mix(capture, neighbour, weight);
  const rim = Fn(() => {
    const color = vec3(0).toVar();
    If(returned.cover.greaterThan(0), () => {
      const at = project(positionLocal.add(paths.reflected.mul(returned.along)));
      color.assign(texture(capture.value, at).level(float(0)).rgb);
    });
    return color;
  })();
  const reflection = mix(mirror, rim, returned.cover);
  return {
    capture,
    returned: returned.cover,
    through,
    path: mix(paths.path, near.along, near.cover),
    reflection,
    cover: near.cover,
    origin,
    ray,
  };
}
