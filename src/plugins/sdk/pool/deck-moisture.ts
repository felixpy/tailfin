import * as T from 'three/webgpu';
import { runSpeed } from '../deck/running';
import type { VehicleContext } from '../index';
import type { Swimmer } from './swim-avatar';
import { ankleAdvance, ankleSide, stanceEnd } from './sole-path';

const width = 2560;
export const rows = 256;
export const reach = 2;

type Contact = readonly [x: number, z: number, angle: number, side: number, water: number];
function residue(id: string): Contact[] {
  switch (id) {
    case 'sky-gate':
      return [
        [-1.37, 6.638, 2.05, -1, 0.89],
        [-1.862, 6.952, 2.65, 1, 0.8],
        [-2.323, 7.321, 2.874, -1, 0.6],
        [-2.99, 7.343, 3.105, 1, 0.52],
        [-3.648, 7.562, 2.99, -1, 0.345],
      ];
    case 'nadir':
      return [
        [4.448, -0.769, 0.189, -1, 0.9],
        [4.829, -0.952, -0.6, 1, 0.81],
        [5.002, -1.359, -1.632, -1, 0.76],
        [4.841, -2.052, -1.568, 1, 0.59],
        [5.005, -2.706, -1.43, -1, 0.38],
      ];
    case 'selene':
      return [
        [4.358, 4.076, 0.231, 1, 0.739],
        [4.682, 3.78, -0.712, -1, 0.607],
        [5.09, 3.607, -0.97, 1, 0.398],
      ];
    default:
      return [
        [4.223, 5.085, 0.233, 1, 0.95],
        [4.75, 5.013, 0.11, -1, 0.804],
        [5.16, 5.248, 0.336, 1, 0.692],
        [5.3, 5.066, -0.237, -1, 0.515],
      ];
  }
}

type Track = { x: number; z: number; angle: number; side: number; weight: number; time: number };

