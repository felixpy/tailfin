import { context, highpModelViewMatrix, highpModelNormalViewMatrix } from 'three/tsl';

export function poolPrecision() {
  return context({
    modelViewMatrix: highpModelViewMatrix,
    modelNormalViewMatrix: highpModelNormalViewMatrix,
  });
}
