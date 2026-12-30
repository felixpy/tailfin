import * as THREE from 'three/webgpu';
import type { VehiclePose } from '@/plugins/sdk';
import { box, decal, disc, frame, identity, type Finishes } from './cockpit-hardware';
import type { ShipContext } from './spec';
import { silhouettes } from './cockpit-instruments';

const white = '#d1e9ed';
const black = '#060f18';
const cyan = '#72b9d4';
const font = '"Avenir Next", "Helvetica Neue", Arial, sans-serif';
const width = 1000;
const height = 100;

function repeater(c: CanvasRenderingContext2D, hdg: number) {
  c.fillStyle = black;
  c.fillRect(260, 0, 480, height);
  c.save();
  c.translate(500, 0);
  c.beginPath();
  c.rect(-236, 0, 472, height);
  c.clip();
  c.font = '500 23px ' + font;
  for (let i = Math.ceil((hdg - 28) / 2) * 2; i <= hdg + 28; i += 2) {
    const degrees = THREE.MathUtils.euclideanModulo(i, 360);
    const x = (i - hdg) * 8.5,
      major = degrees % 10 === 0;
    c.fillStyle = major ? white : cyan;
    c.fillRect(x - 1, major ? 66 : 76, 2, major ? 22 : 12);
    if (major && Math.abs(x) > 105 && Math.abs(x) < 214) {
      const cardinal = ['N', 'E', 'S', 'W'][degrees / 90];
      c.fillText(cardinal ?? String(degrees).padStart(3, '0'), x, 50);
    }
  }
  c.fillStyle = '#112433';
  c.fillRect(-74, 7, 148, 54);
  c.fillStyle = white;
  c.font = '500 51px ui-monospace, Menlo, Consolas, monospace';
  c.fillText(String(Math.round(hdg) % 360).padStart(3, '0') + '°', 0, 51);
  c.fillStyle = '#ffce65';
  c.beginPath();
  c.moveTo(-9, 61);
  c.lineTo(9, 61);
  c.lineTo(0, 81);
  c.fill();
  c.restore();
}

function screen(ctx: ShipContext) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('Cannot initialize gyro repeater');
  const c = context;
  c.fillStyle = black;
  c.fillRect(0, 0, width, height);
  c.textAlign = 'center';
  c.save();
  c.translate(125, 31);
  c.strokeStyle = identity[ctx.id].band;
  c.save();
  c.scale(0.32, 0.32);
  c.lineWidth = 9;
  c.stroke(new Path2D(silhouettes[ctx.id]));
  c.restore();
  c.fillStyle = white;
  c.font = '600 30px ' + font;
  c.letterSpacing = '4px';
  c.fillText(identity[ctx.id].title, 2, 52, 216);
  c.restore();
  c.fillStyle = cyan;
  c.font = '500 22px ' + font;
  c.fillText('TURN  °/s', 875, 29);
  const texture = ctx.bag.track(new THREE.CanvasTexture(canvas));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 2;
  const panel = ctx.bag.track(
    new THREE.MeshPhysicalMaterial({
      color: '#010204',
      roughness: 0.9,
      specularIntensity: 0.08,
      envMapIntensity: 0.04,
      emissive: 0xffffff,
      emissiveMap: texture,
    }),
  );
  let stamp = -Infinity;
  let lastHeading = 0;
  let rate = 0;
  let lastRate: string | undefined;
  function update(pose: VehiclePose, yawRad: number) {
    panel.emissiveIntensity =
      0.45 + 0.78 * THREE.MathUtils.smoothstep(ctx.lighting.sunElevation, -6, 19);
    const dt = pose.elapsed - stamp;
    if (dt >= 0 && dt < 1 / 24) return;
    stamp = pose.elapsed;
    const heading = THREE.MathUtils.euclideanModulo(THREE.MathUtils.radToDeg(-yawRad), 360);
    const delta = THREE.MathUtils.euclideanModulo(heading - lastHeading + 180, 360) - 180;
    const valid = dt > 0 && dt < 0.35 && Math.abs(delta) < 12;
    rate = valid ? THREE.MathUtils.damp(rate, delta / dt, 7, dt) : 0;
    const value = Math.round(rate * 10) / 10;
    const text = valid
      ? (value > 0 ? 'R ' : value < 0 ? 'L ' : '') + Math.abs(value).toFixed(1)
      : '—';
    if (text === lastRate && heading === lastHeading) return;
    if (heading !== lastHeading || lastRate === undefined) repeater(c, heading);
    if (text !== lastRate) {
      c.fillStyle = black;
      c.fillRect(750, 32, 250, 68);
      c.fillStyle = white;
      c.font = '500 45px ui-monospace, Menlo, Consolas, monospace';
      c.fillText(text, 875, 82, 201);
    }
    lastRate = text;
    lastHeading = heading;
    texture.needsUpdate = true;
  }
  return { panel, update };
}

export function header(ctx: ShipContext, body: THREE.Group, m: Finishes) {
  const { panel, update } = screen(ctx);
  const housing = frame(body, [0, 1593, -5260], Math.atan2(1593, 5690));
  box(housing, m.carbon, [0, 0, -94], [2862, 327, 228], 24);
  for (const side of [-1, 0, 1]) {
    const x = side * 1032;
    const w = side ? 635 : 1260;
    box(housing, m.fascia, [x, 0, 14], [w + 56, 302, 104], 14);
    box(housing, m.rubber, [x, 0, 62], [w + 13, 268, 28], 9);
    decal(
      housing,
      panel,
      [x, 0, 77],
      w,
      249,
      side ? [side < 0 ? 2 : 752, 1, 246, 98] : [260, 1, 480, 98],
    );
    for (const sign of [-1, 1]) {
      disc(housing, m.satin, [x + sign * (w / 2 + 16), 119, 66], 7, 6, 6);
      disc(housing, m.satin, [x + sign * (w / 2 + 16), -119, 66], 7, 6, 6);
    }
  }
  for (const sign of [-1, 1]) {
    box(housing, m.satin, [0, sign * 156, 60], [2774, 11, 38], 3);
    box(housing, m.accent, [sign * 1410, 0, 20], [21, 263, 17], 4);
  }
  return update;
}
