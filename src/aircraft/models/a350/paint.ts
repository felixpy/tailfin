import { airlinerFin } from '../../paint-patterns';
import { emblem, lettering, sponsor, title } from '../../markings';
import { LIVERIES, type AircraftFinish } from '@/config/liveries.catalog';
import type { PaintRig, Surface } from '../../flight-livery';

type Ctx = CanvasRenderingContext2D;
const ICE = '#f5f8f7';
function paintBody(ctx: Ctx, finish: AircraftFinish, model: string, tag: string) {
  const { base, shadow, trim, foil, motif, stripe } = LIVERIES[finish.livery];
  ctx.fillStyle = ICE;
  ctx.fillRect(0, 0, 4096, 1024);
  const unit = 4096 / 73.79;
  for (const port of [true, false]) {
    ctx.save();
    ctx.translate(port ? 0 : 4096, port ? 256 : 768);
    ctx.scale(port ? unit : -unit, 1024 / 13.6);
    ctx.beginPath();
    ctx.rect(0, -3.4, 73.79, 6.8);
    ctx.clip();
    const ribbon = (offset: number, fill: string) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(-1, 3.6);
      ctx.lineTo(-1, 1.65 + offset);
      if (motif === 'chevron') {
        ctx.lineTo(30, 2.86 + offset);
        ctx.lineTo(51, 0.98 + offset);
      } else
        ctx.bezierCurveTo(
          19,
          0.74 + offset,
          34,
          motif === 'ribbon' ? 4.7 + offset : 3.39 + offset,
          51,
          0.98 + offset,
        );
      ctx.bezierCurveTo(61, -0.32 + offset, 60.5, -4.22 + offset, 69, -4.32 + offset);
      ctx.lineTo(75, -4.65);
      ctx.lineTo(75, 4.01);
      ctx.fill();
    };
    ribbon(-0.21, trim);
    ribbon(-0.125, foil);
    ribbon(0.036, base);
    ctx.fillStyle = stripe;
    ctx.beginPath();
    ctx.moveTo(43, 3.29);
    ctx.bezierCurveTo(53, 2.03, 60, 0.54, 69, -3.4);
    ctx.lineTo(75, -3.5);
    ctx.lineTo(75, 3.4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(33,49,68,.21)';
    ctx.lineWidth = 0.015;
    for (let j = 1.92; j < 72; j += 1.945) {
      ctx.beginPath();
      ctx.moveTo(j, -3.3);
      ctx.lineTo(j, 3.3);
      ctx.stroke();
    }
    ctx.strokeStyle = '#657281';
    ctx.lineWidth = 0.031;
    for (const d of [7.6, 19, 42.09, 60.4]) {
      ctx.beginPath();
      ctx.roundRect(d - 0.594, -1.349, 1.188, 2.284, 0.224);
      ctx.stroke();
      ctx.fillStyle = '#b7bdc6';
      ctx.fillRect(d - 0.29, -0.04, 0.58, 0.079);
      ctx.fillStyle = '#c9672e';
      ctx.fillRect(d - 0.176, -0.032, 0.358, 0.05);
      ctx.fillStyle = '#949ea6';
      ctx.fillRect(d - 0.223, -1.445, 0.435, 0.051);
      ctx.fillRect(d - 0.459, 0.726, 0.075, 0.092);
    }
    ctx.lineWidth = 0.03;
    ctx.beginPath();
    ctx.moveTo(2.013, -1.5);
    ctx.lineTo(1.699, 2.51);
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(9.85, 1.19, 3.949, 1.352, 0.269);
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(48.82, 1.484, 3.98, 1.033, 0.22);
    ctx.stroke();
    ctx.save();
    if (!port) {
      ctx.translate(73.79, 0);
      ctx.scale(-1, 1);
    }
    const at = (s: number) => (port ? s : 73.79 - s);
    emblem(ctx, finish.airline, at(13.36), -1.81, 2.45, 1.58, base, trim);
    title(ctx, finish.airline, at(30.381), -1.703, 18.294, 1.166, shadow, trim);
    lettering(ctx, model, at(4.775), 0.63, 3.45, 0.369, shadow);
    lettering(ctx, tag, at(57.66), 0.397, 2.77, 0.429, ICE);
    sponsor(
      ctx,
      'github',
      finish.github,
      at(port ? 46.444 : 53.552),
      -1.536,
      6.38,
      0.966,
      'airliner',
      trim,
    );
    sponsor(ctx, 'x', finish.x, at(port ? 53.192 : 46.804), -1.536, 5.7, 0.966, 'airliner', trim);
    ctx.restore();
    ctx.restore();
  }
}

function paintWing(ctx: Ctx, finish: AircraftFinish) {
  const { base, trim } = LIVERIES[finish.livery];
  ctx.fillStyle = '#e6ebf0';
  ctx.fillRect(0, 0, 2048, 1024);
  ctx.fillStyle = '#d3dbe1';
  ctx.fillRect(185, 196, 1654, 493);
  const grid = (x: number, y: number, w: number, h: number) => {
    ctx.strokeStyle = '#657786';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 2);
    ctx.stroke();
    ctx.fillStyle = '#96a1ac';
    for (let i = x + 3; i < x + w - 2; i += 6) {
      ctx.fillRect(i, y + 4, 1.21, 1.5);
      ctx.fillRect(i, y + h - 5, 1.21, 1.5);
    }
  };
  for (const [y, h, n] of [
    [23, 114, 8],
    [192, 272, 18],
    [465, 87, 9],
    [553, 154, 13],
    [750, 238, 7],
  ] as const) {
    for (let i = 0; i < n; i++) grid(203 + (1665 * i) / n, y, 1665 / n, h);
  }
  ctx.strokeStyle = '#495668';
  ctx.lineWidth = 3;
  ctx.strokeRect(228, 214, 920, 272);
  for (let x = 241; x < 1160; x += 91) {
    ctx.fillStyle = '#859398';
    ctx.fillRect(x, 491, 4, 21);
    ctx.beginPath();
    ctx.arc(x, 266, 5, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.moveTo(1943, -20);
  ctx.lineTo(1752, 1044);
  ctx.lineTo(2048, 1044);
  ctx.lineTo(2048, -20);
  ctx.fill();
  ctx.strokeStyle = trim;
  ctx.lineWidth = 28;
  ctx.beginPath();
  ctx.moveTo(1917, -20);
  ctx.lineTo(1726, 1044);
  ctx.stroke();
}

export function airlinerRig(model: string, tag: string): PaintRig {
  return {
    surfaces: new Map<string, Surface>([
      [
        'Skin',
        { width: 4096, height: 1024, draw: (ctx, finish) => paintBody(ctx, finish, model, tag) },
      ],
      ['Wing', { width: 2048, height: 1024, draw: paintWing, field: 'paint' }],
      ['Fin', { width: 2048, height: 1024, draw: airlinerFin, field: 'airline' }],
    ]),
    accents: new Map([
      ['Nacelle', 'base'],
      ['Gold', 'foil'],
    ]),
  };
}
