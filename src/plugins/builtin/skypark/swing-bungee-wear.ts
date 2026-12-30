import * as T from 'three/webgpu';
import { texture, vec2 } from 'three/tsl';
import type { ShipContext } from './spec';

const resolution = 128;
const charts = {
  dock: { width: 416, height: 1216, start: -1.125 },
  lane: { width: 256, height: 800, start: -6.25 },
  wall: { width: 288, height: 1120, start: -8.75 },
};
type Surface = keyof typeof charts;

export function soleWear(ctx: Pick<ShipContext, 'id' | 'bag'>, surface: Surface) {
  const { width, height, start } = charts[surface];
  const data = new Uint8Array(width * height * 2);
  for (let i = 0; i < data.length; i += 2) data[i] = 128;
  let seed = { 'sky-gate': 542, corona: 4933, nadir: 2207 }[ctx.id] ^ height;
  const jitter = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2147483648 - 1;

  function skid(x: number, y: number, angle: number, load: number, turn = 0) {
    const cx = width / 2 + (x + jitter() * 0.024) * resolution;
    const cy = (y - start + jitter() * 0.028) * resolution;
    const heading = angle + jitter() * 0.18;
    const c = Math.cos(heading),
      s = Math.sin(heading);
    const length = 0.102 + jitter() * 0.041;
    const pressure = load * (0.89 + jitter() * 0.11);
    const breadth = 0.049 + jitter() * 0.016;
    const toe = jitter() * 0.061;
    const transfer = jitter() < -0.22 ? -0.86 : 1;
    const curve = turn + 0.012 * jitter();
    const frequency = 213 + jitter() * 52;
    const r = Math.ceil(0.282 * resolution);
    for (let j = Math.max(2, Math.floor(cy) - r); j <= Math.min(height - 3, cy + r); j++)
      for (let i = Math.max(2, Math.floor(cx) - r); i <= Math.min(width - 3, cx + r); i++) {
        const a = (i + 0.5 - cx) / resolution,
          b = (j + 0.5 - cy) / resolution;
        const u = a * c - b * s,
          v = a * s + b * c;
        const d = (u / 0.158) ** 2 + (v / 0.236) ** 2;
        if (d >= 1) continue;
        const k = (i + j * width) * 2;
        const compression = pressure * (1 - d) ** 2;
        data[k + 1] = Math.round(data[k + 1]! + (255 - data[k + 1]!) * compression);
        const t = (v - toe) / length;
        if (Math.abs(t) >= 1) continue;
        const across = u - curve * (t * t - 0.3);
        const lug = across / breadth;
        if (Math.abs(lug) >= 1) continue;
        const rib = 0.49 + 0.32 * Math.sin(across * frequency + 0.4 * t) + jitter() * 0.19;
        const edge = (1 - lug * lug) * (1 - t * t);
        const smear = (136 * transfer * rib - 24 * lug) * edge * load;
        data[k] = Math.round(T.MathUtils.clamp(data[k]! + smear, 6, 250));
      }
  }

  if (surface === 'dock') {
    skid(-1.08, 7.52, -0.5, 0.73, 0.045);
    skid(-0.84, 7.41, -1.06, 0.82, -0.037);
    skid(-0.98, 7.59, 0.87, 0.57);
    skid(-0.43, 7.22, -1, 0.49);
    skid(-0.15, 7.61, 0.08, 0.66);
    skid(0.23, 7.45, -0.62, 0.83, 0.036);
    skid(0.06, 6.86, 0.16, 0.46);
    skid(0.43, 5.67, 0.29, 0.35);
    skid(0.18, 4.04, -0.2, 0.41);
    skid(0.73, 2.59, -0.04, 0.49);
    skid(-0.41, 2.1, 0.63, 0.39);
    skid(-0.79, 1.79, 0.18, 0.65);
    skid(-0.59, 1.64, -0.67, 0.78, 0.04);
    skid(0.79, 1.86, 0.16, 0.74);
    skid(0.55, 1.69, 0.71, 0.97, -0.044);
    skid(0.45, 1.62, 1.14, 0.71, -0.031);
    skid(0.83, 1.56, -0.22, 0.7);
    skid(-0.55, 0.69, 0.1, 0.38);
    skid(0.57, 0.84, 0.13, 0.64);
    skid(0.72, 0.38, 0.37, 0.77, 0.035);
    skid(0.45, 0.14, 0.97, 0.78, 0.049);
    skid(-0.34, 0.08, -0.96, 0.68);
    skid(-0.11, -0.055, 0.06, 0.88);
    skid(0.14, 0.034, -0.36, 0.87, -0.03);
    skid(0.22, -0.012, 0.47, 0.52);
  } else if (surface === 'wall') {
    for (const drift of [0, -0.109, 0.193, 0.053, -0.397, 0.54]) {
      const force = 1 / (1 + Math.abs(drift) * 3.6);
      const rise = drift * 0.29 + jitter() * 0.082;
      skid(drift - 0.161, rise - 6.003, -0.08, force);
      skid(drift + 0.161, rise - 3.94, 0.06, force * 0.81);
      skid(drift - 0.161, rise - 2.166, -0.14, force * 0.69);
      skid(drift + 0.161, rise - 0.713, 0.16, force * 0.87, 0.025);
    }
  } else {
    for (let i = 0; i < 13; i++) {
      const sign = i % 2 ? -1 : 1;
      skid(
        sign * 0.152 + jitter() * 0.239,
        -0.39 - i * 0.358,
        jitter() * 0.27,
        0.37 + jitter() * 0.17,
      );
    }
    skid(-0.32, -5.11, 0.41, 0.62);
    skid(0.31, -4.94, -0.05, 0.78);
    skid(0.22, -5.35, 0.09, 0.92);
    skid(-0.18, -5.45, 0.11, 0.79);
    skid(-0.224, -5.62, -0.21, 0.76);
    skid(0.156, -5.56, -0.44, 0.84, -0.034);
    skid(0.056, -5.67, -0.05, 0.7);
    skid(-0.414, -5.27, 0.1, 0.52);
    skid(-0.137, -5.31, 0.73, 0.87, 0.03);
    skid(0.26, -5.83, 0.53, 0.65, -0.042);
  }
  const map = ctx.bag.track(new T.DataTexture(data, width, height, T.RGFormat));
  map.name = 'Sole contact · ' + surface;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.anisotropy = 4;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  const scale = new T.Vector2(resolution / width, resolution / height);
  const offset = new T.Vector2(0.5, -start * scale.y);
  return {
    map,
    scale,
    offset,
    at(point: T.Node<'vec2'>) {
      const track = texture(map, point.mul(vec2(scale)).add(vec2(offset)));
      return { rub: track.r.sub(128 / 255).mul(2), load: track.g };
    },
  };
}
