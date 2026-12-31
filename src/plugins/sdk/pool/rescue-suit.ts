import { Color, type MeshStandardNodeMaterial, type Node } from 'three/webgpu';
import {
  float,
  mix,
  normalView,
  positionGeometry,
  texture,
  uniform,
  varying,
  vec2,
  vec3,
} from 'three/tsl';
import { proceduralBumpNormal } from '@engine/three/procedural-bump';
import { defaultOutfit, type Model, type VehicleContext } from '@/plugins/sdk';
import { athleteGrain, garmentDetail } from '../athlete-grain';
import { dressSurfaces, surface } from '../surface';
import { nailBed } from './nail-bed';
import { swimHair } from './swim-hair';
import { lidShade, swimmerEyes } from './swim-gaze';

const films = new WeakMap<MeshStandardNodeMaterial, Node<'vec3'>>();

export function swimmerFilm(material: MeshStandardNodeMaterial) {
  return films.get(material) ?? vec3(0);
}

export function rescueSuit(
  model: Model,
  ctx: Pick<VehicleContext, 'outfit'> & Partial<Pick<VehicleContext, 'bag'>>,
) {
  const wet = uniform(0);
  const locks = swimHair(model, wet);
  const nail = nailBed(model);
  const read = () => ctx.outfit?.()?.swimsuit ?? defaultOutfit.swimsuit;
  let last = read();
  const value = new Color(last);
  const dye = uniform(value).onRenderUpdate(() => {
    const next = read();
    if (next !== last) {
      last = next;
      value.set(next);
    }
    return value;
  });
  dressSurfaces(model.scene, (source) => {
    if (!source.map) throw Error('Missing rescue albedo');
    const gaze = swimmerEyes(model, locks?.head);
    const eye = gaze.z;
    const atlas = texture(source.map, gaze.xy);
    const melanin = locks?.pigment ?? float(0);
    const tuft = melanin.smoothstep(0, 0.12);
    const base = mix(atlas.rgb, vec3(0.065, 0.029, 0.016).mul(melanin), tuft);
    const point = varying(positionGeometry).setInterpolation('perspective', 'centroid');
    const blue = base.b.sub(base.r);
    const chroma = blue.div(base.r.add(base.b).add(0.01));
    const below = point.y.smoothstep(1.575, 1.61).oneMinus();
    const fabric = blue.smoothstep(0.001, 0.009).mul(below);
    const panel = fabric.mul(chroma.smoothstep(0.14, 0.48));
    const luma = base.dot(vec3(0.2126, 0.7152, 0.0722));
    const shade = luma.div(luma.mul(0.34).add(0.031));
    const skin = base.r
      .sub(base.b)
      .smoothstep(0.012, 0.12)
      .mul(base.g.sub(base.r.mul(0.23)).smoothstep(0.003, 0.042));
    const temple = point.x.abs().smoothstep(0.052, 0.071);
    const scalp = point.y
      .add(temple.mul(0.04))
      .smoothstep(1.7, 1.731)
      .max(point.z.smoothstep(-0.009, 0.022));
    const hair = point.y
      .smoothstep(1.589, 1.613)
      .mul(scalp)
      .mul(base.r.smoothstep(0.083, 0.173).oneMinus());
    const beard = point.y
      .smoothstep(1.551, 1.567)
      .mul(point.y.smoothstep(1.637, 1.672).oneMinus())
      .mul(point.z.smoothstep(-0.058, -0.01).oneMinus())
      .mul(base.r.smoothstep(0.046, 0.191).oneMinus());
    const cloth = below.mul(skin.oneMinus()).mul(beard.oneMinus());
    const map = athleteGrain(ctx.bag);
    const { fine, mottle, wash, weights } = garmentDetail(map, 0.00124);
    const grain = fine.g.sub(0.5);
    const knit = fine.r.sub(0.5);
    const flow = point.xy.add(point.z.mul(vec2(-0.52, 0.36)));
    const patches = texture(map, flow.mul(vec2(0.103, 0.078))).gb.sub(0.5);
    const wicking = patches.x.add(patches.y.mul(0.65)).add(wash.mul(0.43));
    const mid = wet.mul(wet.oneMinus()).mul(3.8);
    const shoulder = point.y.smoothstep(1.24, 1.54);
    const soaked = wet.add(mid.mul(wicking.mul(0.93).add(0.093).sub(shoulder.mul(0.25)))).clamp();
    const face = point.y.smoothstep(1.582, 1.645);
    const arm = point.x.abs().smoothstep(0.36, 0.445);
    const film = wet
      .mul(wet.mul(0.75).add(0.25))
      .mul(wash.mul(0.37).add(mottle.mul(0.31)).add(patches.y.mul(0.53)).add(0.93))
      .clamp();
    const uvw = point
      .add(vec3(patches, patches.x.sub(patches.y)).mul(0.009))
      .mul(mix(vec3(24.67, 18.48, 24.67), vec3(16.52, 22.27, 22.27), arm));
    const drops = texture(map, uvw.zy)
      .a.mul(weights.x)
      .add(texture(map, uvw.xz).a.mul(weights.y))
      .add(texture(map, uvw.xy).a.mul(weights.z));
    const slope = drops.dFdy().sub(drops.dFdx().mul(0.37));
    const beadEdge = slope
      .div(drops.fwidth().add(0.068))
      .max(0)
      .mul(drops.smoothstep(0.032, 0.374));
    const beads = film.mul(fine.a.mul(0.65).max(drops)).mul(skin.max(beard));
    const clump = mix(atlas.bias(float(1.53)).r, base.r, tuft);
    const lock = clump.sub(0.035).mul(14).clamp(-0.38, 0.46);
    const strand = base.r.sub(clump).mul(21).clamp(-0.39, 0.52);
    const slick = wet.pow(1.13).mul(hair.max(beard.mul(0.53)));
    const h = point.y.sub(1.756);
    const crown = vec2(
      point.x.negate().add(h.max(0).mul(0.58)).add(point.z.mul(0.23)),
      point.z.add(h.mul(0.67)),
    );
    const sweep = vec2(point.z.add(point.x.sign().mul(h).mul(h.mul(2.1).add(0.47))), h);
    const top = texture(map, crown.mul(vec2(5.8, 0.64))).g;
    const side = texture(map, sweep.mul(vec2(7.6, 0.87))).b;
    const bundle = mix(top, side, temple).sub(0.5).add(wash.mul(0.31));
    const bright = bundle.add(lock.mul(0.37)).add(strand.mul(0.31)).smoothstep(0.025, 0.43);
    const elbow = point.x.abs().sub(0.505).abs().smoothstep(0.008, 0.07).oneMinus();
    const tips = point.x.abs().smoothstep(0.83, 0.95);
    const knee = point.y.sub(0.51).abs().smoothstep(0.014, 0.091).oneMinus();
    const flush = elbow.max(tips).max(knee).add(mottle.mul(0.43)).add(wash.mul(0.22));
    const skinTone = vec3(1.016, 1.012, 0.969).add(vec3(0.046, -0.055, -0.063).mul(flush));
    const join = point.y
      .sub(point.z.mul(0.238))
      .sub(1.577)
      .abs()
      .smoothstep(0.004, 0.022)
      .oneMinus()
      .mul(point.x.abs().smoothstep(0.061, 0.082).oneMinus())
      .mul(point.z.abs().smoothstep(0.065, 0.083).oneMinus());
    const pigment = mix(base, vec3(0.367, 0.13, 0.066), join).mul(
      mottle.mul(0.086).add(wash.mul(0.108)).add(grain.mul(0.062)).add(1),
    );
    const flesh = pigment.mul(skinTone).mul(film.mul(-0.23).sub(beads.mul(0.32)).add(1));
    const recolor = dye.rgb.mul(1.01).add(0.002).mul(shade);
    const clothTone = knit.mul(0.255).add(wash.mul(0.047)).add(mottle.mul(0.061)).add(1);
    const dyed = mix(base, recolor, panel).mul(mix(1, clothTone, cloth));
    const absorb = vec3(0.699, 0.676, 0.578).mul(soaked.mul(cloth)).oneMinus();
    const hairTone = lock.mul(0.24).sub(0.597).add(bundle.mul(0.33).mul(hair)).mul(slick).add(1);
    const cuticle = nail.mul(nail.oneMinus()).mul(4);
    const keratin = flesh.mul(vec3(1.069, 1.017, 1.039)).add(vec3(0.037, 0.013, 0.015));
    const fade = melanin.negate().max(0).mul(hair).mul(bundle.mul(-0.62).add(0.36).max(0));
    const surfaceTone = mix(mix(dyed, flesh, skin), keratin, nail)
      .mul(absorb)
      .mul(hairTone)
      .mul(cuticle.mul(-0.158).add(1));
    const lids = lidShade(point);
    const iris = base.mul(lids.oneMinus()).mul(1.18).div(base.r.mul(1.06).add(1));
    const albedo = mix(mix(surfaceTone, vec3(0.23, 0.086, 0.044), fade), iris, eye);
    const m = surface(source, {
      skyFill: vec3(0.91, 0.87, 0.81),
      scatter: (light) => {
        const v = normalView.dot(light);
        const wrap = v.add(0.45).div(1.45).max(0).sub(v.max(0)).max(0);
        return albedo
          .mul(vec3(0.186, 0.087, 0.043))
          .mul(wrap)
          .mul(skin);
      },
    });
    if (!ctx.bag) m.addEventListener('dispose', () => map.dispose());
    const beardShine = lock.mul(1.36).add(strand.mul(1.51)).add(0.72).clamp(0.14, 1.76);
    const fibres = mix(beardShine, bright.mul(1.13).add(0.29), hair);
    const sheen = film.mul(skin).mul(wash.mul(0.41).add(1)).mul(face.mul(0.93).add(0.23));
    const glints = beadEdge.max(fine.a.mul(0.068)).mul(film).mul(skin.max(beard));
    films.set(m, vec3(sheen, slick.mul(fibres), glints));
    if (locks) m.positionNode = locks.position;
    m.colorNode = albedo;
    m.metalness = 0;
    const rough = mix(knit, grain, skin).mul(0.096).add(mottle.mul(0.083)).add(wash.mul(0.062));
    const skinRough = film
      .mul(face.mul(-0.079).sub(0.041))
      .add(0.553)
      .sub(beads.mul(0.092))
      .sub(nail.mul(0.146));
    const clothRough = soaked.mul(-0.289).add(0.679);
    const hairRough = mix(lock.mul(-0.12).sub(0.272), bright.mul(-0.167).sub(0.064), hair)
      .mul(slick)
      .add(0.718);
    const surfaceRough = mix(mix(skinRough, clothRough, cloth), hairRough, hair.max(beard))
      .add(rough)
      .clamp(0.302, 0.935);
    m.roughnessNode = mix(surfaceRough, lids.mul(0.31).add(0.274), eye);
    const relief = mix(grain.mul(0.59), knit, cloth)
      .add(mottle.mul(1.42))
      .add(wash.mul(1.1))
      .add(beads.mul(3.64))
      .add(nail.mul(0.64))
      .add(lock.add(strand).mul(hair).mul(slick.mul(2.35).add(1.35)))
      .add(bundle.mul(3.12).mul(hair).mul(slick));
    const throat = point.x
      .abs()
      .smoothstep(0.078, 0.096)
      .oneMinus()
      .mul(point.z.abs().smoothstep(0.076, 0.096).oneMinus())
      .mul(point.y.sub(1.559).abs().smoothstep(0.019, 0.032).oneMinus());
    const detail = proceduralBumpNormal(relief, throat.oneMinus().mul(0.000071));
    const stable = detail.dot(normalView).smoothstep(0.854, 0.948);
    const relaxed = locks
      ? locks.crown.sub(normalView).mul(tuft.oneMinus()).mul(slick).mul(hair).mul(0.54)
      : vec3(0);
    m.normalNode = mix(normalView, detail, stable).add(relaxed).normalize();
    return m;
  });
  return wet;
}
