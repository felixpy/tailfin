import {
  CanvasTexture,
  type Node,
  Texture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  DataTexture,
} from 'three/webgpu';
import { float, mix, vec2, vec3 } from 'three/tsl';
import { stripCoverage } from './strip-coverage';
import { bayRepeat, bayWidth } from './sky-gate-cabins';
import type { ShipContext } from './spec';

function map(ctx: Pick<ShipContext, 'bag'>, pixels: Uint8ClampedArray, width: number) {
  const image = ctx.bag.track(
    new DataTexture(new Uint8Array(pixels.buffer), width, pixels.length / (width * 4)),
  );
  image.wrapS = image.wrapT = RepeatWrapping;
  image.magFilter = LinearFilter;
  image.minFilter = LinearMipmapLinearFilter;
  image.generateMipmaps = true;
  image.anisotropy = 4;
  image.needsUpdate = true;
  return image;
}

export function suites(ctx: Pick<ShipContext, 'bag'>) {
  const width = bayRepeat * 24;
  const pixels = new Uint8ClampedArray(width * 24 * 16 * 4);
  const radiance = new Uint8ClampedArray(width * 24 * 16);
  const line = new Float32Array(12 * 4);
  for (let row = 0; row < 24; row++) {
    const publicDeck = row < 2;
    for (let col = 0; col < bayRepeat; col++) {
      const id =
        (Math.imul(col + 11, 1664525) ^
          Math.imul((publicDeck ? 0 : row) * 69 + col * 19, 1103515245)) >>>
        0;
      const landing = col % 19 === 0 || (col > 39 && col < 42);
      const bank = (Math.imul((col >> 2) + 71, 3074491) ^ Math.imul(row >> 1, 2166136261)) >>> 0;
      const warm = (bank >>> 7) % 5 !== 0;
      const lit = (id >>> 7) % 23 < (publicDeck ? 12 : landing ? 8 : 1 + ((bank >>> 4) % 6));
      const shade = publicDeck || landing ? 0 : (id >>> 3) % 11;
      const lamp = (id >>> 19) & 1 ? 6 : 17;
      const drape = publicDeck ? 0 : (id >>> 16) % 5;
      const spill = (landing || publicDeck ? 19 : 4) + ((bank >> 8) & 7);
      for (let v = 0; v < 16; v++) {
        if (!(v & 1)) line.fill(0);
        const floor = publicDeck ? row * 16 + v : v;
        const high = publicDeck ? 31 : 15;
        for (let u = 0; u < 24; u++) {
          const i = ((row * 16 + v) * width + col * 24 + u) * 4;
          const mullion = u === 12 || (landing && u % 6 === 0);
          const reveal = u === 1 || u === 23 || floor === high - 1;
          const glass = u !== 0 && floor > 1 && floor < high;
          const blind = shade > 6 && floor > high - (shade - 5) * 3;
          const curtain = (drape > 0 && (u <= drape || u >= 24 - drape)) || blind;
          const level = glass ? 91 + ((id >> 17) & 63) : floor === 0 ? 53 : 121;
          const pool = Math.max(0, 1 - Math.abs(u - lamp) / 7);
          const wash = 0.48 + 0.32 * (floor / high) + pool * 0.27;
          const credenza = floor < high * 0.29 && u < lamp + 3 && u > lamp - 6;
          const reading = Math.max(0, 1 - Math.abs(floor - high * 0.68) / 3.5) * pool * pool;
          const strength = lit ? (credenza ? 33 : (114 + (bank % 47)) * wash + 96 * reading) : 0;
          pixels[i] = curtain ? 214 : reveal ? 63 : level;
          pixels[i + 1] = warm ? strength : 0;
          pixels[i + 2] = warm ? 0 : strength;
          pixels[i + 3] = glass ? (curtain ? 156 : 255) * (mullion ? 0.54 : 1) : 0;
          const j = (u >> 1) * 4;
          const transmittance = pixels[i + 3]! / (255 * 4);
          const output = (spill * wash + strength * 0.814) * transmittance;
          const task = credenza ? 18 : 54 * wash + 198 * reading;
          line[j]! += task * transmittance;
          line[j + (warm ? 1 : 2)]! += output;
          line[j + 3]! += pixels[i + 3]! * 0.25;
        }
        if (v & 1) radiance.set(line, ((row * 8 + (v >> 1)) * (width >> 1) + col * 12) * 4);
      }
    }
  }
  return { near: map(ctx, pixels, width), far: map(ctx, radiance, width >> 1) };
}

