import { LIVERIES } from '@/config/liveries.catalog';
import type { BrandedLiveryId } from './fuselage-paint';
import { fillGlyph } from '../../felix-signature';

type Pen = CanvasRenderingContext2D;

function house(ctx: Pen, port: boolean) {
  const { base, stripe, trim, foil } = LIVERIES.airbus;
  ctx.fillStyle = base;
  fillGlyph(ctx, 'M65 0L67.6 2.6L71.4 6.35H75V0Z');
  const blue = ctx.createLinearGradient(66.5, 6, 71, 12);
  blue.addColorStop(0, stripe);
  blue.addColorStop(0.55, trim);
  blue.addColorStop(1, foil);
  ctx.fillStyle = blue;
  for (let band = 0; band < 4; band++) {
    const h = 9.36 - band * 1.16;
    ctx.globalAlpha = 0.91 - band * 0.106;
    ctx.beginPath();
    ctx.moveTo(71.33, 12.4);
    ctx.bezierCurveTo(71.18 + band * 0.56, 10.62, 68, h + 0.03, 64.1, h + 0.21);
    ctx.lineTo(64.1, h - 0.43);
    ctx.bezierCurveTo(68.23, h - 0.47, 71.49 + band * 0.56, 10.55, 71.33, 12.4);
    ctx.fill();
  }
  ctx.fillStyle = foil;
  for (let band = 0; band < 3; band++) {
    const h = 7.52 - band * 1.17;
    ctx.globalAlpha = 0.39 - band * 0.085;
    ctx.beginPath();
    ctx.moveTo(66.3, 11.8);
    ctx.bezierCurveTo(66.2 - band, 9.4, 68, h + 0.17, 74, h + 0.47);
    ctx.lineTo(74, h - 0.18);
    ctx.bezierCurveTo(67.8, h - 0.68, 65.36 - band, 9.24, 66.3, 11.8);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = base;
  ctx.translate(65.9, 3.19);
  ctx.scale(port ? 0.108 : -0.108, 0.122);
  ctx.translate(-19.2, 0);
  fillGlyph(ctx, 'M0 0L4.21 10H6.68L10.86 0H8.15L5.37 7.25L3.73 3.02H6.14L6.89 1.14H3.01L2.56 0Z');
  fillGlyph(
    ctx,
    `M11.1 9.56Q12.98 10.17 15.54 10.17C19.98 10.17 20.86 6.58 18.32 5.16
    C21.38 3.92 20.45 -.15 15.53 -.15Q12.86 -.15 11.04 .53V2.65Q12.96 1.96 15.16 1.96
    Q17.45 1.96 17.45 3.12Q17.45 4.18 15.38 4.18H12.45V6.12H15.56
    Q17.14 6.12 17.14 7.07Q17.14 8.04 15.13 8.04Q13.43 8.04 11.1 7.46Z`,
  );
  fillGlyph(
    ctx,
    `M21.23 10H29.04V7.85H23.56V6.27H25.71C30.95 6.27 30.82 -.15 25.1 -.15
    Q22.82 -.15 20.78 .49V2.68Q22.72 1.96 24.93 1.96C27.78 1.96 27.98 4.26 25.17 4.26H21.23Z`,
  );
  ctx.lineWidth = 2.23;
  ctx.strokeStyle = base;
  ctx.beginPath();
  ctx.ellipse(34.77, 5, 3.62, 4.04, 0, 0, 2 * Math.PI);
  ctx.stroke();
}

function brushwing(ctx: Pen) {
  ctx.fillStyle = LIVERIES['cathay-pacific'].base;
  fillGlyph(
    ctx,
    'M70.72 10.99C70.56 8.67 68.39 5.73 65.13 5.62Q64.57 5.44 65.42 4.95Q67.23 3.61 70.58 3.08L67.66 4.47C69.98 5.56 71.5 8.93 70.72 10.99Z',
  );
  for (let i = 0; i < 6; i++) {
    const x = 70.55 - i * 0.12;
    const y = 10.82 - i * 0.32;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x - 0.04, 7.73 - i * 0.13, 67.87, 5.79);
    ctx.quadraticCurveTo(x + 0.16, 7.78 - i * 0.13, x, y);
    ctx.fill();
  }
}

function delta(ctx: Pen) {
  const { stripe, trim } = LIVERIES.delta;
  ctx.fillStyle = stripe;
  fillGlyph(
    ctx,
    'M64.37 9.38L69.22 6.72L68.39 1.56H67.77ZM68.86 1.71L69.77 6.02L73.62 7.9L71.07 2.07Z',
  );
  ctx.fillStyle = trim;
  fillGlyph(ctx, 'M64.37 9.38H73.01L72.24 8.44L69.22 6.72ZM69.77 6.02L73.62 7.9L72.98 4.27Z');
}

