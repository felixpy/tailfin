import {
  MeshBasicMaterial,
  MeshBasicNodeMaterial,
  type Mesh,
  type PlaneGeometry,
} from 'three/webgpu';
import {
  modelViewMatrix,
  positionLocal,
  positionViewDirection,
  texture,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import type { VehicleContext } from '../index';
import { pendant } from './gallery-light';
import { compass } from './gallery-craft';
import { station } from './plan';

export function glaze(ctx: VehicleContext, plate: Mesh<PlaneGeometry> | undefined, chart = false) {
  if (!plate || !(plate.material instanceof MeshBasicMaterial) || !plate.material.map) return;
  const { width, height } = plate.geometry.parameters;
  const { x, y, z } = plate.position;
  const glow = plate.material.color.r;
  const printed = texture(plate.material.map);
  const glass = ctx.bag.track(
    new MeshBasicNodeMaterial({
      name: 'Low iron glass · recessed chart',
      transparent: true,
      depthWrite: false,
    }),
  );
  const view = vec4(positionViewDirection, 0).mul(modelViewMatrix).xyz.normalize();
  const facing = plate.rotation.y === 0 ? 1 : -1;
  const p = positionLocal.mul(vec3(facing, 1, facing)).add(vec3(x, y, z));
  const ray = view.mul(vec3(-facing, -1, facing));
  const fresnel = view.z.clamp().oneMinus().pow(5).mul(0.816).add(0.039);
  const inset = uv().sub(0.5).abs().oneMinus().sub(0.5).mul(vec2(width, height));
  const edge = inset.x.min(inset.y).smoothstep(0.002, 0.023);
  const cone = p.y.negate().add(2.956).div(ray.y.max(0.037)).max(0.004);
  const sky = p.xz.add(ray.xz.mul(cone)).sub(vec2(station.liftX, 15)).abs().sub(vec2(1.08, 0.552));
  const carLight = sky.x
    .max(sky.y)
    .smoothstep(-0.046, 0.046)
    .oneMinus()
    .mul(ray.y.smoothstep(0.06, 0.22));
  const hall = p.y.negate().add(pendant.y).div(ray.y.max(0.033)).max(0.01);
  const radius = p.xz.add(ray.xz.mul(hall)).sub(vec2(0, pendant.z)).length();
  const brass = radius
    .sub(pendant.radius)
    .abs()
    .div(0.037)
    .pow2()
    .negate()
    .exp()
    .mul(ray.y.smoothstep(0.06, 0.25))
    .mul(p.y.smoothstep(3.36, 3.49).oneMinus());
  const aisle = ray.z
    .abs()
    .max(0.03)
    .reciprocal()
    .mul(Math.abs(z - 7.64));
  const opening = p.xy.add(ray.xy.mul(aisle)).sub(vec2(0, 1.44)).abs().sub(vec2(1.667, 1.426));
  const vestibule = opening.x.max(opening.y).smoothstep(-0.176, 0.154).oneMinus();
  const face = ray.y.smoothstep(-0.52, 0.12);
  const image = vec3(0.116, 0.129, 0.132)
    .mul(face)
    .add(vec3(1, 0.791, 0.473).mul(z > station.gallery ? carLight.mul(1.61) : brass.mul(2.45)))
    .add(vec3(0.11, 0.196, 0.259).mul(chart ? vestibule : 0));
  let density = edge.mul(0.32).add(0.68).mul(glow);
  if (chart) {
    const shadow = p.xy
      .sub(vec2(compass.x, compass.y - 0.089))
      .length()
      .sub(0.38)
      .abs();
    density = density.mul(shadow.smoothstep(0.003, 0.039).mul(0.31).add(0.69));
  }
  const margin = edge.oneMinus().mul(0.029);
  glass.colorNode = printed.rgb
    .mul(density)
    .mul(fresnel.oneMinus())
    .add(image.mul(fresnel))
    .add(vec3(0.45, 0.893, 0.782).mul(margin));
  glass.opacityNode = printed.a;
  plate.material = glass;
}
