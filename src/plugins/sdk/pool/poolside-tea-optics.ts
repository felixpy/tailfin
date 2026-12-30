import type { MeshStandardNodeMaterial, Node } from 'three/webgpu';
import {
  Fn,
  If,
  atan,
  attribute,
  float,
  mix,
  modelViewMatrix,
  positionViewDirection,
  reflect,
  refract,
  vec3,
  vec4,
} from 'three/tsl';
import { contactLine, lip, service, serviceRange, teaLevel } from './poolside-tea-form';

type V = Node<'vec3'>;
type F = Node<'float'>;

function gallery(r: V, day: F) {
  const window = r.x.negate();
  const front = r.z.negate();
  const side = window.max(front);
  const tangent = window.greaterThan(front).select(r.z, r.x);
  const beam = tangent.div(side.max(0.15)).mul(1.74).add(0.38).fract().sub(0.5).abs();
  const bay = beam
    .smoothstep(0.32, 0.48)
    .mul(-0.68)
    .add(1)
    .mul(r.y.smoothstep(-0.361, -0.238))
    .mul(r.y.smoothstep(0.43, 0.65).oneMinus())
    .mul(side.smoothstep(0.53, 0.77));
  const sky = mix(vec3(4.52, 5.12, 5.76), vec3(1.55, 2.81, 4.87), r.y.smoothstep(-0.18, 0.34));
  const ceiling = r.y.smoothstep(0.54, 0.79);
  const wall = mix(
    vec3(0.198, 0.101, 0.054),
    vec3(0.033, 0.025, 0.018),
    r.y.smoothstep(-0.63, -0.35),
  );
  const returnLight = mix(wall, vec3(0.332, 0.218, 0.146), ceiling);
  const edge = r.y
    .add(0.48)
    .abs()
    .smoothstep(0.028, 0.07)
    .oneMinus()
    .mul(side.smoothstep(0.33, 0.76));
  return mix(returnLight, sky, bay.mul(day.mul(0.975).add(0.025))).add(
    vec3(0.86, 0.77, 0.62).mul(edge).mul(day),
  );
}

function infusion(q: V, eye: V, n: V, r: V, room: V, lamplight: V, light: V) {
  const incident = refract(eye.negate(), n, 1 / 1.333);
  const origin = vec3(q.x, q.y.sub(teaLevel).mul(0.79), q.z);
  const scaled = vec3(incident.x, incident.y.mul(0.79), incident.z);
  const a = scaled.dot(scaled).max(0.001);
  const b = origin.dot(scaled);
  const inside = float(contactLine[0] ** 2).sub(origin.dot(origin));
  const through = b.pow2().add(a.mul(inside)).max(0).sqrt().sub(b).div(a).max(0);
  const amber = vec3(-0.048, -0.084, -0.116).mul(through).exp();
  const edge = q.xz.length().smoothstep(38.2, contactLine[0]).mul(-0.69).add(1);
  const bounce = light.mul(0.45).add(vec3(0.155, 0.122, 0.072));
  const liquor = amber
    .mul(vec3(0.69, 0.58, 0.36))
    .add(vec3(0.028, 0.012, 0.006))
    .mul(bounce)
    .mul(edge);

  const t = float(lip).sub(q.y).div(r.y.max(0.003));
  const intercept = q.xz.add(r.xz.mul(t)).length();
  const rim = intercept.sub(41.9).abs().smoothstep(0.02, 2.26).oneMinus();
  const glaze = bounce.add(vec3(0.213, 0.161, 0.105)).mul(0.58);
  const reflection = mix(room, glaze, intercept.smoothstep(40.73, 43.38)).add(
    vec3(0.811, 0.635, 0.253).mul(rim),
  );
  const fresnel = n.dot(eye).clamp().oneMinus().pow(5).mul(0.98).add(0.0204);
  const glint = lamplight.mul(intercept.smoothstep(40.4, 42.2).oneMinus());
  return mix(liquor, reflection, fresnel).add(glint.mul(0.91));
}

function silver(q: V, r: V, room: V, lamplight: V, light: V) {
  const toCup = vec3(0, 46, 0).sub(q);
  const along = toCup.dot(r);
  const offset = toCup.sub(r.mul(along)).length();
  const cover = offset.smoothstep(34, 44).oneMinus().mul(along.smoothstep(0, 25));
  const reflected = mix(room.add(lamplight.mul(3.32)).mul(0.84), light.mul(0.69), cover);
  return reflected.mul(vec3(0.66, 0.675, 0.66));
}

