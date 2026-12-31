import * as T from 'three/webgpu';
import {
  attribute,
  atan,
  float,
  mix,
  normalLocal,
  normalMap,
  modelViewMatrix,
  positionViewDirection,
  positionLocal,
  vec4,
  texture,
  uniform,
  vec2,
  vec3,
  vertexColor,
} from 'three/tsl';
import type { VehicleContext } from '../index';
import { pressureGlass } from '../pressure-glass';
import {
  axis,
  ruleAngle,
  thickness,
  lampSeats,
  bed,
  bore,
  frame,
  porcelain,
  ledge,
  pitch,
  shoulder,
  surface,
  type Finish,
} from './shaft-parts';
import { acrylicTrace, liningDistance, seals } from './shaft-port';
import { caustic } from './shell-caustic';
import { cutMap } from './shell-texture';
import { underwaterMetal } from './underwater-metal';

const printed = new WeakMap<VehicleContext, T.CanvasTexture<OffscreenCanvas>>();
function marks(ctx: VehicleContext) {
  const ready = printed.get(ctx);
  if (ready) return ready;
  if (typeof OffscreenCanvas === 'undefined') return null;
  const canvas = new OffscreenCanvas(512, 4096);
  const p = canvas.getContext('2d');
  if (!p) return null;
  p.fillStyle = '#142128';
  p.fillRect(0, 0, 512, 4096);
  for (let col = 0; col < 2; col++) {
    p.save();
    p.translate(col * 256, 0);
    p.beginPath();
    p.rect(0, 0, 256, 4096);
    p.clip();
    for (let i = 0; i <= 16; i++) {
      const d = col * 16 + i + 1;
      const y = i * 256;
      const major = d % 5 === 0;
      p.fillStyle = major ? '#a9c1c6' : '#81929c';
      p.textAlign = 'right';
      p.textBaseline = 'middle';
      p.save();
      p.translate(174, y + (d === 33 ? -46 : 2));
      p.scale(1, 0.436);
      p.font = major ? 'bold 109px Arial, sans-serif' : 'bold 81px Arial, sans-serif';
      p.fillText(String(d), 0, 0, 132);
      p.restore();
      p.fillRect(191, y - 3, 65, 6);
      p.fillRect(229, y + 126, 27, 4);
      if (major) {
        p.fillStyle = '#b99563';
        p.fillRect(0, y - 17, 12, 34);
      }
    }
    p.restore();
  }
  const map = ctx.bag.track(new T.CanvasTexture(canvas));
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  printed.set(ctx, map);
  return map;
}

