import { Color, FrontSide, Mesh, MeshStandardMaterial, type Node } from 'three/webgpu';
import {
  dot,
  float,
  fract,
  fwidth,
  mix,
  normalView,
  smoothstep,
  texture,
  uv,
  vec3,
} from 'three/tsl';
import { paintedColor, surface } from '@/plugins/sdk/surface';
import type { Dye } from './outfit';
import type { ShipContext } from './spec';
export { flightGear } from '@/plugins/sdk/deck/suit';
export function nylon(
  ctx: ShipContext,
  cells: number,
  tail: boolean,
  pigment: Dye,
  slack: Node<'float'>,
) {
  const suit = ctx.model.getNode('Suit');
  if (!(suit instanceof Mesh) || !(suit.material instanceof MeshStandardMaterial))
    throw new Error('Missing jumper flight suit');
  const fabric = suit.material;
  const cloth = fabric.map ? texture(fabric.map).rgb : vec3(1);
  const t = uv(1).x,
    chord = uv(1).y;
  const panel = tail
    ? t
        .min(t.oneMinus())
        .sub(chord.oneMinus().mul(0.088).add(0.124))
        .min(t.sub(0.5).abs().sub(chord.oneMinus().mul(0.069).add(0.026)))
    : chord.sub(t.oneMinus().max(0).pow(1.52).mul(0.433).add(0.004));
  const aa = fwidth(panel).max(0.0005);
  const basalt = vec3(...new Color(0x363946).toArray());
  const dye = mix(basalt, pigment, smoothstep(aa.negate(), aa, panel));

  const span = t.mul(cells);
  const rib = fract(span.add(0.5)).sub(0.5).abs();
  const seam = smoothstep(0.009, 0.027, rib)
    .oneMinus()
    .mul(smoothstep(0.04, 0.24, fwidth(span)).oneMinus());
  const split = smoothstep(0.003, 0.009, panel.abs())
    .oneMinus()
    .mul(smoothstep(0.004, 0.025, aa).oneMinus());
  const edge = tail ? chord.oneMinus() : t.oneMinus().mul(chord.oneMinus().add(0.112));
  const width = fwidth(edge).max(0.003);
  const binding = smoothstep(width.negate(), width, edge.sub(0.016)).oneMinus();
  const piping = smoothstep(width.negate(), width, edge.sub(0.024).abs().sub(0.0025))
    .oneMinus()
    .mul(smoothstep(0.004, 0.016, width).oneMinus());
  const stitch = tail ? t : chord;
  const yarn = smoothstep(0.02, 0.15, fract(stitch.mul(84)).sub(0.5).abs());
  const thread = smoothstep(0.001, 0.0034, edge.sub(0.0068).abs())
    .oneMinus()
    .mul(yarn)
    .mul(smoothstep(0.002, 0.009, fwidth(stitch)).oneMinus());
  const shade = seam.mul(0.38).add(split.mul(0.61)).add(binding.mul(0.48)).clamp().oneMinus();
  const gathered = slack.mul(rib.mul(-0.44).add(tail ? 0.61 : 0.46));
  const color = dye
    .mul(shade)
    .mul(gathered.oneMinus())
    .add(piping.mul(vec3(0.18, 0.155, 0.121)))
    .add(thread.mul(vec3(0.42, 0.34, 0.19)))
    .mul(paintedColor.rgb)
    .mul(cloth);
  const material = ctx.bag.track(
    surface(fabric, {
      skyFill: vec3(3.16, 2.95, 2.36),
      scatter(light) {
        return color.mul(dot(normalView, light).negate().clamp()).mul(vec3(0.108, 0.069, 0.04));
      },
    }),
  );
  material.name = tail ? 'Leg wing nylon' : 'Arm wing nylon';
  material.side = FrontSide;
  const compressed = binding.max(seam).max(split);
  const wear = fabric.roughnessMap ? texture(fabric.roughnessMap).g : float(0.81);
  material.roughnessNode = wear.mul(0.89).sub(compressed.mul(0.126)).clamp(0.43, 0.94);
  material.aoNode = seam
    .mul(0.21)
    .add(split.mul(0.15))
    .add(binding.mul(0.19))
    .oneMinus()
    .mul(gathered.oneMinus());
  material.colorNode = color;
  return material;
}
