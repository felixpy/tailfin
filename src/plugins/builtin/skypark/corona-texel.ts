import * as THREE from 'three/webgpu';
import { fwidth, texture, positionView } from 'three/tsl';
import type { ShipContext } from './spec';

type Texel = readonly [number, number, number, number];

export function finishMap(
  ctx: ShipContext,
  width: number,
  height: number,
  texel: (x: number, y: number) => Texel,
) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = texel(x + 0.5, y + 0.5);
      const offset = (y * width + x) * 4;
      pixels[offset] = p[0] * 255;
      pixels[offset + 1] = p[1] * 255;
      pixels[offset + 2] = p[2] * 255;
      pixels[offset + 3] = p[3] * 255;
    }
  }
  return repeatFinish(ctx, new THREE.DataTexture(new Uint8Array(pixels.buffer), width, height));
}

export function repeatFinish({ bag }: ShipContext, map: THREE.DataTexture) {
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.minFilter = THREE.LinearMipMapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 8;
  map.needsUpdate = true;
  return texture(bag.track(map));
}

export const minRoughness = fwidth(positionView).length().smoothstep(0.32, 1.5).mul(0.66);
