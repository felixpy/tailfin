import { displayGlass } from './bridge-finish';
import * as THREE from 'three/webgpu';
import type { VehiclePose } from '@/plugins/sdk';
import type { ShipContext, ShipId } from './spec';
import { speedLimitsKmh } from './motion';

type Pen = CanvasRenderingContext2D;
const white = '#f7faf2';
const gold = '#ffd36a';
const cyan = '#6fd6ff';
const green = '#79f0ad';
const ink = '#060f18';
const dim = '#76909f';
const rad = Math.PI / 180;

export function label(
  c: Pen,
  value: string,
  x: number,
  y: number,
  size: number,
  color = white,
  maxWidth?: number,
) {
  c.fillStyle = color;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = 'bold ' + size + 'px ui-monospace, Menlo, monospace';
  if (maxWidth === undefined) c.fillText(value, x, y);
  else c.fillText(value, x, y, maxWidth);
}

function line(c: Pen, x: number, y: number, u: number, v: number, color = white, w = 2) {
  c.strokeStyle = color;
  c.lineWidth = w;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(u, v);
  c.stroke();
}

function ring(c: Pen, radius: number, color: string, w = 2, start = 0, end = Math.PI * 2) {
  c.strokeStyle = color;
  c.lineWidth = w;
  c.beginPath();
  c.arc(0, 0, radius, start, end);
  c.stroke();
}

function direction(value: number) {
  return String(((Math.round(value) % 360) + 360) % 360).padStart(3, '0');
}

function attitude(c: Pen, pose: VehiclePose) {
  c.save();
  c.translate(291, 163);
  c.beginPath();
  c.roundRect(-162, -148, 324, 296, 28);
  c.clip();
  c.save();
  c.rotate(-pose.bankRightRad);
  const drift = (pose.pitchRad / rad) * 6;
  c.translate(0, drift);
  const air = c.createLinearGradient(0, -145, 0, 145);
  air.addColorStop(0, '#124271');
  air.addColorStop(0.495, '#379bc4');
  air.addColorStop(0.5, '#bd7747');
  air.addColorStop(1, '#5d362d');
  c.fillStyle = air;
  c.fillRect(-250, -820, 500, 1640);
  line(c, -250, 0, 250, 0, white, 3);
  for (let i = -36; i <= 36; i++) {
    const offset = drift - 15 * i;
    if (!i || offset < -89 || offset > 127) continue;
    const y = -15 * i;
    const w = i % 4 === 0 ? 42 : i % 2 === 0 ? 21 : 10;
    line(c, -w, y, w, y);
    if (i % 4 === 0) {
      for (const side of [-1, 1]) {
        label(c, String(Math.abs(i) * 2.5), side * 62, y, 17);
        line(c, side * w, y, side * w, y + Math.sign(i) * 6);
      }
    }
  }
  c.restore();
  for (const roll of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) {
    c.save();
    c.rotate(roll * rad);
    line(c, 0, -138, 0, roll % 30 === 0 ? -120 : -129, white, roll === 0 ? 5 : 2);
    c.restore();
  }
  c.save();
  c.rotate(-pose.bankRightRad);
  c.beginPath();
  c.moveTo(-8, -104);
  c.lineTo(0, -119);
  c.lineTo(8, -104);
  c.fillStyle = white;
  c.fill();
  c.restore();
  for (const side of [-1, 1]) {
    for (const [color, width] of [
      [ink, 13],
      [gold, 7],
    ] as const) {
      line(c, side * 130, 0, side * 52, 0, color, width);
      line(c, side * 56, -3, side * 56, 16, color, width);
    }
  }
  c.fillStyle = ink;
  c.fillRect(-8, -8, 16, 16);
  c.fillStyle = gold;
  c.fillRect(-5, -5, 10, 10);
  c.restore();
}

type SpeedScale = ReturnType<typeof speedLimitsKmh>;

