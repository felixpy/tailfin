import {
  FramebufferTexture,
  LinearFilter,
  MathUtils,
  Matrix4,
  Vector2,
  Vector4,
  WebGPUCoordinateSystem,
} from 'three/webgpu';
import { uniform } from 'three/tsl';
import type { VehicleContext } from '../index';
import { flaskCentre } from './club-deck-layout';

export function flaskCapture(bag: VehicleContext['bag']) {
  const image = bag.track(new FramebufferTexture(32, 32));
  image.name = 'Pool · flask refraction';
  image.minFilter = image.magFilter = LinearFilter;
  const size = new Vector2();
  const centre = new Vector4();
  const view = new Matrix4();
  const region = new Vector4();
  const texel = uniform(1 / image.image.width);
  const crop = uniform(new Vector4()).onRenderUpdate(({ renderer, camera, object }) => {
    region.set(0, 0, 1, 0);
    if (bag.isDisposed || !renderer || !camera || !object) return region;
    const projection = camera.projectionMatrix;
    if (projection.elements[2] || projection.elements[6]) return region;
    view.multiplyMatrices(camera.matrixWorldInverse, object.matrixWorld);
    centre.set(...flaskCentre, 1);
    centre.y -= 0.026;
    centre.applyMatrix4(view);
    const range = Math.hypot(centre.x, centre.y, centre.z);
    if (range >= 2.6 || centre.z >= -0.055) return region;
    centre.applyMatrix4(projection);
    const target = renderer.getRenderTarget();
    if (target) size.set(target.width, target.height);
    else renderer.getDrawingBufferSize(size);
    const scale = (size.y * projection.elements[5]) / (2 * centre.w);
    const cx = (centre.x / centre.w + 1) * 0.5 * size.x;
    const cy = (1 - centre.y / centre.w) * 0.5 * size.y;
    if (Math.max(-cx, -cy, cx - size.x, cy - size.y) > scale * 0.14) return region;
    const edge = Math.min(512, Math.max(64, Math.ceil(0.35 * scale)));
    if (edge > image.image.width) {
      image.image.width = image.image.height = Math.ceil(edge / 64) * 64;
      texel.value = 1 / image.image.width;
      image.needsUpdate = true;
    }
    const width = Math.min(edge, size.x);
    const height = Math.min(edge, size.y);
    const x = MathUtils.clamp(Math.floor(cx - width / 2), 0, size.x - width);
    const y = MathUtils.clamp(Math.floor(cy - height / 2), 0, size.y - height);
    const gpu = renderer.coordinateSystem === WebGPUCoordinateSystem;
    region.set(x, gpu ? y : size.y - y - height, width, height);
    renderer.copyFramebufferToTexture(image, region);
    return region.set(
      x,
      gpu ? y : y + height - image.image.height,
      edge,
      1 - MathUtils.smoothstep(range, 1.8, 2.6),
    );
  });
  return { image, crop, texel };
}
