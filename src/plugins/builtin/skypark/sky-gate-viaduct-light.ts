import type { MeshStandardNodeMaterial, Node } from 'three/webgpu';
import {
  cameraPosition,
  modelWorldMatrixInverse,
  positionLocal,
  positionWorld,
  uv,
  vec2,
  vec3,
  vec4,
  vertexColor,
} from 'three/tsl';

export const hallStation = 64;
export const banks = {
  pitch: 19.2,
  center: 1.74,
  strip: [5.062, 3.765, 3.714],
  pocket: [4.912, 3.209, 0.643],
  side: [4.975, 4, 3.94],
  stone: 0.046,
} as const;

export function hallFloor(
  material: MeshStandardNodeMaterial,
  paving: MeshStandardNodeMaterial,
  day: Node<'float'>,
) {
  material.colorNode = paving.colorNode;
  material.normalNode = paving.normalNode;
  material.aoNode = paving.aoNode;
  material.roughnessNode = (paving.roughnessNode as Node<'float'>).mul(0.67);

  const station = uv().x.mul(1248);
  const hall = station.greaterThan(hallStation / 2);
  const depth = station.sub(hall.select(hallStation, 0));
  const u = uv().y.mul(912);
  const cameraRay = positionWorld.sub(cameraPosition);
  const ray = modelWorldMatrixInverse.mul(vec4(cameraRay, 0)).xyz.normalize();
  const toward = ray.x.mul(positionLocal.x.sign());
  const slope = vec2(ray.z, ray.y.negate()).div(toward.max(0.032));
  const local = (x: Node<'float'>) =>
    x.sub(hall.select(x.div(banks.pitch).round().mul(banks.pitch), 0)).abs();

  const light = ([d, y, z]: readonly [number, number, number]) => {
    const travel = depth.negate().add(d).max(0);
    const point = vec2(u, banks.stone).add(slope.mul(travel));
    const reach = local(point.x);
    const height = point.y.sub(y).abs();
    const spread = travel.mul(0.089).add(0.085);
    const extent = (delta: Node<'float'>) => {
      const r = delta.div(spread);
      return r.mul(r).negate().exp();
    };
    const scale = spread.add(0.116).reciprocal();
    if (d === banks.side[0])
      return extent(reach.sub(z))
        .mul(height.smoothstep(3.18, 3.76).oneMinus())
        .mul(hall.select(0, 0.088))
        .mul(scale);
    if (d === banks.strip[0])
      return extent(height)
        .mul(reach.smoothstep(z - 0.1, z + 0.19).oneMinus())
        .mul(0.064)
        .mul(scale);
    return extent(height)
      .mul(extent(reach.sub(banks.center).abs().sub(z)))
      .mul(0.042)
      .mul(scale.pow2());
  };
  const colour = vec3(1, 0.649, 0.337);
  const trim = light(banks.strip).add(light(banks.pocket)).add(light(banks.side));
  const wall = depth.negate().add(banks.strip[0]);
  const visibility = toward
    .smoothstep(0.04, 0.17)
    .mul(wall.smoothstep(0.055, 0.27))
    .mul(ray.y.negate().smoothstep(0, 0.044));
  const polish = ray.y.abs().oneMinus().pow(5).mul(0.68).add(0.38);
  const lamp = colour.mul(trim).mul(polish).mul(visibility);
  const footprint = local(u).sub(banks.center).abs().sub(banks.pocket[2]);
  const wash = wall.pow2().add(footprint.pow2()).mul(-0.32).exp();
  const base = vertexColor().rgb;
  material.emissiveNode = base
    .mul(day.mul(0.064).add(0.036))
    .add(base.mul(colour).mul(wash).mul(0.126))
    .add(lamp.mul(base.mul(0.76).add(0.24)));
  return material;
}