export function distantGlazing(
  cells: Node<'vec2'>,
  rise: Node<'float'>,
  pixel: Node<'vec2'>,
  occupancy: Node<'vec4'>,
  reading: Node<'float'>,
  daylight: Node<'float'>,
  incidence: Node<'float'>,
  slope: Node<'float'>,
  grazing: Node<'float'>,
  reflected: Node<'vec3'>,
) {
  const span = pixel.mul(vec2(1 / bayWidth, rise.reciprocal()));
  const publicDeck = rise.greaterThan(6.35);
  const terrace = rise.sub(5).abs().lessThan(0.26);
  const trim = terrace.select(0.48, 0.541);
  const reach = terrace.select(slope.mul(1.76).clamp(-0.64, 0.64), 0);
  const height = trim.add(reach.abs());
  const floor = stripCoverage(
    cells.y.add(trim.sub(reach).mul(0.5).div(rise)),
    height.div(rise),
    span.y,
  );
  const reveal = stripCoverage(
    cells.y.add(trim.sub(reach.min(0)).add(0.158).div(rise)),
    float(0.316).div(rise),
    span.y,
  );
  const spacing = publicDeck.select(3, 1);
  const pier = publicDeck.select(1.53, terrace.select(0.401, 0.301));
  const post = stripCoverage(
    cells.x.div(spacing),
    pier.div(spacing.mul(bayWidth)),
    span.x.div(spacing),
  );
  const pane = floor.oneMinus().mul(post.oneMinus());
  const interior = vec3(0.038, 0.052, 0.071).mul(occupancy.a.mul(0.564).add(0.301));
  const window = occupancy.a.mul(0.576).add(0.492);
  const cold = vec3(0.478, 0.741, 1).mul(occupancy.b);
  const light = vec3(1, 0.514, 0.203).mul(occupancy.g).add(cold);
  const use = mix(
    reading,
    publicDeck.select(0.555, 0.3335),
    span.x.max(span.y).smoothstep(0.18, 0.5),
  );
  const local = vec3(0.431, 0.182, 0.079).mul(occupancy.r).mul(use);
  const lamps = light.add(local).mul(daylight.mul(-0.205).add(0.412));
  const wall = interior.mul(daylight.mul(0.78).add(0.22));
  const backing = wall.add(lamps).mul(grazing.mul(0.67).oneMinus());
  const reflectance = vec3(0.087, 0.136, 0.18).add(grazing.mul(0.313));
  const reflectedSky = reflected.mul(reflectance).mul(window);
  const glass = backing.add(reflectedSky);
  const ceramic = vec3(0.19, 0.212, 0.232).add(vec3(0.51, 0.438, 0.324).mul(incidence.max(0)));
  const board = reach.lessThan(0).select(vec3(0.225, 0.138, 0.078), vec3(0.067, 0.058, 0.054));
  const course = mix(ceramic, board, reach.abs().div(height));
  const spill = vec3(0.083, 0.078, 0.074).add(lamps.mul(0.51));
  const ledge = mix(spill, course, daylight);
  const visible = pane.sub(reveal.mul(0.61).mul(post.oneMinus()));
  return glass.mul(visible).add(ledge.mul(pane.oneMinus()));
}

export function flowers({ bag }: ShipContext) {
  if (import.meta.env.SSR) return bag.track(new Texture());
  const card = document.createElement('canvas');
  card.width = 320;
  card.height = 160;
  const brush = card.getContext('2d');
  const floral = bag.track(new CanvasTexture(card));
  if (!brush) return floral;
  const dab = (x: number, y: number, r: number, a: number, color: string) => {
    brush.beginPath();
    brush.ellipse(x, y, r, r * 0.48, a, 0, 2 * Math.PI);
    brush.fillStyle = color;
    brush.fill();
  };
  brush.strokeStyle = '#586d33';
  for (let i = 0; i < 38; i++) {
    const u = i * 2.4,
      c = i % 2 ? 240 : 80;
    const x = Math.cos(u) * (55 - (i % 11) * 3);
    const h = (i % 2 ? 114 : 82) + 14 * Math.sin(u * 9) - x * x * 0.015;
    brush.beginPath();
    brush.moveTo(c, 157);
    brush.quadraticCurveTo(c + x * 0.16, 164 - h * 0.61, c + x, 157 - h);
    brush.stroke();
    dab(c + x * 0.6, 157 - h * 0.74, 13, -1.13 - u, i % 3 ? '#708044' : '#354a32');
    if (i % 5 === 0) continue;
    for (let j = 0; j < 8; j++) {
      const v = j * 2.4 + u;
      const tone = j % 3 ? '#fff2ce' : i % 2 ? '#f1b56c' : '#dda682';
      dab(c + x + Math.cos(v) * 5, 157 - h + Math.sin(v) * 4, 5 + (j % 3), v, tone);
    }
    dab(c + x, 157 - h, 3, u, '#c58135');
  }
  return floral;
}

export function relief(ctx: ShipContext) {
  const data = new Uint8ClampedArray(256 * 256 * 4);
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      const u = (x * Math.PI) / 128,
        v = (y * Math.PI) / 128;
      const ripple = Math.sin(5 * u + 2 * v + Math.sin(3 * v));
      const swell = Math.sin(8 * v - 3 * u + 1.1 * ripple);
      const wave = Math.sin(22 * u + 11 * v + swell);
      const seam = Math.sin(9 * u + 8 * v + 0.68 * swell) + Math.cos(7 * v - 6 * u + ripple);
      const i = (y * 256 + x) * 4;
      data[i] = 128 + ripple * 61 + wave * 26;
      data[i + 1] = 128 + swell * 69 - wave * 22;
      data[i + 2] = 48 + 141 * Math.exp(-seam * seam * 14) + ripple * 19;
      data[i + 3] =
        154 + 30 * Math.sin(19 * v + Math.sin(7 * v + u)) + 8 * wave + 14 * Math.cos(77 * v);
    }
  return map(ctx, data, 256);
}
