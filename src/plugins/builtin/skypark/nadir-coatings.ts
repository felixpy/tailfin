import {
  atan,
  float,
  cameraProjectionMatrix,
  positionView,
  screenSize,
  uv,
  vec4,
  materialClearcoat,
  materialColor,
  materialMetalness,
  materialRoughness,
  mix,
  normalMap,
  positionLocal,
  normalLocal,
  fwidth,
  varying,
  vertexColor,
  vec2,
  vec3,
} from 'three/tsl';
import type { MeshPhysicalNodeMaterial, MeshStandardNodeMaterial, Node } from 'three/webgpu';
import type { enamelFilm } from './hull-enamel';
import { orbit } from './nadir-ducts';
import { bandCoverage, stripCoverage } from './strip-coverage';

type Film = ReturnType<typeof enamelFilm> & { packed: Node<'vec4'>; relief: Node<'vec4'> };

function falloff(distance: Node<'float'>, width: number) {
  return distance.div(width).pow2().add(1).reciprocal();
}

function topcoat(surface: MeshPhysicalNodeMaterial, film: Film) {
  surface.normalNode = normalMap(film.relief, vec2(0.71));
  surface.clearcoatNormalNode = normalMap(film.relief, vec2(0.4));
  surface.specularIntensity = 0.82;
}

export function lacquer(surface: MeshPhysicalNodeMaterial, film: Film) {
  topcoat(surface, film);
  const p = positionLocal;
  const crown = p.y.smoothstep(950, 969);
  const depth = p.z.div(658);
  const liner = vec2(p.x.div(depth.mul(-0.16).add(1)), depth.mul(294))
    .length()
    .sub(294);
  const t = p.z.add(23).div(472).clamp(-1, 1);
  const center = t.pow2().mul(-96).sub(t.mul(16)).add(454);
  const slot = p.x
    .abs()
    .sub(center)
    .abs()
    .sub(t.pow2().mul(-18).add(59).mul(1.19))
    .max(p.z.add(23).abs().sub(480));
  const lip = p.y.smoothstep(861, 868).mul(p.y.smoothstep(944, 951).oneMinus());
  const angle = atan(p.x.add(0.0001), p.z.negate()).mul(48 / (2 * Math.PI));
  const rib = angle.add(0.5).fract().sub(0.5).abs().mul(116);
  const formed = angle.floor().mul(19.721).sin().mul(0.056).mul(lip);
  const drain = falloff(rib, 2.33).mul(lip).mul(p.y.smoothstep(870, 895));
  const contact = falloff(liner, 19).max(falloff(slot, 8)).mul(crown).max(drain);
  const belt = falloff(p.y.sub(871), 1.524).mul(lip);
  const spacing = angle.mul(0.25).add(0.5).fract().sub(0.5).abs().mul(466);
  const anchor = falloff(spacing.sub(3.2).max(0), 1.19)
    .mul(falloff(p.y.sub(884.74).abs().sub(2.86).max(0), 1.261))
    .mul(lip);
  const returnLip = falloff(rib, 1.63).mul(lip);
  const recess = belt.max(anchor).max(returnLip);
  const dye = materialColor.rgb
    .mul(film.tint.sub(1).mul(1.38).add(1))
    .mul(recess.mul(-0.44).add(1));
  surface.colorNode = dye.mul(contact.mul(-0.26).add(1).add(formed));
  surface.aoNode = film.packed.r.mul(contact.mul(-0.346).add(1)).mul(recess.mul(-0.459).add(1));
  surface.metalnessNode = film.packed.b.mul(surface.metalness);
  const finish = film.packed.g.mul(surface.roughness);
  surface.roughnessNode = finish
    .add(film.roughness.mul(0.71))
    .sub(formed.mul(0.62))
    .add(crown.mul(0.058))
    .add(contact.mul(0.074))
    .clamp(0.34, 0.77);
  surface.clearcoatNode = materialClearcoat.mul(crown.mul(-0.47).add(1));
  surface.clearcoatRoughnessNode = film.roughness
    .mul(0.62)
    .add(finish.sub(0.46).mul(0.49))
    .add(crown.mul(0.095))
    .add(0.348)
    .clamp(0.28, 0.65);
}

