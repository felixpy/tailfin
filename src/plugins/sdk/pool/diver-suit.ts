import {
  fwidth,
  float,
  normalView,
  mix,
  smoothstep,
  uniform,
  uv,
  varying,
  positionGeometry,
  vec2,
  vec3,
} from 'three/tsl';
import { proceduralBumpNormal } from '@engine/three/procedural-bump';
import { portReturn } from './submerged-light';
import { Color, type Node } from 'three/webgpu';
import { athleteGrain, garmentDetail } from '../athlete-grain';
import { defaultOutfit, type Model, type VehicleContext } from '@/plugins/sdk';
import { dressSurfaces, paintedColor, reflection, surface } from '../surface';

const bindPosition = varying(positionGeometry).setInterpolation('perspective', 'centroid');

function pigment(ctx: VehicleContext, part: 'swimsuit' | 'goggles' | 'wetsuit' | 'mask') {
  const read = () => ctx.outfit?.()?.[part] ?? defaultOutfit[part];
  let previous = read();
  const color = new Color(previous);
  return uniform(color)
    .onRenderUpdate(() => {
      const next = read();
      if (previous !== next) {
        previous = next;
        color.set(next);
      }
      return color;
    })
    .rgb.max(0.002);
}

function wetSuit(
  dye: Node<'vec3'>,
  accent: Node<'float'>,
  seam: Node<'float'>,
  skin: Node<'float'>,
) {
  const p = bindPosition;
  const x = p.x.abs(),
    y = p.y;
  const ridge = (d: Node<'float'>) => {
    const px = d.fwidth().max(0.00038);
    return smoothstep(px.negate(), px, d).oneMinus();
  };
  const socket = vec2(x, y.sub(1.662).mul(0.804)).length().sub(0.071).max(p.z.add(0.074));
  const opening = ridge(socket);
  const hands = skin.mul(y.smoothstep(1.95, 2.012));
  const face = opening.max(hands);
  const cheeks = ridge(socket.sub(0.005));
  const ankle = ridge(y.sub(0.122));
  const knee = vec2(x.sub(0.074), y.sub(0.519).mul(0.57)).length().sub(0.058).max(p.z.add(0.018));
  const elbow = y
    .sub(1.793)
    .abs()
    .mul(0.67)
    .add(x.sub(0.16).abs())
    .sub(0.066)
    .max(x.negate().add(0.113));
  const shoulder = vec2(x.sub(0.176), y.sub(1.482).mul(0.5)).length().sub(0.067);
  const panel = ridge(knee.min(elbow).min(shoulder));
  const rib = y.mul(123).add(x.mul(63));
  const grain = rib
    .fract()
    .sub(0.5)
    .abs()
    .smoothstep(0.11, 0.28)
    .mul(rib.fwidth().smoothstep(0.1, 0.72).oneMinus());
  const patch = dye
    .mul(0.14)
    .add(vec3(0.003, 0.008, 0.012))
    .mul(grain.mul(0.32).add(0.86));
  const flatlock = seam.abs().sub(0.0024).abs();
  const thread = ridge(flatlock.sub(0.00073)).mul(
    flatlock.fwidth().smoothstep(0.001, 0.006).oneMinus(),
  );
  const edge = ridge(seam.abs().sub(0.0048));
  const suit = mix(dye.mul(0.425).add(0.003), dye, accent);
  const rubber = mix(suit.mul(0.65), vec3(0.005, 0.012, 0.017), cheeks.max(ankle));
  const cloth = mix(mix(rubber, patch, panel), suit.mul(0.14), edge.mul(0.47));
  const cap = uv().y.smoothstep(0.36, 0.52);
  const woven = mix(cloth, dye.mul(0.76).add(0.096), thread.mul(0.93).mul(cap.oneMinus()));
  const rough = mix(mix(0.372, 0.276, accent), 0.438, panel).add(thread.mul(0.084));
  const seamRelief = thread.mul(1.91).sub(edge.mul(1.24)).add(grain.mul(panel).mul(1.51));
  return { cloth: woven, exposed: face, rough, seamRelief };
}

function complexion(
  detail: ReturnType<typeof garmentDetail>,
  transfer: boolean,
  freedive: boolean,
  wet: Node<'float'>,
) {
  const p = bindPosition;
  const hands = p.y.smoothstep(1.96, 2.027);
  const feet = p.y.smoothstep(0.12, 0.24).oneMinus();
  const { fine, mottle: freckles, wash: bloom } = detail;
  const pores = fine.g.sub(0.5);
  const flush = hands
    .mul(p.y.smoothstep(2.123, 2.194))
    .max(feet.mul(p.z.negate().smoothstep(0.09, 0.162)));
  const cheek = vec2(p.x.abs().sub(0.043).mul(27), p.y.sub(1.653).mul(35));
  const warmth = cheek.dot(cheek).negate().exp().mul(p.z.negate().smoothstep(0.077, 0.119));
  const pad = feet.mul(p.y.smoothstep(0.005, 0.028).oneMinus());
  const blood = flush.max(warmth).mul(0.96).add(bloom.mul(0.34)).add(freckles.mul(0.21));
  const artist = paintedColor.rgb.mul(vec3(0.946, 1.032, 1.25));
  const albedo = mix(vec3(0.414, 0.199, 0.127), artist, 0.78)
    .mul(vec3(1).add(vec3(0.084, -0.117, -0.087).mul(blood)))
    .add(vec3(0.044, 0.042, 0.033).mul(pad));
  const ao = transfer
    ? varying(uv(1)).setInterpolation('perspective', 'centroid').x.clamp()
    : float(1);
  const visibility = freedive
    ? mix(ao, float(1), hands.mul(p.x.abs().smoothstep(0.001, 0.009).oneMinus()).mul(0.69))
    : ao;
  const shade = visibility.mul(0.74).add(0.26);
  const wetness = wet.mul(0.69).add(freckles.mul(0.37)).add(bloom.mul(0.41)).add(0.18).clamp();
  const color = albedo.mul(shade).mul(wetness.mul(-0.083).add(1));
  const rough = float(0.528)
    .sub(wetness.mul(0.184))
    .add(pores.mul(0.12))
    .add(visibility.oneMinus().mul(0.124));
  const relief = pores.mul(0.63).add(freckles.mul(0.37));
  return { color, visibility, rough, relief };
}

