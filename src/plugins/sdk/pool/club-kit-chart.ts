import { patch } from './furniture-parts';
import * as T from 'three/webgpu';
import { withBaseUrl } from '@engine/core/asset-url';
import type { VehicleContext } from '../index';
import { type Finish, type Piece, type Point } from './club-kit-parts';

type Ink = OffscreenCanvasRenderingContext2D;
const paper: Finish = [0xece6cf, 0.708];
const width = 0.354,
  depth = 0.228;

function route(p: Ink) {
  p.save();
  p.translate(404, 42);
  p.beginPath();
  p.rect(0, 0, 348, 429);
  p.clip();
  p.fillStyle = '#e7dfc1';
  p.fillRect(0, 0, 348, 429);
  for (const [x, y, angle] of [
    [33, 248, -0.3],
    [136, 321, 0.4],
    [233, 351, 0.02],
    [344, 251, -0.6],
    [231, 92, 0.62],
    [44, 16, -0.85],
  ] as const) {
    p.save();
    p.translate(x, y);
    p.rotate(angle);
    for (let i = 30; i >= 1; i--) {
      p.beginPath();
      for (let j = 0; j < 96; j++) {
        const a = (Math.PI * j) / 48;
        const r =
          4 *
          i *
          (1 +
            0.083 * Math.cos(4 * a + i * 0.061) +
            0.069 * Math.cos(7 * a - 2.3) +
            0.024 * Math.sin(19 * a));
        p.lineTo(r * 0.654 * Math.cos(a), r * Math.sin(a));
      }
      p.closePath();
      p.strokeStyle = i % 5 === 0 ? '#90886e' : '#b9aa8c';
      p.lineWidth = i % 5 === 0 ? 1 : 0.56;
      p.stroke();
      if (i === 30 || i === 23 || i === 14 || i === 8) {
        p.fillStyle = i === 30 ? '#acc3a896' : i === 23 ? '#a4947833' : '#fbf7e785';
        p.fill();
      }
    }
    p.restore();
  }
  p.strokeStyle = '#6295a2';
  p.lineWidth = 2.5;
  p.stroke(
    new Path2D(
      'M 0 157 L 75 134 L 114 126 L 150 117 M 109 132 Q 125 174 138 202 L 131 254 L 147 280 M 138 202 Q 223 272 266 254',
    ),
  );
  p.fillStyle = '#70a9b3';
  p.beginPath();
  p.moveTo(-20, 137);
  p.quadraticCurveTo(35, 133, 66, 134);
  p.lineTo(53, 144);
  p.lineTo(32, 149);
  p.lineTo(22, 161);
  p.lineTo(-20, 159);
  p.closePath();
  p.moveTo(137, 121);
  p.quadraticCurveTo(149, 101, 192, 91);
  p.lineTo(244, 66);
  p.lineTo(282, 46);
  p.lineTo(318, 46);
  p.lineTo(266, 83);
  p.lineTo(220, 101);
  p.lineTo(208, 110);
  p.lineTo(165, 122);
  p.closePath();
  p.fill();
  p.fillStyle = '#355b66';
  p.font = 'italic 13px Georgia, serif';
  p.fillText('Brienzersee', 184, 114);
  p.strokeStyle = '#bc4d2e';
  p.setLineDash([6, 3]);
  p.lineWidth = 3;
  p.stroke(
    new Path2D('M100 135 C 138 154 187 223 260 254 Q 251 310 210 320 C 185 331 149 302 131 271 Z'),
  );
  p.setLineDash([]);
  p.font = 'bold 12px Arial, sans-serif';
  for (const [x, y, label] of [
    [100, 135, 'Interlaken'],
    [131, 271, 'Lauterbrunnen'],
    [260, 254, 'Grindelwald'],
    [210, 320, 'Eiger'],
    [172, 368, 'Jungfrau'],
  ] as const) {
    p.fillStyle = '#813a25';
    p.beginPath();
    p.arc(x, y, 4.4, 0, Math.PI * 2);
    p.fill();
    p.lineWidth = 3;
    p.strokeStyle = '#f7edda';
    p.strokeText(label, x - 23, y - 9);
    p.fillStyle = '#163536';
    p.fillText(label, x - 23, y - 9);
  }
  p.restore();
}

