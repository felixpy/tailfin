import * as T from 'three/webgpu';
import {
  mix,
  normalMap,
  normalView,
  positionLocal,
  positionViewDirection,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
} from 'three/tsl';
import { half, span, target, wall } from './bungee-bed';
import { surfaceStock } from './deck-coatings';
import { bootContact } from './bungee-surfaces';
import type { ShipContext } from './spec';

export const netCoverage = {
  side: T.DoubleSide,
  transparent: true,
  forceSinglePass: true,
  depthWrite: false,
  blending: T.CustomBlending,
  blendSrc: T.SrcAlphaFactor,
  blendDst: T.OneMinusSrcAlphaFactor,
  blendSrcAlpha: T.ZeroFactor,
  blendDstAlpha: T.OneMinusSrcAlphaFactor,
} as const;

function court(ctx: ShipContext) {
  if (typeof OffscreenCanvas === 'undefined') return;
  const px = 48;
  const canvas = new OffscreenCanvas(half * 2 * px, span * px);
  const p = canvas.getContext('2d');
  if (!p) return;
  p.scale(px, px);
  p.translate(half, 0);
  const field = p.createLinearGradient(0, 0, 0, span);
  field.addColorStop(0, '#273c45');
  field.addColorStop(0.26, '#375b63');
  field.addColorStop(1, '#2f4957');
  p.fillStyle = field;
  p.fillRect(-half, 0, 2 * half, span);
  const border = (inset: number, width: number, color: string) => {
    p.strokeStyle = color;
    p.lineWidth = width;
    p.strokeRect(-half + inset, inset, 2 * (half - inset), span - 2 * inset);
  };
  const white = '#cadacd',
    orange = '#ed9a50';
  border(0.5, 1, '#192b36');
  border(0.385, 0.313, '#d27c37');
  border(0.82, 0.08, white);
  border(2.75, 0.058, '#70a6ab');
  for (const side of [-1, 1]) {
    p.save();
    p.scale(side, 1);
    p.fillStyle = '#294754';
    p.fillRect(9.31, 1, 1.64, span - 2);
    p.fillStyle = '#89aab0';
    for (let n = 0; n < 9; n++) p.fillRect(9.56, 1.5 + 3 * n, 0.48, 0.062);
    p.fillStyle = white;
    for (const z of [2.5, span - 2.5]) {
      p.fillRect(8.76, z, 0.78, 0.117);
      p.fillRect(9.13, z - 0.36, 0.091, 0.82);
    }
    p.restore();
  }
  const aim = wall - target;
  const ring = (r: number, start: number, end: number, line: number, color: string) => {
    p.strokeStyle = color;
    p.lineWidth = line;
    p.beginPath();
    p.arc(0, aim, r, start, end);
    p.stroke();
  };
  const centre = p.createRadialGradient(0, aim, 0, 0, aim, 2.83);
  centre.addColorStop(0, '#37515a');
  centre.addColorStop(0.732, '#2c4149');
  centre.addColorStop(1, '#1a2c37');
  p.fillStyle = centre;
  p.beginPath();
  p.arc(0, aim, 2.83, 0, Math.PI * 2);
  p.fill();
  ring(2.83, 0, Math.PI * 2, 0.045, '#8ba7a6');
  ring(2.42, 0, Math.PI * 2, 0.143, white);
  ring(1.94, 0, Math.PI * 2, 0.044, '#779899');
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    ring(2.64, a - 0.254, a + 0.254, 0.198, orange);
    p.save();
    p.translate(0, aim);
    p.rotate(a);
    p.fillStyle = white;
    p.fillRect(-0.068, 0, 0.136, 0.74);
    p.fillRect(-0.047, 1.83, 0.094, 0.49);
    p.restore();
  }
  for (let i = 0; i < 3; i++) {
    const z = 1.28 + i * 0.56;
    p.strokeStyle = i === 0 ? white : '#95c5ba';
    p.lineWidth = 0.135;
    p.beginPath();
    p.moveTo(-0.7, z + 0.31);
    p.lineTo(0, z);
    p.lineTo(0.7, z + 0.31);
    p.stroke();
  }
  let seed = { 'sky-gate': 1309, corona: 98423, nadir: 23911 }[ctx.id];
  const unit = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let j = 0; j < 134; j++) {
    const r = 0.117 + unit() ** 2.03 * 2.83;
    const a = 2 * Math.PI * unit();
    const spin = (unit() - 0.5) * 0.124;
    const length = 0.096 + 0.168 * unit();
    p.save();
    p.translate(Math.cos(a) * r, aim + Math.sin(a) * r * 1.16);
    p.rotate((unit() - 0.5) * (j % 4 ? 1.08 : 3.47));
    p.fillStyle = unit() > 0.52 ? '#acc6c433' : '#0b222f5c';
    for (let i = 0; i < 4; i++) {
      const x = i * 0.023 + unit() * 0.007;
      const width = 0.017 + unit() * 0.036;
      const z = unit() * 0.061;
      const end = length * (0.52 + unit() * 0.5);
      p.beginPath();
      p.moveTo(x, z);
      p.quadraticCurveTo(x + spin, end * 0.63, x, end);
      p.quadraticCurveTo(x + spin + width, end * 0.52, x, z);
      p.fill();
    }
    p.restore();
  }
  const image = ctx.bag.track(new T.CanvasTexture(canvas));
  image.name = 'Skybound · woven markings';
  image.colorSpace = T.SRGBColorSpace;
  image.flipY = false;
  image.anisotropy = 4;
  return image;
}

