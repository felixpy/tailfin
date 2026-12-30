import {
  abs,
  cross,
  dFdx,
  dFdy,
  dot,
  float,
  Fn,
  If,
  max,
  PCFShadowFilter,
  sign,
  texture,
  textureLoad,
  uniform,
  vec2,
} from 'three/tsl';
import { Vector3, type DepthTexture, type DirectionalLightShadow, type Node } from 'three/webgpu';

type Sample = { shadowCoord: Node<'vec3'>; depthTexture: DepthTexture };
const pcf = PCFShadowFilter as unknown as (sample: Sample) => Node<'float'>;
const solarRadius = Math.tan((0.266 * Math.PI) / 180);
const search = [
  [0, 0],
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
  [2, 2],
  [-2, 2],
  [2, -2],
  [-2, -2],
] as const;
const disk = Array.from({ length: 16 }, (_, i) => {
  const r = Math.sqrt((i + 0.5) / 16);
  const phi = i * 2.39996323;
  return [Math.cos(phi) * r, Math.sin(phi) * r] as const;
});

export function shadowScale(shadow: DirectionalLightShadow, local: boolean, out: Vector3) {
  const { camera, mapSize } = shadow;
  const texel = (camera.right - camera.left) / mapSize.x;
  const depth = camera.far - camera.near;
  return out.set(1 / mapSize.x, texel / depth, local ? (solarRadius * depth) / texel : 0);
}

function penumbra({ depthTexture, shadowCoord: coord }: Sample, scale: Node<'vec3'>) {
  const uv = coord.xy.toConst();
  const z = coord.z.toConst();
  const receiver = cross(dFdx(coord), dFdy(coord)).toConst();
  const slope = receiver.xy
    .mul(sign(receiver.z).negate())
    .div(max(abs(receiver.z), 1e-14))
    .mul(scale.x)
    .clamp(scale.y.mul(-3), scale.y.mul(3))
    .toConst();
  const pixel = uv.div(scale.x).toConst();
  const blocker = float(0).toVar();
  const weight = float(0).toVar();
  for (const [x, y] of search) {
    const at = pixel.add(vec2(x, y)).floor().toConst();
    const delta = textureLoad(depthTexture, at)
      .r.sub(z)
      .sub(dot(slope, at.add(0.5).sub(pixel)))
      .toConst();
    const spread = delta.mul(scale.z).toConst();
    const w = spread.smoothstep(Math.hypot(x, y) * 0.59, Math.hypot(x, y) + 0.68).toConst();
    weight.addAssign(w);
    blocker.addAssign(w.mul(spread.min(5)));
  }
  const radius = blocker.div(max(weight, 1)).clamp(0.62, 5).toConst();
  const light = float(0).toVar();
  for (const [x, y] of disk) {
    const offset = vec2(x, y).mul(radius).toConst();
    light.addAssign(
      texture(depthTexture, uv.add(offset.mul(scale.x))).compare(z.add(dot(slope, offset))).r,
    );
  }
  return light.div(disk.length);
}

export function installSolarFilter(shadow: DirectionalLightShadow) {
  const scale = uniform(new Vector3());
  Object.assign(shadow, {
    filterNode: (sample: Sample) =>
      Fn(() => {
        const filtered = float(1).toVar();
        If(sample.shadowCoord.z.greaterThanEqual(0), () => {
          If(scale.z.greaterThan(0), () => {
            filtered.assign(penumbra(sample, scale));
          }).Else(() => {
            filtered.assign(pcf(sample));
          });
        });
        return filtered;
      })(),
  });
  return (local: boolean) => shadowScale(shadow, local, scale.value);
}
