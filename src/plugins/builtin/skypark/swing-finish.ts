import * as T from 'three/webgpu';
import {
  atan,
  float,
  mix,
  normalLocal,
  positionLocal,
  texture,
  uniform,
  vec2,
  vec3,
} from 'three/tsl';
import { proceduralBumpNormal } from '@/plugins/sdk/surface';
import { coat as apply, surfaceStock } from './deck-coatings';
import { soleWear } from './swing-bungee-wear';
import { depth, lip, width } from './swing-panel';
import { barHalf, barY, gripWidth, slope } from './swing-pod';
import type { ShipContext } from './spec';

function footing(root: T.Object3D) {
  const inverse = new T.Matrix4();
  const shadow = (name: string) => {
    let foot: T.Object3D | undefined;
    const point = new T.Vector3();
    const centre = uniform(point).onObjectUpdate(({ object }) => {
      foot ??= root.getObjectByName('Swing passenger')?.getObjectByName(name);
      if (!object || !foot) return point.set(0, 4, 0);
      for (let node: T.Object3D | null = foot; node && node !== root; node = node.parent)
        if (!node.visible) return point.set(0, 4, 0);
      return point
        .setFromMatrixPosition(foot.matrixWorld)
        .applyMatrix4(inverse.copy(object.matrixWorld).invert());
    });
    const r = positionLocal.sub(centre);
    const d = r.xz.div(vec2(0.1, 0.157));
    const distance = d.dot(d);
    return distance
      .mul(-0.75)
      .exp()
      .mul(0.7)
      .add(distance.mul(-0.105).exp().mul(0.235))
      .mul(r.y.abs().smoothstep(0.015, 0.25).oneMinus());
  };
  return shadow('FootL').max(shadow('FootR')).oneMinus();
}

function tread(
  ctx: ShipContext,
  root: T.Object3D,
  material: T.MeshStandardNodeMaterial,
  leaf: boolean,
  contacts: ReturnType<typeof soleWear>,
) {
  const stock = surfaceStock(ctx);
  const p = positionLocal;
  const wear = texture(stock, p.zx.div(vec2(1.025, 0.826)));
  const grit = texture(stock, p.xz.div(0.469));
  const { load, rub } = contacts.at(p.xz);
  const coat = grit.r.sub(0.5).add(wear.g.sub(0.5).mul(0.436));
  const x = p.x.abs();
  const high = leaf ? p.y.smoothstep(0.0016, 0.0031) : float(1);
  const polish = load.mul(high).mul(wear.a.mul(0.49).add(0.81));
  const transfer = rub.mul(high).mul(grit.r.add(0.54));
  const edge = leaf
    ? x.sub(1.03).abs()
    : x
        .sub(width - 0.14)
        .abs()
        .min(p.z.sub(depth - 0.12).abs())
        .min(
          p.z
            .sub(lip + 0.12)
            .abs()
            .add(float(1.34).sub(x).max(0)),
        );
  const corner = edge.smoothstep(0.046, 0.41).mul(0.5).add(0.5);
  const plate = p.xz
    .div(vec2(width / 3, (depth - lip) / 6))
    .sub(vec2(0, (lip * 6) / (depth - lip)))
    .fract();
  const d = plate.min(plate.oneMinus());
  const seam = leaf ? float(0) : d.x.min(d.y).smoothstep(0.004, 0.03).oneMinus();
  const flat = p.y
    .abs()
    .smoothstep(0.008, 0.021)
    .oneMinus()
    .mul(normalLocal.y.smoothstep(0.66, 0.93));
  const shadow = mix(float(1), footing(root).mul(corner).mul(seam.mul(-0.26).add(1)), flat);
  const substrate = coat.mul(0.297).add(wear.a.sub(0.5).mul(0.297));
  const rubber = leaf ? 0.751 : 0.604;
  const rough = substrate
    .add(rubber)
    .sub(polish.mul(0.189))
    .sub(transfer.mul(0.115))
    .clamp(0.325, 0.949);
  const tint = vec3(
    substrate
      .mul(0.92)
      .add(polish.mul(0.169))
      .add(transfer.mul(0.931))
      .add(transfer.max(0).mul(1.46))
      .add(1)
      .max(0.37),
  );
  const relief = coat.mul(polish.mul(-0.39).add(1)).add(wear.a.mul(0.729));
  const textureNormal = proceduralBumpNormal(relief, leaf ? 0.0012 : 0.00074);
  const base = apply(ctx, material, 'frame');
  material.roughnessNode = mix(base.roughnessNode, rough, flat);
  material.colorNode = mix(base.colorNode, tint, flat).mul(shadow);
  material.normalNode = mix(base.normalNode, textureNormal, flat).normalize();
  material.aoNode = shadow;
  material.emissiveNode = base.emissiveNode.mul(shadow);
}

