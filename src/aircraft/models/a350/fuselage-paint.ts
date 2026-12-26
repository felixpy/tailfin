import { LIVERIES, type LiveryId } from '@/config/liveries.catalog';
import { fillGlyph } from '../../felix-signature';

type Pen = CanvasRenderingContext2D;

function lettering(
  ctx: Pen,
  port: boolean,
  text: string,
  [x, y, width, height]: [number, number, number, number],
  ink: string,
  font = 'bold 100px Arial, sans-serif',
  spacing = 0,
  outline = false,
) {
  ctx.save();
  ctx.font = font;
  ctx.letterSpacing = `${spacing}px`;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  const bounds = ctx.measureText(text);
  const left = bounds.actualBoundingBoxLeft;
  const ascent = bounds.actualBoundingBoxAscent;
  const w = Math.max(1, left + bounds.actualBoundingBoxRight);
  const h = Math.max(1, ascent + bounds.actualBoundingBoxDescent);
  ctx.translate(x, y);
  ctx.scale(((port ? 1 : -1) * width) / w, height / h);
  if (outline) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.strokeText(text, left - w / 2, ascent - h / 2);
  } else {
    ctx.fillStyle = ink;
    ctx.fillText(text, left - w / 2, ascent - h / 2);
  }
  ctx.restore();
}

function house(ctx: Pen, port: boolean) {
  const { shadow, stripe, trim } = LIVERIES.airbus;
  ctx.fillStyle = trim;
  fillGlyph(ctx, 'M61.98 -3.65 C61.66 -.08 60.86 1.71 52.18 3.4 H62.7 L68.6 -3.65Z');
  ctx.fillStyle = stripe;
  fillGlyph(ctx, 'M61.98 -3.65 C61.66 -.08 61.12 1.71 54.43 3.4 H62.7 L68.6 -3.65Z');
  ctx.fillStyle = shadow;
  fillGlyph(ctx, 'M61.98 -3.65 C61.66 -.08 61.48 1.71 56.89 3.4 H62.7 L68.6 -3.65Z');
  const heavy = '900 100px "Arial Black", Arial, sans-serif';
  lettering(ctx, port, 'AIRBUS', [11.07, 0.47, 5.93, 0.86], stripe, heavy, -3);
  lettering(ctx, port, 'A350-1000', [18.2, 0.47, 7.72, 0.86], shadow, heavy, -3);
  lettering(ctx, port, 'XWB', [18.2, 1.68, 6.65, 0.98], '#879baf', heavy, -3, true);
  lettering(ctx, port, '1000', [49.64, -0.41, 11.9, 3.92], shadow, heavy, -3);
}

function cathay(ctx: Pen, port: boolean) {
  const { shadow, foil } = LIVERIES['cathay-pacific'];
  ctx.fillStyle = foil;
  fillGlyph(ctx, 'M-1 .75 Q2.1 .02 6.2 .02 H57 Q65 .02 73 -2 H75 V3.6 H-1Z');
  ctx.fillStyle = shadow;
  fillGlyph(
    ctx,
    'M4.51 -.26 Q4.81 -.23 4.98 -.09 Q5.44 -.33 6.04 -.51 Q5.43 -.24 4.92 .22 Q4.79 -.07 4.51 -.26Z',
  );
  lettering(
    ctx,
    port,
    'CATHAY PACIFIC',
    [15.11, -1.72, 13.48, 0.94],
    '#3f5155',
    '500 100px Arial, sans-serif',
    15,
  );
}

function delta(ctx: Pen, port: boolean) {
  const { base, shadow, stripe, trim, foil } = LIVERIES.delta;
  ctx.fillStyle = base;
  fillGlyph(ctx, 'M-.3 1.45 Q2.3 1.74 8 1.74 H43 C50 1.74 54 2.18 57.3 3.6 H-.3Z');
  ctx.fillStyle = trim;
  fillGlyph(ctx, 'M8.03 -1.41 L9.13 -2.54 10.23 -1.41 9.13 -1.72Z');
  ctx.fillStyle = stripe;
  fillGlyph(ctx, 'M9.13 -2.54 V-1.72 L10.23 -1.41Z M7.92 -1.28 9.13 -1.62 10.34 -1.28 9.13 -1.12Z');
  lettering(
    ctx,
    port,
    'DELTA',
    [14.68, -1.82, 7.62, 1.28],
    shadow,
    'bold 100px Arial, sans-serif',
    15,
  );
  ctx.save();
  ctx.translate(57.58, -1.63);
  ctx.scale(0.79, 0.416);
  ctx.fillStyle = foil;
  ctx.fillRect(0, 0, 1, 1);
  ctx.fillStyle = stripe;
  for (let j = 0; j < 13; j += 2) ctx.fillRect(0, j / 13, 1, 1 / 13);
  ctx.fillStyle = shadow;
  ctx.fillRect(0, 0, 0.4, 7 / 13);
  ctx.fillStyle = foil;
  for (let row = 0; row < 9; row++) {
    for (let col = row % 2; col < 11; col += 2) {
      ctx.fillRect((col + 0.78) / 30, (row + 0.6) / 18.6, 0.014, 0.032);
    }
  }
  ctx.restore();
}