export function kit(model: Model, ctx: VehicleContext, freedive: boolean) {
  const wet = uniform(0);
  const suit = freedive ? pigment(ctx, 'wetsuit') : pigment(ctx, 'swimsuit');
  const lens = freedive ? pigment(ctx, 'mask') : pigment(ctx, 'goggles');
  const skyFill = vec3(0.86, 0.82, 0.76);
  dressSurfaces(model.scene, (source, transfer) => {
    if (source.name !== 'Streamline') {
      const m = surface(source, { transfer, skyFill });
      if (source.name === 'Swim goggles') {
        const reflected = reflection(ctx.reflectSky, [0.129, 0.163, 0.191]);
        m.colorNode = vec3(0.006, 0.011, 0.017).add(lens.mul(0.036));
        m.metalness = 0.34;
        m.roughness = 0.173;
        m.emissiveNode = reflected
          .div(reflected.add(0.84))
          .mul(vec3(0.205, 0.294, 0.367).add(lens.mul(0.14)));
      }
      if (source.name === 'Seal') m.colorNode = lens.mul(0.314).add(0.006);
      return m;
    }

    const seam = uv().x.sub(0.5).mul(0.5);
    const height = uv().y;
    const dx = fwidth(seam).max(0.0004);
    const dy = fwidth(height).max(0.0007);
    const side = smoothstep(dx.negate(), dx, seam);
    const line = smoothstep(dx.negate(), dx, seam.add(0.003).abs().sub(0.0023)).oneMinus();
    const seal = smoothstep(dy.negate(), dy, height.sub(0.28).abs().sub(0.009)).oneMinus();
    const skin = smoothstep(dy.negate(), dy, height.sub(0.3));
    const cap = smoothstep(dy.negate(), dy, height.sub(0.7));
    const trim = smoothstep(dy.negate(), dy, height.sub(0.716).abs().sub(0.004)).oneMinus();
    const neoprene = mix(suit.mul(0.32).add(vec3(0.002, 0.003, 0.008)), suit, side);
    const fabric = mix(neoprene, suit.mul(1.42).add(0.168).min(1), line)
      .mul(seal.mul(0.67).oneMinus())
      .mul(wet.mul(0.18).oneMinus());
    const silicone = mix(suit.mul(0.72), suit.mul(0.32).add(0.54), trim);
    const layer = freedive
      ? wetSuit(suit, side, seam, skin)
      : {
          cloth: mix(fabric, silicone, cap),
          exposed: skin.mul(cap.oneMinus()),
          seamRelief: line,
          rough: mix(side.mul(-0.085).add(0.545), 0.372, cap).sub(wet.mul(0.155)),
        };
    const detail = garmentDetail(athleteGrain(ctx.bag), 0.00119);
    const flesh = complexion(detail, transfer, freedive, wet);
    const exposed = layer.exposed;
    const m = surface(source, {
      transfer,
      skyFill,
      scatter: (light) => {
        const cosine = normalView.dot(light);
        const wrap = cosine.add(0.43).div(1.43).max(0).sub(cosine.max(0)).max(0);
        return flesh.color
          .mul(vec3(0.207, 0.102, 0.055))
          .mul(wrap)
          .mul(exposed);
      },
    });
    const weave = detail.fine.r.sub(0.5);
    const variation = detail.mottle.mul(0.067).add(detail.wash.mul(0.046));
    const grain = weave.mul(0.162).add(variation);
    const damp = freedive ? wet : float(0);
    const cloth = layer.cloth.mul(grain.add(1)).mul(damp.mul(-0.103).add(1));
    const color = mix(cloth, flesh.color, exposed);
    m.colorNode = color;
    const rough = layer.rough.add(variation).add(weave.mul(0.09)).add(damp.oneMinus().mul(0.114));
    m.roughnessNode = mix(rough.clamp(0.212, 0.791), flesh.rough, exposed);
    const yarn = weave.mul(0.75).add(detail.mottle.mul(0.54)).add(layer.seamRelief);
    m.normalNode = proceduralBumpNormal(mix(yarn, flesh.relief, exposed), 0.000108);
    m.aoNode = flesh.visibility;
    if (freedive) {
      const skinLight = vec3(0.98, 0.65, 0.51).mul(flesh.visibility.mul(0.63).add(0.37));
      m.emissiveNode = portReturn(ctx, color).mul(mix(vec3(1), skinLight, exposed));
    }
    return m;
  });
  return wet;
}