function braid(ctx: ShipContext, material: T.MeshStandardNodeMaterial) {
  const base = apply(ctx, material, 'frame');
  const p = positionLocal;
  const arm = p.x.abs();
  const rise = p.y.sub(barY);
  const axis = arm.sub(barHalf).add(rise.mul(slope));
  const theta = atan(p.z, axis.add(0.000001));
  const warp = rise.mul((Math.PI * 2) / 0.014);
  const strand = theta.mul(8);
  const fade = warp.fwidth().smoothstep(0.36, 3.15).oneMinus();
  const twill = strand.add(warp).cos().max(strand.sub(warp).cos()).sub(0.405).mul(fade);
  const cover = rise.smoothstep(0.14, 0.16).mul(rise.smoothstep(2.265, 2.288).oneMinus());
  const band = arm
    .sub(gripWidth)
    .abs()
    .smoothstep(0.082, 0.102)
    .oneMinus()
    .mul(rise.abs().smoothstep(0.021, 0.028).oneMinus());
  const emboss = arm.mul((Math.PI * 2) / 0.0048);
  const knurl = emboss
    .add(p.z.mul(713))
    .cos()
    .mul(emboss.fwidth().smoothstep(0.75, 3.14).oneMinus());
  const stock = texture(
    surfaceStock(ctx),
    vec2(p.x.add(rise.mul(0.57)), p.z.add(rise.mul(0.93))).div(0.176),
  );
  const high = normalLocal.y.smoothstep(-0.67, 0.72);
  const heel = arm
    .sub(0.143)
    .abs()
    .smoothstep(0.026, 0.072)
    .oneMinus()
    .mul(rise.smoothstep(0.012, 0.019))
    .mul(rise.smoothstep(0.02, 0.028).oneMinus());
  const hand = arm
    .sub(gripWidth)
    .add(stock.a.sub(0.46).mul(0.031))
    .abs()
    .smoothstep(0.025, 0.079)
    .oneMinus()
    .mul(band)
    .mul(high.mul(0.54).add(0.46));
  const haul = rise
    .sub(0.88)
    .abs()
    .min(rise.sub(1.605).abs())
    .smoothstep(0.043, 0.169)
    .oneMinus()
    .mul(cover);
  const compressed = hand.max(heel).max(haul.mul(0.54)).mul(stock.a.mul(0.71).add(0.56));
  const grooves = arm.mul((2 * Math.PI) / 0.00137);
  const crown = grooves
    .add(p.z.mul(1003))
    .sin()
    .mul(grooves.fwidth().smoothstep(1.2, 3).oneMinus());
  const yarn = twill
    .mul(cover)
    .add(knurl.mul(band).mul(0.53))
    .add(crown.mul(band).mul(0.129))
    .mul(compressed.mul(-0.43).add(1));
  const fibre = proceduralBumpNormal(yarn.add(stock.r.mul(band).mul(0.161)), 0.00047);
  const wrapped = cover.max(band);
  material.normalNode = mix(base.normalNode, fibre, wrapped.mul(0.833)).normalize();
  const crest = stock.r.mul(0.682).add(stock.g.mul(0.44)).add(0.139);
  material.colorNode = base.colorNode.mul(
    yarn.mul(0.36).add(cover.mul(0.432)).add(compressed.mul(crest)).add(1),
  );
  material.roughnessNode = base.roughnessNode
    .add(cover.mul(0.133))
    .sub(yarn.mul(0.145))
    .sub(compressed.mul(0.195))
    .clamp(0.278, 0.975);
}

export function finishMachinery(ctx: ShipContext, root: T.Object3D) {
  const rope = root
    .getObjectByName('Swing · flying trapeze')
    ?.getObjectByName('Powder-coated alloy');
  if (rope instanceof T.Mesh && rope.material instanceof T.MeshStandardNodeMaterial)
    braid(ctx, rope.material);
  const contacts = soleWear(ctx, 'dock');
  for (const name of ['Swing · west dock', 'Swing boarding leaf']) {
    const group = root.getObjectByName(name);
    const deck = group?.children.find((part) => part.name === 'Powder-coated alloy');
    if (deck instanceof T.Mesh && deck.material instanceof T.MeshStandardNodeMaterial)
      tread(ctx, root, deck.material, name === 'Swing boarding leaf', contacts);
  }
}
