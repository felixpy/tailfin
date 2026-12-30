import { reflector } from 'three/tsl';
import { Matrix4, Plane, Vector4 } from 'three/webgpu';

export function planarReflection(options: Parameters<typeof reflector>[0]) {
  const node = reflector(options);
  const base = node.reflector;
  const update = base.updateBefore;
  const view = new Matrix4();
  const plane = new Plane();
  const clip = new Vector4();
  const corner = new Vector4();

  base.updateBefore = function (frame) {
    const { camera, scene } = frame;
    if (!camera?.reversedDepth || !scene) return update.call(this, frame);
    const eye = base.getVirtualCamera(camera);
    const before = scene.onBeforeRender;
    scene.onBeforeRender = function (...args) {
      if (args[2] === eye) {
        view.multiplyMatrices(eye.matrixWorldInverse, base.target.matrixWorld);
        plane.setComponents(0, 0, 1, 0).applyMatrix4(view);
        const { x, y, z } = plane.normal;
        clip.set(x, y, z, Math.min(plane.constant, -1e-6));
        const projection = eye.projectionMatrix.copy(camera.projectionMatrix);
        const p = projection.elements;
        p[8] *= -1;
        p[12] *= -1;
        const inverse = eye.projectionMatrixInverse.copy(projection).invert();
        corner.set(Math.sign(x), Math.sign(y), 0, 1).applyMatrix4(inverse);
        const span = clip.dot(corner);
        if (span > 1e-8) {
          clip.multiplyScalar(1 / span);
          p[2] = p[3] - clip.x;
          p[6] = p[7] - clip.y;
          p[10] = p[11] - clip.z;
          p[14] = p[15] - clip.w;
          inverse.copy(projection).invert();
        }
      }
      before.apply(this, args);
    };
    try {
      return update.call(this, frame);
    } finally {
      scene.onBeforeRender = before;
    }
  };
  return node;
}
