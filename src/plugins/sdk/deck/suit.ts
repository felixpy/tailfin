import { Mesh, MeshStandardNodeMaterial, type Node } from 'three/webgpu';
import {
  context,
  fract,
  fwidth,
  highpModelNormalViewMatrix,
  highpModelViewMatrix,
  materialColor,
  materialNormal,
  materialRoughness,
  mix,
  normalView,
  positionGeometry,
  positionViewDirection,
  smoothstep,
  uv,
  varying,
  vec3,
} from 'three/tsl';
import { paintedColor, proceduralBumpNormal, reflection } from '../surface';
import { athleteGrain, garmentDetail } from '../athlete-grain';
import type { Clothing } from './outfit';
import type { VehicleContext } from '../index';
function container(paint: Clothing) {
  const base = paintedColor.rgb;
  const rest = varying(positionGeometry.yz).setInterpolation('perspective', 'centroid');
  const shoulder = smoothstep(1.22, 1.34, rest.x).mul(0.041);
  const back = smoothstep(0.145, 0.155, rest.y.sub(shoulder));
  const fabricMask = smoothstep(0.013, 0.021, base.b).mul(
    smoothstep(0.057, 0.084, base.b).oneMinus(),
  );
  const fold = base.b.div(0.0546);
  const panel = mix(base, paint.pack.mul(fold), fabricMask.mul(back));
  const binding = smoothstep(0.21, 0.51, base.r.sub(base.b)).mul(back);
  const web = mix(panel, paint.suit.mul(base.r), binding);

  const u = uv().x;
  const row = u.sub(0.075).abs().sub(0.054).abs();
  const run = uv().y.mul(39);
  const aa = fwidth(u).max(0.0002);
  const visible = smoothstep(0.15, 0.72, fwidth(run)).oneMinus();
  const path = smoothstep(aa.negate(), aa, row.sub(0.003)).oneMinus();
  const dash = smoothstep(0.23, 0.41, fract(run).sub(0.5).abs()).oneMinus();
  const thread = path
    .mul(dash)
    .mul(visible)
    .mul(binding)
    .mul(smoothstep(0.64, 0.8, base.r));
  return mix(web, vec3(0.68, 0.64, 0.53), thread.mul(0.76));
}

export function flightGear({ model, reflectSky, bag }: VehicleContext, paint: Clothing) {
  const detail = athleteGrain(bag);
  for (const name of ['Shell', 'Suit', 'Harness', 'Gloves']) {
    const mesh = model.getNode(name);
    if (!(mesh instanceof Mesh) || !(mesh.material instanceof MeshStandardNodeMaterial)) continue;
    const material = mesh.material;
    if (!material.aoNode) continue;
    material.contextNode = context({
      modelViewMatrix: highpModelViewMatrix,
      modelNormalViewMatrix: highpModelNormalViewMatrix,
    });
    const visibility = material.aoNode as Node<'float'>;
    const pack = name === 'Harness',
      gloves = name === 'Gloves';
    const { fine, mottle, wash } = garmentDetail(detail, pack ? 0.00186 : 0.00134);
    const pores = fine.g.sub(0.5);
    if (name === 'Shell') {
      material.colorNode = materialColor.rgb.mul(paint.shell);
      material.roughnessNode = materialRoughness
        .add(wash.mul(0.069))
        .add(mottle.mul(0.048))
        .add(pores.mul(0.036))
        .clamp(0.168, 0.28);
      material.normalNode = proceduralBumpNormal(pores.add(mottle.mul(2.4)), 0.000009);
      if (reflectSky)
        material.emissiveNode = reflection(reflectSky, [0.04, 0.04, 0.04])
          .mul(visibility)
          .mul(0.56);
    } else {
      const base = paintedColor.rgb;
      const cloth = pack
        ? container(paint)
        : gloves
          ? base
          : mix(base, paint.suit.mul(base.r), smoothstep(0.1, 0.32, base.r));
      const weave = gloves ? pores : fine.r.sub(0.5);
      const relief = weave
        .mul(pack ? 0.26 : 0.176)
        .add(mottle.mul(0.083))
        .add(1);
      const face = normalView.dot(positionViewDirection).abs().clamp();
      const grazing = face.oneMinus().pow(2.6);
      const sheen = grazing.mul(pack ? 0.061 : 0.047).add(pack ? 0.008 : 0.003);
      const fibers = cloth.mul(0.38).add(vec3(0.54, 0.589, 0.65));
      material.colorNode = materialColor.rgb.mul(cloth.mul(relief).add(fibers.mul(sheen)));
      material.aoNode = visibility.mul(mix(visibility, 1, pack ? 0.86 : 0.9));
      const wear = mottle.mul(0.092).add(wash.mul(0.078)).add(weave.mul(0.081));
      material.roughnessNode = materialRoughness
        .mul(gloves ? 0.92 : 0.87)
        .add(wear)
        .clamp(gloves ? 0.43 : 0.54, 0.93);
      const yarn = proceduralBumpNormal(weave.add(mottle.mul(1.28)), pack ? 0.000109 : 0.000067);
      material.normalNode = materialNormal.add(yarn.sub(normalView)).normalize();
    }
  }
}