export function glazeService(
  mat: MeshStandardNodeMaterial,
  n: V,
  day: F,
  light: V,
  pigment: V,
  sheen: V,
  exposure: F,
  orbitalDeck?: V,
) {
  const frame = attribute('serviceFrame', 'vec4');
  const tag = frame.w.mul(8).round();
  const q = frame.xyz.mul(serviceRange);
  const radial = q.xz.length();
  const cup = tag.equal(service.cup);
  const saucer = tag.equal(service.saucer);
  const spoon = tag.equal(service.spoon);
  const tea = tag.equal(service.tea);
  const top = saucer.select(radial.sub(73.2), q.y.sub(lip));
  const px = top.fwidth().clamp(0.18, 6);
  const trim = (shift: number, width: number) =>
    top
      .add(shift)
      .abs()
      .sub(width)
      .div(px)
      .smoothstep(-0.55, 0.55)
      .oneMinus()
      .mul(
        px
          .mul(0.5 / width)
          .max(1)
          .reciprocal(),
      );
  const inside = q.xz.dot(n.xz).smoothstep(-5, 12).oneMinus();
  const face = cup.select(inside.oneMinus(), saucer.select(n.y.smoothstep(0.02, 0.82), float(0)));
  const gilt = trim(0, 1.09).mul(cup.or(saucer).select(1, 0)).max(trim(6.39, 0.34).mul(face));
  const enamel = trim(4.15, 1.18).mul(face);
  const ivory = cup.select(inside, float(0));
  const ceramic = mix(
    mix(pigment, vec3(0.929, 0.87, 0.743), ivory),
    vec3(0.009, 0.082, 0.088),
    enamel,
  );
  const metal = spoon.select(float(1), gilt);
  const dye = mix(ceramic, vec3(0.93, 0.569, 0.181), gilt);
  mat.vertexColors = false;
  const occlusion = q.y.smoothstep(7, 27).mul(0.69).add(0.31);
  mat.colorNode = dye.mul(exposure).mul(cup.select(occlusion, tea.select(float(0.33), float(1))));
  mat.roughnessNode = tag
    .lessThan(0.5)
    .select(float(mat.roughness), tea.select(float(0.064), float(0.119)));
  mat.metalnessNode = mix(float(mat.metalness), float(0.97), metal);

  const eye = vec4(positionViewDirection, 0).mul(modelViewMatrix).xyz.normalize();
  mat.emissiveNode = Fn(() => {
    const result = pigment.mul(light).add(sheen).toVar();
    If(tag.greaterThan(0.5), () => {
      const lobe = atan(q.z, q.x.add(0.00001)).mul(28);
      const cover = q.y
        .smoothstep(11, 19)
        .mul(q.y.smoothstep(33, 55).oneMinus())
        .mul(n.y.abs().smoothstep(0.49, 0.83).oneMinus())
        .mul(cup.select(1, 0));
      const slope = lobe.sin().mul(cover).mul(0.0021);
      const wave = q.y.mul(1.74).add(q.x.mul(0.09)).add(q.z.mul(0.11)).sin().mul(0.0027);
      const carved = n
        .add(vec3(q.z.mul(slope), wave.mul(cup.select(1, 0)), q.x.negate().mul(slope)))
        .normalize();
      const r = reflect(eye.negate(), carved).toVar();
      const env = (
        orbitalDeck
          ? orbitalDeck.add(vec3(0.079, 0.063, 0.056)).add(sheen.mul(10).min(vec3(1.75)))
          : gallery(r, day)
      ).toVar();
      If(tea, () => {
        result.assign(infusion(q, eye, n, r, env, sheen, light));
      })
        .ElseIf(spoon, () => {
          result.assign(silver(q, r, env, sheen, light));
        })
        .Else(() => {
          const footprint = q.xz.add(r.xz.mul(q.y.sub(9).div(r.y.negate().max(0.002)))).length();
          const mirrored = footprint
            .smoothstep(70, 78)
            .oneMinus()
            .mul(r.y.negate().smoothstep(0, 0.12));
          const returnLight = mix(env, vec3(0.55, 0.478, 0.362), saucer.select(float(0), mirrored));
          const shadow = q.xz
            .sub(vec3(-7, 0, 0).xz)
            .length()
            .smoothstep(32, 59)
            .mul(0.57)
            .add(0.43);
          const foot = radial.smoothstep(24.75, 35).mul(0.91).add(0.09);
          const base = occlusion.mul(n.y.smoothstep(-0.83, -0.09).mul(0.36).add(0.64));
          const occult = saucer.select(shadow.mul(foot), base);
          const facing = orbitalDeck
            ? carved.z.negate().sub(carved.x.mul(0.29))
            : carved.x.negate().sub(carved.z.mul(0.63));
          const fill = vec3(0.215, 0.263, 0.347).mul(facing.mul(0.74).add(0.18).clamp()).mul(day);
          const baked = light.mul(0.702).add(fill);
          const body = ceramic.mul(baked).mul(lobe.cos().mul(cover).mul(0.087).add(1));
          const fresnel = carved.dot(eye).clamp().oneMinus().pow(5).mul(0.641).add(0.046);
          const gloss = mix(body, returnLight, fresnel).add(sheen.mul(1.15)).mul(occult);
          const gilding = returnLight
            .add(sheen.mul(6.6))
            .add(baked.mul(0.29))
            .mul(vec3(0.941, 0.621, 0.245));
          result.assign(mix(gloss, gilding, gilt));
        });
    });
    return result;
  })();
}
