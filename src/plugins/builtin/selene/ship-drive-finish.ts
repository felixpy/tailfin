import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  type Node,
} from 'three/webgpu';
import { mix, positionLocal, texture, uv, vec2, vec3 } from 'three/tsl';
import type { VehicleContext } from '@/plugins/sdk';
import { paintedColor } from '@/plugins/sdk/surface';
import { gridZ } from './ship-drive-grid';
import type { Finishes } from './ship-surfaces';

const start = 8621,
  end = 9518;
const width = 512,
  height = 256;
const bands = [
  [8714, 16],
  [8866, 7],
  [8923, 7],
  [9045, 7],
  [9325, 5],
  [9494, 6.5],
] as const;

function jacket() {
  const bytes = new Uint8ClampedArray(width * height * 4);
  let state = 638;
  const random = () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296 - 0.5;
  };
  const panels = Array.from({ length: 64 }, random);
  const ribs = Array.from({ length: width }, random);
  for (let y = 0; y < height; y++) {
    const z = start + ((y + 0.5) / height) * (end - start);
    const region = z < 8822 ? 0 : z < 9156 ? 1 : z < 9325 ? 2 : 3;
    const ring = bands.reduce((d, [centre, w]) => Math.min(d, Math.abs(z - centre) - w), Infinity);
    const seating = Math.max(0, 1 - Math.max(ring, 0) / 19);
    const lip = z > 9500;
    const polished = ring <= 0 || lip;
    const turn = random();
    for (let x = 0; x < width; x++) {
      const u = (x + (region % 2) * 16) % width;
      const lot = panels[16 * region + (u >> 5)]!;
      const rim = Math.min(u % 32, 31 - (u % 32));
      const seam = polished ? 0 : Math.max(0, 1 - rim / 2.8);
      const contact = polished ? 0 : Math.max(seating, seam * 0.59);
      const streak = ribs[u]!;
      const grain = turn * 0.047 + streak * 0.041 + random() * 0.027;
      const film =
        (region === 3 ? 0.41 : 0.52) + 0.21 * lot + 0.29 * seam - 0.22 * seating + streak * 0.057;
      const level = polished ? 0.981 : 0.884 + 0.159 * lot - 0.26 * contact;
      const i = (y * width + x) * 4;
      bytes[i] = 255 * (level + grain);
      bytes[i + 1] =
        255 * ((polished ? 0.279 : 0.376 + 0.101 * lot + 0.086 * seam) + 0.044 * turn + grain);
      bytes[i + 2] = 255 * (polished ? 0.5 : film);
      bytes[i + 3] = 255 * (1 - 0.42 * contact);
    }
  }
  return new Uint8Array(bytes.buffer);
}

export function nozzleMetal(ctx: VehicleContext, alloy: Finishes['alloy']) {
  const data = ctx.bag.track(new DataTexture(jacket(), width, height));
  data.wrapS = RepeatWrapping;
  data.magFilter = LinearFilter;
  data.minFilter = LinearMipmapLinearFilter;
  data.generateMipmaps = true;
  data.anisotropy = 4;
  data.needsUpdate = true;
  const material = ctx.bag.track(alloy.clone());
  material.name = 'Selene · turned nozzle jackets';
  material.setupLightingModel = alloy.setupLightingModel;
  const axial = positionLocal.z;
  const active = axial.smoothstep(start, start + 39);
  const coat = texture(data, vec2(uv().x, axial.sub(start).div(end - start)));
  const temper = vec3(0.79, 0.22, -0.53).mul(coat.b.sub(0.5)).add(1);
  material.colorNode = mix(
    alloy.colorNode as Node<'vec3'>,
    paintedColor.rgb.mul(coat.r).mul(temper),
    active,
  );
  material.metalnessNode = mix(alloy.metalness, 0.81, active);
  material.roughnessNode = mix(alloy.roughnessNode as Node<'float'>, coat.g, active);
  material.aoNode = (alloy.aoNode as Node<'float'>).mul(mix(1, coat.a, active));
  return material;
}

export function nozzleLiner(ctx: VehicleContext, oxide: Finishes['oxide'], load: Node<'float'>) {
  const material = ctx.bag.track(oxide.clone());
  material.name = 'Selene · ceramic nozzle inserts';
  material.setupLightingModel = oxide.setupLightingModel;
  const distance = positionLocal.z.sub(gridZ);
  const open = distance.smoothstep(-7, 8);
  const direct = open.div(distance.div(96).pow2().add(1));
  material.emissiveNode = vec3(0.013, 0.032, 0.105).mul(direct).mul(load);
  return material;
}