function opaque(ctx: VehicleContext, kind: 'tile' | 'alloy' | 'stone', name: string) {
  const mat = ctx.bag.track(new T.MeshStandardNodeMaterial({ name }));
  const prop = attribute('finish', 'vec2');
  const n = normalLocal.normalize();
  const p = positionLocal;
  const key = uniform(1).onRenderUpdate(() =>
    T.MathUtils.smoothstep(ctx.lighting.sunElevation, -9, 19),
  );
  const local = p.xz.sub(vec2(0, axis));
  const radius = local.length();
  const edge = local.abs().sub(vec2(3.8, 7.5));
  const rim = edge.x.max(edge.y);
  const deep = float(surface).sub(p.y).max(0);
  const wet = deep.smoothstep(0, 0.09);
  const plane = mix(mix(p.xy, p.zy, n.x.abs()), p.xz, n.y.abs());
  const floor = n.y.max(0);
  const azimuth = atan(local.x.add(0.00001), local.y.negate());
  const barrel = vec2(azimuth.mul((62 * 0.92) / (Math.PI * 2)), p.y);
  const plated = p.y
    .smoothstep(shoulder, shoulder + 0.06)
    .oneMinus()
    .mul(floor.oneMinus());
  const metric = mix(plane, barrel, plated);
  const map =
    kind === 'alloy'
      ? underwaterMetal(ctx, metric)
      : texture(cutMap(ctx, kind), plane.div(kind === 'tile' ? 1.6 : 1.28));
  const strip = p.x.abs().sub(5.312).abs();
  const lamp = strip.pow2().add(p.y.sub(5.245).pow2());
  const roofFalloff = float(0.182).div(lamp.add(0.19));
  const deckReturn = vec3(0.924, 0.821, 0.643).mul(roofFalloff);
  const shallow = p.y
    .sub(ledge + 0.092)
    .pow2()
    .add(rim.pow2());
  const led = float(0.044).div(shallow.add(0.045));
  const { section, edge: frameDistance } = seals(p);
  const returnLight = vec3(0.387, 0.827, 0.958).mul(led.add(serviceLight(p)));
  const sky = vec3(0.202, 0.315, 0.419).mul(key.mul(0.74).add(0.26));
  const bleed = mix(
    deckReturn.add(vec3(0.109, 0.103, 0.085)),
    returnLight.add(vec3(0.026, 0.095, 0.112)),
    wet,
  );
  const reach = deep.mul(vec3(-0.154, -0.072, -0.059)).exp();
  const shade = sky.mul(reach).add(bleed);
  const atDeck = p.y.abs().smoothstep(0, 0.101).oneMinus().mul(floor);
  const damp = rim.smoothstep(0.036, 0.302).oneMinus().mul(atDeck);
  const immersed = deep.smoothstep(1.45, 3.1);
  const satin = immersed.mul(prop.y).mul(map.g.mul(0.35).add(0.68));
  const bevel = frameDistance.add(0.091).abs().smoothstep(0.002, 0.018).oneMinus().mul(plated);
  const rough = prop.x
    .add(map.g.sub(0.5).mul(0.381))
    .sub(damp.mul(0.318))
    .sub(satin.mul(0.063))
    .sub(bevel.mul(0.032))
    .clamp(0.108, 0.96);
  const gloss = mix(vec3(0.04), vertexColor().rgb, prop.y);
  let ao = radius
    .sub(bore - 0.09)
    .abs()
    .smoothstep(0.003, 0.198)
    .mul(0.38)
    .add(0.62);
  ao = mix(ao, float(1), p.y.sub(bed).smoothstep(0.008, 0.21));
  if (kind === 'tile') {
    const contact = rim.abs().smoothstep(0.006, 0.245).mul(0.38).add(0.62);
    ao = ao.mul(mix(float(1), contact, floor));
  }
  if (kind === 'alloy') {
    const seam = section
      .sub(pitch * 0.5 - 0.146)
      .abs()
      .smoothstep(0.002, 0.119);
    const flange = frameDistance.add(0.233).abs().smoothstep(0.007, 0.12).mul(0.39).add(0.61);
    const rebate = frameDistance.abs().smoothstep(0.001, 0.079).mul(0.41).add(0.59);
    const shadeRib = seam
      .mul(0.37)
      .add(0.63)
      .mul(mix(float(1), rebate.mul(flange), plated));
    ao = ao.mul(mix(shadeRib, float(1), p.y.smoothstep(ledge - 0.36, ledge)));
  }
  if (kind === 'stone') {
    const rear = p.z.sub(9.793).abs();
    const sides = p.x.abs().sub(7.135).abs();
    const feet = local.x
      .abs()
      .sub(4.51)
      .abs()
      .sub(1.275)
      .abs()
      .sub(0.167)
      .max(p.z.sub(8.448).abs().sub(0.23));
    const rack = (x: number, z: number) =>
      p.x.sub(x).abs().sub(0.309).max(p.z.sub(z).abs().sub(0.888));
    const obstacle = feet.min(rear).min(sides).min(rack(5.289, -6.153)).min(rack(-5.41, 4.339));
    const shadow = obstacle.smoothstep(0.003, 0.268).mul(0.56).add(0.44);
    const joint = plane.div(vec2(0.75, 1)).fract().sub(0.5).abs();
    const width = joint.fwidth().length().max(0.001);
    const cut = float(0.5)
      .sub(joint.x.max(joint.y))
      .div(width)
      .smoothstep(0.06, 0.58)
      .oneMinus()
      .mul(width.smoothstep(0.007, 0.062).oneMinus())
      .mul(0.44);
    ao = ao.mul(shadow).mul(cut.oneMinus());
  }
  const tint = vertexColor()
    .rgb.mul(map.r)
    .mul(mix(vec3(1), vec3(0.573, 0.883, 0.932), wet))
    .mul(ao)
    .mul(damp.mul(-0.14).add(1))
    .mul(mix(vec3(1), vec3(0.43, 0.68, 0.76), immersed));
  mat.roughnessNode = rough;
  mat.metalnessNode = prop.y;
  mat.colorNode = tint;
  const relief = kind === 'alloy' ? map.ba.sub(0.5).mul(1.34).add(0.5) : map.ba;
  mat.normalNode = normalMap(vec3(relief, 1));
  const bounce = tint.mul(shade).mul(prop.y.mul(-0.53).add(1));
  const reflection = gloss.mul(returnLight.add(deckReturn)).mul(rough.oneMinus()).mul(0.46);
  let fill = kind === 'tile' ? caustic(n, key) : vec3(0);
  if (kind === 'alloy') {
    const eye = vec4(positionViewDirection, 0).mul(modelViewMatrix).xyz.normalize();
    const rake = n.y.mul(0.46).add(n.z.mul(0.21)).add(0.54).clamp();
    const glance = n.dot(eye).abs().clamp().oneMinus().pow(2.6);
    const rebate = frameDistance.abs().smoothstep(0.095, 0.257).oneMinus();
    const bright = rake.mul(0.61).add(glance.mul(0.86)).add(0.26);
    const glossBand = bright.mul(prop.y).mul(rough.oneMinus()).mul(rebate.mul(0.89).add(0.33));
    const shaftLight = liningLight(p, frameDistance, section).mul(immersed).mul(ao);
    const reflected = vec3(0.057, 0.162, 0.214).mul(glossBand);
    fill = reflected.add(tint.mul(0.66)).mul(shaftLight).mul(map.r);
  }
  mat.emissiveNode = bounce.add(reflection).add(fill);
  return mat;
}

