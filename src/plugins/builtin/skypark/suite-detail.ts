import { atlasAngle } from './suite-atlas';

type Sheet = CanvasRenderingContext2D;

function seed(initial: number) {
  let state = initial;
  return () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
}

export function venation(c: Sheet) {
  const rand = seed(3174);
  const wash = c.createLinearGradient(0, 0, 256, 91);
  for (const [at, hue] of [
    [0, '#90af95'],
    [0.24, '#80ab87'],
    [0.49, '#6f9e7c'],
    [0.53, '#7aaa84'],
    [0.8, '#90b48c'],
    [1, '#9aad8d'],
  ] as const)
    wash.addColorStop(at, hue);
  c.fillStyle = wash;
  c.fillRect(0, 0, 256, 512);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const y = i * 52 - 20 + side * 7;
      const length = 132 * (1 - 0.47 * (i / 8) ** 2);
      const bend = 21 + 38 * rand();
      const line = (offset: number, scale: number, color: string) => {
        c.beginPath();
        c.moveTo(128, y + offset);
        c.bezierCurveTo(
          128 + side * bend,
          y + 54 + offset,
          128 + 91 * side,
          y + 58 + offset,
          128 + side * length,
          y + 139 + offset,
        );
        c.strokeStyle = color;
        c.lineWidth = scale;
        c.stroke();
      };
      line(3.5, 5.4, '#2451333a');
      line(0, 2.8, '#b0b56a66');
      for (let branch = 1; branch <= 12; branch++) {
        line(4 * branch, 0.9, rand() < 0.49 ? '#b0b56a2c' : '#30442a1f');
      }
    }
  }
  c.fillStyle = '#c1be84be';
  c.beginPath();
  c.moveTo(124, 0);
  c.lineTo(131, 0);
  c.lineTo(128, 499);
  c.fill();
  for (let i = 0; i < 4310; i++) {
    const r = rand() ** 5;
    c.fillStyle = i % 4 ? '#273d2514' : '#eee4a424';
    c.beginPath();
    c.ellipse(
      256 * rand(),
      512 * rand(),
      0.8 + 2.1 * r,
      0.55 + 4 * r,
      rand() - 0.5,
      0,
      Math.PI * 2,
    );
    c.fill();
  }
}

export function infusion(c: Sheet) {
  const rand = seed(11283);
  c.translate(128, 128);
  const wash = c.createRadialGradient(-22, 19, 0, 0, 0, 124);
  for (const [at, hue] of [
    [0, '#522812'],
    [0.61, '#50230e'],
    [0.87, '#441808'],
    [0.96, '#351308'],
    [1, '#a5723c'],
  ] as const)
    wash.addColorStop(at, hue);
  c.fillStyle = wash;
  c.fillRect(-128, -128, 256, 256);
  for (let cluster = 0; cluster < 17; cluster++) {
    const arc = rand() * Math.PI * 2;
    const size = 0.03 + rand() ** 3 * 0.24;
    const count = 5 + 160 * size;
    for (let j = 0; j < count; j++) {
      const theta = arc + size * rand();
      const radius = 121 - rand() ** 3 * (2 + 69 * size);
      const x = radius * Math.sin(theta),
        y = radius * Math.cos(theta);
      const diameter = 0.51 + rand() ** 3 * 2.14;
      c.strokeStyle = '#f1b067aa';
      c.fillStyle = '#602310';
      c.lineWidth = 0.71;
      c.beginPath();
      c.arc(x, y, diameter, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.fillStyle = '#f3d7acce';
      c.fillRect(x - diameter * 0.64, y - diameter * 0.43, diameter * 0.49, diameter * 0.4);
    }
  }
}

export function underBook(c: Sheet) {
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, 256, 512);
  c.translate(128, 256);
  c.scale(250 / 0.694, 506 / 0.694);
  c.rotate(-atlasAngle);
  for (let i = 24; i >= 0; i--) {
    const d = i * 0.00146;
    c.fillStyle = 'rgba(40, 22, 9, ' + 0.166 * Math.exp(-i * 0.157) + ')';
    c.beginPath();
    c.roundRect(-0.2095 - d, -0.144 - d, 0.419 + 2 * d, 0.288 + 2 * d, 0.003 + d);
    c.fill();
  }
}

export function azimuth(c: Sheet) {
  c.fillStyle = '#1e2a32';
  c.fillRect(0, 0, 256, 512);
  c.font = 'bold 19px Arial, sans-serif';
  c.textAlign = 'center';
  for (let quarter = 0; quarter < 4; quarter++) {
    c.save();
    c.translate(57 + quarter * 64, 8);
    c.rotate(Math.PI / 2);
    for (let d = 0; d <= 90; d++) {
      const major = d % 10 === 5;
      const x = (d * 496) / 90;
      c.fillStyle = major ? '#eabd7f' : '#dfded2';
      c.fillRect(x - (major ? 1.39 : 0.83), 0, major ? 2.78 : 1.66, major ? 19 : d % 5 ? 6 : 13);
      if (major) c.fillText(String(quarter * 90 + d - 5), x, 43);
    }
    c.restore();
  }
}
