import { displayGlass } from './bridge-finish';
import * as THREE from 'three/webgpu';
import type { VehiclePose } from '@/plugins/sdk';
import { identity } from './cockpit-hardware';
import { label } from './cockpit-instruments';
import type { ShipContext, ShipId } from './spec';

type Pen = CanvasRenderingContext2D;
const white = '#eaf5f3';
const cyan = '#73dafa';
const green = '#8cf6bf';
const gold = '#ffd37a';
const ink = '#06101a';
const grid = '#365a70';
const tau = Math.PI * 2;
const rad = tau / 360;

function line(c: Pen, x: number, y: number, u: number, v: number, color: string, width = 1) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(u, v);
  c.stroke();
}

function arc(c: Pen, r: number, color: string, w = 1, angle = 180) {
  c.beginPath();
  c.arc(0, 0, r, (-90 - angle) * rad, (-90 + angle) * rad);
  c.lineWidth = w;
  c.strokeStyle = color;
  c.stroke();
}

function bearing(n: number) {
  return ((Math.round(n) % 360) + 360) % 360;
}

function navigation(c: Pen, heading: number, meters: number, kmh: number, distance: number) {
  const range = distance > 28 ? 50 : distance > 14 ? 40 : distance > 7 ? 20 : 10;
  c.save();
  c.translate(160, 151);
  c.beginPath();
  c.moveTo(0, 0);
  c.arc(0, 0, 112, -165 * rad, -15 * rad);
  c.fillStyle = '#0e2d3b';
  c.fill();
  arc(c, 112, cyan, 1.6, 75);
  for (let r = 28; r < 112; r += 28) arc(c, r, '#397184', 1, 75);
  for (let n = Math.ceil((heading - 75) / 5) * 5; n <= heading + 75; n += 5) {
    const a = (n - heading) * rad;
    const degrees = bearing(n);
    const major = degrees % 30 === 0;
    c.save();
    c.rotate(a);
    line(c, 0, -112, 0, major ? -102 : degrees % 10 ? -109 : -106, white, major ? 2 : 1);
    if (major && Math.abs(n - heading) < 70) {
      line(c, 0, -80, 0, -17, grid);
      const cardinal = ['N', 'E', 'S', 'W'][degrees / 90];
      label(
        c,
        cardinal ?? String(degrees / 10),
        0,
        -91,
        cardinal ? 17 : 13,
        cardinal ? cyan : white,
      );
    }
    c.restore();
  }
  const ahead = (-112 * distance) / range;
  c.setLineDash([4, 4]);
  line(c, 0, -79, 0, -11, green, 1.5);
  c.setLineDash([]);
  if (ahead < -17) {
    line(c, -7, ahead, 7, ahead, green, 2.4);
    line(c, 0, ahead, 0, -11, green, 2);
  }
  line(c, -5, -119, 0, -112, gold, 2.5);
  line(c, 5, -119, 0, -112, gold, 2.5);
  c.fillStyle = gold;
  c.beginPath();
  c.moveTo(0, -14);
  c.lineTo(12, 10);
  c.lineTo(0, 5);
  c.lineTo(-12, 10);
  c.fill();
  c.restore();
  label(c, 'HDG UP', 39, 12, 13, cyan);
  label(c, String(range) + ' KM', 39, 29, 17);
  label(c, String(bearing(heading)).padStart(3, '0') + '°T', 160, 18, 23, green);
  label(c, 'ALT M', 277, 12, 12, cyan);
  label(c, String(meters), 277, 29, 17);
  label(c, 'KM/H', 36, 139, 12, cyan);
  label(c, String(kmh), 36, 157, 18);
  label(c, '+60 S', 277, 139, 12, green);
  label(c, distance.toFixed(1) + ' KM', 277, 157, 15, white);
}

