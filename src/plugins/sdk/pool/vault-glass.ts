import { normalLocal, positionLocal, vec2, vec3 } from 'three/tsl';
import { hallEnd } from './gallery-plan';
import {
  barrelHeight,
  barrelWidth,
  eave,
  frames,
  glassPosts,
  headRail,
  left,
  toe,
  transoms,
} from './vault-plan';

export function vaultGlass() {
  const p = positionLocal;
  const end = normalLocal.z.abs().greaterThan(0.98);
  const ellipse = p.xy.sub(vec2(eave, toe));
  const normal = vec3(ellipse.div(vec2(barrelWidth ** 2, barrelHeight ** 2)), 0);
  const pitch = (10 - hallEnd) / frames;
  const bay = p.z.sub(hallEnd);
  let arch = bay.sub(bay.div(pitch).round().mul(pitch)).abs().sub(0.054);
  for (const post of [...glassPosts, eave]) {
    const phase = Math.acos((eave - post) / barrelWidth);
    const cos = Math.cos(phase);
    const sin = Math.sin(phase);
    const tangent = vec2(barrelWidth * sin, barrelHeight * cos).normalize();
    const standoff = ellipse.sub(vec2(-barrelWidth * cos, barrelHeight * sin));
    arch = arch.min(standoff.dot(tangent).abs().sub(0.036));
  }
  const vertical = headRail.reduce((a, x) => a.min(p.x.sub(x).abs()), p.x.sub(left)).sub(0.046);
  const horizontal = transoms.reduce((a, y) => a.min(p.y.sub(y).abs()), p.y.sub(toe)).sub(0.041);
  return {
    normal: end.select(normalLocal, normal),
    edge: end.select(vertical.min(horizontal), arch).min(p.y.sub(0.239)),
  };
}
