import type { DisposableBag } from '@engine/core/disposable';
import { createPaint } from '@engine/three/canvas-texture';
import { NoColorSpace, type MeshStandardMaterial } from 'three/webgpu';
import { joint, stains } from '../../panel-markings';
import { mount } from './trent';
import { exitStations } from './ports';
import { emblem, lettering, sponsor, title } from '../../markings';
import { LIVERIES, type AircraftFinish } from '@/config/liveries.catalog';
import type { PaintRig, Surface } from '../../flight-livery';
import { isBrandedLivery, paintBrandedBody } from './fuselage-paint';
import { paintBrandedFin } from './fin-paint';
import { paintNacelle } from './nacelle-paint';
import { paintWing } from './wing-paint';

type Ctx = CanvasRenderingContext2D;
const ICE = '#f5f8f7';
const LENGTH = 73.79;

const framePitch = 1.905;
const firstFrame = 8.55 - 3 * framePitch;

export function airlinerFinish(bag: DisposableBag, skin: MeshStandardMaterial) {
  const { ctx, texture } = createPaint(1024, 256, bag);
  texture.colorSpace = NoColorSpace;
  ctx.scale(1024 / LENGTH, 256 / 13.6);
  ctx.fillStyle = '#80e100';
  ctx.fillRect(0, 0, LENGTH, 13.6);
  for (const port of [true, false]) {
    ctx.save();
    if (!port) {
      ctx.translate(LENGTH, 6.8);
      ctx.scale(-1, 1);
    }
    for (let s = firstFrame; s < 72; s += framePitch) {
      const crown = ctx.createLinearGradient(s, 0, s + framePitch, 0);
      crown.addColorStop(0, '#78ed00');
      crown.addColorStop(0.49, 'rgb(138,' + (215 + Math.round(Math.cos(s * 2.6) * 9)) + ',0)');
      crown.addColorStop(1, '#78ed00');
      ctx.fillStyle = crown;
      ctx.fillRect(s, 0, framePitch + 0.04, 6.8);
    }
    ctx.restore();
  }
  skin.bumpMap = skin.roughnessMap = texture;
  skin.bumpScale = 0.024;
}

function paintCustomBody(ctx: Ctx, finish: AircraftFinish) {
  const { base, trim, foil, motif, stripe } = LIVERIES[finish.livery];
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
}

function accessPanels(ctx: Ctx, port: boolean) {
  ctx.save();
  ctx.globalAlpha = 0.4;
  for (let s = firstFrame; s < 72; s += framePitch) {
    if (exitStations.every((d) => Math.abs(d - s) > 0.72)) joint(ctx, s, -3.22, s, 3.12, 0.012);
  }
  for (const y of [-2.58, 1.07, 2.44]) joint(ctx, 4, y, 64, y, 0.012);
  ctx.restore();
  stains(ctx, port ? 13978 : 25497, LENGTH, 6.3, 495);
  const seam = (x: number, y: number, width: number, height: number, radius: number) => {
    ctx.beginPath();
    ctx.roundRect(x - width / 2, y, width, height, radius);
    ctx.lineWidth = 0.04;
    ctx.strokeStyle = 'rgba(250,252,255,.48)';
    ctx.stroke();
    ctx.strokeStyle = 'rgba(31,45,63,.7)';
    ctx.lineWidth = 0.021;
    ctx.stroke();
  };
  for (const s of exitStations) {
    seam(s, -1.76, 1.26, 2.16, 0.19);
    ctx.fillStyle = '#9ca4ad';
    ctx.fillRect(s - 0.43, 0.21, 0.079, 0.098);
  }
  if (port) {
    seam(6.54, 2.5, 0.5, 0.32, 0.044);
    seam(56.89, 1.72, 0.95, 0.76, 0.105);
  } else {
    for (const [s, width] of [
      [11.68, 2.91],
      [54.28, 2.85],
    ] as const) {
      seam(s, 0.51, width, 2.12, 0.18);
      ctx.fillStyle = '#808a97';
      ctx.fillRect(s - 0.21, 2.18, 0.42, 0.092);
      for (const side of [-1, 1]) {
        ctx.fillRect(s + side * 0.82 - 0.11, 0.495, 0.22, 0.048);
      }
    }
  }
}

function paintHandles(ctx: Ctx, { github, x }: AircraftFinish, center: number, ink: string) {
  const paired = github.visible && x.visible;
  ctx.font = 'bold 100px Arial, sans-serif';
  const stacked =
    paired &&
    Math.max(ctx.measureText(github.text).width, ctx.measureText('@' + x.text).width) > 750;
  const dx = paired && !stacked ? 2.26 : 0;
  const dy = stacked ? 0.34 : 0;
  const width = dx ? 4.2 : 8.6;
  const height = stacked ? 0.52 : 0.67;
  sponsor(ctx, 'github', github, center - dx, -1.78 - dy, width, height, 'compact', ink);
  sponsor(ctx, 'x', x, center + dx, -1.78 + dy, width, height, 'compact', ink);
}