type F = T.Node<'float'>;
type V = T.Node<'vec3'>;

function serviceLight(p: V) {
  let light: F = float(0);
  for (const [a, ring] of lampSeats) {
    const lamp = vec3(Math.sin(a) * 8.932, shoulder - pitch * ring, axis - Math.cos(a) * 8.932);
    const d = p.sub(lamp);
    const wash = d.y.negate().smoothstep(-0.06, 0.26).mul(0.82).add(0.18);
    light = light.add(float(0.57).mul(wash).div(d.dot(d).add(0.22)));
  }
  return light;
}

function wallCourse(p: V) {
  const z = p.z.sub(axis);
  const theta = atan(p.x.add(0.00001), z.negate())
    .div(Math.PI * 2)
    .add(0.5);
  const cone = p.y.sub(shoulder).max(0);
  const run = p.y.sub(shoulder).add(cone.mul(Math.hypot(1, 5.5 / 6) - 1));
  const row = run.div(pitch / 34).floor();
  const radius = float(bore).sub(
    row
      .add(0.5)
      .max(0)
      .mul(((pitch / 34) * 5.5) / Math.hypot(6, 5.5)),
  );
  const bricks = radius.mul(192 / bore).round();
  const wall = vec2(theta.mul(bricks).add(row.mul(0.5).fract()), run.div(pitch / 34));
  const bottom = vec2(p.x, z).div(vec2(0.295, 0.1475));
  const cells = mix(wall, bottom, p.y.smoothstep(bed + 0.001, bed + 0.02).oneMinus());
  const d = cells.fract().sub(0.5).abs().oneMinus().sub(0.5).mul(vec2(0.295, 0.1475));
  const coverage = mix(
    vec2(theta.fwidth().mul(bricks).mul(0.295), run.fwidth()),
    vec2(p.x.fwidth(), z.fwidth()),
    p.y.smoothstep(bed + 0.001, bed + 0.02).oneMinus(),
  );
  const width = coverage.x.max(coverage.y).max(0.0005);
  const close = width.smoothstep(0.011, 0.058).oneMinus();
  const dist = d.x.min(d.y);
  const reach = width.mul(0.5);
  const groove = dist
    .sub(0.00175)
    .sub(reach)
    .negate()
    .div(width)
    .clamp()
    .min(float(0.0035).div(width))
    .mul(close);
  const variation = cells.floor().dot(vec2(11.581, 85.273)).sin().mul(729.1).fract().sub(0.5);
  const shade = variation.mul(0.102).mul(close).add(1).mul(groove.mul(-0.42).add(1));
  return { shade, groove };
}