function tape(
  c: Pen,
  x: number,
  value: number,
  step: number,
  name: string,
  units: string,
  scale?: SpeedScale,
) {
  const dir = x < 290 ? 1 : -1;
  c.fillStyle = '#23313f';
  c.fillRect(x - 51, 40, 102, 245);
  line(c, x + 51 * dir, 40, x + 51 * dir, 285);
  for (let i = -6; i <= 6; i++) {
    const n = Math.round(value / step) + i;
    if (scale && n * step > scale.maximum) continue;
    const y = 163 - (n - value / step) * 23;
    if (y < 50 || y > 275 || (dir === 1 && n < 0)) continue;
    line(c, x + 51 * dir, y, x + 39 * dir, y);
    if (n % 2 === 0 && Math.abs(y - 163) >= 35)
      label(c, String(n * step), x - 4 * dir, y, 20, white, 77);
  }
  if (scale) {
    const y = 163 - ((scale.maximum - value) / step) * 23;
    if (y > 40) line(c, x + 47, 40, x + 47, Math.min(285, y), '#ef8064', 7);
  }
  c.fillStyle = ink;
  c.beginPath();
  c.moveTo(x - 56 * dir, 139);
  c.lineTo(x + 54 * dir, 139);
  c.lineTo(x + 54 * dir, 154);
  c.lineTo(x + 62 * dir, 163);
  c.lineTo(x + 54 * dir, 172);
  c.lineTo(x + 54 * dir, 187);
  c.lineTo(x - 56 * dir, 187);
  c.closePath();
  c.fill();
  c.strokeStyle = white;
  c.lineWidth = 2;
  c.stroke();
  label(c, String(Math.round(value)), x, 164, 33, green, 96);
  if (scale) {
    const y = 163 - ((scale.cruise - value) / step) * 23;
    if (y >= 46 && y <= 279) line(c, x - 53, y, x - 42, y, cyan, 6);
  }
  label(c, name, x, 23, 21, cyan);
  label(c, units, x, 309, 18, cyan);
}

function primary(
  c: Pen,
  pose: VehiclePose,
  kmh: number,
  altitudeM: number,
  hdg: number,
  scale: SpeedScale,
) {
  attitude(c, pose);
  tape(c, 63, kmh, 25, 'TAS', 'KM/H', scale);
  tape(c, 517, altitudeM, 50, 'ALT', 'M');
  line(c, 610, 47, 610, 279, dim, 4);
  for (let n = -3; n <= 3; n++) {
    line(c, 604, 163 - n * 37, 618, 163 - n * 37);
    if (n !== 0) label(c, String(n * 20), 589, 163 - n * 37, 14);
  }
  const rateY = 163 - 111 * THREE.MathUtils.clamp(pose.verticalSpeedMps / 60, -1, 1);
  line(c, 632, 163, 612, rateY, green, 4);
  line(c, 604, rateY, 619, rateY, green, 5);
  label(c, 'VS', 609, 23, 18, cyan);
  label(c, 'M/S', 609, 309, 15, cyan);
  for (let i = -3; i <= 3; i++) {
    const bearing = (Math.round(hdg / 10) + i) * 10;
    const x = 291 + (bearing - hdg) * 6;
    if (Math.abs(x - 291) > 158) continue;
    label(c, direction(bearing), x, 338, 18);
    line(c, x, 316, x, 324);
  }
  line(c, 291, 305, 291, 326, gold, 5);
}

