import * as T from 'three/webgpu';
import type { ShipContext } from './spec';
import type { Tile } from './promenade-furniture-kit';
import { printGuide } from './promenade-field-guide';

const width = 768;
const row = width / 2;
const height = row * 5;
const typeface = '"Avenir Next","Helvetica Neue",sans-serif';
const black = '#232d32',
  linen = '#efe3c8',
  gilt = '#d9ac74';

const prints = [
  'north-america/yellowstone-spring',
  'north-america/horseshoe-bend',
  'oceania/bora-bora',
];

function photographs(ctx: ShipContext, c: CanvasRenderingContext2D, atlas: T.CanvasTexture) {
  const load = new AbortController();
  ctx.bag.add(() => load.abort());
  const pages = prints.map(async (path, i) => {
    const response = await fetch(import.meta.env.BASE_URL + 'assets/atlas/' + path + '.webp', {
      signal: load.signal,
    });
    if (!response.ok || ctx.bag.isDisposed) return;
    const data = await response.blob();
    if (ctx.bag.isDisposed) return;
    const photo = await createImageBitmap(data);
    try {
      if (ctx.bag.isDisposed) return;
      const y = (i + 1) * row;
      const h = photo.width * 0.5;
      c.drawImage(
        photo,
        0,
        (photo.height - h) / 2,
        photo.width,
        h,
        12,
        y + 12,
        width - 24,
        row - 24,
      );
      if (i === 1) printGuide(c, 4 * row, photo);
      atlas.needsUpdate = true;
    } finally {
      photo.close();
    }
  });
  void Promise.allSettled(pages);
}

const tile = (x: number, y: number, w: number, h: number): Tile => [
  (x + 1) / width,
  1 - (y + h - 1) / height,
  (w - 2) / width,
  (h - 2) / height,
];
export const numberTile = tile(0, 0, 128, 64);
export const directionTile = tile(0, 64, 512, 96);
export const routeTile = (turnBack: boolean) => tile(turnBack ? 136 : 384, 2, 238, 60);
export const callTile = tile(526, 65, 224, 102);
export const landscape = (id: number) => tile(0, (id + 1) * row, width, row);
export const guidePage = (i: number) => tile(i * row + 2, 4 * row + 2, row - 4, row - 4);

export const waterTile = tile(8, 184, 346, 172);
export const pressureTile = tile(394, 181, 186, 186);

export const teaTile = tile(603, 192, 148, 138);
function bed(c: CanvasRenderingContext2D, x: number, y: number, scale: number) {
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  c.fillStyle = gilt;
  c.fillRect(-29, -15, 5, 34);
  c.fillRect(24, 0, 5, 19);
  c.fillRect(-26, 6, 53, 6);
  c.beginPath();
  c.arc(-16, -2, 6, 0, Math.PI * 2);
  c.fill();
  c.beginPath();
  c.roundRect(-7, -8, 36, 12, [3, 9, 0, 0]);
  c.fill();
  c.restore();
}

function liftSigns(c: CanvasRenderingContext2D) {
  c.save();
  c.fillStyle = '#10262b';
  c.fillRect(0, 64, 512, 96);
  c.fillRect(526, 65, 224, 102);
  bed(c, 71, 111, 1.15);
  bed(c, 638, 96, 1);
  c.fillStyle = linen;
  c.textAlign = 'center';
  c.font = '600 52px ' + typeface;
  c.fillText('CABINS', 231, 131);
  c.font = '600 44px ' + typeface;
  c.fillText('LIFT', 418, 129);
  c.font = '600 32px ' + typeface;
  c.fillText('CABINS', 638, 151);
  c.fillStyle = gilt;
  c.fillRect(347, 89, 2, 46);
  for (const turnBack of [true, false]) {
    c.save();
    c.translate(turnBack ? 136 : 384, 2);
    c.fillStyle = '#10262b';
    c.fillRect(0, 0, 238, 60);
    c.strokeStyle = linen;
    c.lineWidth = 5;
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.beginPath();
    if (turnBack) {
      c.moveTo(39, 44);
      c.lineTo(39, 24);
      c.bezierCurveTo(39, 8, 15, 8, 15, 24);
      c.lineTo(15, 42);
      c.moveTo(7, 34);
      c.lineTo(15, 42);
      c.lineTo(23, 34);
    } else {
      c.moveTo(25, 45);
      c.lineTo(25, 14);
      c.moveTo(13, 26);
      c.lineTo(25, 14);
      c.lineTo(37, 26);
    }
    c.stroke();
    bed(c, 73, 29, 0.688);
    c.font = '600 29px ' + typeface;
    c.fillStyle = linen;
    c.fillText('CABINS', 164, 34);
    c.font = '600 16px ' + typeface;
    c.fillStyle = gilt;
    c.fillText('L I F T', 164, 52);
    c.restore();
  }
  c.restore();
}

