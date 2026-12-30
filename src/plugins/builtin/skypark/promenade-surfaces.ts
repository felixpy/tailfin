import type { Node } from 'three/webgpu';
import { atan, float, mix, vec2, vec3 } from 'three/tsl';
import { galleryArc, liftBank, promenade } from './promenade-layout';

type F = Node<'float'>;
type V = Node<'vec3'>;

function interval(x: F, pitch: number) {
  return x.sub(x.div(pitch).round().mul(pitch)).abs();
}

export function windowImage(p: V, ray: V, rough: F, day: F, sky: F) {
  const dot = ray.xz.dot(p.xz);
  const a = ray.xz.dot(ray.xz);
  const gap = float(promenade.outside ** 2)
    .sub(p.xz.dot(p.xz))
    .max(0.001);
  const d = dot.pow2().add(a.mul(gap)).sqrt();
  const travel = gap.div(d.add(dot).max(0.001)).min(40);
  const hit = p.add(ray.mul(travel));
  const azimuth = atan(hit.x, hit.z.negate()).mul(180 / Math.PI);
  const h = hit.y.sub(promenade.floor);
  const stile = interval(azimuth, 3).mul(1.621);
  const primary = interval(azimuth, 15).mul(1.621);
  const blur = rough.pow2().mul(travel).mul(0.421).add(0.014);
  const aperture = h
    .sub(0.424)
    .min(h.negate().add(4.667))
    .smoothstep(blur.negate(), blur)
    .mul(dot.smoothstep(0.2, 26));
  const post = (x: F, width: number) => {
    const spread = blur.add(width);
    return x.div(spread).pow2().negate().exp().mul(width).div(spread);
  };
  const clear = post(stile, 0.061)
    .max(post(primary, 0.148))
    .max(post(h.sub(1.05), 0.047))
    .oneMinus();
  const skyTint = mix(vec3(1.34, 1.38, 1.49), vec3(0.37, 0.707, 1.26), h.smoothstep(0.19, 3.94));
  const chamber = aperture.mul(clear.mul(0.942).add(0.058)).mul(day).mul(sky.mul(0.41).add(0.825));
  return skyTint.mul(chamber);
}

export function galleryFloor(p: V, theta: F, layer: F, fleck: F, n: V) {
  const r = p.xz.length();
  const edge = r.sub(89.335).abs().negate().add(1.345);
  const seam = edge.sub(0.101).abs();
  const stripe = seam
    .smoothstep(0.009, 0.015)
    .oneMinus()
    .max(edge.sub(0.153).abs().smoothstep(0.002, 0.007).oneMinus());
  const rise = p.y.sub(promenade.floor);
  const deck = rise.abs().smoothstep(0.006, 0.029).oneMinus().mul(n.y.clamp());
  const wool = layer.sub(4).abs().step(0.25).oneMinus().mul(deck);
  const travel = theta
    .sub(galleryArc.lift)
    .mul(Math.PI / 180)
    .sub(liftBank.doorOffset / promenade.inside)
    .mul(89.335);
  const run = travel.sub(1.08);
  const drift = run.max(0).min(3.7).mul(1.81).sin().mul(0.053);
  const turn = vec2(run.min(0), r.sub(88.238).sub(drift).max(0)).length().sub(1.08);
  const path = turn.add(fleck.sub(0.85).mul(0.021)).abs().sub(0.148);
  const fade = travel.smoothstep(0.811, 3.631).oneMinus().mul(r.smoothstep(87.91, 88.213));
  const tyre = path.abs().smoothstep(0.006, 0.017).oneMinus();
  const ridge = path.sub(0.014).abs().smoothstep(0.002, 0.011).oneMinus();
  const set = tyre.sub(ridge.mul(0.42)).mul(fade).mul(wool);
  const bound = vec3(1.1, 0.707, 0.29).mul(stripe).mul(0.833);
  const slab = layer.sub(5).abs().step(0.25).oneMinus().mul(deck);
  const grain = theta.mul(Math.PI * 4);
  const x = p.xz.dot(vec2(1.91, -0.99));
  const y = p.xz.dot(vec2(0.978, 0.761));
  const axis = x.add(y.sin().mul(0.811)).add(fleck.mul(0.63));
  const vein = axis.sin().add(axis.mul(0.573).cos().mul(0.388)).add(grain.sin().mul(0.104));
  const pocket = vein.abs().smoothstep(0, 0.19).oneMinus().mul(0.14);
  const mottling = axis.cos().mul(0.043).add(0.996).sub(pocket);
  const dye = mix(vec3(1), vec3(0.495, 0.773, 0.819), wool)
    .mul(mix(float(1), mottling, slab))
    .mul(set.mul(-0.204).add(1))
    .add(bound.mul(wool));
  const chamois = x.mul(3.7).sin().mul(y.mul(1.17).cos()).mul(0.027);
  const polish = chamois.add(pocket.mul(0.41)).mul(slab).sub(set.mul(0.104));
  return { dye, polish };
}
