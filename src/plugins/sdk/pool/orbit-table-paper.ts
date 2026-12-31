import * as T from 'three/webgpu';
import type { VehicleContext } from '../index';
import type { Finish, Kit, Piece, Point } from './club-kit-parts';

const width = 512,
  height = 384;
const areas = {
  log: [10, 8, 480, 312],
  focus: [9, 330, 268, 42],
  serial: [292, 330, 210, 42],
} as const;

export function ink(
  k: Kit,
  b: Piece,
  area: keyof typeof areas,
  material: Finish,
  cols: number,
  rows: number,
  at: (u: number, v: number) => Point,
  shade?: (u: number, v: number) => number,
) {
  const start = k.uv.length;
  b.sheet(material, cols, rows, at, shade, true);
  const [x, y, w, h] = areas[area];
  for (let i = start; i < k.uv.length; i += 2) {
    k.uv[i] = (x + k.uv[i]! * w) / width;
    k.uv[i + 1] = 1 - (y + (1 - k.uv[i + 1]!) * h) / height;
  }
}

function log(p: OffscreenCanvasRenderingContext2D) {
  p.fillStyle = '#f4e8cc';
  p.fillRect(0, 0, width, 325);
  p.fillStyle = '#374344';
  p.font = 'bold 23px Georgia, serif';
  p.fillText('Earth observations', 35, 46);
  p.fillStyle = '#9b4229';
  p.font = 'bold 13px Arial, sans-serif';
  p.fillText('SELENE     /     04', 350, 44);
  p.fillRect(35, 60, 428, 3);
  p.font = '12px Arial, sans-serif';
  p.fillText('FRAME', 36, 88);
  p.fillText('UTC', 114, 88);
  p.fillText('EXPOSURE', 193, 88);
  p.fillText('SUBJECT', 327, 88);
  p.fillStyle = '#898c7c';
  for (let i = 0; i <= 4; i++) p.fillRect(35, 99 + i * 40, 428, 1);
  p.fillStyle = '#6a5e47';
  p.font = '11px Arial, sans-serif';
  p.fillText('35 MM FILM     ·     75 MM LENS     ·     DAYLIGHT', 35, 295);
  p.fillText('CABIN COPY', 394, 295);
  p.fillStyle = '#354c62';
  p.font = 'italic 20px Georgia, serif';
  for (const [j, line] of [
    ['21', '06:18', '8   1/1000', 'Thin cirrus'],
    ['22', '06:26', '5.6   1/500', 'Ice shelf'],
    ['23', '06:27', '8   1/500', 'Ice shelf'],
  ].entries()) {
    for (const [i, word] of line.entries()) {
      p.save();
      p.translate([43, 106, 193, 317][i]!, 126 + j * 40 + Math.cos(7 * i + j) * 3);
      p.rotate(-0.035 + 0.042 * Math.sin(i + j * 1.6));
      p.fillText(word, 0, 0);
      p.restore();
    }
  }
  p.lineWidth = 1.8;
  p.strokeStyle = '#32445f';
  p.beginPath();
  p.ellipse(55, 198, 21, 15, -0.26, 0, Math.PI * 1.96);
  p.moveTo(412, 190);
  p.lineTo(418, 198);
  p.lineTo(436, 173);
  p.stroke();
}

export function fieldNotes(ctx: VehicleContext) {
  if (typeof OffscreenCanvas === 'undefined') return;
  const sheet = new OffscreenCanvas(width, height);
  const p = sheet.getContext('2d');
  if (!p) return;
  log(p);
  p.fillStyle = '#141c1f';
  p.fillRect(0, 325, 282, 59);
  p.fillStyle = '#f5f0dd';
  p.font = 'bold 18px Arial, sans-serif';
  p.textAlign = 'center';
  for (const [i, stop] of ['1.5', '2', '2.8', '4', '5.6', '8', '11', '16'].entries())
    p.fillText(stop, 9 + ((i + 0.5) * 268) / 8, 360);
  p.textAlign = 'left';
  p.fillStyle = '#fcfaf4';
  p.fillRect(282, 325, 230, 59);
  p.fillStyle = '#293536';
  p.font = 'bold 26px Georgia, serif';
  p.fillText('V E L A   35', 307, 362, 168);
  const map = ctx.bag.track(new T.CanvasTexture(sheet));
  map.name = 'Selene · observation log and index marks';
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

export function recordCard(k: Kit, b: Piece) {
  const stock: Finish = [0xddd0b9, 0.799];
  const at = (u: number, v: number, thickness: number): Point => {
    const d = Math.abs(u - 0.5);
    const fold = 0.0018 * Math.exp(-d * 15);
    const lift = 0.0082 * Math.max(0, (u + v - 1.69) / 0.31) ** 2;
    const edge = 0.0012 * Math.max(0, (0.24 - u - v) / 0.24) ** 2;
    return [
      (u - 0.5) * 0.154 - 0.085 * lift,
      thickness + fold + lift + edge,
      (0.5 - v) * 0.1 + 0.155 * lift,
    ];
  };
  ink(
    k,
    b,
    'log',
    [0xffffff, 0.759],
    32,
    12,
    (u, v) => at(u, v, 0.00059),
    (u, v) =>
      1 - 0.213 * Math.exp(-Math.abs(u - 0.485) * 80) - 0.097 * Math.max(0, (u + v - 1.67) / 0.33),
  );
  b.sheet(stock, 32, 12, (u, v) => at(1 - u, v, 0));
  for (const s of [0, 1]) {
    b.sheet(stock, 32, 1, (u, v) => at(s ? 1 - u : u, s, v * 0.00059));
    b.sheet(stock, 12, 1, (u, v) => at(s, s ? u : 1 - u, v * 0.00059));
  }
}
