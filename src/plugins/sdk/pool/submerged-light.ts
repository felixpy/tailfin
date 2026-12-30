import { Vector3, type Quaternion, type Node } from 'three/webgpu';
import { dot, normalWorld, normalView, positionViewDirection, uniform, vec3 } from 'three/tsl';

const lights = new WeakMap<object, Vector3>();

function key(ctx: object) {
  let v = lights.get(ctx);
  if (!v) {
    v = new Vector3(-1, 0.51, 0.16).normalize();
    lights.set(ctx, v);
  }
  return v;
}

export function updatePortLight(ctx: object, rotation: Quaternion) {
  key(ctx).set(-1, 0.48, -0.15).normalize().applyQuaternion(rotation);
}

export function portReturn(ctx: object, dye: Node<'vec3'>, level = 1) {
  const source = uniform(key(ctx));
  const wrap = dot(normalWorld, source).mul(0.702).add(0.298).clamp();
  const glance = dot(normalView, positionViewDirection).abs().oneMinus().clamp().pow(3.3);
  const blue = vec3(0.172, 0.68, 0.857);
  const scattered = dye.mul(blue).mul(wrap.mul(0.985).add(0.327));
  const broad = blue.mul(wrap.pow2().mul(0.136));
  const lobe = blue.mul(glance).mul(wrap.mul(0.59).add(0.115));
  return scattered.add(broad).add(lobe).mul(level);
}