function foil(c: CanvasRenderingContext2D) {
  c.save();
  c.translate(603, 192);
  const ink = c.createLinearGradient(0, 0, 148, 0);
  ink.addColorStop(0, '#173934');
  ink.addColorStop(0.15, '#25504b');
  ink.addColorStop(0.64, '#284c42');
  ink.addColorStop(1, '#102e31');
  c.fillStyle = ink;
  c.fillRect(-6, -6, 160, 150);
  c.strokeStyle = '#aa915c';
  c.lineWidth = 1.5;
  c.strokeRect(7, 12, 134, 112);
  c.fillStyle = '#d6ba83';
  for (let i = 0; i < 48; i++) c.fillRect(i * 3, 0, 1, 6);
  c.translate(74, 62);
  c.beginPath();
  c.moveTo(-19, 11);
  c.bezierCurveTo(-29, -3, -14, -16, 17, -26);
  c.quadraticCurveTo(15, 1, -19, 11);
  c.fill();
  c.beginPath();
  c.moveTo(-22, 16);
  c.quadraticCurveTo(-3, 6, 26, 6);
  c.quadraticCurveTo(9, 24, -22, 16);
  c.fill();
  c.strokeStyle = '#254537';
  c.beginPath();
  c.moveTo(-23, 18);
  c.quadraticCurveTo(-14, -6, 12, -20);
  c.stroke();
  c.font = '500 19px Georgia,serif';
  c.fillStyle = '#eee5cc';
  c.fillText('Oolong', 0, 47);
  c.restore();
}

function instruments(c: CanvasRenderingContext2D) {
  c.save();
  c.fillStyle = '#10232d';
  c.fillRect(0, 176, 368, 200);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.strokeStyle = '#87dff6';
  c.lineWidth = 6;
  c.beginPath();
  c.moveTo(89, 218);
  c.bezierCurveTo(84, 241, 54, 261, 54, 282);
  c.bezierCurveTo(54, 328, 124, 328, 124, 282);
  c.bezierCurveTo(124, 261, 94, 241, 89, 218);
  c.closePath();
  c.stroke();
  c.beginPath();
  c.moveTo(71, 282);
  c.quadraticCurveTo(71, 296, 84, 299);
  c.stroke();
  c.fillStyle = '#c5edf9';
  c.font = '500 111px ' + typeface;
  c.fillText('8°C', 231, 310);
  c.translate(487, 274);
  c.fillStyle = '#f7ebd0';
  c.fillRect(-100, -100, 200, 200);
  c.strokeStyle = '#256356';
  c.lineWidth = 8;
  c.beginPath();
  c.arc(0, 0, 79, -1.57, -0.845);
  c.stroke();
  c.fillStyle = '#252424';
  c.font = '600 18px ' + typeface;
  c.strokeStyle = '#23252b';
  for (let i = 0; i <= 32; i++) {
    const a = Math.PI * (0.75 + i * (1.5 / 32));
    const major = i % 4 === 0;
    const r = major ? 65 : 71;
    c.lineWidth = major ? 3 : 1.5;
    c.beginPath();
    c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    c.lineTo(Math.cos(a) * 78, Math.sin(a) * 78);
    c.stroke();
    if (major) c.fillText(String(i / 2), Math.cos(a) * 49, Math.sin(a) * 49 + 6);
  }
  c.font = '500 16px ' + typeface;
  c.fillText('bar', 0, 34);
  c.restore();
}

export function signs(ctx: ShipContext): T.Texture {
  if (typeof document === 'undefined') return ctx.bag.track(new T.Texture());
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext('2d', { alpha: false });
  if (!c) throw Error('Promenade lettering requires a canvas');
  c.fillStyle = black;
  c.fillRect(0, 0, width, height);
  c.textAlign = 'center';
  c.fillStyle = linen;
  c.font = '500 41px ' + typeface;
  c.fillText('N01', 64, 46);
  liftSigns(c);
  c.fillStyle = linen;
  c.fillRect(0, row, width, height - row);
  instruments(c);
  foil(c);
  printGuide(c, 4 * row);
  const out = ctx.bag.track(new T.CanvasTexture(canvas));
  out.colorSpace = T.SRGBColorSpace;
  out.anisotropy = 8;
  photographs(ctx, c, out);
  return out;
}
