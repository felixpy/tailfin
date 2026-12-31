import type { Node } from 'three/webgpu';
import {
  Fn,
  If,
  cameraProjectionMatrix,
  float,
  frontFacing,
  mix,
  modelViewMatrix,
  normalLocal,
  output,
  positionLocal,
  positionViewDirection,
  reflect,
  refract,
  screenCoordinate,
  screenSize,
  texture,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import type { VehicleContext } from '../index';
import { flaskCapture } from './club-deck-capture';
import { transomImage } from './club-deck-shadow';
import { bore, bottom, flaskCentre, level } from './club-deck-layout';

type V = Node<'vec3'>;
type F = Node<'float'>;

export function flaskOptics(ctx: VehicleContext, day: F) {
  const { image, crop, texel } = flaskCapture(ctx.bag);
  const origin = vec3(...flaskCentre);
  const eye = vec4(positionViewDirection, 0).mul(modelViewMatrix).xyz.normalize();
  const incident = eye.negate();
  const point = positionLocal.sub(origin);
  const local = screenCoordinate.sub(crop.xy);
  const margin = local.min(vec2(crop.z).sub(local));
  const visible = margin.x.min(margin.y).div(crop.z).smoothstep(0, 0.18).mul(crop.w);
  const water = uv().x.lessThan(-0.5);
  const wall = uv().x.greaterThan(1.5);
  function sample(target: V) {
    const clip = cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(target, 1)));
    const coord = clip.xy.mul(vec2(0.5, -0.5)).div(clip.w.max(0.01)).add(0.5).mul(screenSize);
    const shift = coord.sub(screenCoordinate);
    const room = shift.greaterThan(vec2(0)).select(vec2(crop.z).sub(local), local);
    const scale = shift.div(room.max(1));
    const moved = screenCoordinate.add(shift.div(scale.dot(scale).add(1).sqrt()));
    const px = moved
      .clamp(vec2(0.5), screenSize.sub(0.5))
      .sub(crop.xy)
      .clamp(vec2(0.5), vec2(crop.z.sub(0.5)));
    return texture(image, px.mul(texel)).level(float(0));
  }
  function transmit(colour: V, background: F, light: F) {
    const straight = texture(image, local.mul(texel)).level(float(0));
    const delta = colour
      .sub(straight.rgb)
      .length()
      .div(colour.length().add(straight.rgb.length()).add(0.012));
    const ratio = colour.div(straight.rgb.max(0.00001));
    const common = delta.smoothstep(0.15, 0.395).oneMinus();
    const neutral = light.min(ratio.r).min(ratio.g).min(ratio.b);
    const clear = straight.a.clamp().mul(background.clamp()).mul(neutral).mul(common);
    const alpha = clear.oneMinus().max(0.1);
    return vec4(colour.sub(straight.rgb.mul(clear)).max(0).div(alpha), alpha);
  }
  function liquid() {
    const q = point.xz;
    const radial = vec3(q.x, 0, q.y).div(q.length().max(0.0001));
    const top = normalLocal.y.smoothstep(0.26, 0.62);
    const climb = q.length().smoothstep(bore - 0.003, bore);
    const normal = mix(radial, vec3(0, 1, 0).sub(radial.mul(climb.mul(1.43))), top).normalize();
    const inside = refract(incident, normal, 1 / 1.333);
    const a = inside.xz.dot(inside.xz).max(0.000001);
    const b = q.dot(inside.xz);
    const remaining = float(bore * bore).sub(q.dot(q));
    const run = b.pow2().add(a.mul(remaining)).max(0).sqrt().sub(b).div(a).max(0);
    const heel = point.y.add(level - bottom).div(inside.y.negate().max(0.0001));
    const travel = run.min(heel).max(0);
    const edge = point.add(inside.mul(run));
    const exitNormal = vec3(edge.x, 0, edge.z).div(-bore);
    const exit = refract(inside, exitNormal, 1.333);
    const escape = exit.dot(exitNormal).negate().smoothstep(0, 0.41);
    const transmitted = escape.mul(heel.sub(run).smoothstep(-0.002, 0.002));
    const at = positionLocal.add(inside.mul(travel));
    const beyond = sample(at.add(exit.mul(0.19)));
    const reflected = sample(positionLocal.add(reflect(incident, normal).mul(0.088)));
    const folded = reflect(inside, exitNormal).mul(heel.sub(run).clamp(0, 0.105));
    const foot = at.add(folded);
    const landing = foot.xz.sub(origin.xz).length();
    const bevel = landing.sub(0.031).div(0.0027).pow2().negate().exp();
    const base = vec3(0.036, 0.066, 0.071).mul(day.mul(0.895).add(0.105));
    const insert = base.mul(bevel.mul(0.94).add(landing.mul(10.1)).add(0.74));
    const floor = mix(insert, reflected.rgb, top.mul(0.26));
    const through = mix(floor, beyond.rgb, transmitted);
    const extinction = vec3(-6.8, -2.25, -1.9).mul(travel).exp();
    const cosine = eye.dot(normal).clamp();
    const fresnel = cosine.oneMinus().pow(5).mul(0.89).add(0.021);
    const returnLight = mix(base, reflected.rgb, top);
    const colour = mix(through.mul(extinction).add(base.mul(0.32)), returnLight, fresnel);
    const seam = top.mul(climb).mul(normal.dot(eye).abs().oneMinus().clamp());
    return transmit(colour.add(seam.mul(base).mul(1.9)), beyond.a, transmitted.mul(0.57));
  }
  function emptyWall() {
    const n = normalLocal.normalize();
    const inward = refract(incident, n, 1 / 1.49);
    const thickness = float(0.002).div(inward.dot(n).negate().max(0.6));
    const crossing = inward.mul(thickness);
    const shoulder = n.y.abs().smoothstep(0.02, 0.24);
    const curve = vec3(crossing.x, crossing.y.mul(shoulder), crossing.z);
    const axis = n.add(curve.div(point.xz.length().max(0.017))).normalize();
    const exit = refract(inward, axis, 1.49);
    const scene = sample(positionLocal.add(crossing).add(exit.mul(0.38)));
    const reflectance = eye.dot(n).clamp().oneMinus().pow(4).mul(0.95).add(0.065);
    const tint = vec3(0.91, 0.978, 0.989).mul(reflectance.oneMinus());
    const highlight = output.rgb.mul(output.a);
    return transmit(scene.rgb.mul(tint).add(highlight), scene.a, reflectance.oneMinus().mul(0.83));
  }
  return Fn(() => {
    const result = output.toVar();
    If(water, () => {
      result.assign(vec4(vec3(0.042, 0.138, 0.157).mul(day.mul(0.862).add(0.138)), 0.54));
      If(frontFacing.not(), () => {
        result.a.assign(0);
      });
      If(frontFacing.and(visible.greaterThan(0)), () => {
        result.assign(mix(result, liquid(), visible));
      });
    });
    If(wall, () => {
      const outer = uv().y.lessThan(0.48).and(frontFacing);
      const run = point.y.div(eye.y.max(0.0001));
      const clearance = point.xz.sub(eye.xz.mul(run)).length().sub(bore);
      const dry = eye.y
        .greaterThan(0)
        .select(clearance.smoothstep(0, 0.002), float(1))
        .mul(point.y.smoothstep(0.0018, 0.004));
      If(outer.not(), () => {
        result.a.mulAssign(0.22);
      });
      If(outer.and(visible.mul(dry).greaterThan(0)), () => {
        result.assign(mix(result, emptyWall(), visible.mul(dry)));
      });
      If(outer, () => {
        const normal = normalLocal.normalize();
        const gloss = transomImage(reflect(incident, normal));
        const fresnel = normal.dot(eye).clamp().oneMinus().pow(5).mul(0.96).add(0.04);
        result.rgb.addAssign(gloss.mul(fresnel).div(result.a.max(0.04)));
      });
    });
    return result;
  })();
}