function compass(c: Pen, heading: number) {
  label(c, 'HDG', 49, 29, 21, cyan);
  label(c, 'TRUE', 393, 29, 19, cyan);
  label(c, direction(heading) + '°', 224, 27, 37, green);
  c.save();
  c.translate(224, 198);
  ring(c, 142, dim, 2);
  c.setLineDash([4, 7]);
  ring(c, 80, dim, 1.6);
  c.setLineDash([]);
  for (let n = 0; n < 360; n += 5) {
    c.save();
    c.rotate((n - heading) * rad);
    const full = n % 30 === 0;
    line(c, 0, -142, 0, full ? -124 : n % 10 ? -136 : -131, white, full ? 3 : 1.7);
    if (full) {
      const cardinal = ['N', 'E', 'S', 'W'][n / 90];
      label(c, cardinal ?? String(n / 10), 0, -107, cardinal ? 26 : 21, cardinal ? cyan : white);
    }
    c.restore();
  }
  line(c, -9, -154, 0, -144, gold, 4);
  line(c, 9, -154, 0, -144, gold, 4);
  line(c, 0, -98, 0, -35, green, 3);
  line(c, 0, 42, 0, 93, dim);
  line(c, -89, 0, 89, 0, dim, 1);
  line(c, 0, -27, 0, 29, gold, 5);
  line(c, -29, -4, 29, -4, gold, 5);
  line(c, -12, 23, 12, 23, gold, 4);
  c.restore();
}

export const silhouettes = {
  'sky-gate':
    'M-47 42 H-128 Q-174 42 -174 3 Q-174 -34 -128 -34 H-111 Q-70 -43 -31 -43 Q-23 -53 0 -53 Q23 -53 31 -43 Q70 -43 111 -34 H128 Q174 -34 174 3 Q174 42 128 42 H47 V14 L70 -15 H-70 L-47 14 Z',
  corona:
    'M-176 0 C-175 -53 175 -53 176 0 C176 54 -176 54 -176 0 Z M-115 -4 C-115 -32 115 -32 115 -4 C115 24 -115 24 -115 -4 Z',
  nadir:
    'M-63 -37 Q-63 -54 -9 -55 L-6 -62 H6 L9 -55 Q63 -54 63 -37 V-24 H29 Q13 -24 9 2 L6 11 L3 56 L0 77 L-3 56 L-6 11 L-9 2 Q-13 -24 -29 -24 H-63 Z',
};

function gate(c: Pen, ctx: ShipContext, pose: VehiclePose) {
  const span = ctx.layout.exits[1].origin[0] - ctx.layout.exits[0].origin[0];
  const split = span * Math.sin(pose.bankRightRad) * Math.cos(pose.pitchRad);
  label(c, 'BAY DATUM', 224, 32, 32, cyan);
  c.save();
  c.translate(224, 147);
  line(c, -205, 0, 205, 0, dim, 3);
  c.save();
  c.rotate(pose.bankRightRad);
  c.scale(0.98, 0.98);
  const bay = new Path2D(silhouettes['sky-gate']);
  c.fillStyle = '#26445a';
  c.save();
  c.clip(bay);
  c.fillRect(-176, -60, 352, 120);
  c.restore();
  c.strokeStyle = white;
  c.lineWidth = 5;
  c.stroke(bay);
  for (const s of [-1, 1]) {
    line(c, s * 92, -22, s * 92, 53, gold, 9);
    line(c, s * 50, 16, s * 81, 16, gold, 5);
  }
  c.restore();
  for (const s of [-1, 1]) {
    for (let i = -4; i <= 4; i++)
      line(c, s * 215, i * 18, s * (i === 0 ? 185 : 201), i * 18, i === 0 ? white : dim, 3);
    const y = THREE.MathUtils.clamp(s * split * 0.055, -76, 76);
    line(c, s * 208, y, s * 185, y, gold, 9);
  }
  c.restore();
  label(c, 'PORT', 80, 257, 26);
  label(c, 'STBD', 368, 257, 26);
  label(c, 'HEIGHT Δ', 224, 257, 23, cyan);
  label(c, Math.abs(split).toFixed(1) + ' M', 224, 311, 46, green);
}

