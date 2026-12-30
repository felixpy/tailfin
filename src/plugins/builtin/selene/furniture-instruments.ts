import * as T from 'three/webgpu';
import {
  float,
  modelViewMatrix,
  normalView,
  positionViewDirection,
  reflect,
  vec3,
  vec4,
} from 'three/tsl';
import type { VehicleContext } from '@/plugins/sdk';
import { berthLight } from '@/plugins/sdk/orbital/room-light';

export function instrumentGlass(ctx: VehicleContext) {
  const glass = ctx.bag.track(
    new T.MeshBasicNodeMaterial({
      name: 'Selene · instrument covers',
      depthWrite: false,
      transparent: true,
      blending: T.AdditiveBlending,
    }),
  );
  const light = berthLight(ctx);
  const normal = normalView.normalize();
  const ray = vec4(reflect(positionViewDirection.negate(), normal), 0)
    .mul(modelViewMatrix)
    .xyz.normalize();
  const high = ray.y.add(ray.z.mul(0.295)).smoothstep(0.037, 0.115);
  const flare = ray.y.sub(0.19).abs().smoothstep(0.008, 0.09).oneMinus();
  const lens = light
    .specular(vec3(1), float(0.022), float(0.094), normal)
    .mul(vec3(0.898, 1.091, 1.18))
    .mul(light.ao);
  glass.colorNode = lens.add(
    vec3(0.054, 0.075, 0.091)
      .mul(high.add(flare.mul(0.38)))
      .mul(light.scatter),
  );
  return glass;
}

export function crystal() {
  const g = new T.CircleGeometry(0.0537, 60);
  const p = g.getAttribute('position');
  const normal = g.getAttribute('normal');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i);
    const d = Math.sqrt(0.168 ** 2 - x * x - y * y);
    p.setZ(i, d - 0.168 + 0.0453);
    normal.setXYZ(i, x / 0.168, y / 0.168, d / 0.168);
  }
  return g;
}
