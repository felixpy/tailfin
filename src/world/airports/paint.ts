import * as THREE from 'three/webgpu';
import type { RunwaySite } from './strip';

export const plan = { parts: 4, left: 36, right: 64, gutter: 6 } as const;
type Canvas = CanvasRenderingContext2D;
type Point = readonly [number, number];

const exits: readonly (readonly Point[])[] = [
  [
    [0, 628],
    [2, 614],
    [6, 607],
    [12, 601],
    [15, 599],
    [21, 597],
    [112, 598],
  ],
  [
    [0, 2215],
    [0, 2241],
    [3, 2307],
    [10, 2354],
    [16, 2386],
    [23, 2409],
    [31, 2436],
    [44, 2468],
    [58, 2499],
    [76, 2534],
  ],
  [
    [0, 2553],
    [0, 2582],
    [2, 2612],
    [7, 2642],
    [13, 2673],
    [21, 2704],
    [31, 2735],
    [44, 2766],
    [58, 2797],
    [74, 2828],
  ],
  [
    [0, 3130],
    [0, 3149],
    [5, 3169],
    [13, 3190],
    [24, 3209],
    [34, 3222],
    [49, 3239],
    [89, 3274],
  ],
  [
    [0, 3289],
    [89, 3289],
  ],
];

function curve(ctx: Canvas, points: readonly Point[]) {
  const first = points[0]!,
    last = points.at(-1)!;
  ctx.beginPath();
  ctx.moveTo(...first);
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i]!,
      [u, v] = points[i + 1]!;
    ctx.quadraticCurveTo(x, y, (x + u) / 2, (y + v) / 2);
  }
  ctx.lineTo(...last);
}

const paint = '#e1ded1';
function pavement(c: Canvas, site: RunwaySite, lo: number, hi: number) {
  for (const points of exits) {
    curve(c, points);
    for (const [width, color] of [
      [29, '#545351'],
      [23, '#696765'],
      [22, '#d2b447'],
      [21.2, '#797977'],
    ] as const) {
      c.lineWidth = width;
      c.strokeStyle = color;
      c.stroke();
    }
  }
  const half = site.width / 2;
  c.fillStyle = '#a8a39b';
  c.fillRect(-half, 0, site.width, site.length);
  const asphalt = site.asphaltWidth / 2;
  const step = (half - asphalt) / 5;
  for (const sign of [-1, 1]) {
    c.save();
    c.scale(sign, 1);
    for (let i = 0; i < 5; i++) {
      const x = asphalt + i * step;
      c.fillStyle = '#514f4c';
      c.fillRect(x, 0, 0.068, site.length);
      for (let j = Math.max(0, Math.floor(lo / 6) * 6); j < Math.min(site.length, hi); j += 6) {
        const s = Math.sin(i * 39.7 + j * 1.711 + sign) * Math.cos(i * 0.2 - j * 0.9);
        c.fillStyle = s > 0 ? 'rgba(255,255,245,.021)' : 'rgba(20,16,9,.027)';
        c.fillRect(x, j, step, 6);
        c.fillStyle = 'rgba(33,29,21,.39)';
        c.fillRect(x, j, step, 0.075);
      }
    }
    c.restore();
  }
  c.fillStyle = '#6c6a67';
  c.fillRect(-asphalt, 0, site.asphaltWidth, site.length);
  for (const x of [-7.5, -3.75, 0, 3.75, 7.5]) {
    c.fillStyle = '#5c5a58';
    c.fillRect(x, 0, 0.25, site.length);
  }
}

const glyphs: Record<string, readonly Point[]> = {
  1: [
    [0, 24],
    [5, 30],
    [7, 30],
    [7, 0],
    [4, 0],
    [4, 23],
    [0, 19],
  ],
  2: [
    [0, 22],
    [0, 27],
    [2, 30],
    [7, 30],
    [9, 27],
    [9, 18],
    [3, 9],
    [3, 3],
    [9, 3],
    [9, 0],
    [0, 0],
    [0, 10],
    [6, 19],
    [6, 27],
    [3, 27],
    [3, 22],
  ],
  3: [
    [0, 30],
    [7, 30],
    [9, 27],
    [9, 18],
    [7, 15],
    [9, 12],
    [9, 3],
    [7, 0],
    [0, 0],
    [0, 3],
    [6, 3],
    [6, 13.5],
    [2, 13.5],
    [2, 16.5],
    [6, 16.5],
    [6, 27],
    [0, 27],
  ],
  4: [
    [0, 14],
    [5, 30],
    [8, 30],
    [8, 12],
    [10, 12],
    [10, 9],
    [8, 9],
    [8, 0],
    [5, 0],
    [5, 9],
    [0, 9],
    [0, 14],
    [2, 12],
    [5, 12],
    [5, 23],
    [2, 12],
  ],
};
function label(c: Canvas, n: string, x: number) {
  c.beginPath();
  for (const [u, v] of glyphs[n]!) c.lineTo(x + u, 48 + v);
  c.closePath();
  c.fill('evenodd');
}

