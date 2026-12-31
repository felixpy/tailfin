import * as T from 'three/webgpu';
import { color, float, mix, positionLocal, texture, uniform, vec2 } from 'three/tsl';
import { proceduralBumpNormal } from '@/plugins/sdk/surface';
import { soleWear } from './swing-bungee-wear';
import { rim } from './bungee-bed';
import type { DeckFrame } from './deck-frame';
import { coat, surfaceStock } from './deck-coatings';
import type { ShipContext } from './spec';

export function bootContact() {
  const inverse = new T.Matrix4();
  function sole(name: string) {
    let boot: T.Object3D | undefined;
    const location = new T.Vector3();
    const foot = uniform(location).onObjectUpdate(({ object }) => {
      if (!object) return location.set(0, 2, 0);
      boot ??= object.parent?.parent?.getObjectByName('Skybound · jumper')?.getObjectByName(name);
      if (!boot) return location.set(0, 2, 0);
      return location
        .setFromMatrixPosition(boot.matrixWorld)
        .applyMatrix4(inverse.copy(object.matrixWorld).invert());
    });
    const delta = positionLocal.sub(foot);
    const reach = delta.xz.div(vec2(0.106, 0.158));
    const d = reach.dot(reach);
    const proximity = delta.y.abs().smoothstep(0.012, 0.192).oneMinus();
    return d.negate().exp().mul(0.69).add(d.mul(-0.169).exp().mul(0.23)).mul(proximity);
  }
  return sole('FootL').max(sole('FootR')).oneMinus();
}

function wallCover(ctx: ShipContext, accent: number, fabric: T.DataTexture) {
  const x = positionLocal.x.abs();
  const pitch = -rim / 8;
  const row = positionLocal.y.negate().div(pitch);
  const offset = row.fract().sub(0.5).mul(pitch);
  const stripe = (q: T.Node<'float'>, width: number) => {
    const f = q.fwidth().clamp(0.0004, 0.085);
    return float(width)
      .sub(q.abs())
      .div(f)
      .smoothstep(-0.5, 0.5)
      .mul(
        float(2 * width)
          .div(f)
          .min(1),
      );
  };
  const panel = stripe(x.sub(0.62), 0.62);
  const pad = mix(color(0x405665).rgb, color(0x28434f).rgb, panel);
  const depth = offset.abs().sub(pitch * 0.5);
  const weld = stripe(depth, 0.006)
    .max(stripe(x.sub(1.24), 0.006))
    .max(stripe(x, 0.004));
  const chevron = stripe(offset.add(0.234).sub(x.mul(0.418)), 0.084)
    .mul(stripe(x.sub(0.56), 0.511))
    .mul(stripe(row.mod(2).sub(1.5), 0.47));
  const ink = mix(color(0xe2e4dc).rgb, color(accent).rgb, stripe(row.sub(3.5), 0.5));
  const side = stripe(x.sub(2.756), 0.073);
  const dash = stripe(x.sub(2.402), 0.145).mul(stripe(offset.add(0.462), 0.029));
  const edge = depth.abs().min(x.sub(1.24).abs()).min(x).min(x.sub(2.925).abs());
  const wrinkle = texture(fabric, positionLocal.xy.div(vec2(0.729, 1.574))).a.sub(0.5);
  const seam = edge.add(wrinkle.mul(0.009));
  const dip = seam.smoothstep(0.004, 0.048).oneMinus();
  const shoulder = seam.smoothstep(0.016, 0.18).oneMinus();
  const piped = stripe(seam.sub(0.022), 0.004);
  const contact = dip.mul(-0.379).add(1).mul(weld.mul(-0.38).add(1));
  const weave = texture(fabric, positionLocal.xy.div(0.385)).b.sub(0.5);
  const { rub, load } = soleWear(ctx, 'wall').at(positionLocal.xy);
  const flat = dip.oneMinus();
  const pressure = load.mul(flat);
  const transfer = rub.mul(flat).mul(weave.mul(0.75).add(1));
  const scuff = pressure.mul(wrinkle.mul(0.99).add(0.94)).add(transfer.mul(0.32));
  const inkLoad = chevron.mul(pressure.mul(-0.19).add(1));
  const printed = mix(mix(pad, ink, inkLoad), color(accent).rgb, side);
  const loft = shoulder
    .mul(wrinkle.mul(0.0045).sub(0.009))
    .sub(dip.mul(0.0047))
    .add(piped.mul(0.00088))
    .sub(pressure.mul(0.0072))
    .add(weave.mul(pressure.mul(-0.00036).add(0.0007)))
    .add(wrinkle.mul(0.0011));
  const albedo = mix(printed, color(0xe2e4dc).rgb, dash)
    .mul(contact)
    .mul(
      piped
        .mul(0.129)
        .add(scuff.mul(0.175))
        .add(transfer.mul(0.86))
        .add(transfer.max(0).mul(0.65))
        .add(1)
        .max(0.414),
    );
  return { albedo, contact, scuff, loft };
}

export function equipment(ctx: ShipContext) {
  const fabric = surfaceStock(ctx);
  const bake = (root: T.Group, parts: DeckFrame['graphite'], role: Parameters<typeof coat>[2]) => {
    parts.bake(ctx, root, true, role);
    const mesh = root.children.at(-1);
    if (mesh) mesh.name = 'Skybound · ' + role;
  };
  function padMaterial(accent: number) {
    const material = ctx.bag.track(new T.MeshStandardNodeMaterial());
    const { albedo, contact, scuff, loft } = wallCover(ctx, accent, fabric);
    const base = coat(ctx, material, 'padding', albedo);
    material.roughnessNode = base.roughnessNode.sub(scuff.mul(0.183)).clamp(0.31, 0.893);
    material.aoNode = contact;
    material.normalNode = proceduralBumpNormal(loft, 1);
    return material;
  }
  return { fabric, bake, padMaterial };
}
