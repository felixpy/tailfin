import {
  float,
  mix,
  modelWorldMatrix,
  positionLocal,
  time,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { Color, Vector3, type Node } from 'three/webgpu';
import type { VehicleContext } from '../index';
import { clubOpening } from './vault-aperture';
export { clubOpening };
import { orbitalKey } from './irradiance-sources';
import { apertures, shellDimensions, sill, windowTop } from './shell-dimensions';
import { wallLamp } from './shell-lamp-volume';

type V = Node<'vec3'>;
type F = Node<'float'>;

export function focusAt(point: Node<'vec2'>, depth: F) {
  const swell = vec2(
    point.dot(vec2(4.109, 2.46)).add(time.mul(1.17)),
    point.dot(vec2(-2.49, 5.2)).sub(time.mul(0.73)),
  ).cos();
  const cross = vec2(
    point.dot(vec2(4.18, -5.19)).add(time.mul(0.34)),
    point.dot(vec2(5.31, 6.25)).sub(time.mul(0.54)),
  ).sin();
  const at = point.add(swell.mul(0.062)).add(cross.mul(0.035));
  let shape: Node<'vec3'> = vec3(0);
  for (const [angle, wavelength, amplitude] of [
    [0.93, 0.394, 0.003],
    [0.202, 0.327, 0.00185],
    [-0.43, 0.217, 0.00124],
    [2.32, 0.259, 0.00152],
    [1.07, 0.178, 0.00086],
  ] as const) {
    const k = (2 * Math.PI) / wavelength;
    const x = Math.cos(angle),
      z = Math.sin(angle);
    const phase = at
      .dot(vec2(k * x, k * z))
      .sub(time.mul(0.163 * Math.sqrt(9.81 * k)))
      .add(5 * angle);
    const curvature = phase.sin().mul(k * k * amplitude);
    shape = shape.add(vec3(x * x, z * z, x * z).mul(curvature));
  }
  const focus = shape.mul(depth.add(0.4).min(1.9).mul(0.68)).toVar();
  const area = focus.x.add(1).mul(focus.y.add(1)).sub(focus.z.pow2());
  const blur = area.fwidth().pow2().add(0.03);
  return float(0.006).div(area.pow2().add(blur));
}

export function caustic(normal: V, sun: F) {
  const depth = positionLocal.y.negate().sub(0.072).max(0);
  const point = positionLocal.xz.add(normal.xz.mul(depth.mul(0.81)));
  const bright = focusAt(point, depth);
  const strength = depth.smoothstep(0.035, 0.31).mul(depth.smoothstep(1.21, 2.78).oneMinus());
  return vec3(0.42, 0.78, 0.75).mul(bright).mul(strength).mul(sun.mul(0.83).add(0.17));
}

function keyDirection(ctx: VehicleContext) {
  if (ctx.id === 'selene') return vec3(...orbitalKey).normalize();
  const dir = new Vector3();
  const world = uniform(dir).onRenderUpdate(() => {
    const a = (ctx.lighting.sunAzimuth * Math.PI) / 180;
    const e = (ctx.lighting.sunElevation * Math.PI) / 180;
    return dir.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
  });
  return vec4(world, 0).mul(modelWorldMatrix).xyz.normalize();
}

export function aperture(z: F, y: F, top: number) {
  if (top > 10) {
    const t = y.sub(0.24).div(11.7).clamp();
    const fromLeft = z.add(5.08).add(t.mul(2.46)).abs();
    const fromRight = z.sub(4.04).sub(t.mul(1.48)).abs();
    return z
      .add(12.64)
      .min(float(6.69).sub(z))
      .min(y.sub(0.24))
      .min(float(top).sub(y))
      .min(fromLeft.min(fromRight).sub(0.115));
  }
  const inner = float(apertures[1][1]).sub(z.abs());
  const outer = z.abs().sub(apertures[2][0]).min(float(apertures[2][1]).sub(z.abs()));
  return inner.max(outer).min(y.sub(sill)).min(float(top).sub(y));
}

function ladderShade(p: V, station: boolean) {
  const z = p.z.sub(station ? 4 : -0.746).abs();
  const leg = z.sub(0.27).abs().sub(0.021).max(p.y.negate().sub(1.15));
  const run = p.y.negate().sub(0.24).div(0.3);
  const rung = run.sub(run.round().clamp(0, 3)).abs().mul(0.3).sub(0.018).max(z.sub(0.258));
  const foot = vec2(z.sub(0.27), p.y.add(1.145)).length();
  const metal = leg.min(rung).smoothstep(-0.022, 0.073).mul(0.55).add(0.45);
  const contact = foot.smoothstep(0.032, 0.125).mul(0.74).add(0.26);
  return mix(float(1), metal.mul(contact), p.x.smoothstep(3.7, 3.8));
}

function lampLight(p: V, side: F, detail?: V) {
  const z = p.z.add(1.5);
  const along = z.sub(z.div(wallLamp.pitch).round().clamp(-1, 1).mul(wallLamp.pitch));
  const cross = p.x.sub(p.x.lessThan(0).select(float(-wallLamp.end), float(wallLamp.end)));
  const offset = vec2(mix(cross, along, side), p.y.sub(wallLamp.y));
  const d2 = offset.dot(offset);
  const radius = d2.sqrt();
  const slope = detail ? vec2(mix(detail.x, detail.z, side), detail.y) : vec2(0);
  const cosine = float(wallLamp.proud)
    .sub(slope.dot(offset))
    .div(d2.add(wallLamp.lens ** 2).sqrt())
    .clamp();
  const rake = cosine.mul(0.017).div(d2.add(wallLamp.lens ** 2));
  const scattered = float(0.089).div(d2.add(0.165));
  const transmission = vec3(-0.254, -0.082, -0.051).mul(radius).exp();
  const edge = radius.smoothstep(wallLamp.bezel, wallLamp.bezel + 0.026);
  const spill = vec3(0.281, 0.958, 0.718)
    .mul(transmission)
    .mul(transmission.mul(scattered).add(rake))
    .mul(edge);
  if (p === positionLocal) return spill;

  const blur = p.fwidth().length().mul(0.5).clamp(0.001, 0.16);
  const lens = radius.sub(wallLamp.lens).div(blur).smoothstep(-1, 1).oneMinus();
  const area = float(wallLamp.lens).div(blur).min(1).pow2();
  const { r, g, b } = new Color(wallLamp.color);
  return spill.add(vec3(r, g, b).mul(lens).mul(area).mul(wallLamp.gain));
}

export function immersedDaylight(ctx: VehicleContext, n: V, p: V, day: F, localSun?: V) {
  const depth = p.y.negate().sub(0.072).max(0);
  const light = (localSun ?? keyDirection(ctx)).toVar();
  const top = windowTop(shellDimensions(ctx).height);
  const tangent = light.xz.div(1.333);
  const run = depth.div(tangent.dot(tangent).oneMinus().max(0.001).sqrt());
  const water = p.xz.add(tangent.mul(run));
  const front = top > 10;
  const toward = front ? light.z.negate() : light.x.min(light.z).negate();
  const room = (front ? water.y.add(9.82) : water.x.add(7.16)).div(toward.max(0.01));
  const span = front ? water.x.add(room.mul(light.x)) : water.y.add(room.mul(light.z));
  const clear = front
    ? aperture(span, room.mul(light.y).sub(0.072), top)
    : clubOpening(vec3(water.x, -0.072, water.y), light).clearance;
  const open = vec2(3.8, 7.5).sub(water.add(vec2(0, 1.5)).abs());
  const direct = open.x
    .min(open.y)
    .smoothstep(-0.014, 0.047)
    .mul(clear.smoothstep(-0.13, 0.15))
    .mul(n.xz.dot(light.xz).add(n.y.mul(0.78)).max(0))
    .mul(toward.smoothstep(0.045, 0.19));
  const falloff = (front ? p.z.add(9.82) : p.x.add(7.16)).mul(0.034).add(depth.mul(0.139));
  const gap = aperture((front ? p.x : p.z).sub(depth.mul(0.22)), float(top * 0.48), top);
  const wash = gap
    .div(falloff)
    .smoothstep(-1.25, 1.16)
    .mul((front ? n.z : n.x).mul(-0.33).add(0.57))
    .mul(0.69)
    .add(0.086);
  const patch = localSun
    ? p.xz.add((front ? vec2(0, -0.54) : vec2(-0.54, 0)).mul(depth))
    : p.xz.add(n.xz.mul(depth.mul(0.74)));
  const apertureLight = localSun
    ? clear.smoothstep(-0.13, 0.15).mul(toward.smoothstep(0.045, 0.19))
    : direct.smoothstep(0.035, 0.57);
  const point = mix(patch, water, apertureLight);
  const fold = focusAt(point, depth).mul(direct.mul(1.65).add(wash.mul(1.38)));
  const lightPool = wash.mul(0.084).add(direct.mul(0.101));
  const glow = fold.add(lightPool).mul(ladderShade(p, front)).mul(day.mul(0.91).add(0.09));
  const fade = depth.mul(-0.56).exp().mul(depth.smoothstep(0.016, 0.258));
  return { run, irradiance: vec3(0.49, 0.86, 0.89).mul(glow).mul(fade) };
}

export function poolCaustic(n: V, day: F, ctx: VehicleContext, p: V = positionLocal, detail?: V) {
  return immersedDaylight(ctx, n, p, day).irradiance.add(lampLight(p, n.x.abs(), detail));
}

export function reflectedPoolLight(n: V, day: F, ctx: VehicleContext) {
  const p = positionLocal;
  const top = windowTop(shellDimensions(ctx).height);
  const front = top > 10;
  const light = keyDirection(ctx).toVar();
  const high = p.y.add(0.072).max(0).toVar();
  const lit = front ? light.z.negate() : light.x.min(light.z).negate();
  const slope = light.xz.div(light.y.max(0.068));
  const source = front ? vec2(0.13, -0.747) : vec2(-0.819, 0.04);
  const medium = mix(source, slope.clamp(-2.7, 2.7), 0.298);
  const foot = p.xz.add(slope.mul(high));
  const pool = (pt: Node<'vec2'>) => {
    const clear = vec2(3.8, 7.5).sub(pt.add(vec2(0, 1.5)).abs());
    return clear.x.min(clear.y);
  };
  const span = (front ? foot.y.add(9.82) : foot.x.add(7.16)).div(lit.max(0.01));
  const apertureX = front ? foot.x.add(span.mul(light.x)) : foot.y.add(span.mul(light.z));
  const clear = front
    ? aperture(apertureX, span.mul(light.y).sub(0.072), top)
    : clubOpening(vec3(foot.x, -0.072, foot.y), light).clearance;
  const softness = high.mul(0.11).add(0.051);
  const direct = pool(foot)
    .min(clear)
    .div(softness)
    .smoothstep(-1.35, 1.21)
    .mul(lit.smoothstep(0.07, 0.39))
    .mul(light.y.smoothstep(0.044, 0.13))
    .mul(n.xz.dot(light.xz).sub(n.y.mul(light.y)).max(0));
  const tint = vec3(0.51, 0.841, 0.87);
  const reference = p.xz.add(medium.mul(high));
  const acceptance = pool(reference).div(high.mul(0.285).add(0.293)).smoothstep(-1.73, 0.839);
  const diffuse = acceptance.mul(n.xz.dot(medium).sub(n.y).clamp());
  const mixRatio = direct.smoothstep(0.016, 0.417);
  const sample = mix(reference, foot, mixRatio);
  const offset = high.mul(0.094).add(1).mul(2.27);
  const folds = focusAt(sample.div(offset), high.mul(0.56));
  const skylight = front ? day : day.mul(0.899).add(0.101);
  const scatter = high.mul(-0.079).exp().mul(high.smoothstep(0.18, 0.79)).mul(skylight);
  const above = front ? float(0) : n.y.negate().max(0).mul(high.smoothstep(3.1, 4.8));
  const bounce = folds
    .mul(diffuse.mul(above.mul(6.33).add(0.71)).add(direct.mul(2.9)))
    .add(diffuse.mul(0.019))
    .add(direct.mul(0.074));
  return tint.mul(scatter).mul(bounce);
}
