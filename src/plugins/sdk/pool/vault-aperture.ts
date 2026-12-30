import type { Node } from 'three/webgpu';
import { float, vec2 } from 'three/tsl';
import {
  barrelHeight,
  barrelWidth,
  eave,
  glassPosts,
  jamb,
  left,
  timberPitch,
  toe,
  transoms,
  frames,
} from './vault-plan';
import { crown, hallEnd, archTop, arcade } from './gallery-plan';

type V = Node<'vec3'>;

export function clubOpening(p: V, ray: V) {
  const toFront = ray.z.negate();
  const end = p.z.sub(hallEnd).max(0).div(toFront.max(0.0001));
  const hit = p.xy.add(ray.xy.mul(end)).toVar();
  const frontTop = hit.x
    .sub(eave)
    .min(0)
    .div(barrelWidth)
    .pow2()
    .oneMinus()
    .max(0)
    .sqrt()
    .mul(barrelHeight)
    .add(toe)
    .sub(
      hit.x
        .sub(eave)
        .max(0)
        .div(arcade - eave)
        .pow2()
        .mul(crown - archTop),
    );
  const x = hit.x.sub(left);
  const run = hit.x.sub(eave);
  const station = run.div(timberPitch).round().clamp(0, 3);
  const endRib = glassPosts
    .reduce((gap, post) => gap.min(hit.x.sub(post).abs()), run.sub(station.mul(timberPitch)).abs())
    .sub(0.052);
  const cross = hit.y.sub(transoms[0]!).abs().min(hit.y.sub(transoms[1]!).abs()).sub(0.039);
  const port = x
    .min(float(jamb).sub(hit.x))
    .min(hit.y.sub(0.232))
    .min(frontTop.sub(hit.y))
    .min(endRib)
    .min(cross)
    .min(toFront.mul(4))
    .toVar();

  const inverse = vec2(1 / barrelWidth, 1 / barrelHeight);
  const local = p.xy.sub(vec2(eave, toe)).mul(inverse);
  const d = ray.xy.mul(inverse);
  const a = d.dot(d).max(0.0000001),
    b = local.dot(d);
  const q = b
    .pow2()
    .add(a.mul(local.dot(local).oneMinus()))
    .toVar();
  const side = q.max(0).sqrt().sub(b).div(a).toVar();
  const shoulder = p.add(ray.mul(side)).toVar();
  const z = shoulder.z.sub(hallEnd),
    step = (10 - hallEnd) / frames;
  const rib = z.sub(z.div(step).round().mul(step)).abs().sub(0.053);
  const bars = glassPosts.reduce((gap, post) => {
    const phase = Math.acos((eave - post) / barrelWidth);
    const dx = barrelWidth * Math.sin(phase);
    const dy = barrelHeight * Math.cos(phase);
    const distance = shoulder.x
      .sub(post)
      .mul(dx)
      .add(shoulder.y.sub(toe + barrelHeight * Math.sin(phase)).mul(dy));
    return gap.min(distance.abs().div(Math.hypot(dx, dy)).sub(0.042));
  }, rib);
  const arch = shoulder.x
    .sub(eave)
    .negate()
    .min(shoulder.y.sub(0.23))
    .min(z)
    .min(float(10).sub(shoulder.z))
    .min(bars)
    .min(q.mul(500))
    .min(side)
    .min(ray.x.negate().mul(7.1));
  return {
    clearance: port.max(arch).toVar(),
    run: port.greaterThan(arch).select(end, side).max(0),
    facing: toFront.max(ray.x.negate()),
  };
}
