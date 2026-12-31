import * as THREE from 'three/webgpu';
import { cameraViewMatrix, context, Fn, highpModelViewMatrix, modelWorldMatrix } from 'three/tsl';

export function createViewportRenderer(
  options: Pick<THREE.WebGPURendererParameters, 'antialias' | 'alpha' | 'canvas'>,
) {
  const renderer = new THREE.WebGPURenderer({
    ...options,
    reversedDepthBuffer: true,
    powerPreference: 'high-performance',
  });

  renderer.contextNode = context({
    modelViewMatrix: Fn(({ object }: THREE.NodeBuilder) =>
      object instanceof THREE.InstancedMesh ||
      object instanceof THREE.SkinnedMesh ||
      object instanceof THREE.BatchedMesh
        ? cameraViewMatrix.mul(modelWorldMatrix)
        : highpModelViewMatrix,
    )(),
  });
  return renderer;
}
