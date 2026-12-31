import { LIVERIES, type AircraftFinish } from '@/config/liveries.catalog';
import { line, stains } from '../../panel-markings';

type Ctx = CanvasRenderingContext2D;
const RED = '#b71931';
const WHITE = '#f9f8f1';
const INK = '#222b36';

function inlet(ctx: Ctx, port: boolean) {
  ctx.save();
  ctx.translate(1.5, 0.815);
  if (!port) ctx.scale(-1, 1);
  ctx.beginPath();
  ctx.arc(0, 0, 0.082, 0, 2 * Math.PI);
  ctx.fillStyle = WHITE;
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(0, -0.042, 0.011, 0, 2 * Math.PI);
  ctx.fill();
  ctx.fillRect(-0.015, -0.026, 0.03, 0.042);
  for (const x of [-0.014, 0.003]) ctx.fillRect(x, 0.015, 0.011, 0.038);
  ctx.strokeStyle = RED;
  ctx.lineWidth = 0.013;
  ctx.beginPath();
  ctx.arc(0, 0, 0.069, 0, 2 * Math.PI);
  ctx.moveTo(-0.049, -0.049);
  ctx.lineTo(0.049, 0.049);
  ctx.stroke();
  ctx.restore();

  for (const [width, color] of [
    [0.038, WHITE],
    [0.024, RED],
  ] as const) {
    ctx.fillStyle = color;
    ctx.fillRect(1.9 - width / 2, 0.55, width, 1.24);
    ctx.fillRect(1.9 - width / 2, 1.88, width, 0.93);
  }
  ctx.beginPath();
  ctx.arc(1.984, 0.815, 0.047, Math.PI / 2, -Math.PI / 2);
  ctx.closePath();
  ctx.moveTo(2.01, 0.815);
  ctx.lineTo(2.108, 0.782);
  ctx.lineTo(2.108, 0.848);
  ctx.closePath();
  ctx.lineWidth = 0.013;
  ctx.strokeStyle = WHITE;
  ctx.stroke();
  ctx.fillStyle = RED;
  ctx.fill();
  ctx.fillStyle = WHITE;
  ctx.fillRect(1.971, 0.794, 0.062, 0.042);
}

function serviceMarks(ctx: Ctx, port: boolean) {
  ctx.fillStyle = WHITE;
  ctx.fillRect(1.49, 1.225, 0.115, 0.05);
  ctx.fillRect(1.442, 1.315, 0.067, 0.04);
  ctx.fillStyle = '#e3aa32';
  ctx.fillRect(1.57, 1.225, 0.035, 0.05);
  ctx.fillStyle = '#686e71';
  ctx.fillRect(1.505, 1.242, 0.05, 0.009);
  ctx.fillRect(1.452, 1.325, 0.013, 0.02);

  ctx.strokeStyle = 'rgba(104,114,126,.46)';
  ctx.lineWidth = 0.009;
  ctx.beginPath();
  ctx.roundRect(2.67, 1.38, 0.227, 0.083, 0.014);
  ctx.stroke();
  ctx.fillStyle = INK;
  for (const x of [2.67, 2.89]) ctx.fillRect(x, 1.39, 0.011, 0.062);
  if (!port) {
    ctx.beginPath();
    ctx.roundRect(2.56, -0.59, 0.35, 0.42, 0.048);
    ctx.stroke();
    ctx.fillStyle = '#81888c';
    for (const y of [-0.52, -0.28]) ctx.fillRect(2.56, y, 0.022, 0.047);
  }

  ctx.beginPath();
  ctx.arc(5.05, 0.165, 0.111, 0, 2 * Math.PI);
  ctx.stroke();
  for (const x of [5.42, 5.77]) {
    ctx.fillStyle = WHITE;
    ctx.fillRect(x - 0.034, 1.95, 0.068, 0.092);
    ctx.fillStyle = INK;
    ctx.fillRect(x - 0.007, 1.986, 0.014, 0.046);
    ctx.beginPath();
    ctx.moveTo(x, 1.96);
    ctx.lineTo(x - 0.021, 1.996);
    ctx.lineTo(x + 0.021, 1.996);
    ctx.fill();
  }
}

export function paintNacelle(ctx: Ctx, { livery }: AircraftFinish): void {
  ctx.save();
  ctx.fillStyle =
    livery === 'cathay-pacific'
      ? '#f3f6f5'
      : livery === 'qatar-airways'
        ? '#d3d6d9'
        : LIVERIES[livery].base;
  ctx.fillRect(0, 0, 512, 1024);
  for (const port of [true, false]) {
    ctx.save();
    ctx.translate(port ? 0 : 512, port ? 256 : 768);
    ctx.scale((port ? 512 : -512) / 6.31, 512 / (Math.PI * 1.94));
    ctx.beginPath();
    ctx.rect(0, -Math.PI * 0.97, 6.31, Math.PI * 1.94);
    ctx.clip();
    const shade = ctx.createLinearGradient(0, -3.05, 0, -2.38);
    shade.addColorStop(0, '#020b16bc');
    shade.addColorStop(1, '#020b1600');
    ctx.fillStyle = shade;
    ctx.fillRect(1.52, -3.05, 4.79, 0.67);
    for (const x of [1.65, 3.87, 4.26]) {
      ctx.setLineDash([0.013, 0.092]);
      line(ctx, x - 0.053, -3, x - 0.053, 3, 0.019, '#c0cad5b8');
      ctx.setLineDash([]);
    }
    for (const x of [1.31, 2.28, 3.12, 3.83, 4.27]) {
      line(ctx, x, 2.641, x + 0.083, 2.641, 0.154, '#050815b9');
      line(ctx, x, 2.63, x + 0.068, 2.63, 0.098, '#8493a6');
    }
    stains(ctx, port ? 761 : 1761, 6.31, 6, 128);
    inlet(ctx, port);
    serviceMarks(ctx, port);
    ctx.restore();
  }
  ctx.restore();
}
