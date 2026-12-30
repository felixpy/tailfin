import * as T from 'three/webgpu';
import { float, mix, normalMap, positionLocal, texture, uv, vec2, vec3 } from 'three/tsl';
import type { VehicleContext } from '../index';

const size = 256;
const tile = 0.12;

function droplets() {
  let seed = 947;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const rgba = new Uint8ClampedArray(size * size * 4);
  const drops = new Float32Array(size * size);
  const cell = (x: number, y: number) => ((x + size) % size) + size * ((y + size) % size);
  for (let i = 0; i < 93; i++) {
    const cx = random() * size,
      cy = random() * size;
    const radius = 0.62 + random() ** 3 * 3.54;
    const elongation = 1 + random() * 0.47;
    for (let y = Math.floor(cy - radius * elongation); y <= cy + radius * elongation; y++) {
      for (let x = Math.floor(cx - radius); x <= cx + radius; x++) {
        const r = 1 - ((x - cx) / radius) ** 2 - ((y - cy) / (radius * elongation)) ** 2;
        if (r > 0) {
          const j = cell(x, y);
          drops[j] = Math.max(drops[j]!, radius * Math.sqrt(r) * 0.72);
        }
      }
    }
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = cell(x, y);
      const grain = random() - 0.5,
        pore = random() ** 6;
      const du = drops[cell(x - 1, y)]! - drops[cell(x + 1, y)]!;
      const dv = drops[cell(x, y - 1)]! - drops[cell(x, y + 1)]!;
      const bead = Math.min(1, drops[i]! * 2);
      const a = (x * 2 * Math.PI) / size,
        b = (y * 2 * Math.PI) / size;
      const ripple = Math.sin(8 * a + 2 * Math.cos(2 * b)) + Math.sin(5 * b + 4 * Math.sin(3 * a));
      const film = Math.sin(2 * a + b + Math.sin(5 * b)) + 0.48 * ripple;
      rgba[4 * i] = 211 + 75 * grain - 92 * pore - 29 * bead;
      rgba[4 * i + 1] = 128 + 26 * grain + 32 * film - 122 * bead;
      rgba[4 * i + 2] = 128 + 75 * du + 1.4 * grain + 0.49 * ripple;
      rgba[4 * i + 3] = 128 + 75 * dv + 1.4 * (random() - 0.5) + 0.68 * film;
    }
  }
  return new Uint8Array(rgba.buffer);
}

let pixels: Uint8Array | undefined;

export function wetFilm(ctx: VehicleContext, stock: T.Node<'float'>) {
  pixels ??= droplets();
  const map = ctx.bag.track(new T.DataTexture(pixels, size, size));
  map.name = 'Pool · water beads';
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  const surface = texture(map, uv().div(tile));
  const foam = stock.smoothstep(0.385, 0.441);
  const stipple = surface.r.sub(0.77);
  const slope = surface.ba.sub(128 / 255).mul(foam.mul(0.66).add(0.58));
  const detail = normalMap(vec3(slope.add(0.5), 1));
  const color = stipple.mul(foam.mul(0.47).add(0.039)).add(1);
  const polish = surface.g.sub(0.5).mul(foam.mul(0.175).add(0.111));
  const rough = stock.add(polish).clamp(0.135, 0.68);
  return { detail, color, rough, foam };
}

function stamp() {
  if (typeof OffscreenCanvas === 'undefined') return;
  const canvas = new OffscreenCanvas(320, 512);
  const pen = canvas.getContext('2d');
  if (!pen) return;
  pen.fillStyle = '#000';
  pen.fillRect(0, 0, 320, 512);
  pen.translate(160, 256);
  pen.scale(1, -1);
  pen.fillStyle = pen.strokeStyle = '#00f';
  pen.beginPath();
  pen.moveTo(-135, -13);
  pen.bezierCurveTo(-113, 28, -97, 106, -104, 249);
  pen.lineTo(-84, 249);
  pen.bezierCurveTo(-75, 124, -88, 51, -135, -13);
  pen.fill();
  pen.strokeStyle = '#0f0';
  pen.lineWidth = 4;
  pen.beginPath();
  pen.moveTo(-123, -8);
  pen.bezierCurveTo(-75, 54, -69, 123, -76, 240);
  pen.stroke();
  pen.translate(0, -129);
  pen.strokeStyle = '#00f';
  pen.lineWidth = 2;
  for (const side of [1, -1]) {
    for (let i = 0; i < 3; i++) {
      pen.beginPath();
      pen.moveTo(side * (19 - i * 2), 1 + i * 5);
      pen.lineTo(side * (42 - i * 6), -9 + i * 7);
      pen.lineTo(side * (35 - i * 6), -2 + i * 7);
      pen.fill();
    }
  }
  pen.beginPath();
  pen.arc(0, 0, 17, 0, Math.PI * 2);
  pen.stroke();
  pen.textAlign = 'center';
  pen.font = 'italic bold 17px Georgia,serif';
  pen.fillText('48', 0, 6);
  return new T.CanvasTexture(canvas);
}

export function boardInk(ctx: VehicleContext, coat: T.Node<'vec3'>, foam: T.Node<'float'>) {
  const ink = stamp();
  if (!ink) return coat;
  ctx.bag.track(ink);
  ink.name = 'Pool · board print';
  ink.anisotropy = 4;
  const p = positionLocal;
  const mark = texture(ink, p.xz.div(vec2(0.32, 0.512)).add(0.5)).rgb;
  const amount = p.y.smoothstep(0.016, 0.019).mul(foam);
  const white = mark.b.mul(amount);
  const accent = mark.g.mul(amount);
  return mix(coat, vec3(0, 0, 1), white)
    .mul(float(1).sub(accent))
    .add(vec3(0, accent, 0));
}