function paintBody(ctx: Ctx, finish: AircraftFinish, model: string, tag: string) {
  const { base, shadow, trim } = LIVERIES[finish.livery];
  ctx.fillStyle = ICE;
  ctx.fillRect(0, 0, 4096, 1024);
  const unit = 4096 / LENGTH;
  for (const port of [true, false]) {
    ctx.save();
    ctx.translate(port ? 0 : 4096, port ? 256 : 768);
    ctx.scale(port ? unit : -unit, 1024 / 13.6);
    ctx.beginPath();
    ctx.rect(0, -3.4, LENGTH, 6.8);
    ctx.clip();
    const branded = isBrandedLivery(finish.livery);
    if (branded) paintBrandedBody(ctx, finish.livery, port);
    else paintCustomBody(ctx, finish);
    accessPanels(ctx, port);
    if (!port) {
      ctx.translate(LENGTH, 0);
      ctx.scale(-1, 1);
    }
    const at = (s: number) => (port ? s : LENGTH - s);
    lettering(
      ctx,
      model,
      at(4.97),
      finish.livery === 'cathay-pacific' ? 0.51 : -0.13,
      1.76,
      0.245,
      branded ? '#334053' : shadow,
    );
    if (branded) {
      lettering(ctx, tag, at(57.15), 0.05, 2.28, 0.37, '#334053');
      const { livery } = finish;
      const ink = livery === 'qatar-airways' || livery === 'turkish-airlines' ? trim : shadow;
      paintHandles(ctx, finish, at(livery === 'airbus' ? 32.84 : 48.2), ink);
    } else {
      const light = finish.livery === 'bourget';
      emblem(ctx, finish.airline, at(14.94), -1.84, 2.54, 1.49, light ? shadow : base, trim);
      title(ctx, finish.airline, at(32.84), -1.815, 16.78, 1.135, shadow, trim);
      lettering(ctx, tag, at(57.23), 0.25, 2.55, 0.393, light ? shadow : ICE);
      sponsor(
        ctx,
        'github',
        finish.github,
        at(port ? 46.86 : 54.44),
        -1.703,
        6.75,
        0.955,
        'airliner',
        trim,
      );
      sponsor(ctx, 'x', finish.x, at(port ? 53.99 : 47.31), -1.703, 5.85, 0.955, 'airliner', trim);
    }
    ctx.restore();
  }
}

function airlinerFin(c: Ctx, finish: AircraftFinish) {
  const { base, shadow, stripe, trim, foil, motif } = LIVERIES[finish.livery];
  for (const port of [true, false]) {
    c.save();
    c.translate(port ? 0 : 2048, 1024);
    c.scale(port ? 1024 / 21 : -1024 / 21, -1024 / 11.2);
    c.beginPath();
    c.rect(0, 0, 21, 11.2);
    c.clip();
    if (isBrandedLivery(finish.livery)) {
      paintBrandedFin(c, finish.livery, port);
      c.restore();
      continue;
    }
    const navy = c.createLinearGradient(0, 0, 0, 11.2);
    navy.addColorStop(0, stripe);
    navy.addColorStop(1, shadow);
    c.fillStyle = navy;
    c.fillRect(0, 0, 21, 11.2);
    for (const [delta, ink] of [
      [0, trim],
      [0.095, foil],
      [0.48, base],
      [0.69, stripe],
      [0.77, base],
    ] as const) {
      c.beginPath();
      c.moveTo(0, -2);
      c.lineTo(1, 1 - delta);
      if (motif === 'chevron') {
        c.lineTo(14, 2.7 - delta);
        c.lineTo(22, 8 - delta);
      } else c.bezierCurveTo(16, 1.73 - delta, 15, 4 - delta, 22, 7.84 - delta);
      c.lineTo(22, -2);
      c.fillStyle = ink;
      c.fill();
    }
    c.fillStyle = foil;
    c.fillRect(0, 10.688, 21, 0.139);
    c.save();
    c.translate(15.31, 6.3);
    c.transform(port ? 1 : -1, 0, -0.75, -1, 0, 0);
    emblem(c, finish.airline, 0, 0, 3.04, 2.09, '#f9f8ec', foil);
    c.restore();
    c.restore();
  }
}

export function airlinerRig(model: string, tag: string): PaintRig {
  return {
    surfaces: new Map<string, Surface>([
      [
        'Skin',
        { width: 4096, height: 1024, draw: (ctx, finish) => paintBody(ctx, finish, model, tag) },
      ],
      ['Nacelle', { width: 512, height: 1024, draw: paintNacelle, field: 'paint' }],
      ['Wing', { width: 2048, height: 1024, draw: paintWing, field: 'paint' }],
      ['Fin', { width: 2048, height: 1024, draw: airlinerFin, field: 'airline' }],
      ['TrentMount', { width: 768, height: 384, draw: mount, field: 'paint' }],
    ]),
    accents: new Map([
      ['Ink', 'base'],
      ['Gold', 'foil'],
    ]),
  };
}