function lufthansa(ctx: Pen, port: boolean) {
  const { shadow, trim } = LIVERIES.lufthansa;
  ctx.fillStyle = shadow;
  fillGlyph(
    ctx,
    'M62.21 -3.6 L70.15 -3.6 L71.82 -.8 73 3.6 H57.7 C59.73 1.48 60.85 -.12 62.21 -3.6Z',
  );
  lettering(
    ctx,
    port,
    'Lufthansa',
    [13.18, -1.81, 9.72, 1.24],
    shadow,
    'bold 100px Arial, sans-serif',
    -2,
  );
  ctx.fillStyle = trim;
  ctx.fillRect(6.52, -2.12, 0.6, 0.23);
  ctx.fillStyle = '#121c22';
  ctx.fillRect(57.69, -1.68, 0.75, 0.15);
  ctx.fillStyle = '#cf2527';
  ctx.fillRect(57.69, -1.53, 0.75, 0.15);
  ctx.fillStyle = trim;
  ctx.fillRect(57.69, -1.38, 0.75, 0.15);
}

function qatar(ctx: Pen, port: boolean) {
  const { trim, shadow, foil } = LIVERIES['qatar-airways'];
  ctx.fillStyle = shadow;
  ctx.fillRect(-1, -3.6, 76, 7.2);
  ctx.fillStyle = foil;
  fillGlyph(ctx, 'M-1 1.04 Q3 .75 7 .75 H56 Q64 .75 72 -1 H75 V3.6 H-1Z');
  lettering(
    ctx,
    port,
    'QATAR',
    [15.07, -0.87, 13.49, 2.76],
    trim,
    'bold 100px "Times New Roman", serif',
    -2,
  );
  lettering(ctx, port, 'القطرية', [28.22, -1.83, 7.5, 1.32], trim, 'bold 100px Arial, sans-serif');
  ctx.fillStyle = trim;
  ctx.fillRect(56.49, -1.64, 0.99, 0.39);
  ctx.fillStyle = foil;
  ctx.beginPath();
  ctx.moveTo(56.49, -1.64);
  ctx.lineTo(56.78, -1.64);
  for (let tooth = 0; tooth < 9; tooth++) {
    ctx.lineTo(56.87, -1.64 + ((tooth + 0.5) * 0.39) / 9);
    ctx.lineTo(56.78, -1.64 + ((tooth + 1) * 0.39) / 9);
  }
  ctx.lineTo(56.49, -1.25);
  ctx.fill();
}

function turkish(ctx: Pen, port: boolean) {
  const { shadow, trim, foil } = LIVERIES['turkish-airlines'];
  ctx.fillStyle = '#d9e0e5';
  fillGlyph(
    ctx,
    'M41.3 2.47 C46 2.58 50.51 .16 54.52 -2.08 C53.48 -1.39 51.09 1.14 49.03 1.76 Q46.12 2.66 41.3 2.47Z M48.14 2.38 C51.06 1.59 53.16 -.95 57.71 -1.75 Q54.61 0 53.94 .9 Q51.58 2.56 48.14 2.38Z M49.84 2.61 Q52.97 2.37 54.89 .57 Q56.54 -.54 58.42 -.22 Q56.03 -.01 54.83 1.36 Q53.01 2.84 49.84 2.61Z',
  );
  lettering(
    ctx,
    port,
    'TURKISH AIRLINES',
    [15.16, -1.76, 14, 1.15],
    trim,
    'bold 100px Arial, sans-serif',
    1.8,
  );
  ctx.save();
  ctx.translate(24.56, -1.99);
  ctx.scale(0.63, 0.63);
  ctx.fillStyle = shadow;
  ctx.fillRect(0, 0, 1.5, 1);
  ctx.fillStyle = foil;
  ctx.beginPath();
  ctx.arc(0.5, 0.5, 0.25, 0, 2 * Math.PI);
  ctx.fill();
  ctx.fillStyle = shadow;
  ctx.beginPath();
  ctx.arc(0.563, 0.5, 0.2, 0, 2 * Math.PI);
  ctx.fill();
  ctx.fillStyle = foil;
  fillGlyph(
    ctx,
    'M.77 .5 L.86 .47 .86 .38 .92 .457 1 .427 .95 .5 1 .573 .92 .543 .86 .62 .86 .53Z',
  );
  ctx.restore();
}

const schemes = {
  airbus: house,
  'cathay-pacific': cathay,
  delta,
  lufthansa,
  'qatar-airways': qatar,
  'turkish-airlines': turkish,
} satisfies Partial<Record<LiveryId, (ctx: Pen, port: boolean) => void>>;

export type BrandedLiveryId = keyof typeof schemes;

export function isBrandedLivery(id: LiveryId): id is BrandedLiveryId {
  return Object.hasOwn(schemes, id);
}

export function paintBrandedBody(ctx: Pen, id: BrandedLiveryId, port: boolean): void {
  ctx.save();
  schemes[id](ctx, port);
  ctx.restore();
}