function aerialContact(sun: Node<'vec3'>) {
  const p = positionLocal.xz.sub(vec2(0, 334));
  const foot = vec2(
    p.x.div(
      p.y
        .mul(0.24 / 88)
        .add(1)
        .max(0.63),
    ),
    p.y.mul(50 / 88),
  )
    .length()
    .sub(49.7);
  const round = vec2(p.x.abs().sub(82), p.y.add(5)).length().sub(28.87);
  const contact = falloff(foot.min(round).max(0), 3.81);
  const ray = vec3(sun.x, sun.y.mul(20.1 / 16.4), sun.z).normalize();
  function dome(x: number) {
    const delta = vec3(p.x.sub(x), -6.39, p.y.add(5));
    const q = delta.sub(ray.mul(delta.dot(ray).min(0)));
    return q.length().sub(20.1);
  }
  const slide = sun.xz.div(sun.y.max(0.012));
  const scale = vec2(1, 0.546);
  const offset = p.mul(scale);
  const at = (h: number, z: number) => vec2(0, z).sub(slide.mul(h)).mul(scale);
  const base = at(6.51, 0);
  const shoulder = at(28.5, 0.53);
  const crown = at(62.74, 17.64);
  const horn = at(81.4, 22.04);
  function span(start: Node<'vec2'>, end: Node<'vec2'>, a: number, b: number) {
    const d = end.sub(start);
    const q = offset.sub(start);
    const t = q.dot(d).div(d.dot(d).max(0.0001)).clamp();
    return q
      .sub(d.mul(t))
      .length()
      .sub(mix(float(a), float(b), t));
  }
  const profile = span(base, shoulder, 40.5, 25.74)
    .min(span(shoulder, crown, 25.74, 14.93))
    .min(span(crown, horn, 14.93, 13.08));
  const cover = profile
    .smoothstep(-1.76, 2.5)
    .oneMinus()
    .max(dome(-82).min(dome(82)).smoothstep(-0.82, 1.415).oneMinus());
  const penumbra = cover.mul(sun.y.smoothstep(0.005, 0.169));
  return contact.mul(0.56).oneMinus().mul(penumbra.mul(0.624).oneMinus());
}

export function porcelain(surface: MeshPhysicalNodeMaterial, film: Film, sun: Node<'vec3'>) {
  topcoat(surface, film);
  const p = positionLocal;
  const stem = p.y.smoothstep(-980, -958).mul(p.y.smoothstep(-5, 4).oneMinus());
  const pier = p.x.abs().min(p.z.abs()).sub(p.xz.length().mul(0.096));
  const collar = p.y
    .add(958)
    .abs()
    .min(p.y.add(695).abs())
    .min(p.y.add(367).abs())
    .min(p.y.add(91).abs())
    .min(p.y.sub(3).abs());
  const joint = falloff(collar, 5.8).max(falloff(pier, 2.1)).mul(stem);
  const attenuation = p.y.sub(1108).abs().lessThan(0.08).select(aerialContact(sun), float(1));
  surface.colorNode = materialColor.rgb
    .mul(film.tint)
    .mul(joint.mul(-0.26).add(1))
    .mul(attenuation);
  surface.aoNode = film.packed.r.mul(joint.mul(-0.32).add(1)).mul(attenuation.mul(0.59).add(0.41));
  surface.metalnessNode = film.packed.b.mul(surface.metalness);
  surface.roughnessNode = film.packed.g
    .mul(surface.roughness)
    .add(film.roughness.mul(0.85))
    .add(joint.mul(0.07))
    .clamp(0.32, 0.76);
  surface.clearcoatRoughnessNode = film.roughness.mul(0.49).add(0.375);
}

export function underplate(surface: MeshPhysicalNodeMaterial, film: Film) {
  const p = positionLocal;
  const r = p.xz.length();
  const belly = p.y
    .smoothstep(704, 719)
    .mul(p.y.smoothstep(778, 787).oneMinus())
    .mul(r.smoothstep(350, 369));
  const fore = vec2(p.x, p.z.add(orbit)).length();
  const aft = vec2(p.x.abs().sub((orbit * Math.sqrt(3)) / 2), p.z.sub(orbit * 0.5)).length();
  const lip = fore.min(aft).sub(175);
  const seal = falloff(lip, 6.5)
    .max(falloff(r.sub(372), 8))
    .max(falloff(r.sub(895), 6))
    .mul(belly);
  surface.colorNode = materialColor.rgb
    .mul(mix(vec3(1), vec3(0.89, 0.96, 1.04).mul(film.tint), belly))
    .mul(seal.mul(-0.22).add(1));
  surface.aoNode = film.packed.r.mul(seal.mul(-0.27).add(1));
  surface.metalnessNode = film.packed.b.mul(surface.metalness);
  surface.roughnessNode = film.packed.g
    .mul(surface.roughness)
    .add(film.roughness.mul(0.58).sub(0.03).mul(belly))
    .add(seal.mul(0.1))
    .clamp(0.3, 0.8);
}

function metresPerPixel() {
  const focal = cameraProjectionMatrix.mul(vec4(0, 1, 0, 0)).y.mul(screenSize.y);
  return positionView.z.abs().mul(2).div(focal.abs().max(1));
}

function cabinTrim() {
  return metresPerPixel().smoothstep(0.136, 0.813);
}

export function ceramicReturn(service: Node<'float'>, coverage: number) {
  return vec3(0.424, 0.409, 0.377).mul(service.oneMinus()).mul(cabinTrim()).mul(coverage);
}

export function roofRibs() {
  const p = positionLocal;
  const vault = p.y
    .greaterThan(1066)
    .and(p.x.abs().lessThan(155))
    .and(p.z.add(221).abs().lessThan(310));
  return vault.select(fwidth(p.z).smoothstep(0.55, 2.62), 0);
}

