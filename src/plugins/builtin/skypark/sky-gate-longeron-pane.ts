import { MathUtils, type Node } from 'three/webgpu';
import {
  Fn,
  If,
  fwidth,
  mix,
  modelWorldMatrix,
  positionWorld,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import type { ShipContext } from './spec';
import { length, bays } from './sky-gate-longeron-frame';
import { downlight, sightLine } from './sky-gate-longeron-field';

type Scalar = Node<'float'>;

function band(d: Scalar, width: number, aa: Scalar) {
  return d
    .abs()
    .sub(width)
    .div(aa)
    .smoothstep(-0.52, 0.52)
    .oneMinus()
    .mul(
      aa
        .mul(0.5 / width)
        .max(1)
        .reciprocal(),
    );
}

function jamb(depth: Scalar, height: Scalar, aa: Scalar) {
  const d = depth.sub(1.284);
  const h = height.sub(2.37);
  const lamp = band(d, 0.016, aa).mul(h.abs().smoothstep(0.331, 0.35).oneMinus());
  const housing = d.abs().sub(0.06).max(h.abs().sub(0.387));
  const rim = housing.smoothstep(-0.012, 0.012).oneMinus();
  const panel = d.sub(0.323).abs().sub(0.184).max(h.abs().sub(0.277));
  const inset = panel.smoothstep(-0.009, 0.009).oneMinus();
  const louvre = band(h.mul(16).fract().sub(0.5).mul(0.0625), 0.009, aa)
    .mul(panel.smoothstep(-0.065, -0.038).oneMinus())
    .mul(h.smoothstep(-0.026, 0.01));
  const tint = vec3(1, 0.659, 0.39);
  const wash = d.abs().mul(-5.1).exp().mul(h.abs().smoothstep(0.18, 0.73).oneMinus());
  const finish = vec3(0.036, 0.043, 0.046).add(tint.mul(wash).mul(0.12));
  const returnLip = band(panel.add(0.013), 0.007, aa).mul(d.smoothstep(0.32, 0.49));
  const frame = band(housing, 0.008, aa).mul(0.041).add(returnLip.mul(0.056));
  return finish
    .mul(inset.mul(-0.47).add(1))
    .mul(rim.max(louvre).mul(-0.84).add(1))
    .add(tint.mul(lamp.mul(0.89).add(frame)));
}

function innerLock(local: Node<'vec2'>, slope: Node<'vec2'>, pixel: Scalar) {
  const depth = 2.36;
  const half = 1.06;
  const side = slope.x.sign();
  const sideHit = local.x.mul(side).negate().add(half).div(slope.x.abs().max(0.03));
  const top = slope.y.greaterThan(0).select(3.28, downlight.floor);
  const ceiling = top.sub(local.y).abs().div(slope.y.abs().max(0.03));
  const reach = sideHit.min(depth).min(ceiling);
  const hit = local.add(slope.mul(reach));
  const around = hit.x.abs().add(reach.negate().add(depth));
  const aa = pixel.mul(2.9).add(0.009);
  const height = hit.y;
  const surround = around.sub(0.72).max(height.sub(3.1)).max(around.add(height).sub(3.7));
  const rib = band(surround, 0.035, aa);
  const leaf = surround.smoothstep(-0.059, -0.034).oneMinus();
  const seam = band(around, 0.008, aa).mul(leaf);
  const wall = height.smoothstep(1.13, 2.78);
  const strip = around.sub(0.847);
  const extent = height.sub(2.31).abs().smoothstep(0.447, 0.466).oneMinus();
  const ribbon = band(strip, 0.016, aa).mul(extent);
  const tint = vec3(1, 0.68, 0.367);
  const bounce = strip.abs().mul(-5.6).exp().mul(wall).mul(0.077);
  const panels = mix(
    vec3(0.023, 0.036, 0.05),
    vec3(0.093, 0.088, 0.074),
    wall.mul(surround.smoothstep(-0.06, 0.14)),
  );
  const corner = around.sub(half).abs().smoothstep(0.01, 0.17);
  const returns = mix(panels, jamb(reach, height, aa), around.smoothstep(half, half + 0.05));
  const returnWall = returns.mul(corner.mul(0.72).add(0.28));
  const latch = around.sub(0.58).abs().sub(0.037).max(height.sub(2.35).abs().sub(0.145));
  const plate = latch.smoothstep(-0.006, 0.009).oneMinus().mul(hit.x.lessThan(0).select(1, 0));
  const lock = returnWall.mul(rib.max(seam).max(plate).mul(-0.78).add(1));
  const step = band(height.sub(1.81), 0.028, aa).mul(around.smoothstep(0.79, 0.84));
  const bevel = band(height.sub(1.829), 0.006, aa).mul(step).mul(0.073);
  const seamLip = band(hit.x.sub(0.012), 0.004, aa).mul(leaf).mul(0.044);
  const rebate = band(surround.sub(0.032), 0.007, aa).mul(0.066);
  const rail = lock.mul(step.mul(-0.89).add(1)).add(tint.mul(bevel.add(rebate).add(seamLip)));
  const door = rail.add(tint.mul(ribbon.mul(0.76).add(bounce))).add(
    vec3(0.108, 0.27, 0.22)
      .mul(plate)
      .mul(band(height.sub(2.438), 0.009, aa)),
  );
  const arch = ceiling.sub(sideHit.min(depth)).smoothstep(-0.04, 0.04);
  const joint = reach.sub(0.66).abs().sub(0.29);
  const ribShadow = band(joint, 0.012, aa).mul(0.67);
  const edge = band(joint.sub(0.024), 0.007, aa).mul(0.032);
  const bulkhead = mix(
    vec3(0.006, 0.012, 0.018),
    vec3(0.059, 0.066, 0.073).add(tint.mul(hit.x.abs().mul(0.039).add(reach.mul(0.019)))),
    slope.y.smoothstep(0, 0.14),
  )
    .mul(ribShadow.oneMinus())
    .add(tint.mul(edge));
  return mix(bulkhead, door, arch).mul(reach.smoothstep(0.08, 0.46));
}

export function sightGlass(
  ctx: ShipContext,
  pane: Node<'bool'>,
  ray: Node<'vec3'>,
  z: Scalar,
  h: Scalar,
  opaque: Node<'vec3'>,
) {
  const day = uniform(1).onRenderUpdate(() =>
    MathUtils.smoothstep(ctx.lighting.sunElevation, -8, 19),
  );
  const pitch = length / (bays * 40);
  const slope = ray.zy.div(ray.x.abs().max(0.025));
  const local = vec2(z, h);
  const guard = local.add(slope.mul(sightLine.guard - sightLine.pane));
  return Fn(() => {
    const result = opaque.toVar();
    const pixel = fwidth(local).length().toVar();
    const aa = fwidth(guard).max(vec2(0.036)).toVar();
    If(pane, () => {
      const p = local.sub(vec2(0, sightLine.centre));
      const q = p.abs();
      const edge = q.x
        .negate()
        .add(0.278)
        .min(q.y.negate().add(0.206))
        .min(q.x.add(q.y).negate().add(0.42));
      const lip = edge.smoothstep(0.004, 0.026);
      const gasket = edge.sub(0.009).abs().smoothstep(0.0008, 0.003).oneMinus();
      const grazing = ray.x.abs().oneMinus().clamp().pow(5);
      const warm = vec3(1, 0.675, 0.38);
      const deck = vec3(0.057, 0.082, 0.103)
        .mul(day)
        .add(vec3(0.0028, 0.0046, 0.007));
      const light = warm.mul(0.012).mul(h.sub(2.16).mul(1.66).add(0.17).clamp());
      const surface = deck.mul(0.51).add(light);

      const value = surface.toVar();
      If(pixel.lessThan(0.051), () => {
        const world = modelWorldMatrix.mul(vec4(ray, 0)).xyz.normalize();
        const sky = ctx.reflectSky
          ? ctx.reflectSky(positionWorld, world).max(0).min(5)
          : vec3(0.28, 0.48, 0.7).mul(day);
        const horizon = h.add(slope.y.mul(39)).smoothstep(0.44, 1.27);
        const reflection = sky.mul(mix(vec3(0.079, 0.113, 0.136), vec3(0.63, 0.65, 0.66), grazing));
        const exterior = mix(deck, reflection.add(vec3(0.003, 0.007, 0.012)), horizon);
        const post = guard.x.div(pitch).add(0.5).fract().sub(0.5).mul(pitch);
        const stile = band(post, 0.031, aa.x)
          .mul(guard.y.smoothstep(0.96, 1.01))
          .mul(guard.y.smoothstep(1.936, 1.97).oneMinus());
        const handrail = band(guard.y.sub(sightLine.crown), 0.038, aa.y);
        const kick = band(guard.y.sub(0.91), 0.09, aa.y);
        const rim = band(guard.y.sub(1.979), 0.009, aa.y);
        const liner = band(guard.y.sub(1.931), 0.006, aa.y);
        const returnLight = day.mul(0.24).add(0.086);
        const metal = deck.mul(0.46).add(vec3(0.012, 0.021, 0.027));
        const reflected = mix(exterior, metal, handrail.max(stile).max(kick))
          .add(warm.mul(rim.add(liner.mul(0.24))).mul(returnLight))
          .add(
            warm
              .mul(band(guard.y.sub(0.998), 0.009, aa.y))
              .mul(returnLight)
              .mul(0.35),
          )
          .add(vec3(0.009, 0.012, 0.017).mul(stile));

        const canopy = local.add(slope.mul(56 + downlight.x - sightLine.pane));
        const strip = canopy.y
          .sub(downlight.y)
          .abs()
          .smoothstep(0.068, 0.162)
          .oneMinus()
          .mul(
            canopy.x
              .abs()
              .smoothstep(downlight.half - 0.045, downlight.half + 0.04)
              .oneMinus(),
          );
        const cove = h
          .add(slope.y.mul(57.84 - sightLine.pane))
          .sub(5.28)
          .abs()
          .smoothstep(0.079, 0.19)
          .oneMinus();
        const back = p.add(slope.mul(0.034)).abs();
        const rebate = back.x.sub(0.271).max(back.y.sub(0.199)).max(back.x.add(back.y).sub(0.41));
        const seat = rebate.smoothstep(-0.019, 0.002).oneMinus();
        const interior = innerLock(local, slope, pixel).mul(grazing.oneMinus()).mul(seat).mul(0.69);
        const optics = reflected
          .mul(0.75)
          .add(warm.mul(strip.mul(0.62).add(cove.mul(0.46))))
          .add(light)
          .add(interior);
        value.assign(mix(optics, surface, pixel.smoothstep(0.013, 0.051)));
      });
      result.assign(
        value.mul(lip.mul(0.91).add(0.09)).add(warm.mul(gasket).mul(day.mul(0.081).add(0.026))),
      );
    });
    return result;
  })();
}