function fan(c: Pen, x: number, y: number, r: number) {
  c.save();
  c.translate(x, y);
  arc(c, r, cyan, 1.35);
  if (r > 10) {
    for (let i = 0; i < 9; i++) {
      c.rotate(tau / 9);
      line(c, 0, -r * 0.31, r * 0.35, -r * 0.8, '#6dadc2', 1.7);
    }
  }
  c.fillStyle = white;
  c.beginPath();
  c.arc(0, 0, r * 0.23, 0, tau);
  c.fill();
  c.restore();
}

function diagram(c: Pen, id: ShipId) {
  c.save();
  c.translate(82, 91);
  if (id === 'sky-gate') {
    for (const sign of [-1, 1]) {
      line(c, sign * 53, -30, sign * 19, -30, cyan, 2);
      line(c, sign * 19, -30, 0, -14, cyan, 2);
      line(c, 0, 32, sign * 53, 32, cyan, 2);
      for (const x of [19, 52]) {
        line(c, sign * x, -30, sign * x, -14, cyan, 2);
        line(c, sign * x, 14, sign * x, 32, cyan, 2);
        fan(c, sign * x, 0, 14);
      }
    }
    line(c, 0, -14, 0, 32, cyan, 2);
    label(c, 'PORT', -37, -42, 10, white);
    label(c, 'STBD', 37, -42, 10, white);
  } else {
    arc(c, 44, grid, 4);
    arc(c, 33, cyan, 1.3);
    if (id === 'corona') {
      for (let i = 0; i < 8; i++) {
        c.save();
        c.rotate(((i + 0.5) * tau) / 8);
        line(c, 0, -35, 0, -51, cyan, 2);
        for (const lane of [-1, 0, 1]) fan(c, lane * 12, -54, 4.7);
        c.restore();
      }
      for (const s of [-1, 1]) {
        fan(c, s * 8, -21, 5.4);
        fan(c, s * 8, 21, 5.4);
      }
    } else {
      for (let i = 0; i < 24; i++) {
        c.rotate(tau / 24);
        fan(c, 0, -54, 5.3);
      }
      arc(c, 18, grid, 6);
      arc(c, 12, cyan, 2);
    }
  }
  c.restore();
}

function engineering(c: Pen, id: ShipId, throttle: number, g: number | undefined) {
  const scheme = identity[id];
  label(c, scheme.title, 82, 15, 15);
  line(c, 10, 27, 154, 27, scheme.band, 2.4);
  diagram(c, id);
  label(
    c,
    { 'sky-gate': '4 PROPULSORS', corona: '8×3  +  4 LIFT', nadir: '3×2 LIFT FANS' }[id],
    82,
    162,
    12,
    cyan,
  );
  line(c, 165, 10, 165, 166, grid, 1.2);
  label(c, 'THR CMD', 240, 15, 13, cyan);
  label(c, String(throttle) + '%', 240, 40, 27, green);
  const power = throttle / 100;
  for (let i = 0; i < 20; i++) {
    const x = 180 + i * 6;
    c.fillStyle = grid;
    c.fillRect(x, 59, 4.7, 15);
    c.fillStyle = green;
    c.fillRect(x, 59, 4.7 * THREE.MathUtils.clamp(20 * power - i, 0, 1), 15);
  }
  label(c, 'LOAD', 240, 91, 13, cyan);
  label(c, g === undefined ? '-- G' : g.toFixed(2) + ' G', 240, 115, 23);
  line(c, 180, 136, 300, 136, grid, 4);
  for (let i = -1; i <= 3; i++) {
    const x = 210 + 30 * i;
    line(c, x, 134, x, 144, cyan, 1.3);
    label(c, String(i), x, 155, 10, cyan);
  }
  if (g !== undefined) {
    const x = 210 + 30 * THREE.MathUtils.clamp(g, -1, 3);
    line(c, x, 130, x, 143, gold, 4);
  }
}

const rangeKm = 20;

