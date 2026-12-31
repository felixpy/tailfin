import type { ShipId } from './spec';

type Painter = OffscreenCanvasRenderingContext2D;

export function deckTraffic(p: Painter, id: ShipId, exit: number) {
  let seed = { 'sky-gate': 143, corona: 827, nadir: 4409 }[id] + exit * 307;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const hand = exit % 2 ? -1 : 1;

  const turn = (x: number, y: number, angle: number, radius: number, sweep: number) => {
    p.save();
    p.translate(x, y);
    p.rotate(angle);
    for (let i = 0; i < 18; i++) {
      const offset = (random() - 0.5) * 0.068;
      const start = (random() - 0.65) * sweep;
      const end = start + (0.07 + random() ** 2 * 0.53) * sweep;
      p.globalAlpha = (1 - Math.abs(offset) * 24) * (0.14 + random() * 0.47);
      p.strokeStyle = i % 5 ? '#16181a' : '#ebe2cf';
      p.lineWidth = 0.004 + random() * 0.017;
      p.beginPath();
      p.arc(0, 0, radius + offset, start, end);
      p.stroke();
    }
    p.restore();
  };

  p.save();
  p.beginPath();
  p.rect(-0.832, 0.2, 1.664, 10.1);
  p.rect(1.403 * hand, 1.727, 0.247 * hand, 0.431);
  p.rect(-1.392 * hand, 6.86, -0.223 * hand, 0.24);
  p.clip();
  for (const [x, y, angle] of [
    [-0.24, 0.386, 1.12],
    [0.19, 0.469, 1.77],
    [-0.18, 5.07, 1.88],
    [0.23, 4.9, 1.48],
    [-0.15, 7.78, 1.06],
    [0.22, 9.41, -1.43],
    [-0.62, 9.28, 2.55],
  ] as const) {
    turn(
      x + random() * 0.082 - 0.041,
      y + random() * 0.09,
      angle + random() - 0.5,
      0.144 + random() * 0.057,
      0.76 + random() * 0.95,
    );
  }

  const catchX = 1.474 * hand;
  turn(catchX, 1.937, hand > 0 ? 0.11 : 3, 0.093, 1.64);
  turn(-1.499 * hand, 6.994, -1.43, 0.055, 1.79);

  p.globalCompositeOperation = 'destination-out';
  const polish = (x: number, y: number, w: number, h: number, angle: number, pressure: number) => {
    p.save();
    p.translate(x, y);
    p.rotate(angle);
    p.scale(w, h);
    const weight = p.createRadialGradient(0, 0, 0, 0, 0, 1);
    weight.addColorStop(0, '#000');
    weight.addColorStop(0.48, '#0007');
    weight.addColorStop(1, '#0000');
    p.globalAlpha = pressure;
    p.fillStyle = weight;
    p.fillRect(-1, -1, 2, 2);
    p.restore();
  };
  for (const s of [-1, 1]) {
    polish(0.175 * s, 0.597, 0.344, 0.401, s * 0.21, 0.59);
    polish(0.172 * s, 5.05, 0.325, 0.471, s * 0.174, 0.54);
    polish(0.211 * s, 9.52, 0.41, 0.83, s * 0.24, 0.39);
    for (let i = 0; i < 10; i++) {
      const y = 0.76 + i * 0.977 + 0.163 * s;
      polish(0.164 * s + random() * 0.085 - 0.047, y, 0.394, 1.18, random() * 0.22 - 0.11, 0.32);
    }
  }
  for (let i = 0; i < 27; i++) {
    const x = (i % 2 ? 1 : -1) * (0.08 + random() * 0.231);
    const y =
      i < 6 ? 0.48 + random() * 0.344 : i < 11 ? 4.97 + random() * 0.32 : 1.25 + random() * 8.29;
    polish(x, y, 0.068 + random() * 0.048, 0.179 + random() * 0.093, random() - 0.5, 0.33);
  }
  polish(-0.473, 9.28, 0.395, 0.268, -0.488, 0.48);
  polish(catchX + 0.061 * hand, 1.947, 0.107, 0.161, 0.137, 0.63);
  polish(-1.499 * hand, 6.994, 0.093, 0.095, 0.1, 0.55);
  p.restore();
}
