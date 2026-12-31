import * as THREE from 'three/webgpu';
import type { CityMesh } from './city-geometry';

export interface Block extends THREE.Mesh {
  infill?: CityMesh;
  detailed?: boolean;
  nearby?: THREE.Mesh;
}

export function nearbyRadius(agl: number) {
  return 840 * (1 - THREE.MathUtils.smoothstep(agl, 640, 2150));
}

export function createBlockVisibility(scene: THREE.Scene, build: (data: CityMesh) => THREE.Mesh) {
  const frustum = new THREE.Frustum();
  const vp = new THREE.Matrix4();
  const bounds = new THREE.Box3();
  const center = new THREE.Vector3();

  function remove(block: Block) {
    if (!block.nearby) return;
    scene.remove(block.nearby);
    block.nearby.geometry.dispose();
    delete block.nearby;
  }

  function tileBounds(block: Block) {
    bounds.copy(block.geometry.boundingBox!);
    bounds.min.multiply(block.scale).add(block.position);
    bounds.max.multiply(block.scale).add(block.position);
    bounds.min.y = -100;
    bounds.max.y += 9000;
    return bounds;
  }

  function prepare(block: Block, focus: THREE.Vector2, range: number) {
    block.visible = true;
    if (!block.infill) return;
    center.set(focus.x, 0, focus.y);
    const distance = tileBounds(block).distanceToPoint(center);
    if (range < 1 || distance > range * 1.06 + (block.nearby ? 185 : 0)) {
      remove(block);
      return;
    }
    if (!block.nearby) {
      block.nearby = build(block.infill);
      block.nearby.name = block.name + ' infill';
      block.nearby.frustumCulled = false;
      scene.add(block.nearby);
    }
    block.nearby.visible = true;
    block.nearby.position.copy(block.position);
    block.nearby.scale.copy(block.scale);
  }

  function cull(camera: THREE.PerspectiveCamera, blocks: Iterable<Block | null>) {
    camera.updateWorldMatrix(true, false);
    vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(vp, camera.coordinateSystem, camera.reversedDepth);
    for (const block of blocks) {
      if (!block) continue;
      block.visible = frustum.intersectsBox(tileBounds(block));
      if (block.nearby) block.nearby.visible = block.visible;
    }
  }
  return { prepare, cull, remove };
}