function terrain(c: Pen, samples: Float32Array, altitude: number) {
  label(c, 'TERRAIN', 68, 22, 22, cyan);
  label(c, 'MSL  /  M', 251, 22, 17);
  const peak = Math.max(...samples);
  if (!Number.isFinite(peak)) {
    label(c, 'NO TERRAIN DATA', 160, 127, 22, gold);
    return;
  }
  const ceil = Math.ceil((Math.max(peak, altitude, 1) + 500) / 2000) * 2000;
  const y = (value: number) => 182 - (128 * value) / ceil;
  for (let i = 0; i <= 4; i++) {
    line(c, 57, 54 + i * 32, 295, 54 + i * 32, grid);
    line(c, 57 + i * 59.5, 54, 57 + i * 59.5, 182, grid);
    label(c, String(i * 5), 57 + i * 59.5, 196, 15);
  }
  for (const v of [0, 0.5, 1]) {
    label(c, String(ceil * v), 29, y(ceil * v), 14, white, 47);
  }
  c.beginPath();
  c.moveTo(57, 182);
  for (const [i, value] of samples.entries())
    c.lineTo(57 + (238 * i) / (samples.length - 1), y(value));
  c.lineTo(295, 182);
  c.fillStyle = '#38645c';
  c.fill();
  c.lineWidth = 2;
  c.strokeStyle = green;
  c.stroke();
  const flightY = y(altitude);
  c.setLineDash([5, 4]);
  line(c, 57, flightY, 295, flightY, cyan, 1.8);
  c.setLineDash([]);
  line(c, 56, flightY - 5, 69, flightY, gold, 3);
  line(c, 56, flightY + 5, 69, flightY, gold, 3);
  label(c, 'PEAK  ' + String(Math.round(peak)) + ' M', 85, 228, 17, green);
  label(c, 'AHEAD   KM', 251, 228, 16, cyan);
}

function commands(c: Pen, roll: number, pitch: number, yaw: number) {
  label(c, 'FLIGHT CONTROLS', 103, 22, 19, cyan);
  label(c, 'CMD %', 264, 22, 18, white);
  for (const [axis, value, y] of [
    ['ROLL', roll, 81],
    ['PITCH', pitch, 143],
    ['YAW', yaw, 205],
  ] as const) {
    label(c, axis, 42, y, 16);
    line(c, 85, y, 233, y, grid, 4);
    for (let n = -2; n <= 2; n++) line(c, 159 + 37 * n, y - 8, 159 + 37 * n, y + 8, cyan);
    const u = 159 + 74 * THREE.MathUtils.clamp(value / 100, -1, 1);
    line(c, 159, y, u, y, green, 5);
    line(c, u, y - 10, u, y + 10, gold, 6);
    label(c, (value > 0 ? '+' : '') + String(value), 274, y, 22, green);
  }
}

function repeat(c: Pen, y: number, title: string, value: number, step: number) {
  c.save();
  c.translate(640, y);
  c.fillStyle = ink;
  c.fillRect(0, 0, 128, 214);
  label(c, title, 64, 15, 19, cyan, 116);
  if (Number.isFinite(value)) {
    c.save();
    c.beginPath();
    c.rect(1, 30, 126, 177);
    c.clip();
    for (let i = -3; i <= 3; i++) {
      const tick = step * (i + Math.round(value / step));
      const h = 119 + (34 * (value - tick)) / step;
      line(c, 1, h, 16, h, cyan, 2);
      line(c, 112, h, 127, h, cyan, 2);
      label(c, String(tick), 64, h, 17, white, 87);
    }
    c.fillStyle = '#0c292f';
    c.fillRect(1, 100, 126, 38);
    line(c, 0, 100, 128, 100, gold, 2);
    line(c, 0, 138, 128, 138, gold, 2);
    label(c, step < 10 ? value.toFixed(1) : String(Math.round(value)), 64, 119, 30, green, 115);
    c.restore();
  } else label(c, '—', 64, 119, 35, gold);
  c.restore();
}

