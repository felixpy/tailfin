import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Mesh,
  MeshStandardMaterial,
  Vector3,
} from 'three/webgpu';
import type { ShipContext } from './spec';

const across = 14;
const along = 12;
const count = (across + 1) * (along + 1);

export function slider({ bag }: ShipContext) {
  const eyes = [new Vector3(), new Vector3(), new Vector3(), new Vector3()] as const;
  const geometry = bag.track(new BufferGeometry());
  const position = new BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage);
  const normal = new BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage);
  const tint = new BufferAttribute(new Float32Array(count * 3), 3);
  const indices: number[] = [];
  const pattern = Array.from({ length: count }, (_, index) => {
    const i = index % (across + 1);
    const j = Math.floor(index / (across + 1));
    const u = i / across;
    const v = j / along;
    if (i < across && j < along) {
      const next = index + across + 1;
      indices.push(index, next, index + 1, index + 1, next, next + 1);
    }
    if (!i || !j || i === across || j === along) tint.setXYZ(index, 0.723, 0.138, 0.024);
    else tint.setXYZ(index, 0.027, 0.051, 0.091);
    return {
      u,
      v,
      camber: Math.sin(Math.PI * u) * Math.sin(Math.PI * v),
      fold: Math.sin(10 * Math.PI * v + 0.8 * Math.sin(u * 6)) * Math.sin(Math.PI * v),
    };
  });
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', normal);
  geometry.setAttribute('color', tint);
  geometry.setIndex(indices);
  const mesh = new Mesh(
    geometry,
    bag.track(
      new MeshStandardMaterial({
        name: 'Slider cloth',
        side: DoubleSide,
        vertexColors: true,
        roughness: 0.79,
      }),
    ),
  );
  mesh.name = 'Reefing slider';
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const front = new Vector3(),
    rear = new Vector3(),
    point = new Vector3();
  function update(axis: Vector3, reef: number, stretch: number) {
    for (let i = 0; i < count; i++) {
      const { u, v, camber, fold } = pattern[i]!;
      front.lerpVectors(eyes[0], eyes[2], u);
      rear.lerpVectors(eyes[1], eyes[3], u);
      const lift = camber * (0.031 + 0.106 * reef) + fold * (0.033 - 0.023 * reef);
      point.lerpVectors(front, rear, v).addScaledVector(axis, lift * stretch);
      position.setXYZ(i, point.x, point.y, point.z);
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
  }
  return { eyes, mesh, update };
}
