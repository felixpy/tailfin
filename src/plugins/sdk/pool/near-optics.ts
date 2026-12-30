import type { Texture, Node } from 'three/webgpu';
import {
  Fn,
  If,
  float,
  mix,
  positionLocal,
  screenSize,
  screenUV,
  texture,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { grips, stairwell, waterDatum } from './pool-entry';
import { waterIndex } from './shell-laminate';
import { waterProjection, type waterPaths } from './optics';

type V = Node<'vec3'>;
type U = Node<'vec2'>;
type F = Node<'float'>;
type RGBA = Node<'vec4'>;

export function nearOptics(
  paths: ReturnType<typeof waterPaths>,
  uv: U,
  eyeUnder: F,
  swimmer: V,
  orbit: boolean,
  frame: Texture,
  waterline?: F,
) {
  const at = positionLocal;
  const passed = paths.passed;
  const distance = paths.path;
  const read = (coord: U) => texture(frame, coord).level(float(0));
  const near = Fn(() => {
    const sample = vec4(screenUV, distance, 0).toVar();
    const depth = distance.toVar();
    const weight = float(0).toVar();
    const record = (front: F, proximity: F) => {
      const change = proximity
        .greaterThan(weight)
        .or(proximity.equal(weight).and(front.lessThan(depth)));
      depth.assign(change.select(front, depth));
      weight.assign(weight.max(proximity));
    };
    If(eyeUnder.lessThan(0.5), () => {
      const delta = swimmer.sub(at);
      const projection = delta.dot(passed).clamp(0, distance);
      const gap = delta.sub(passed.mul(projection)).length();
      const proximity = gap.smoothstep(1.06, 1.68).oneMinus().toConst();
      const travel = (depthBelowDatum: F) =>
        depthBelowDatum.add(at.z).div(passed.z.negate().max(0.05)).clamp(0, distance);
      If(gap.lessThan(1.68), () => {
        const foot = delta.xy.dot(passed.xy).div(passed.xy.dot(passed.xy).max(0.02));
        const head = swimmer.z.negate().sub(0.25).max(0).div(passed.z.negate().max(0.01));
        const estimate = mix(head, foot, passed.xy.length().smoothstep(0.12, 0.36)).clamp(
          0,
          head.add(0.88).min(distance),
        );
        const marker = read(screenUV).a.negate().toConst();
        const local = marker.sub(4);
        const contact = marker
          .greaterThanEqual(2.6)
          .select(local.smoothstep(0.07, 0.18).oneMinus(), float(0));
        record(mix(estimate, travel(local), contact), proximity);
      });
      const ladderY = orbit ? -5.5 : -0.754;
      const entryY = -1.5 - stairwell.z;
      const ladder = at.y.sub(ladderY).abs().lessThan(2.13).and(at.x.greaterThan(1.69));
      const steps = at.y.sub(entryY).abs().lessThan(2.76).and(at.x.greaterThan(0.39));
      If(ladder.or(orbit ? ladder : steps), () => {
        function post(x: number, y: F, base: number, radius: number) {
          const d = vec2(x, y).sub(at.xy);
          const t = d.dot(passed.xy).div(passed.xy.dot(passed.xy).max(0.0001));
          const end = at.z
            .sub(base - waterDatum)
            .div(passed.z.negate().max(0.01))
            .min(distance);
          const along = t.clamp(0, end.max(0));
          const miss = d.sub(passed.xy.mul(along)).length();
          record(along, miss.sub(radius).smoothstep(0.001, 0.088).oneMinus());
        }
        for (const side of [-1, 1]) post(3.52, float(ladderY + side * 0.27), -1.15, 0.021);
        const axis = vec2(passed.x, passed.z);
        const denom = axis.dot(axis).max(0.001);
        for (let i = 0; i < 4; i++) {
          const offset = vec2(3.52, -0.24 - i * 0.3 - waterDatum).sub(at.xz);
          const along = offset.dot(axis).div(denom).clamp(0, distance);
          const miss = offset.sub(axis.mul(along)).abs().sub(vec2(0.054, 0.024));
          const side = at.y.add(passed.y.mul(along)).sub(ladderY).abs().sub(0.262);
          record(along, miss.x.max(miss.y).max(side).smoothstep(0.001, 0.043).oneMinus());
        }
        if (!orbit) {
          for (const side of [-1, 1]) {
            const y = float(entryY + side * (stairwell.half - grips.inset));
            post(grips.post, y, -3 * stairwell.rise, 0.021);
            post(grips.toe, y, -stairwell.steps * stairwell.rise, grips.railWidth);
          }
        }
      });
      if (waterline) record(float(0.006), waterline);
      If(weight.greaterThan(0), () => {
        const cos = paths.eye.z.abs();
        const ratio = cos.div(
          cos
            .pow2()
            .add(waterIndex ** 2 - 1)
            .sqrt(),
        );
        const limit = mix(float(0.071), float(0.014), proximity);
        const pick = (z: F) => waterProjection(at.add(passed.mul(z).mul(vec3(1, 1, ratio))), limit);
        const target = pick(depth).toVar();
        const pixel = read(target).toVar();
        const submerged = pixel.a.negate().sub(4).toConst();
        const shallow = pixel.a
          .lessThanEqual(-2.6)
          .and(submerged.lessThan(0.18))
          .and(proximity.greaterThan(0));
        If(submerged.greaterThan(0).or(shallow), () => {
          const along = travel(submerged);
          const adjusted = pick(along).toVar();
          const resolved = read(adjusted).toVar();
          If(resolved.a.lessThan(-1.25).or(shallow), () => {
            target.assign(adjusted);
            pixel.assign(resolved);
            depth.assign(along);
          });
        });
        const visible = pixel.a.negate().smoothstep(1.01, 2.6).mul(weight);
        sample.assign(vec4(target, depth, visible));
      });
    });
    return sample;
  })().toConst();
  const cover = near.a;
  function resolve(beyond: RGBA) {
    const layer = Fn(([input]: [RGBA]) => {
      const pixel = input.toVar();
      if (waterline)
        If(
          eyeUnder.greaterThan(0.5).and(passed.z.greaterThan(0)).and(waterline.greaterThan(0)),
          () => {
            const reach = waterline.oneMinus().add(0.003).min(0.064);
            const shoulder = waterProjection(at.add(passed.mul(reach)), 0.053);
            pixel.assign(read(mix(uv, shoulder, waterline.mul(1.06).min(1))));
          },
        );
      If(eyeUnder.lessThan(0.5).and(pixel.a.lessThan(0)).and(cover.lessThan(0.99)), () => {
        const a = vec4(0, 0, 0, -1).toVar();
        const b = vec4(0, 0, 0, -1).toVar();
        const x = float(0).toVar();
        const y = float(0).toVar();
        for (const size of [7, 19, 48, 124]) {
          const shift = vec2(size, 0).div(screenSize);
          If(a.a.lessThan(0), () => {
            a.assign(read(uv.sub(shift)));
            x.assign(size);
          });
          If(b.a.lessThan(0), () => {
            b.assign(read(uv.add(shift)));
            y.assign(size);
          });
        }
        const blend = x.div(x.add(y).max(1));
        const side = a.a.lessThan(0).select(float(1), b.a.lessThan(0).select(float(0), blend));
        pixel.assign(mix(a, b, side));
      });
      If(cover.greaterThan(0), () => {
        pixel.assign(mix(pixel, vec4(read(near.xy).rgb, 1), cover));
      });
      return pixel;
    })(beyond);
    return layer;
  }
  return { resolve, path: mix(distance, near.z, cover), cover };
}
