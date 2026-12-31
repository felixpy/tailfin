import { MeshBasicNodeMaterial, PlaneGeometry, type Matrix4 } from 'three/webgpu';
import { uv, vec2 } from 'three/tsl';
import { proximity } from './proximity';
import type { ShipContext } from './spec';

export const chair = (side: number) => ({
  x: side * 0.715,
  z: side < 0 ? 0.066 : -0.047,
  yaw: side * (side > 0 ? 0.536 : 0.407),
});

export function contactField(ctx: ShipContext, placements: Matrix4[]) {
  const receiver = ctx.bag.track(
    new PlaneGeometry(2.676, 1.362).rotateX(-Math.PI / 2).translate(0, 0.005, 0),
  );
  const material = ctx.bag.track(
    new MeshBasicNodeMaterial({
      name: 'Corona · terrace contact',
      color: 0x181516,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const p = uv().sub(0.5).mul(vec2(2.676, -1.362));
  const base = p.add(vec2(0, 0.122)).length();
  let shade = base
    .smoothstep(0.169, 0.238)
    .oneMinus()
    .mul(0.527)
    .add(base.smoothstep(0, 0.483).oneMinus().mul(0.489));
  for (const side of [-1, 1]) {
    const { x, z, yaw } = chair(side);
    const dx = p.x.sub(x),
      dz = p.y.sub(z);
    const u = dx.mul(Math.cos(yaw)).sub(dz.mul(Math.sin(yaw)));
    const v = dx.mul(Math.sin(yaw)).add(dz.mul(Math.cos(yaw)));
    const foot = vec2(u.abs().sub(0.293), v.abs().sub(0.259)).length();
    const mask = foot.smoothstep(0.021, 0.095).oneMinus();
    const wash = vec2(u, v).length().smoothstep(0, 0.59).oneMinus();
    shade = shade.max(wash.mul(0.538).add(mask.mul(0.632)));
  }
  material.opacityNode = shade.min(0.841);
  const group = proximity(ctx, material.name, receiver, material, placements, 79, 32);
  group.traverse((node) => {
    node.renderOrder = -2;
  });
  return group;
}
