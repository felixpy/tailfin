import * as T from 'three/webgpu';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { VehicleContext } from '../index';
import { bronze, seal } from './board-lift-finish';
import { quartersBay } from './board-route';
import type { Parts } from './shaft-parts';
import { level } from './tower-parts';

const { station } = quartersBay;
const ink = '#172328',
  light = '#f9f4df',
  amber = '#ffc782';
const flag = -0.967;
const height = 2.485;

export function wayfindingFrames(p: Parts) {
  for (const floor of [0, level]) {
    const y = floor + height;
    p.block(bronze, [0, y, 7.602], [1.418, 0.19, 0.058], 0.015);
    p.block(seal, [0, y, 7.58], [1.405, 0.178, 0.025], 0.011);
  }
  p.block(bronze, [flag, 1.547, 7.628], [0.48, 0.14, 0.028], 0.012);
  p.block(seal, [flag, 1.547, 7.613], [0.468, 0.129, 0.013], 0.005);
  p.block(seal, [flag, 1.547, 7.644], [0.468, 0.129, 0.007], 0.003);
}

type Drawing = OffscreenCanvasRenderingContext2D;
function label(p: Drawing, word: string, x: number, y: number, size: number, color: string) {
  p.font = '600 ' + size + 'px "Helvetica Neue", Arial, sans-serif';
  p.fillStyle = color;
  p.textAlign = 'center';
  p.textBaseline = 'middle';
  p.fillText(word, x, y);
}

function bed(p: Drawing, x: number, y: number, size: number) {
  p.save();
  p.translate(x, y);
  p.scale(size, size);
  p.fillStyle = amber;
  p.beginPath();
  p.arc(-26, -12, 9, 0, 2 * Math.PI);
  p.fill();
  p.fillRect(-47, -29, 7, 57);
  p.fillRect(40, 3, 7, 25);
  p.fillRect(-42, 3, 87, 8);
  p.beginPath();
  p.moveTo(-12, -19);
  p.lineTo(28, -19);
  p.quadraticCurveTo(47, -19, 47, 0);
  p.lineTo(-12, 0);
  p.fill();
  p.restore();
}

function arrow(p: Drawing, x: number, y: number, angle: number) {
  p.save();
  p.translate(x, y);
  p.rotate(angle);
  p.strokeStyle = amber;
  p.lineWidth = 7;
  p.beginPath();
  p.moveTo(-32, 0);
  p.lineTo(29, 0);
  p.moveTo(5, -26);
  p.lineTo(31, 0);
  p.lineTo(5, 26);
  p.stroke();
  p.restore();
}

export function wayfinding(ctx: VehicleContext) {
  if (typeof OffscreenCanvas === 'undefined') return;
  const sheet = new OffscreenCanvas(1024, 672);
  const p = sheet.getContext('2d');
  if (!p) return;
  p.fillStyle = ink;
  p.fillRect(0, 0, sheet.width, sheet.height);
  bed(p, 185, 77, 1.35);
  label(p, 'QUARTERS', 594, 81, 105, light);
  arrow(p, 79, 226, Math.PI / 2);
  label(p, 'POOL DECK', 327, 230, 60, light);
  label(p, '/', 555, 230, 55, amber);
  label(p, 'QUARTERS', 782, 230, 60, light);
  arrow(p, 169, 354, -Math.PI / 2);
  label(p, '10 m PLATFORM', 574, 358, 73, light);
  arrow(p, 406, 472, 0);
  label(p, 'QUARTERS', 192, 475, 53, light);
  arrow(p, 77, 600, Math.PI);
  bed(p, 204, 600, 1.24);
  bed(p, 595, 482, 1);
  label(p, 'LIFT', 834, 483, 64, amber);
  const planes: T.BufferGeometry[] = [];
  function plate(
    [x, y, z]: T.Vector3Tuple,
    w: number,
    h: number,
    [u, v, a, b]: [number, number, number, number],
    inside = false,
  ) {
    const g = new T.PlaneGeometry(w, h);
    const uv = g.getAttribute('uv');
    for (let j = 0; j < uv.count; j++)
      uv.setXY(
        j,
        (u + uv.getX(j) * a) / sheet.width,
        1 - (v + (1 - uv.getY(j)) * b) / sheet.height,
      );
    planes.push(g.rotateY(inside ? 0 : Math.PI).translate(x, y, z));
  }
  plate([quartersBay.x, 2.404, 9.798], 1.309, 0.19, [0, 4, 1024, 146]);
  plate([0, height, 7.5664], 1.379, 0.159, [0, 294, 1024, 119]);
  plate([0, level + height, 7.5664], 1.379, 0.159, [0, 166, 1024, 119]);
  plate([flag, 1.547, 7.6055], 0.448, 0.11, [0, 419, 458, 107]);
  plate([flag, 1.547, 7.6485], 0.448, 0.11, [0, 547, 458, 107], true);
  const button = new T.CircleGeometry(0.035, 48);
  const circle = button.getAttribute('uv');
  for (let i = 0; i < circle.count; i++)
    circle.setXY(
      i,
      (525 + 140 * circle.getX(i)) / sheet.width,
      1 - (412 + 140 * (1 - circle.getY(i))) / sheet.height,
    );
  planes.push(button.rotateY(Math.PI).translate(station, 1.193, 9.8584));
  plate([station, 1.334, 9.8746], 0.111, 0.043, [721, 438, 226, 88]);
  const map = ctx.bag.track(new T.CanvasTexture(sheet));
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  const glow = ctx.bag.track(new T.MeshBasicMaterial({ name: 'Pool · lift directories', map }));
  const signs = new T.Mesh(ctx.bag.track(mergeGeometries(planes)), glow);
  for (const piece of planes) piece.dispose();
  signs.name = glow.name;
  return signs;
}
