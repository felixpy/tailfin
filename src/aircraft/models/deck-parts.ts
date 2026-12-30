import type { DisposableBag } from '@engine/core/disposable';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as THREE from 'three/webgpu';
import { attribute } from 'three/tsl';

export function deckParts(bag: DisposableBag) {
  const parts: THREE.BufferGeometry[] = [];
  function part(shape: THREE.BufferGeometry, tint: number, roughness = 0.5, metalness = 0.2) {
    shape.deleteAttribute('uv');
    const indexed = shape.index ? shape : mergeVertices(shape);
    const count = indexed.getAttribute('position').count;
    const colors = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    const finish = new THREE.BufferAttribute(new Uint8Array(count * 2), 2, true);
    const color = new THREE.Color(tint);
    for (let i = 0; i < count; i++) {
      colors.setXYZ(i, color.r, color.g, color.b);
      finish.setXY(i, roughness, metalness);
    }
    indexed.setAttribute('color', colors);
    indexed.setAttribute('finish', finish);
    parts.push(indexed);
  }
  const finish = attribute('finish', 'vec2');
  function build(name: string): THREE.Mesh;
  function build(
    name: string,
    count: number,
  ): THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshStandardNodeMaterial>;
  function build(name: string, count?: number) {
    const geometry = bag.track(mergeGeometries(parts));
    const material = bag.track(
      new THREE.MeshStandardNodeMaterial({ vertexColors: true, envMapIntensity: 0.32 }),
    );
    material.roughnessNode = finish.x;
    material.metalnessNode = finish.y;
    const mesh =
      count === undefined
        ? new THREE.Mesh(geometry, material)
        : bag.track(new THREE.InstancedMesh(geometry, material, count));
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
  return { part, build, finish };
}
