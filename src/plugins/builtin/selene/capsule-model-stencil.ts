import { shipNames } from '@/plugins/sdk/orbital-names';
import * as T from 'three/webgpu';
import type { VehicleContext } from '@/plugins/sdk';
import { at } from '@/plugins/sdk/orbital/capsule-model-skin';

const stencils = {
  identity: [0, 0, 1024, 208],
  rescue: [0, 208, 512, 108],
  jets: [512, 208, 512, 108],
  lift: [0, 316, 256, 120],
  index: [256, 316, 256, 120],
} as const;

function insignia(c: CanvasRenderingContext2D) {
  const carbon = '#172434',
    rust = '#de4a14';
  c.fillStyle = carbon;
  c.font = '900 156px Helvetica Neue, Arial, sans-serif';
  c.fillText(shipNames.selene.code, 183, 161);
  c.fillStyle = rust;
  c.fillRect(853, 43, 11, 116);
  c.font = '700 95px Menlo, monospace';
  c.fillText('08', 882, 137);
  c.beginPath();
  c.arc(95, 102, 69, 0, Math.PI * 2);
  c.fill();
  c.globalCompositeOperation = 'destination-out';
  c.beginPath();
  c.arc(122, 86, 59, 0, Math.PI * 2);
  c.fill();
  c.globalCompositeOperation = 'source-over';
  c.fillStyle = carbon;
  c.beginPath();
  c.arc(130, 83, 14, 0, Math.PI * 2);
  c.fill();

  c.fillStyle = '#e79020';
  c.beginPath();
  c.moveTo(12, 229);
  c.lineTo(429, 229);
  c.lineTo(491, 263);
  c.lineTo(429, 298);
  c.lineTo(12, 298);
  c.fill();
  c.font = '900 65px Arial, sans-serif';
  c.fillStyle = carbon;
  c.fillText('RESCUE', 55, 288);
  c.font = '900 52px Arial, sans-serif';
  c.fillText('STAND CLEAR', 576, 277);
  for (let j = 0; j < 5; j++) {
    c.fillRect(9 + j * 51, 343, 32, 72);
  }
  c.fillStyle = rust;
  c.fillRect(565, 224, 413, 9);
  c.fillRect(565, 287, 413, 9);
  c.fillRect(274, 368, 210, 24);
  c.fillRect(364, 332, 29, 95);
}

export function stenciling(ctx: VehicleContext) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 448;
  const c = canvas.getContext('2d');
  if (c) insignia(c);
  const map = ctx.bag.track(new T.CanvasTexture(canvas));
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const ink = ctx.bag.track(
    new T.MeshStandardMaterial({
      map,
      alphaTest: 0.37,
      roughness: 0.68,
      emissiveMap: map,
      emissive: 0x626c74,
      name: 'Selene · recovery markings',
    }),
  );
  const positions: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  function mark(tag: keyof typeof stencils, a: number, y: number, width: number) {
    const [x, v, w, h] = stencils[tag];
    const r = 1.74 - 0.4 * y;
    const count = Math.ceil(width / 0.044);
    for (let i = 0; i <= count; i++) {
      const u = i / count,
        angle = a + ((0.5 - u) * width) / r;
      const k = positions.length / 3;
      const hh = ((width * h) / w) * 0.462;
      positions.push(...at(angle, y - hh, 0.0021), ...at(angle, y + hh, 0.0021));
      uv.push((x + w * u) / 1024, 1 - (v + h - 2) / 448, (x + w * u) / 1024, 1 - (v + 2) / 448);
      if (i > 0) indices.push(k - 2, k, k + 1, k - 2, k + 1, k - 1);
    }
  }
  mark('identity', 0, -0.753, 1.196);
  mark('rescue', Math.PI + 0.463, 0.107, 0.331);
  for (const side of [-1, 1]) {
    mark('identity', side * 2.228, 0.183, 1.21);
    mark('index', side * 1.406, -0.017, 0.085);
    for (const angle of [0.795, 2.34]) mark('jets', side * angle, -0.576, 0.419);
    for (const a of [0.722, 2.422]) mark('lift', side * a, 1.16, 0.178);
  }
  const geo = ctx.bag.track(new T.BufferGeometry());
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new T.Mesh(geo, ink);
  mesh.name = ink.name;
  mesh.receiveShadow = true;
  return mesh;
}
