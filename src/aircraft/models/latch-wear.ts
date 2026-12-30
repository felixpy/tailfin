import { line } from '../panel-markings';

export function latchWear(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  c.save();
  c.translate(x, y);
  c.scale(width, height);
  c.rotate(width > 0 ? -0.17 : 0.11);
  const rub = c.createRadialGradient(0.13, 0.18, 0, 0.18, 0.26, 0.78);
  rub.addColorStop(0, '#553f3254');
  rub.addColorStop(0.45, '#72553a29');
  rub.addColorStop(1, '#79573700');
  c.fillStyle = rub;
  c.fillRect(-0.9, -0.5, 2, 1.6);
  c.lineCap = 'round';
  line(c, -0.32, 0.19, -0.07, 0.28, 0.047, '#f3ece4a8');
  line(c, 0.04, 0.26, 0.23, 0.245, 0.044, '#5e493a82');
  line(c, 0.15, 0.31, 0.51, 0.21, 0.055, '#e4e1d5aa');
  c.restore();
}
