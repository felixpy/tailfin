import * as T from 'three/webgpu';
import { type Kit, type Stock, type Tile } from './promenade-furniture-kit';

export const guide = { x: -2.218, z: 1.153, yaw: 0.213, width: 0.402, length: 0.243 };
const cloth: Stock = [0x1e5552, 0.71, 0.04, 2];
const deckle: Stock = [0xd2b887, 0.739, 0.018];
const paper: Stock = [0xeadcb8, 0.797, 0.022];
const ribbon: Stock = [0xad4931, 0.611, 0.018, 2];

export function fieldGuide(b: Kit, prints: Kit, page: (index: number) => Tile, h: number) {
  const { x, z, yaw, width, length } = guide;
  const foot = h + 0.004;
  const place = (shape: T.BufferGeometry) => shape.rotateY(yaw).translate(x, foot, z);
  b.block(cloth, [x, h + 0.002, z], [width, 0.004, length], 0.0016, 0, yaw);
  const marker = new T.BoxGeometry(0.012, 0.0014, 0.052, 1, 1, 9);
  const markerPoints = marker.getAttribute('position');
  for (let i = 0; i < markerPoints.count; i++) {
    const d = markerPoints.getZ(i);
    const bend = T.MathUtils.smoothstep(d, -0.003, 0.022);
    markerPoints.setXYZ(
      i,
      0.068 + markerPoints.getX(i) + bend * 0.003,
      0.007 + markerPoints.getY(i) - 0.01023 * bend,
      d + length * 0.49,
    );
  }
  marker.computeVertexNormals();
  b.add(ribbon, place(marker));
  for (const side of [-1, 1]) {
    const half = width * 0.5 - 0.007;
    const reach = length - 0.009;
    const height = side > 0 ? 0.0178 : 0.0096;
    function curve(g: T.BufferGeometry, sheet: boolean) {
      const pos = g.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const u = pos.getX(i) / half + 0.5;
        const t = side > 0 ? u : 1 - u;
        const v = pos.getZ(i) / reach + 0.5;
        const corner = Math.max(0, t + v - 1.64);
        const spread = 1 - Math.exp(-21 * t);
        const swell = (height + 0.019 * (1 - t) ** 2 + 0.0017 * Math.sin(v * 6 + t * 2)) * spread;
        const lifted = corner ** 2 * (sheet && side < 0 ? 0.109 : 0.011);
        const depth = 0.005 + (swell - 0.005) * spread + lifted;
        const fraction = sheet ? 1 : pos.getY(i) + 0.5;
        pos.setXYZ(
          i,
          side * (0.0004 + t * half),
          depth * fraction + (sheet ? 0.00063 : 0),
          pos.getZ(i),
        );
      }
      g.computeVertexNormals();
      return place(g);
    }
    b.add(deckle, curve(new T.BoxGeometry(half, 1, reach, 24, 1, 7), false));
    const leaf = new T.PlaneGeometry(half, reach, 24, 7).rotateX(-Math.PI / 2);
    prints.add(paper, curve(leaf, true), page(side > 0 ? 1 : 0));
  }
}

export function printGuide(c: CanvasRenderingContext2D, top: number, image?: ImageBitmap) {
  c.save();
  c.translate(0, top);
  c.fillStyle = '#ebdfc2';
  c.fillRect(0, 0, 768, 384);
  c.textAlign = 'left';
  c.fillStyle = '#253c38';
  c.fillRect(19, 23, 346, 303);
  if (image) {
    const w = image.height * 1.33;
    c.drawImage(image, (image.width - w) * 0.53, 0, w, image.height, 19, 23, 346, 303);
  }
  c.font = 'italic 16px Georgia, serif';
  c.fillStyle = '#684932';
  c.fillText('Colorado River, Arizona', 22, 351);
  c.font = '600 13px "Avenir Next", sans-serif';
  c.fillText('36.879° N   111.519° W', 222, 351);
  c.fillStyle = '#a15a37';
  c.fillText('N A D I R     /     F I E L D   N O T E S', 418, 42);
  c.fillText('17', 714, 42);
  c.fillRect(419, 53, 312, 1.7);
  c.fillStyle = '#263e3c';
  c.font = '54px Georgia, serif';
  c.fillText('Horseshoe', 415, 117);
  c.fillText('Bend', 415, 168);
  c.save();
  c.beginPath();
  c.rect(416, 182, 318, 171);
  c.clip();
  for (let level = -10; level <= 8; level++) {
    c.strokeStyle = level === 0 ? '#356c6c' : Math.abs(level) % 4 === 0 ? '#b1865a' : '#cdbb95';
    c.lineWidth = level === 0 ? 14 : level % 4 === 0 ? 2.2 : 1;
    const shift = level * 8;
    c.beginPath();
    c.moveTo(516 - shift, 172);
    c.bezierCurveTo(510 - shift, 220, 444 - shift, 258, 502 - shift * 0.64, 291 + shift * 0.67);
    c.bezierCurveTo(545, 344 + shift, 646 + shift, 308 + shift, 623 + shift, 228);
    c.bezierCurveTo(615 + shift, 194, 639 + shift, 204 + shift * 0.66, 750, 193 + shift * 0.79);
    c.stroke();
  }
  c.restore();
  const shadow = c.createLinearGradient(0, 0, 768, 0);
  for (const [t, a] of [
    [0, 0.074],
    [0.32, 0],
    [0.451, 0.067],
    [0.477, 0.151],
    [0.5, 0.64],
    [0.523, 0.21],
    [0.588, 0.031],
    [0.89, 0],
    [1, 0.07],
  ] as const)
    shadow.addColorStop(t, 'rgba(66,39,19,' + a + ')');
  c.fillStyle = shadow;
  c.fillRect(0, 0, 768, 384);
  c.restore();
}