function threshold(c: Canvas, name: '14' | '32') {
  c.fillStyle = paint;
  for (const sign of [-1, 1]) {
    c.save();
    c.scale(sign, 1);
    for (let i = 0; i < 8; i++) c.fillRect(1.7 + 3.4 * i, 6, 1.7, 30);
    if (name === '14') {
      c.fillRect(9, 400, 6, 55);
      for (const at of [150, 300, 600, 750, 900]) {
        const bars = at < 400 ? 3 : at === 600 ? 2 : 1;
        for (let i = 0; i < bars; i++) c.fillRect(9 + 3 * i, at, 1.8, 22.5);
      }
    }
    c.restore();
  }
  label(c, name[0]!, -10.5);
  label(c, name[1]!, 1.5);
}

function markings(c: Canvas, site: RunwaySite) {
  const t = site.thresholdOffset;
  c.fillStyle = paint;
  c.fillRect(-30, t - 1.8, 60, 1.8);
  c.fillRect(-30, t, 0.9, site.length - t);
  c.fillRect(29.1, t, 0.9, site.length - t);
  for (let y = t + 90; y <= site.length - 118; y += 60) c.fillRect(-0.45, y, 0.9, 30);
  c.save();
  c.translate(0, t);
  threshold(c, '14');
  c.restore();
  c.save();
  c.translate(0, site.length);
  c.scale(-1, -1);
  threshold(c, '32');
  c.restore();
  for (const y of [52, 103, t - 5]) {
    c.strokeStyle = paint;
    c.lineWidth = 1.1;
    if (y < t - 5) c.fillRect(-0.45, y - 35, 0.9, 32);
    for (const x of y === t - 5 ? [-21, -7, 7, 21] : [0]) {
      c.beginPath();
      c.moveTo(x - 3.4, y - 11);
      c.lineTo(x, y);
      c.lineTo(x + 3.4, y - 11);
      c.stroke();
    }
  }
  for (const points of exits) {
    curve(c, points);
    c.lineWidth = 0.52;
    c.strokeStyle = '#46433a';
    c.stroke();
    c.lineWidth = 0.28;
    c.strokeStyle = '#e2ba4a';
    c.stroke();
  }
}

function rubber(c: Canvas, site: RunwaySite) {
  let seed = 2241;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 430; i++) {
    const start = site.thresholdOffset + 110 + 430 * (random() + random());
    const run = 65 + random() * 465;
    const axle = 2.25 + random() * 3.9;
    const drift = (random() - 0.5) * 3;
    c.lineWidth = 0.21 + random() * 0.34;
    c.strokeStyle = 'rgba(19,15,12,' + (0.029 + random() * 0.062) + ')';
    for (const side of [-1, 1]) {
      const x = axle * side + drift;
      c.beginPath();
      c.moveTo(x, start);
      c.lineTo(x + drift * 0.27, start + run);
      c.stroke();
    }
  }
}

export function paintApron(site: RunwaySite) {
  const canvas = document.createElement('canvas');
  const { parts, left, right, gutter } = plan;
  const segment = site.length / parts;
  const ppm = 4;
  canvas.width = parts * (left + right) * ppm;
  canvas.height = (segment + 2 * gutter) * ppm;
  const c = canvas.getContext('2d');
  if (c)
    for (let i = 0; i < parts; i++) {
      c.save();
      c.scale(ppm, ppm);
      c.translate(i * (left + right) + left, gutter - i * segment);
      c.beginPath();
      c.rect(-left, i * segment - gutter, left + right, segment + 2 * gutter);
      c.clip();
      pavement(c, site, i * segment - gutter, (i + 1) * segment + gutter);
      markings(c, site);
      if (i < 2) rubber(c, site);
      c.restore();
    }
  const texture = new THREE.CanvasTexture(canvas);
  texture.name = site.ident + ' pavement plan';
  texture.flipY = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 16;
  return texture;
}
