import {
  FramebufferTexture,
  LinearFilter,
  Matrix4,
  Vector2,
  Vector4,
  WebGPUCoordinateSystem,
} from 'three/webgpu';
import type { BufferGeometry, Node } from 'three/webgpu';
import { clamp, screenCoordinate, screenSize, texture, uniform, vec2 } from 'three/tsl';
import type { VehicleContext } from './index';

type Bag = VehicleContext['bag'];

export function refractJets(
  bag: Bag,
  shape: BufferGeometry,
  verticesPerJet: number,
  offset: Node<'vec2'>,
) {
  const image = bag.track(new FramebufferTexture(128, 64));
  image.minFilter = image.magFilter = LinearFilter;
  const coords = shape.getAttribute('position');
  const projection = new Matrix4();
  const point = new Vector4();
  const size = new Vector2();
  const region = new Vector4();
  const crop = uniform(new Vector4()).onRenderUpdate(({ renderer, camera, object }) => {
    if (!renderer || !camera || !object) return;
    const target = renderer.getRenderTarget();
    if (target) size.set(target.width, target.height);
    else renderer.getDrawingBufferSize(size);
    projection
      .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      .multiply(object.matrixWorld);
    let left = size.x,
      top = size.y,
      right = 0,
      bottom = 0;
    for (let start = 0; start < coords.count; start += verticesPerJet) {
      let x0 = Infinity,
        y0 = Infinity,
        x1 = -Infinity,
        y1 = -Infinity;
      let mask = 0,
        straddles = false;
      for (let i = start; i < start + verticesPerJet; i++) {
        point.set(coords.getX(i), coords.getY(i), coords.getZ(i), 1).applyMatrix4(projection);
        if (point.x >= -point.w) mask |= 1;
        if (point.x <= point.w) mask |= 2;
        if (point.y >= -point.w) mask |= 4;
        if (point.y <= point.w) mask |= 8;
        if (point.w <= 0.001) {
          straddles = true;
          continue;
        }
        const x = (point.x / point.w + 1) * size.x * 0.5;
        const y = (1 - point.y / point.w) * size.y * 0.5;
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
      if (mask !== 15 || x1 === -Infinity) continue;
      if (straddles) {
        left = top = 0;
        right = size.x;
        bottom = size.y;
        break;
      }
      left = Math.min(left, x0);
      right = Math.max(right, x1);
      top = Math.min(top, y0);
      bottom = Math.max(bottom, y1);
    }
    if (right <= left || bottom <= top) return;
    const x = Math.max(0, Math.floor(left) - 9);
    const y = Math.max(0, Math.floor(top) - 9);
    const width = Math.min(size.x, Math.ceil(right) + 9) - x;
    const height = Math.min(size.y, Math.ceil(bottom) + 9) - y;
    const pixels = image.image;
    if (width > pixels.width || height > pixels.height) {
      pixels.width = Math.max(pixels.width, Math.ceil(width / 128) * 128);
      pixels.height = Math.max(pixels.height, Math.ceil(height / 64) * 64);
      image.needsUpdate = true;
    }
    const gpu = renderer.coordinateSystem === WebGPUCoordinateSystem;
    region.set(x, gpu ? y : size.y - y - height, width, height);
    renderer.copyFramebufferToTexture(image, region);
    return region.set(x, gpu ? y : y + height - pixels.height, 1 / pixels.width, 1 / pixels.height);
  });
  const sample = clamp(screenCoordinate.add(offset), vec2(0.5), screenSize.sub(0.5));
  return texture(image, sample.sub(crop.xy).mul(crop.zw)).rgb;
}
