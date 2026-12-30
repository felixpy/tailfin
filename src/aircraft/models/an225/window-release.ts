import type { DisposableBag } from '@engine/core/disposable';
import { abs, length, positionLocal, smoothstep, vec3 } from 'three/tsl';
import {
  Quaternion,
  Vector3,
  type MeshPhysicalNodeMaterial,
  type Node,
  type Object3D,
} from 'three/webgpu';
import { isMesh } from '../../mesh';

export function seatReleaseSleeves(deck: Object3D, bag: DisposableBag) {
  const guard = deck
    .getObjectByName('PilotStation')
    ?.children.find(
      (node) => isMesh(node) && !Array.isArray(node.material) && node.material.name === 'Guard',
    );
  if (!guard || !isMesh(guard)) return;
  const shape = bag.track(guard.geometry.clone());
  const position = shape.getAttribute('position');
  const normal = shape.getAttribute('normal');
  const point = new Vector3();
  for (const side of [-1, 1]) {
    const base = new Vector3(side * 1.303, 2.878, -33.884);
    const from = new Vector3(-0.024 * side, 0.002, 0.049);
    const axis = new Vector3(-0.063 * side, 0.004, 0.193).normalize();
    const target = new Vector3(1.283 * side, 2.88, -33.842).addScaledVector(
      axis,
      0.009 - from.length(),
    );
    const align = new Quaternion().setFromUnitVectors(from.normalize(), axis);
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).sub(base);
      if (point.lengthSq() > 0.061 ** 2) continue;
      point.applyQuaternion(align).add(target);
      position.setXYZ(i, point.x, point.y, point.z);
      point.fromBufferAttribute(normal, i).applyQuaternion(align);
      normal.setXYZ(i, point.x, point.y, point.z);
    }
  }
  shape.computeBoundingBox();
  shape.computeBoundingSphere();
  guard.geometry = shape;
}

export function releaseGrip(m: MeshPhysicalNodeMaterial) {
  const p = positionLocal;
  const grip = vec3(abs(p.x).sub(1.315), p.y.sub(2.878), p.z.add(33.936));
  const pressure = smoothstep(0.43, 1.08, length(grip.div(vec3(0.061, 0.043, 0.074)))).oneMinus();
  m.roughnessNode = (m.roughnessNode as Node<'float'>).sub(pressure.mul(0.21));
  m.colorNode = (m.colorNode as Node<'vec3'>).mul(vec3(0.12, 0.22, 0.31).mul(pressure).oneMinus());
}