function liningLight(p: V, edge: F, section: F) {
  const x = p.x.add(bore).max(0);
  const z = p.z.sub(axis);
  const y = float(shoulder).sub(p.y).sub(x.mul(0.42));
  const blur = x.mul(0.116).add(0.15);
  const opening = y
    .div(pitch)
    .fract()
    .sub(0.5)
    .abs()
    .mul(pitch)
    .max(z.add(x.mul(0.135)).abs())
    .sub(frame);
  const sky = opening.div(blur).smoothstep(-1, 1).oneMinus().mul(y.smoothstep(-1, 0));
  const reveal = edge
    .min(0)
    .mul(1.36)
    .exp()
    .mul(p.y.smoothstep(shoulder - 0.48, shoulder).oneMinus());
  const crest = p.y.smoothstep(bed, -2);
  const lateral = z.mul(-0.047).add(x.mul(0.032)).add(0.51);
  const wash = lateral.mul(crest.mul(0.46).add(0.44));
  const spill = sky.mul(x.mul(-0.043).exp()).mul(1.52).add(reveal.mul(0.99));
  const ring = float(pitch * 0.5).sub(section);
  const lip = ring
    .smoothstep(0.04, 0.27)
    .oneMinus()
    .mul(p.y.smoothstep(shoulder, shoulder + 0.27).oneMinus())
    .mul(-0.38)
    .add(1);
  const fade = p.y
    .smoothstep(bed, bed + 3.25)
    .mul(0.68)
    .add(0.32);
  return wash.add(0.24).add(spill).add(serviceLight(p)).mul(lip).mul(fade);
}

function lining(p: V) {
  const { shade, groove } = wallCourse(p);
  const { edge, section } = seals(p);
  const upper = p.y.smoothstep(shoulder, -2);
  const under = p.y.sub(bed).smoothstep(0.01, 0.31).mul(0.36).add(0.64);
  const frameShadow = edge.add(0.26).abs().smoothstep(0.008, 0.143);
  const ao = mix(frameShadow.mul(0.47).add(0.53), float(1), upper).mul(under);
  const direct = liningLight(p, edge, section);
  const wet = vec3(0.52, 0.81, 0.92).mul(ao).mul(shade);
  const bounce = vec3(0.83, 1.21, 1.31).mul(direct);
  const tone = mix(bounce, vec3(0.24, 0.48, 0.66), upper);
  return { wet, tone, groove, shade, section, edge };
}

function fired(ctx: VehicleContext, name: string) {
  const mat = ctx.bag.track(new T.MeshStandardNodeMaterial({ name }));
  const { wet, tone, groove, shade } = lining(positionLocal);
  const base = wet.mul(vertexColor().rgb);
  mat.colorNode = base;
  mat.roughnessNode = groove.mul(0.15).add(0.495).add(shade.sub(1).mul(0.31));
  mat.emissiveNode = base.mul(tone);
  return mat;
}