function letterpress(p: Ink) {
  p.fillStyle = '#faf5e8';
  p.fillRect(0, 0, 768, 512);
  route(p);
  p.fillStyle = '#a34828';
  p.font = 'bold 11px Arial, sans-serif';
  p.fillText('V O L   0 3      /      B E R N E R   O B E R L A N D', 24, 29);
  p.fillRect(24, 40, 327, 2);
  p.fillStyle = '#202f32';
  p.font = '42px Georgia, serif';
  p.fillText('Jungfrau', 24, 86);
  p.font = 'italic 15px Georgia, serif';
  p.fillText('The morning circuit', 24, 347);
  p.font = '12px Georgia, serif';
  for (const [i, line] of [
    'West of Brienz the lake opens into a narrow plain.',
    'A turn over the river takes us inland. Beyond the last',
    'village the ice runs right up to the foot of the Eiger.',
    'Watch for the long shadow of the ridge on the return.',
  ].entries())
    p.fillText(line, 24, 376 + i * 17);
  p.fillStyle = '#a34828';
  p.fillRect(24, 462, 328, 1);
  p.font = '11px Arial, sans-serif';
  p.fillText('14    /    ALPINE FLIGHTS', 24, 487);
  p.fillText('Interlaken     ·     Grindelwald     ·     Lauterbrunnen', 404, 28);
  p.fillText('SCENIC CIRCUIT     /    15', 614, 491);
  p.save();
  p.translate(24, 103);
  p.fillStyle = '#254656';
  p.fillRect(0, 0, 327, 218);
  for (const [ink, profile] of [
    [
      '#7895a3',
      'M0 119 L45 90 75 79 95 84 142 90 166 73 198 51 215 64 246 59 284 82 327 78 V218 H0Z',
    ],
    [
      '#f6f0de',
      'M6 132 L55 104 82 85 142 91 173 76 197 53 181 83 208 76 260 99 311 120 327 123 V218 H1 L54 151 61 116Z',
    ],
    [
      '#7895a3',
      'M192 85 L234 113 272 166 298 151 327 127 327 154 287 185 276 178 297 218 243 218 212 144Z M185 114 L149 150 156 169 175 218 152 218 115 152 154 135Z M70 132 L95 145 113 192 140 218 H30 L58 188Z',
    ],
  ] as const) {
    p.save();
    p.clip(new Path2D(profile));
    p.fillStyle = ink;
    p.fillRect(0, 0, 327, 218);
    p.restore();
  }
  p.restore();
}

export function printChart(ctx: Pick<VehicleContext, 'bag'>) {
  if (typeof OffscreenCanvas === 'undefined') return;
  const canvas = new OffscreenCanvas(768, 512);
  const p = canvas.getContext('2d');
  if (!p) return;
  letterpress(p);
  const map = ctx.bag.track(new T.CanvasTexture(canvas));
  map.name = 'Pool · Alpine flights';
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  const controller = new AbortController();
  ctx.bag.add(() => controller.abort());
  const url = withBaseUrl('/assets/atlas/europe/jungfrau-swiss-alps.webp');
  void fetch(url, { signal: controller.signal })
    .then(async (r) => {
      if (!r.ok || ctx.bag.isDisposed) return;
      const data = await r.blob();
      if (ctx.bag.isDisposed) return;
      const photo = await createImageBitmap(data, {
        resizeWidth: 327,
        resizeHeight: 218,
        resizeQuality: 'high',
      });
      try {
        if (!ctx.bag.isDisposed) {
          p.drawImage(photo, 24, 103);
          map.needsUpdate = true;
        }
      } finally {
        photo.close();
      }
    })
    .catch(() => undefined);
  return map;
}

export function atlas(b: Piece) {
  b.block([0x763d2e, 0.573], [0, 0.0017, 0], [width + 0.006, 0.0034, depth + 0.005], 0.0014);
  b.shadow(0.233, 0.177, 0.67);
  const page = (u: number, v: number, sheet: number): Point => {
    const q = Math.abs(2 * u - 1);
    const curl = 0.076 * q * Math.exp(-3.25 * q) * (1 - q * q) * (u < 0.5 ? 1.61 : 1);
    const crease = Math.max(0, u * 2 + v - 2.73);
    const turn = sheet === 1 ? crease * crease * 0.41 : 0;
    return [
      (u - 0.5) * (width - 0.021 * turn),
      0.0034 + sheet * (0.0094 + curl) + turn,
      (0.5 - v) * depth + 0.36 * turn,
    ];
  };
  const falloff = (u: number, v: number) =>
    1 - 0.54 * Math.exp(-145 * Math.abs(u - 0.5)) - 0.133 * Math.max(0, u * 2 + v - 2.705);
  b.sheet(paper, 32, 1, (u, v) => page(u, v, 0.978), falloff);
  const pick = (v: number) => (v === 0 ? 0 : (7 + v * 5) / 12);
  const map = patch(32, 5, (u, v) => page(u, pick(v), 1));
  const uv = map.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setY(i, pick(uv.getY(i)));
  b.add(map, [0xffffff, 0.73], falloff, true);
  for (const s of [0, 1]) {
    b.sheet(
      paper,
      32,
      6,
      (u, v) => page(s === 0 ? u : 1 - u, s, v * 0.978),
      (_, v) => 0.718 + 0.23 * Math.cos(6 * Math.PI * v),
    );
    b.sheet(
      paper,
      1,
      6,
      (u, v) => page(s, s === 0 ? 1 - u : u, v * 0.978),
      (_, v) => 0.75 + 0.187 * Math.cos(6 * Math.PI * v),
    );
  }
}
