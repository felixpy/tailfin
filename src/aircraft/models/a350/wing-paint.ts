import { LIVERIES, type AircraftFinish } from '@/config/liveries.catalog';
import { isBrandedLivery } from './fuselage-paint';

export function paintWing(ctx: CanvasRenderingContext2D, { livery }: AircraftFinish) {
  const { base, shadow, foil, trim } = LIVERIES[livery];
  const span = 2048 / 32.5;
  const coat = ctx.createLinearGradient(0, 0, 0, 1024);
  coat.addColorStop(0, '#d8dfe4');
  coat.addColorStop(0.14, '#f1f4f6');
  coat.addColorStop(0.18, '#e1e7ea');
  coat.addColorStop(0.59, '#e8edef');
  coat.addColorStop(0.62, '#f3f5f6');
  coat.addColorStop(1, '#e2e7ea');
  ctx.fillStyle = coat;
  ctx.fillRect(0, 0, 2048, 1024);
  const line = (ink: string, thickness: number, ...points: [number, number][]) => {
    ctx.strokeStyle = ink;
    ctx.lineWidth = thickness;
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x * span, y * 1024);
    ctx.stroke();
  };
  const join = 'rgba(68,83,96,.46)';
  line(join, 1.6, [3.6, 0.155], [12, 0.155], [26, 0.192], [29.49, 0.212]);
  line(join, 1.3, [3.6, 0.604], [10.5, 0.608], [19.85, 0.59], [28.9, 0.56]);
  for (const x of [
    5.2, 7.86, 10.5, 12.75, 14.85, 17.02, 18.88, 20.4, 21.85, 23.2, 24.4, 25.6, 26.7, 27.7, 28.62,
  ]) {
    const u = Math.max(0, (x - 10.5) / 19);
    const leading = 0.155 + 0.055 * u;
    const trailing = 0.606 - 0.045 * u;
    line('rgba(96,111,123,.31)', 1.1, [x, leading], [x, trailing]);
    ctx.fillStyle = 'rgba(84,98,110,.41)';
    for (let y = leading + 0.014; y < trailing - 0.005; y += 0.017 + u * 0.017)
      ctx.fillRect(x * span + 3, y * 1024, 1.4, 1.9);
  }
  const border = '#657481';
  line(border, 2.7, [3.55, 0.204], [10.5, 0.204], [18.24, 0.23], [18.24, 0.556], [3.55, 0.557]);
  for (const x of [6.22, 8.6, 11.27, 13.24, 15.58, 17.37]) {
    ctx.beginPath();
    ctx.ellipse(x * span, 476, 12.2, (x - 2) * 1.3 + 13, 0, 0, 2 * Math.PI);
    ctx.lineWidth = 1.15;
    ctx.strokeStyle = join;
    ctx.stroke();
    ctx.fillStyle = '#8d999f';
    ctx.fillRect(x * span - 4.7, 475, 9.4, 2.2);
  }
  const branded = isBrandedLivery(livery);
  ctx.fillStyle = !branded ? base : livery === 'qatar-airways' ? trim : shadow;
  ctx.beginPath();
  ctx.moveTo(29.5 * span, 0);
  ctx.lineTo(30.15 * span, 1024);
  ctx.lineTo(2048, 1024);
  ctx.lineTo(2048, 0);
  ctx.fill();
  if (!branded) {
    line(trim, 19, [29.18, 0], [29.83, 1]);
    line(foil, 6, [29.39, 0], [30.04, 1]);
  }
}