function ringBus(c: Pen, power: number) {
  c.save();
  c.translate(224, 176);
  ring(c, 108, dim, 3);
  for (let i = 0; i < 8; i++) {
    c.save();
    c.rotate((i * Math.PI) / 4);
    ring(c, 146, '#365672', 42, -1.92, -1.22);
    ring(c, 146, cyan, 3, -1.92, -1.22);
    for (let j = -1; j <= 1; j++) {
      c.save();
      c.rotate(j * 0.214);
      c.translate(0, -147);
      ring(c, 10, white, 4);
      c.restore();
    }
    c.restore();
  }
  for (const s of [-1, 1])
    for (const t of [-1, 1]) {
      c.save();
      c.translate(s * 34, t * 95);
      ring(c, 10, gold, 5);
      c.restore();
    }
  const start = Math.PI * 0.79;
  ring(c, 80, '#254350', 9, start, start + Math.PI * 1.42);
  if (power > 0) ring(c, 80, green, 9, start, start + Math.PI * 1.42 * power);
  label(c, Math.round(power * 100) + '%', 0, 2, 51, white, 144);
  label(c, 'CMD', 0, 46, 24, cyan);
  c.restore();
}

function section(c: Pen, ctx: ShipContext, pose: VehiclePose, altitude: number) {
  const upright = Math.cos(pose.bankRightRad) * Math.cos(pose.pitchRad);
  const [, y, z] = ctx.layout.eye;
  const eye = altitude + y * upright - z * Math.sin(pose.pitchRad);
  const optic = altitude - 1139 * upright;
  label(c, 'BRIDGE   M', 224, 22, 22, cyan);
  label(c, String(Math.round(eye)), 224, 61, 43, white);
  c.save();
  c.translate(224, 166);
  c.scale(1.27, 1.31);
  const hull = new Path2D(silhouettes.nadir);
  c.fillStyle = '#2b4354';
  c.save();
  c.clip(hull);
  c.fillRect(-69, -68, 138, 148);
  c.restore();
  c.strokeStyle = cyan;
  c.lineWidth = 3;
  c.stroke(hull);
  c.restore();
  for (const s of [-1, 1]) {
    line(c, 224 + s * 99, 100, 224 + s * 99, 259, dim, 3);
    for (let j = 0; j <= 8; j++)
      line(
        c,
        224 + s * 99,
        101 + j * 19.6,
        224 + s * (j % 4 === 0 ? 78 : 88),
        101 + j * 19.6,
        j % 4 ? dim : white,
        3,
      );
    line(c, 224 + s * 33, 254, 224 + s * 6, 254, gold, 6);
  }
  label(c, String(Math.round(optic)), 224, 293, 43, green);
  label(c, 'OPTIC   M', 224, 334, 22, cyan);
}

function mission(c: Pen, ctx: ShipContext, pose: VehiclePose, altitude: number) {
  c.save();
  c.beginPath();
  c.rect(0, 0, 448, 352);
  c.clip();
  if (ctx.id === 'sky-gate') gate(c, ctx, pose);
  else if (ctx.id === 'corona') ringBus(c, THREE.MathUtils.clamp(pose.throttle, 0, 1));
  else section(c, ctx, pose, altitude);
  c.restore();
}

function angles(c: Pen, pose: VehiclePose) {
  const bank = Math.round((pose.bankRightRad / rad) * 10) / 10;
  const pitch = Math.round((pose.pitchRad / rad) * 10) / 10;
  label(c, 'BANK', 112, 373, 22, cyan);
  label(c, 'PITCH', 336, 373, 22, cyan);
  label(
    c,
    (bank > 0 ? 'R ' : bank < 0 ? 'L ' : '') + Math.abs(bank).toFixed(1) + '°',
    112,
    416,
    39,
    white,
    208,
  );
  label(c, (pitch > 0 ? '+' : '') + pitch.toFixed(1) + '°', 336, 416, 39, white, 208);
  line(c, 224, 366, 224, 434, dim, 2);
}