export function moisture(ctx: VehicleContext) {
  const data = new Uint8Array(width * rows * 4);
  const map = ctx.bag.track(new T.DataTexture(data, width, rows * 4, T.RedFormat));
  map.name = 'Pool · limestone moisture';
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  let seed =
    Array.from(ctx.id).reduce(
      (value, letter) => Math.imul(value, 31) + letter.charCodeAt(0),
      734807,
    ) >>> 0;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  const changes: number[] = [];
  let recording = false;
  function restore() {
    for (let i = changes.length - 2; i >= 0; i -= 2) data[changes[i]!] = changes[i + 1]!;
    changes.length = 0;
  }
  function deposit(
    x: number,
    z: number,
    dx: number,
    dz: number,
    length: number,
    radius: number,
    amount: number,
    age?: number,
  ) {
    const side = Math.abs(x) >= 4.2 || (z >= -9 && z <= 6);
    const i = side ? (x < 0 ? 0 : 1) : z < 0 ? 2 : 3;
    const along = side ? z : x;
    const distance = side ? Math.abs(x) - 3.8 : Math.abs(z + 1.5) - 7.5;
    const scale = width / (side ? 20 : 8.4);
    const a = side ? dz : dx;
    const b = (side ? dx : dz) * (i % 2 ? 1 : -1);
    const pad = age !== undefined && radius > 0.016;
    const fine = length < 0.02;
    const limit = fine ? 1.47 : 1;
    const bound = Math.max(length, radius) * Math.sqrt(limit);
    const fringe = fine ? 0.912 : age === undefined ? 2.1 : pad ? 2.77 : 2.4;
    const recession = (age ?? 0) * 0.86;
    const u0 = Math.max(0, Math.floor((along - bound) * scale + width / 2));
    const u1 = Math.min(width, Math.ceil((along + bound) * scale + width / 2));
    const v0 = Math.max(0, Math.floor(((distance - bound) * rows) / reach));
    const v1 = Math.min(rows, Math.ceil(((distance + bound) * rows) / reach));
    for (let v = v0; v < v1; v++) {
      const y = ((v + 0.5) * reach) / rows - distance;
      for (let u = u0; u < u1; u++) {
        const offset = (u + 0.5 - width / 2) / scale - along;
        const r = ((offset * a + y * b) / length) ** 2 + ((y * a - offset * b) / radius) ** 2;
        if (r >= limit) continue;
        const p = (i * rows + v) * width + u;
        const rim = (limit - r) * fringe - recession;
        const wetting = pad
          ? Math.min(1, 0.986 - 0.185 * r + 0.648 * grain(u * 0.53, v * 0.56))
          : 0.8 + 0.2 * random();
        const cover = Math.min(1, Math.max(0, rim)) * amount * wetting;
        const under = data[p]!;
        if (recording) changes.push(p, under);
        data[p] = under + (255 - under) * cover;
      }
    }
  }

  const cells = Float32Array.from({ length: 256 * 64 }, () => random() - 0.5);
  function grain(x: number, y: number) {
    const i = Math.floor(x),
      j = Math.floor(y);
    const top = (j & 63) * 256,
      low = ((j + 1) & 63) * 256;
    const a = i & 255,
      b = (i + 1) & 255;
    const u = x - i;
    const l = cells[top + a]! * (1 - u) + cells[top + b]! * u;
    const h = cells[low + a]! * (1 - u) + cells[low + b]! * u;
    return l + (h - l) * (y - j);
  }
  for (let v = 0; v < rows * 2; v++) {
    const d = (((v % (rows / 2)) + 0.5) * reach * 2) / rows;
    const sideWall = v < rows;
    const along = (sideWall ? 20 : 8.4) / width;
    const start = width * 2 * v;
    for (let u = 0; u < width; u += 2) {
      const x = u * along;
      const front = grain(x * 1.93, v * 0.044);
      const flow = grain(x * 13.84, v * 0.099);
      const pores = grain(x * 26.15, v * 0.46);
      const fracture = 0.7 * front + 0.41 * flow + 0.31 * pores + 0.077 * (random() - 0.5);
      const offset = sideWall ? Math.max(d, 1 - x, x - 16) : d;
      const distance = offset - 0.61 * front - 0.21 * flow;
      const outer = 1 - T.MathUtils.smoothstep(distance, 0.49, 1.63);
      const wet = offset < 0.36 ? 0.77 + fracture * 0.81 : (0.608 + fracture) * outer;
      const p = start + u;
      data[p] = Math.min(255, Math.max(0, wet * 255));
      if (u) data[p - 1] = (data[p - 2]! + data[p]) / 2;
    }
    data[start + width - 1] = data[start + width - 2]!;
    if (v % (rows / 2)) {
      for (let p = start; p < start + width; p++)
        data[p - width] = (data[p - 2 * width]! + data[p]!) / 2;
    }
    if ((v + 1) % (rows / 2) === 0) data.copyWithin(start + width, start, start + width);
  }

  function impress(x: number, z: number, a: number, side: number, water: number, age = 0) {
    const dx = Math.cos(a),
      dz = Math.sin(a);
    function spot(f: number, r: number, along: number, across: number, load: number, tilt = 0) {
      deposit(
        x + dx * f - dz * r * side,
        z + dz * f + dx * r * side,
        Math.cos(a + side * tilt),
        Math.sin(a + side * tilt),
        along,
        across,
        water * load,
        age,
      );
    }
    spot(-0.088, 0.002, 0.043, 0.031, 0.98, 0.19);
    spot(-0.055, 0.014, 0.028, 0.018, 0.49, 0.53);
    spot(-0.019, 0.03, 0.049, 0.014, 0.54, 0.17);
    spot(0.026, 0.023, 0.033, 0.024, 0.87, 0.21);
    spot(0.041, 0.002, 0.032, 0.023, 0.87, -0.44);
    spot(0.049, -0.023, 0.032, 0.025, 0.96, -0.29);

    spot(0.111, -0.043, 0.0185, 0.0135, 1);
    spot(0.112, -0.012, 0.013, 0.0088, 0.95);
    spot(0.104, 0.012, 0.0115, 0.0081, 0.93);
    spot(0.09, 0.032, 0.0105, 0.008, 0.89);
    spot(0.071, 0.049, 0.009, 0.0076, 0.84);
    for (let n = 0; n < 7; n++) {
      const margin = random() < 0.5 ? -1 : 1;
      spot(
        random() * 0.236 - 0.108,
        margin * (0.056 + 0.053 * random()),
        0.004 + 0.01 * random(),
        0.004 + 0.003 * random(),
        random() * 0.57,
      );
    }
  }
  for (let j = 0; j < 37; j++) {
    deposit(
      3.817 + random() * 0.655,
      (ctx.id === 'selene' ? 4 : ctx.id === 'nadir' ? -0.746 : 5.027) + (random() - 0.5) * 0.66,
      1,
      0,
      0.028 + 0.153 * random(),
      0.024 + 0.059 * random(),
      0.52,
    );
  }
  for (const contact of residue(ctx.id)) impress(...contact);
  const prints: Track[] = [];
  recording = true;
  let time = 0,
    refresh = 0,
    exit = -100,
    moistureLeft = 0;
  let contact: Swimmer['feet']['lastPlant'];
  const last = new T.Vector2();
  function follow(dt: number, s: Swimmer) {
    if (!(dt > 0)) return;
    time += dt;
    const { x, z } = s.focus;
    const planted = s.feet.lastPlant;
    if (s.place === 'wade' || s.place === 'climb' || s.place === 'swim') {
      moistureLeft = 1;
      exit = time;
    } else if (Math.hypot(x - last.x, z - last.y) > 0.64 || s.place !== 'deck') {
      moistureLeft = 0;
    }
    last.set(x, z);
    moistureLeft = Math.min(moistureLeft, Math.max(0, 1 - (time - exit) / 34));
    if (
      planted &&
      planted !== contact &&
      s.place === 'deck' &&
      s.bearing !== undefined &&
      moistureLeft > 0.12
    ) {
      if (planted.surface === 'stone' && Math.abs(s.height - 1.562) < 0.132) {
        const run = T.MathUtils.smoothstep(s.pace, 1.83, 3);
        const weight = T.MathUtils.smoothstep(s.pace, 0.035, 0.75);
        const support = stanceEnd(s.stride, run, runSpeed(s.pace));
        const lead = ankleAdvance(s.stride, support, s.cycles % 0.5, run, weight) + 0.081;
        const side = ankleSide(planted.side, weight);
        const a = -Math.PI * 0.5 - s.bearing;
        const dx = Math.cos(a),
          dz = Math.sin(a);
        prints.push({
          x: x + lead * dx - side * dz,
          z: z + lead * dz + side * dx,
          angle: a + planted.side * 0.05,
          side: planted.side,
          weight: moistureLeft,
          time,
        });
        refresh = 0;
      }
      moistureLeft *= 0.78;
    }
    contact = planted;
    if (!prints.length || time < refresh) return;
    restore();
    refresh = time + 1.5;
    while (prints.length && time - prints[0]!.time >= 50) prints.shift();
    for (const mark of prints) {
      seed = Math.floor(mark.time * 911);
      const age = (time - mark.time) / 50;
      const power = mark.weight ** 0.61 * (1 - age);
      impress(mark.x, mark.z, mark.angle, mark.side, power, age);
    }
    map.needsUpdate = true;
  }
  function reset() {
    moistureLeft = 0;
    contact = undefined;
    if (prints.length) {
      restore();
      map.needsUpdate = true;
    }
    prints.length = 0;
  }
  return { map, follow, reset };
}
