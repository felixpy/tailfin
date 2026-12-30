import type { Node } from 'three/webgpu';
import { float, Loop, mix, screenCoordinate, vec2, vec3 } from 'three/tsl';
import { crown, hallEnd, hallWidth } from './gallery-plan';
import { barrelHeight, barrelWidth, eave, left, toe } from './vault-plan';
import { clubOpening } from './vault-aperture';

type V = Node<'vec3'>;
type F = Node<'float'>;

function limit(eye: V, ray: V, distance: F) {
  const forward = vec3(0).step(ray);
  const end = mix(vec3(left, 0, hallEnd), vec3(hallWidth, crown, 10), forward);
  const run = end.sub(eye).mul(forward.mul(2).sub(1)).div(ray.abs().max(0.00001)).max(0);
  const maxRun = distance.min(run.x).min(run.y).min(run.z).min(27);
  const scale = vec2(1 / barrelWidth, 1 / barrelHeight);
  const start = eye.xy.sub(vec2(eave, toe)).mul(scale);
  const delta = ray.xy.mul(scale);
  const a = delta.dot(delta).max(1e-8);
  const b = start.dot(delta);
  const disc = b.pow2().add(a.mul(start.dot(start).oneMinus()));
  const exit = disc.max(0).sqrt().sub(b).div(a);
  const hit = eye.xy.add(ray.xy.mul(exit));
  const curved = disc
    .greaterThan(0)
    .and(exit.greaterThan(0))
    .and(hit.x.lessThan(eave))
    .and(hit.y.greaterThan(toe));
  return curved.select(maxRun.min(exit), maxRun);
}

export function clubAir(color: V, eye: V, ray: V, distance: F, sun: V, energy: V) {
  const path = limit(eye, ray, distance).toVar();
  const lit = float(0).toVar();
  const count = 13;
  const hash = screenCoordinate.dot(vec2(0.06711056, 0.00583715)).fract().mul(52.982).fract();
  const sample = hash.mul(0.68).add(0.16).toVar();
  const stride = path.div(count).toVar();
  const towards = ray.dot(sun).clamp(-1, 1).toVar();
  const footprint = stride.mul(float(1).sub(towards.pow2()).max(0).sqrt()).mul(0.31);
  Loop(count, ({ i }) => {
    const at = eye.add(ray.mul(float(i).add(sample).mul(stride))).toVar();
    const opening = clubOpening(at, sun);
    const run = opening.run.clamp(0, 30).toVar();
    const radius = run.mul(0.0047).add(0.026).add(footprint.min(0.28));
    const incident = opening.clearance
      .div(radius)
      .smoothstep(-1, 1)
      .mul(run.mul(-0.039).exp())
      .mul(at.x.smoothstep(3.94, 6.76).oneMinus());
    lit.addAssign(incident);
  });
  const cloud = sun.y.smoothstep(0.012, 0.114);
  const glow = towards.sub(1).mul(8.7).exp().mul(2.15).add(0.29);
  const scatter = energy.mul(glow).mul(lit).mul(stride).mul(0.0041).mul(cloud);
  const loss = path.mul(-0.0031).exp();
  const horizon = vec2(ray.x, ray.z).length().mul(0.25).add(0.75);
  const ambient = vec3(0.118, 0.14, 0.161).mul(horizon).mul(cloud);
  return mix(ambient, color, loss).add(scatter);
}