function keyLegends(c: Pen, id: ShipId) {
  const keys = ['NAV', 'HDG', 'ATT', 'V/S', 'ALT', 'PWR'];
  for (const [i, key] of keys.entries()) {
    label(c, key, 1125 + i * 74, 379, 31, white, 66);
  }
  label(c, 'NAVIGATION', 1200, 428, 25, white);
  label(c, { 'sky-gate': 'ALIGN', corona: 'RING BUS', nadir: 'SECTION' }[id], 1424, 428, 25, white);
  label(c, 'L', 24, 472, 35, white);
  label(c, 'R', 72, 472, 35, white);
  for (let i = 0; i <= 4; i++) label(c, String(25 * i), 132 + 72 * i, 472, 31, '#ced9dc');
  const levers =
    id === 'sky-gate' ? ['THR L', 'THR R'] : id === 'corona' ? ['TRIM', 'BUS'] : ['GAIN', 'ZOOM'];
  for (const [i, name] of ['PITCH', 'ROLL', ...levers].entries())
    label(c, name, 516 + 120 * i, 472, 31, '#ced9dc', 106);
}

function readout(c: Pen, kmh: number, heading: number, altitudeM: number, climb: string) {
  const slots = [
    ['TAS KM/H', String(Math.round(kmh))],
    ['HDG  °T', direction(heading)],
    ['ALT  M', String(Math.round(altitudeM))],
    ['V/S  M/S', climb],
  ] as const;
  for (const [i, [caption, value]] of slots.entries()) {
    const x = 448 + 160 * i + 80;
    label(c, caption, x, 373, 19, '#afc9da');
    label(c, value, x, 416, 46, '#ffe9aa', 132);
    if (i) line(c, x - 80, 369, x - 80, 433, '#34404a', 3);
  }
}

export function instruments(ctx: ShipContext) {
  const speedScale = speedLimitsKmh(ctx.id);
  const canvas = document.createElement('canvas');
  canvas.width = 1536;
  canvas.height = 496;
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('Cannot initialize flight instruments');
  const c = context;
  c.fillStyle = ink;
  c.fillRect(0, 0, canvas.width, canvas.height);
  keyLegends(c, ctx.id);
  const texture = ctx.bag.track(new THREE.CanvasTexture(canvas));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 2;
  const panel = displayGlass(ctx, texture);
  const legends = ctx.bag.track(
    new THREE.MeshStandardMaterial({
      name: 'Bridge · backlit key legends',
      map: texture,
      emissive: 0xffffff,
      emissiveMap: texture,
      roughness: 0.76,
      envMapIntensity: 0.085,
    }),
  );
  let stamp = -Infinity;
  let previous: (number | undefined)[] = [];
  function update(pose: VehiclePose, altitudeM: number, yawRad: number) {
    panel.emissiveIntensity =
      0.45 + 0.78 * THREE.MathUtils.smoothstep(ctx.lighting.sunElevation, -6, 19);
    legends.emissiveIntensity = panel.emissiveIntensity * 0.62;
    if (pose.elapsed > stamp && pose.elapsed - stamp < 1 / 24) return;
    stamp = pose.elapsed;
    const sample = [
      altitudeM,
      yawRad,
      pose.pitchRad,
      pose.bankRightRad,
      pose.speedMps,
      pose.verticalSpeedMps,
      pose.throttle,
      pose.gLoad,
    ];
    if (sample.every((n, i) => n === previous[i])) return;
    previous = sample;
    const heading = -yawRad / rad;
    const kmh = pose.speedMps * 3.6;
    const rate = Math.round(pose.verticalSpeedMps * 10) / 10;
    const climb = (rate > 0 ? '+' : '') + rate;
    c.fillStyle = ink;
    c.fillRect(0, 0, 1088, 448);
    c.fillRect(1088, 0, 448, 352);
    compass(c, heading);
    angles(c, pose);
    c.save();
    c.translate(448, 0);
    primary(c, pose, kmh, altitudeM, heading, speedScale);
    c.translate(640, 0);
    mission(c, ctx, pose, altitudeM);
    c.restore();
    readout(c, kmh, heading, altitudeM, climb);
    texture.needsUpdate = true;
  }
  return { panel, legends, update };
}