export function jamb(surface: MeshStandardNodeMaterial) {
  const p = positionLocal;
  const rim = p.xz
    .length()
    .smoothstep(890, 902)
    .mul(p.y.sub(824).abs().smoothstep(38, 43).oneMinus());
  const radius = p.xz.length();
  const span = p.y.sub(822.97).div(3.8).fract();
  const panel = radius.sub(888.87).div(1.38).fract();
  const side = normalLocal.xz
    .dot(p.xz)
    .abs()
    .div(radius.max(0.01))
    .smoothstep(0.112, 0.28)
    .oneMinus();
  const acoustic = p.y
    .smoothstep(822.984, 823.356)
    .mul(p.y.smoothstep(841.61, 842).oneMinus())
    .mul(radius.smoothstep(888.74, 888.95))
    .mul(radius.smoothstep(894.34, 894.66).oneMinus())
    .mul(side)
    .mul(normalLocal.y.abs().smoothstep(0.096, 0.283).oneMinus());
  const groove = panel
    .sub(0.5)
    .abs()
    .smoothstep(0.474, 0.494)
    .mul(fwidth(radius).smoothstep(0.036, 0.246).oneMinus());
  const glow = span.smoothstep(0.11, 0.88).mul(0.6).add(0.22).mul(groove.mul(-0.76).add(1));
  const blade = side.mul(normalLocal.y.abs().smoothstep(0.06, 0.11).oneMinus());
  const tone = mix(vec3(0.653, 0.681, 0.696), vec3(0.382, 0.422, 0.45), blade);
  const level = p.y.greaterThan(844).select(846.12, p.y.greaterThan(804).select(805.06, 787.63));
  const rise = p.y.sub(level);
  const bank = rise
    .smoothstep(-0.04, 0.01)
    .mul(rise.smoothstep(15.202, 15.225).oneMinus())
    .mul(radius.smoothstep(894.3, 895.92));
  const course = rise.div(3.8).fract().mul(3.8);
  const seam = course.sub(1.18).abs().min(course.sub(2.537).abs());
  const vertical = fwidth(p.y);
  const joint = bandCoverage(seam, float(0.0034), vertical);
  const soffit = course.smoothstep(3.09, 3.53).mul(course.smoothstep(3.53, 3.713).oneMinus());
  const t = uv();
  const ledge = t.y.lessThan(-0.002).and(t.y.greaterThan(-1.01));
  const split = stripCoverage(t.x, float(0.009 / 3.756), fwidth(t.x));
  const closure = ledge.select(split.mul(0.67), 0);
  const nosing = stripCoverage(rise.sub(3.73).div(3.8), float(0.017 / 3.8), vertical.div(3.8));
  const foot = course.smoothstep(0, 0.187).oneMinus().mul(t.y.lessThan(-7.5).select(1, 0));
  const frameTone = vec3(1.116, 1.093, 1.046)
    .mul(foot.mul(-0.316).add(1))
    .mul(closure.oneMinus())
    .mul(nosing.mul(-0.648).add(1))
    .mul(blade.mul(-0.17).add(1))
    .mul(joint.mul(-0.671).add(1))
    .mul(soffit.mul(-0.264).add(1));
  const gallery = p.y.sub(1042).abs().lessThan(12).or(p.y.sub(1088).abs().lessThan(7));
  const trim = gallery.select(1, bank).mul(cabinTrim());
  const diffuse = mix(mix(vec3(1), tone, rim), frameTone, bank);
  const ceramic = materialColor.rgb.mul(mix(diffuse, tone, trim));
  const tint = varying(vertexColor()).setInterpolation('perspective', 'centroid').rgb;
  surface.vertexColors = false;
  surface.colorNode = ceramic
    .mul(tint)
    .mul(mix(vec3(1), vec3(0.66, 0.354, 0.175).mul(glow), acoustic));
  surface.emissiveNode = vec3(0.092, 0.041, 0.019).mul(glow).mul(acoustic);
  surface.metalnessNode = mix(materialMetalness, 0.59, rim.mul(bank.oneMinus()));
  surface.roughnessNode = materialRoughness.sub(rim.mul(0.066)).add(trim.mul(0.218)).max(0.33);
}

export function mullions(surface: MeshStandardNodeMaterial) {
  const sample = metresPerPixel();
  const p = positionLocal;
  const rail = p.y.sub(824).abs().lessThan(39).and(p.xz.length().greaterThan(893));
  const dim = rail
    .select(sample.smoothstep(0.052, 0.652), sample.smoothstep(0.26, 2.89))
    .max(roofRibs().mul(0.674));
  const trim = mix(vec3(1), vec3(0.118, 0.148, 0.184), dim);
  surface.colorNode = materialColor.rgb.mul(trim);
  surface.metalnessNode = mix(materialMetalness, 0.49, dim);
  surface.roughnessNode = mix(materialRoughness, 0.673, dim);
}