function roundel(ctx: Pen, x: number, y: number, radius: number, width: number, ink: string) {
  ctx.translate(x, y);
  ctx.scale(radius, radius);
  ctx.fillStyle = ink;
  ctx.strokeStyle = ink;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, 2 * Math.PI);
  ctx.stroke();
}

function crane(ctx: Pen) {
  roundel(ctx, 68.1, 5.48, 2.18, 0.061, LIVERIES.lufthansa.foil);
  fillGlyph(
    ctx,
    `M-.874 .297L-.713 .292L-.686 .318Q-.371 .069 -.223 .08C-.021 .093 -.046 .323 .223 .338
    Q.495 .348 .856 .26L.816 .205Q.572 .26 .307 .238L.267 .179Q.488 .194 .78 .142
    L.731 .084Q.449 .126 .221 .106L.169 .052Q.415 .069 .677 .025L.615 -.028
    Q.286 .008 .041 -.059Q.324 -.235 .61 -.293L.508 -.363Q.184 -.333 -.225 -.061L-.745 .21Z`,
  );
}

function wildGoose(ctx: Pen) {
  roundel(ctx, 67.86, 5.17, 2.33, 0.114, LIVERIES['turkish-airlines'].foil);
  fillGlyph(
    ctx,
    'M-.99 -.09Q-.51 -.138 -.223 -.047C-.48 .304 -.207 .761 .464 .935C.039 .545 .074 -.16 .9 -.39Q.147 -.264 -.99 -.09Z',
  );
}

function oryx(ctx: Pen) {
  const { stripe, trim } = LIVERIES['qatar-airways'];
  ctx.fillStyle = stripe;
  for (let i = 0; i < 14; i++) {
    const y = 2.98 + 0.51 * i;
    ctx.beginPath();
    ctx.moveTo(61.7 + i * 0.53, y);
    ctx.lineTo(74, y + 0.056);
    ctx.lineTo(74, y - 0.082);
    ctx.fill();
  }
  ctx.fillStyle = trim;
  fillGlyph(
    ctx,
    `M63.95 3.69Q64 4.12 64.79 5.11L65.46 5.97Q65.53 6.29 66.42 6.92
    Q69.33 9.96 74.16 11.79L74.16 11.32Q70.05 9.41 67.78 7.13
    Q70.73 9.09 74 10.07L74 9.57Q70.87 8.5 68.74 7.02
    Q70.1 7.35 71.92 7.11L69.18 6.57Q70.28 5.89 72 5.89
    L72 5.08L69.54 4.91L71.78 4.54L71.41 4.14L69.11 3.92L71.25 3.73
    L71.28 1.9L68.5 2.03Q67.83 3.6 66.11 3.6Q66.82 3.86 67.9 3.56
    Q66.88 4.29 66.96 6.15Q66.58 5.59 66.28 5.47L66.38 5.93
    C65.93 5.19 65.62 3.51 64.85 3.08Q64.26 3.08 63.95 3.69Z
    M65.53 5.53Q65.73 5.92 66.19 5.99Q65.94 5.65 65.53 5.53Z
    M64.19 3.77Q64.29 3.93 64.5 3.97Q64.41 3.77 64.19 3.77Z`,
  );
}

const designs = {
  airbus: house,
  'cathay-pacific': brushwing,
  delta,
  lufthansa: crane,
  'qatar-airways': oryx,
  'turkish-airlines': wildGoose,
} satisfies Record<BrandedLiveryId, (ctx: Pen, port: boolean) => void>;

function cap(ctx: Pen) {
  ctx.strokeStyle = 'rgba(12, 17, 28, .31)';
  ctx.lineWidth = 0.02;
  ctx.beginPath();
  ctx.moveTo(69.9, 11.58);
  ctx.lineTo(74, 11.58);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(246, 248, 252, .31)';
  ctx.lineWidth = 0.012;
  ctx.beginPath();
  ctx.moveTo(69.9, 11.56);
  ctx.lineTo(74, 11.56);
  ctx.roundRect(71.39, 11.03, 0.22, 0.15, 0.04);
  ctx.stroke();
}

export function paintBrandedFin(ctx: Pen, id: BrandedLiveryId, port: boolean): void {
  ctx.save();
  ctx.fillStyle = LIVERIES[id].shadow;
  ctx.fillRect(0, 0, 21, 11.2);
  ctx.translate(-53, -1.2);
  ctx.save();
  designs[id](ctx, port);
  ctx.restore();
  cap(ctx);
  ctx.restore();
}