function weave(ctx: ShipContext) {
  const size = 256,
    pitch = 32;
  const yarn = new Uint8ClampedArray(size * size * 4);
  const relief = new Uint8ClampedArray(yarn.length);
  const heights = new Float32Array(size * size);
  const { smoothstep } = T.MathUtils;
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const idx = i + size * j;
      const u = (i + 0.5) / pitch,
        v = (j + 0.5) / pitch;
      const a = ((u % 1) - 0.5) * 2.56,
        b = ((v % 1) - 0.5) * 2.56;
      const shift = Math.sin(Math.PI * u) * Math.sin(Math.PI * v);
      const line = (d: number, direction: number) =>
        Math.sqrt(Math.max(0, 1 - d ** 4)) * (0.964 + direction * shift * 0.187);
      const across = line(a, 1),
        along = line(b, -1);
      const raised = across > along;
      const thread = raised ? u : v;
      const twist = (raised ? v : u) * 8 + thread * 5;
      const fibre = Math.cos(twist * 2 * Math.PI) + 0.59 * Math.sin(thread * 22 * Math.PI);
      const crest = Math.max(across, along);
      const crossing = raised ? along : across;
      const shade = 0.429 + 0.604 * crest + 0.088 * fibre - crossing * 0.112;
      const edge = Math.min(Math.abs(a), Math.abs(b));
      const cover = 1 - smoothstep(edge, 0.91, 1.07);
      heights[idx] = crest * 0.84 + 0.024 * fibre;
      yarn[idx * 4] = shade * 242;
      yarn[idx * 4 + 1] = 208 + fibre * 16 - crest * 21;
      yarn[idx * 4 + 2] = cover * 255;
      yarn[idx * 4 + 3] = 255;
    }
  const at = (x: number, y: number) => heights[(x & 255) + size * (y & 255)]!;
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const dx = at(i - 1, j) - at(i + 1, j),
        dy = at(i, j - 1) - at(i, j + 1);
      const inv = 127 / Math.hypot(dx, dy, 0.68),
        index = 4 * (j * size + i);
      relief[index] = 128 + dx * inv;
      relief[index + 1] = 128 + dy * inv;
      relief[index + 2] = 128 + 0.68 * inv;
      relief[index + 3] = 255;
    }
  const tile = (bytes: Uint8ClampedArray) => {
    const map = ctx.bag.track(new T.DataTexture(new Uint8Array(bytes.buffer), size, size));
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.repeat.set((half * 2) / 0.3072, span / 0.3072);
    map.magFilter = T.LinearFilter;
    map.minFilter = T.LinearMipmapLinearFilter;
    map.anisotropy = 4;
    map.generateMipmaps = map.needsUpdate = true;
    return texture(map);
  };
  return { fiber: tile(yarn), slope: tile(relief) };
}
export function webbing(ctx: ShipContext) {
  const m = ctx.bag.track(
    new T.MeshStandardNodeMaterial({
      name: 'Skybound · tensioned webbing',
      ...netCoverage,
      metalness: 0,
      roughness: 0.7,
    }),
  );
  const field = court(ctx);
  const { fiber, slope } = weave(ctx);
  const q = uv().mul(vec2(half * 2, span));
  const edge = uv()
    .min(uv().oneMinus())
    .mul(vec2(half * 2, span));
  const d = edge.x.min(edge.y);
  const hem = d.smoothstep(0.176, 0.227).oneMinus();
  const strike = q.sub(vec2(half, wall - target));
  const reinforcement = strike.length().smoothstep(2.783, 2.94).oneMinus();
  const contact = bootContact().mul(d.smoothstep(0.051, 0.31).mul(0.614).add(0.386));
  const thread = texture(surfaceStock(ctx), positionLocal.xz.div(1.198));
  const wear = strike
    .mul(vec2(1.37, 0.84))
    .length()
    .add(thread.a.mul(0.28))
    .smoothstep(0.14, 1.7)
    .oneMinus();
  const tarnish = thread.a.sub(0.5).mul(0.184).add(1).add(wear.mul(0.183));
  const doubleLayer = hem.max(reinforcement.mul(0.735));
  if (field) {
    const plain = texture(field).rgb.mul(fiber.r);
    const binding = vec3(0.036, 0.059, 0.071).mul(thread.b.mul(0.56).add(0.729));
    const cloth = mix(plain, binding, hem).mul(contact).mul(tarnish);
    m.colorNode = cloth;
    const day = uniform(1).onRenderUpdate(() =>
      T.MathUtils.smoothstep(ctx.lighting.sunElevation, -7, 18),
    );
    m.emissiveNode = cloth
      .mul(vec3(0.159, 0.214, 0.249))
      .mul(day)
      .mul(doubleLayer.mul(-0.7).add(1));
  } else m.color.setHex(0x305767);
  m.aoNode = contact;
  m.normalNode = normalMap(slope);
  m.roughnessNode = fiber.g.sub(wear.mul(0.085));
  const facing = normalView.dot(positionViewDirection).abs();
  const through = facing.smoothstep(0.037, 0.824).mul(0.932).add(0.068);
  m.opacityNode = fiber.b.oneMinus().mul(doubleLayer.oneMinus()).mul(through).oneMinus();
  return m;
}