export function stationDisplays(ctx: ShipContext) {
  const canvas = document.createElement('canvas');
  const profile = ctx.id === 'nadir';
  canvas.width = profile ? 1152 : 960;
  canvas.height = 640;
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('Cannot initialize engineering displays');
  const c = context;
  c.scale(1.5, 1.5);
  const texture = ctx.bag.track(new THREE.CanvasTexture(canvas));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 2;
  const panel = displayGlass(ctx, texture);
  let last = -Infinity;
  let previous: number[] = [];
  let previousThrottle: number | undefined;
  let previousLoad: number | undefined;
  let previousRate: number | undefined;
  let lastSample = -Infinity;
  const samples = new Float32Array(33);
  let previousInputs: number[] = [];
  function update(pose: VehiclePose, altitudeM: number, yawRad: number, origin: THREE.Vector3) {
    panel.emissiveIntensity =
      0.45 + 0.78 * THREE.MathUtils.smoothstep(ctx.lighting.sunElevation, -6, 19);
    if (pose.elapsed > last && pose.elapsed - last < 1 / 24) return;
    last = pose.elapsed;
    const heading = -yawRad / rad;
    const kmh = Math.round(pose.speedMps * 3.6);
    const meters = Math.round(altitudeM);
    const throttle = Math.round(pose.throttle * 100);
    const g = pose.gLoad === undefined ? undefined : Number(pose.gLoad.toFixed(2));
    const groundSpeed = Math.sqrt(Math.max(0, pose.speedMps ** 2 - pose.verticalSpeedMps ** 2));
    const distance = Math.round(groundSpeed * 0.6) / 10;
    const sample = [Math.round(heading * 10), bearing(heading), meters, kmh, distance];
    const navChanged = sample.some((value, i) => previous[i] !== value);
    const driveChanged = previousThrottle !== throttle || previousLoad !== g;
    const inputs = [
      Math.round(pose.roll * 100),
      Math.round(pose.pitch * 100),
      Math.round(pose.yaw * 100),
    ] as const;
    const inputsChanged = inputs.some((n, i) => n !== previousInputs[i]);
    const resample = pose.elapsed < lastSample || pose.elapsed - lastSample >= 0.45;
    const rate = Math.round(pose.verticalSpeedMps * 10) / 10;
    const changed = profile && rate !== previousRate;
    if (!navChanged && !driveChanged && !inputsChanged && !resample && !changed) return;
    if (resample) {
      lastSample = pose.elapsed;
      const step = (1000 * rangeKm) / (samples.length - 1);
      const dx = -Math.sin(yawRad) * step,
        dz = -Math.cos(yawRad) * step;
      for (let i = 0; i < samples.length; i++) {
        samples[i] = Math.max(0, ctx.sampleElevation(origin.x + i * dx, origin.z + i * dz));
      }
    }
    if (changed) {
      repeat(c, 320 / 1.5, 'M/S', rate, 5);
      previousRate = rate;
    }
    if (resample || previous[2] !== meters) {
      if (profile) repeat(c, 0, 'AGL M', meters - samples[0]!, 100);
      c.save();
      c.translate(0, 176);
      c.fillStyle = ink;
      c.fillRect(0, 0, 320, 251);
      terrain(c, samples, meters);
      c.restore();
    }
    if (inputsChanged) {
      c.save();
      c.translate(320, 176);
      c.fillStyle = ink;
      c.fillRect(0, 0, 320, 251);
      commands(c, ...inputs);
      c.restore();
      previousInputs = [...inputs];
    }
    if (navChanged) {
      c.fillStyle = ink;
      c.fillRect(0, 0, 320, 176);
      navigation(c, heading, meters, kmh, distance);
    }
    if (driveChanged) {
      c.save();
      c.translate(320, 0);
      c.fillStyle = ink;
      c.fillRect(0, 0, 320, 176);
      engineering(c, ctx.id, throttle, g);
      c.restore();
    }
    previous = sample;
    previousThrottle = throttle;
    previousLoad = g;
    texture.needsUpdate = true;
  }
  return { panel, update };
}