function reflectionField(ctx: VehicleContext, origin: V, ray: V) {
  const distance = liningDistance(origin, ray);
  const wall = origin.add(ray.mul(distance)).add(vec3(0, 0, axis));
  const { wet, tone, section, edge } = lining(wall);
  const barrel = wall.y
    .smoothstep(bed + 0.005, bed + 0.08)
    .mul(wall.y.smoothstep(shoulder, shoulder + 0.02).oneMinus());
  const rib = section
    .sub(pitch * 0.5)
    .abs()
    .smoothstep(0.027, 0.085)
    .oneMinus()
    .mul(barrel)
    .mul(-0.61)
    .add(1);
  const illumination = wall.y.smoothstep(bed, shoulder).mul(0.61).add(0.53);
  const pigment = new T.Color(porcelain[1]);
  let image = vec3(pigment.r, pigment.g, pigment.b).mul(wet).mul(tone).mul(rib);
  image = mix(image, vec3(0.013, 0.043, 0.065), edge.smoothstep(-0.16, 0.01).mul(barrel));
  const throat = wall.xz.sub(vec2(0, axis)).length().smoothstep(3.35, 3.51).oneMinus();
  image = mix(image, vec3(0.127, 0.337, 0.431), throat.mul(wall.y.smoothstep(-2.1, -2)));
  const reach = distance.mul(-0.098).exp();
  const ink = marks(ctx);
  if (ink) {
    const n = vec2(Math.sin(ruleAngle), -Math.cos(ruleAngle));
    const s = float(8.931).sub(origin.xz.dot(n)).div(ray.xz.dot(n).max(0.000001));
    const hit = origin.add(ray.mul(s));
    const x = hit.z.mul(n.x).sub(hit.x.mul(n.y));
    const depth = float(surface).sub(hit.y);
    const col = depth.greaterThanEqual(17).select(1, 0);
    const coord = vec2(
      x.div(0.42).add(0.5).clamp().add(col).mul(0.5),
      col.add(float(17).sub(depth).div(16)).clamp(),
    );
    const mask = x
      .abs()
      .smoothstep(0.201, 0.211)
      .oneMinus()
      .mul(s.smoothstep(0, 0.05))
      .mul(distance.sub(s).smoothstep(-0.012, 0.012));
    image = mix(image, texture(ink, coord).rgb.mul(vec3(0.092, 0.217, 0.238)), mask);
  }
  const inv = ray.xz.dot(ray.xz).max(0.000001);
  const lateral = origin.x.mul(ray.z).sub(origin.z.mul(ray.x)).abs().div(inv.sqrt());
  const t = origin.xz.dot(ray.xz).negate().div(inv);
  const blur = lateral.fwidth().max(0.002);
  const rope = lateral
    .sub(0.016)
    .div(blur)
    .add(0.5)
    .clamp()
    .oneMinus()
    .mul(float(0.032).div(blur).min(1));
  const seen = rope.mul(t.smoothstep(0, 0.1)).mul(distance.sub(t).smoothstep(0, 0.1));
  const body = mix(image, vec3(0.218, 0.253, 0.127), seen);
  return mix(vec3(0.009, 0.045, 0.067).mul(illumination), body, reach.max(seen.mul(0.32)));
}

function viewport(ctx: VehicleContext, name: string) {
  const glass = pressureGlass(ctx, { name, medium: 1.333, thickness, exterior: false });
  const { ray, inner, alpha, fresnel, seat, inset } = acrylicTrace();
  const reflected = reflectionField(ctx, inner, ray);
  const rim = inset.sub(0.019).abs().smoothstep(0.002, 0.011).oneMinus();
  const gasket = vec3(0.009, 0.032, 0.045).add(vec3(0.087, 0.159, 0.192).mul(rim));
  const wall = mix(gasket, reflected, inset.smoothstep(0.014, 0.034));
  glass.blendDstAlpha = T.OneMinusSrcAlphaFactor;
  glass.opacityNode = alpha;
  glass.colorNode = wall
    .mul(fresnel)
    .mul(seat)
    .add(vec3(0.0006, 0.0012, 0.0018))
    .div(alpha);
  return glass;
}

export function shaftMaterial(ctx: VehicleContext, kind: Finish) {
  const name = 'Dive · ' + kind;
  if (kind === 'lamp') return ctx.bag.track(new T.MeshBasicMaterial({ name, vertexColors: true }));
  if (kind === 'liner') return fired(ctx, name);
  if (kind === 'print') {
    const print = ctx.bag.track(
      new T.MeshStandardNodeMaterial({ name, roughness: 0.48, metalness: 0.21 }),
    );
    const map = marks(ctx);
    const pigment = map ? texture(map).rgb : vec3(0.011, 0.018, 0.022);
    print.colorNode = pigment.mul(vec3(0.33, 0.54, 0.62));
    print.emissiveNode = pigment.mul(vec3(0.088, 0.153, 0.175));
    return print;
  }
  if (kind === 'acrylic') return viewport(ctx, name);
  return opaque(ctx, kind, name);
}
