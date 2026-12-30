import * as T from 'three/webgpu';
import { registry } from './ship-livery';
import { laminate } from './ship-laminate';
import { bayLighting, lampReflections } from './ship-bay-light';
import {
  varying,
  vertexColor,
  attribute,
  dot,
  modelViewMatrix,
  normalMap,
  normalView,
  texture,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import type { VehicleContext } from '@/plugins/sdk';
import { paintedColor, reflection, surface as finish } from '@/plugins/sdk/surface';

function seed(n: number) {
  let state = n;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function crinkle(size: number, random: () => number) {
  const field = Array.from({ length: size * size }, random);
  const at = (x: number, y: number) => field[(x % size) + (y % size) * size]!;
  return (u: number, v: number) => {
    const x = u * size,
      y = v * size;
    const a = Math.floor(x),
      b = Math.floor(y),
      i = x - a,
      j = y - b;
    const s = at(a, b),
      t = at(a + 1, b),
      q = at(a, b + 1),
      r = at(a + 1, b + 1);
    if (s + r > 1)
      return i > j ? (1 - i) * s + (i - j) * t + j * r : (1 - j) * s + (j - i) * q + i * r;
    return i + j < 1
      ? (1 - i - j) * s + i * t + j * q
      : (i + j - 1) * r + (1 - i) * q + (1 - j) * t;
  };
}

function foilField() {
  const random = seed(116);
  const broad = crinkle(6, random),
    fold = crinkle(21, random),
    fine = crinkle(69, random);
  return (x: number, y: number, n: number) => {
    const u = x / n,
      v = y / n;
    const a = broad(u, v),
      b = fold(u + 0.043 * a, v + 0.021 * a),
      c = fine(u + 0.012 * b, v + 0.008 * b);
    const crease = Math.abs(a + b * 0.22 - 0.59);
    const h = crease * 1.06 + Math.abs(b - 0.47) * 0.31 + c * 0.068;
    const d = Math.min(x, y, n - 1 - x, n - 1 - y);
    const glint = random() * 0.016;
    if (d < 2) return [0.39, 0.48, 0.22, 0.45, 0.46];
    if (d < 8) return [0.69 + 0.17 * b, 0.37 + glint, 0.32 + 0.03 * c, 0.84, 0.56];
    const free = Math.min(1, (d - 8) / 19);
    const pinch = Math.max(0, 1 - crease * 24);
    const shade = 0.66 + 0.31 * b + 0.065 * c - pinch * 0.14 + glint;
    return [
      shade,
      0.232 + glint + c * 0.108,
      0.281 + (h - 0.281) * free,
      0.91 + free * 0.09 - pinch * 0.15,
    ];
  };
}

function skinField() {
  const random = seed(43);
  const streak = Array.from({ length: 256 }, random);
  const dusty = crinkle(11, random);
  const press = crinkle(5, random);
  const coat = Array.from({ length: 128 }, random);
  return (x: number, y: number, n: number) => {
    const d = Math.min(x, y, n - 1 - x, n - 1 - y);
    const mote = random();
    const spot = dusty(x / n, y / n);
    const roll = press(x / n, y / n);
    const thread = streak[x]!;
    const fastener = d === 5 && (x + y) % 14 < 2;
    const wear = (1 - d / 30) * Math.max(0, thread - 0.6) * 0.21;
    const shadow = 0.2 * Math.max(0, 1 - d / 12) + Math.max(0, wear);
    const row = Math.floor(y / 32);
    const span = row % 3 === 1 ? 32 : 64;
    const xx = x % span,
      yy = y % 32;
    const cell = coat[8 * row + Math.floor(x / span)]!;
    const joint = Math.min(xx, span - 1 - xx, yy, 31 - yy);
    const keeper = cell < 0.42 && (xx === 4 || xx === span - 5) && yy > 12 && yy < 18;
    const weather = 0.033 * spot + 0.015 * mote + 0.069 * (roll - 0.5);
    const cavity = Math.max(0, 1 - joint / 4);
    const level = 0.705 + 0.158 * cell + weather - shadow - cavity * 0.11;
    if (d === 0) return [0.23, 0.72, 0.24, 0.33];
    if (d === 1) return [0.48, 0.61, 0.31, 0.62];
    if (d === 3) return [0.94, 0.43, 0.51, 0.96];
    if (fastener) return [0.32, 0.39, 0.42, 0.72, 0.66];
    if (keeper) return [0.51, 0.46, 0.492, 0.83, 0.54];
    if (joint === 0) return [0.54, 0.64, 0.373, 0.61];
    if (joint === 1) return [0.89, 0.53, 0.474, 0.88];
    const height = 0.435 + 0.029 * spot + 0.032 * roll + 0.003 * mote - 0.045 * shadow;
    return [
      level,
      0.432 + 0.116 * spot + 0.117 * cell + shadow,
      height,
      1 - shadow - cavity * 0.13,
    ];
  };
}

const n = 256;

function packedMap(ctx: VehicleContext, bytes: Uint8ClampedArray) {
  const format = bytes.length === 2 * n * n ? T.RGFormat : T.RGBAFormat;
  const t = ctx.bag.track(new T.DataTexture(new Uint8Array(bytes.buffer), n, n, format));
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

const transport = varying(vec4(uv(1), uv(2)))
  .setInterpolation('perspective', 'centroid')
  .clamp();
const exposure = transport.x.mul(0.957).add(0.043);

function coated(
  ctx: VehicleContext,
  name: string,
  metalness: number,
  roughness: number,
  fill: number,
) {
  const source = ctx.bag.track(
    new T.MeshStandardMaterial({ name, vertexColors: true, metalness, roughness }),
  );
  const material = ctx.bag.track(
    finish(source, {
      transfer: true,
      skyFill: vec3(1.38, 1.13, 0.98).mul(fill),
      sky: 1 + 0.12 * fill,
    }),
  );
  material.aoNode = exposure;
  material.emissiveNode = bayLighting(metalness).mul(exposure.mul(0.61).add(0.39));
  return material;
}

function finishMaps(
  ctx: VehicleContext,
  field: ReturnType<typeof skinField>,
  metalness: number,
  relief: number,
) {
  const bytes = new Uint8ClampedArray(n * n * 4);
  const slopes = new Uint8ClampedArray(n * n * 2);
  const heights = new Float32Array(n * n);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const values = field(x, y, n);
      const j = y * n + x;
      bytes[4 * j] = values[0]! * 255;
      bytes[4 * j + 1] = values[1]! * 255;
      bytes[4 * j + 2] = (values[3] ?? 1) * 255;
      bytes[4 * j + 3] = (values[4] ?? metalness) * 255;
      heights[j] = values[2]!;
    }
  const height = (x: number, y: number) => heights[((y + n) % n) * n + ((x + n) % n)]!;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const dx = (height(x - 1, y) - height(x + 1, y)) * relief;
      const dy = (height(x, y - 1) - height(x, y + 1)) * relief;
      const inv = 127.5 / Math.hypot(dx, dy, 1);
      const i = (y * n + x) * 2;
      slopes[i] = 127.5 + dx * inv;
      slopes[i + 1] = 127.5 + dy * inv;
    }
  return { sample: texture(packedMap(ctx, bytes)), normals: packedMap(ctx, slopes) };
}

function surface(
  ctx: VehicleContext,
  name: string,
  field: ReturnType<typeof skinField>,
  metalness: number,
  relief: number,
  fill: number,
) {
  const { sample, normals } = finishMaps(ctx, field, metalness, relief);
  const material = coated(ctx, name, metalness, 0.4, fill);
  material.colorNode = paintedColor.rgb.mul(sample.r);
  material.roughnessNode = sample.g;
  material.aoNode = sample.b.mul(exposure);
  material.metalnessNode = sample.a;
  material.normalMap = normals;
  return material;
}

function ceramicField() {
  const random = seed(613);
  const broad = crinkle(9, random),
    press = crinkle(29, random);
  const courses = [0, 32, 64, 86, 128, 160, 192, 224, 256];
  const tiles = Array.from({ length: 64 }, random);
  return (x: number, y: number) => {
    const row = courses.findIndex((h) => y < h) - 1;
    const start = courses[row]!,
      end = courses[row + 1]!;
    const count = row === 3 || row === 4 ? 4 : row % 2 ? 6 : 5;
    const t = (x / n) * count + (row % 2) * 0.5;
    const column = Math.floor(t);
    const fired = tiles[row * 8 + (column % count)]!;
    const d = Math.min(x, y, n - 1 - x, n - 1 - y);
    const margin = Math.max(0, 1 - d / 16);
    const joint = Math.min((Math.abs(t - Math.round(t)) * n) / count, y - start, end - 1 - y);
    const shoulder = Math.max(0, 1 - joint / 3);
    const grain = broad(x / n, y / n) - 0.5;
    const ripple = press(x / n, y / n) - 0.5;
    const speck = random() - 0.5;
    const shade = 0.828 + 0.106 * (fired - 0.5) + 0.092 * grain + 0.044 * ripple + 0.021 * speck;
    const slope = 0.434 + 0.036 * ripple + 0.052 * grain + 0.004 * speck;
    const rough = 0.57 + 0.14 * fired + 0.099 * grain + 0.07 * ripple;
    if (!d) return [0.381, 0.81, 0.217, 0.43, 0.47];
    if (d === 1) return [0.642, 0.74, 0.338, 0.72, 0.48];
    if (d === 2) return [0.915, 0.5, 0.492, 0.973, 0.44];
    if (joint < 0.72) return [shade * 0.785, 0.764, slope - 0.069, 0.82, fired];
    return [
      shade - 0.137 * margin - 0.044 * shoulder,
      rough + 0.085 * margin,
      slope - 0.048 * margin - 0.017 * shoulder,
      1 - 0.173 * margin - 0.089 * shoulder,
      fired,
    ];
  };
}

function thermalCover(ctx: VehicleContext, skin: T.Texture): T.Material {
  const { sample: response, normals } = finishMaps(ctx, ceramicField(), 0, 0.91);
  const m = ctx.bag.track(
    new T.MeshPhysicalNodeMaterial({
      name: 'Selene · porous ceramic facing',
      metalness: 0.008,
      ior: 1.35,
      specularIntensity: 0.36,
    }),
  );
  const sheet = texture(skin, uv().mul(vec2(4, 5)));
  const relief = texture(normals).rg.add(sheet.ba.sub(0.5).mul(0.72));
  const discoloration = vec3(0.106, 0.018, -0.128).mul(response.a.sub(0.5)).add(1);
  m.colorNode = paintedColor.rgb
    .mul(response.r)
    .mul(discoloration)
    .mul(registry(ctx))
    .mul(sheet.r.sub(0.78).mul(0.88).add(1));
  m.normalNode = normalMap(vec3(relief, 1));
  m.setupLightingModel = () => new RecessedLights(true);
  m.roughnessNode = response.g.mul(0.73).add(sheet.g.mul(0.27));
  const edge = attribute('reveal', 'vec4');
  const clearance = edge.x.min(edge.z);
  const aperture = clearance.div(clearance.mul(clearance).add(1).sqrt());
  m.aoNode = response.b
    .mul(exposure)
    .mul(edge.w.greaterThan(0).select(aperture.mul(0.55).add(0.45), 1));
  return m;
}

function rolledMetal(ctx: VehicleContext, skin: T.Texture) {
  const alloy = coated(ctx, 'Selene · titanium spars', 0.632, 0.35, 0.82);
  const oxide = coated(ctx, 'Selene · carbon seals', 0.32, 0.49, 0.36);
  const random = seed(854);
  const grain = crinkle(13, random);
  const brush = crinkle(5, random);
  const bytes = new Uint8ClampedArray(4 * n * n);
  for (let y = 0; y < n; y++) {
    const pass = random() - 0.5;
    for (let x = 0; x < n; x++) {
      const p = 4 * (n * y + x);
      const mottling = grain(x / n, y / n) - 0.5;
      const score = random() - 0.5;
      const rolled = brush(x / n, (4 * y) / n) - 0.5;
      bytes[p] = 245 + 19 * pass + 12 * score + 31 * mottling;
      bytes[p + 1] = 89 + 24 * pass + 17 * score + 27 * rolled + 17 * mottling;
      bytes[p + 2] = 230 + 12 * pass + 29 * rolled + 39 * mottling;
      bytes[p + 3] = 128 + 23 * pass + 19 * score + 39 * mottling;
    }
  }
  const sample = texture(packedMap(ctx, bytes));
  alloy.colorNode = paintedColor.rgb.mul(sample.r);
  const hairline = texture(sample.value, uv().mul(vec2(1.7, 3.7)));
  const brushing = hairline.g.sub(0.35);
  const roll = hairline.r.sub(0.948);
  alloy.roughnessNode = sample.g.add(brushing.mul(0.36)).clamp(0.224, 0.51);
  alloy.normalNode = normalMap(vec3(roll.mul(0.14).add(0.5), brushing.mul(0.265).add(0.5), 1));
  oxide.colorNode = paintedColor.rgb.mul(sample.b);
  oxide.roughnessNode = sample.a.add(brushing.mul(0.39));
  oxide.normalNode = normalMap(vec3(roll.mul(0.26).add(0.5), brushing.mul(0.21).add(0.5), 1));
  const enamel = coated(ctx, 'Selene · ceramic shell', 0.067, 0.562, 0.6);
  const panels = texture(skin);
  enamel.colorNode = paintedColor.rgb.mul(panels.r.sub(0.78).mul(0.66).add(0.967));
  enamel.normalNode = normalMap(vec3(panels.ba, 1), vec2(0.55));
  enamel.roughnessNode = panels.g.mul(0.74).add(0.1);
  return { alloy, oxide, enamel };
}

export function objectiveGlass(ctx: VehicleContext) {
  const glass = ctx.bag.track(
    new T.MeshPhysicalNodeMaterial({
      name: 'Selene · coated optics',
      metalness: 0.08,
      roughness: 0.193,
      ior: 1.51,
      specularIntensity: 0.38,
      specularColor: new T.Color(0x699cbe),
    }),
  );
  glass.colorNode = paintedColor.rgb;
  const sky = ctx.reflectSky;
  glass.emissiveNode = reflection(
    sky && ((at, ray) => sky(at, ray, 'orbit')),
    [0.013, 0.046, 0.074],
  )
    .mul(0.79)
    .add(lampReflections());
  return glass;
}

class RecessedLights extends T.PhysicalLightingModel {
  constructor(private readonly ceramic = false) {
    super();
  }

  override ambientOcclusion(builder: Parameters<T.PhysicalLightingModel['ambientOcclusion']>[0]) {
    if (!this.ceramic) return super.ambientOcclusion(builder);
    type Direct = Parameters<T.PhysicalLightingModel['direct']>[0];
    const { reflectedLight } = builder.context as { reflectedLight: Direct['reflectedLight'] };
    const diffuse = reflectedLight.indirectDiffuse as T.Node<'vec3'>;
    const returned = diffuse.mul(transport.yzw.pow2()).toVar();
    super.ambientOcclusion(builder);
    diffuse.addAssign(returned);
  }

  override direct(...[data, builder]: Parameters<T.PhysicalLightingModel['direct']>) {
    const ray = data.lightDirection as T.Node<'vec3'>;
    const edge = attribute('reveal', 'vec4');
    const y = dot(ray, modelViewMatrix.mul(vec4(0, 1, 0, 0)).xyz);
    const z = dot(ray, modelViewMatrix.mul(vec4(0, 0, 1, 0)).xyz);
    const out = dot(normalView, ray);
    const top = edge.x.mul(out).add(edge.y.mul(z)).sub(y);
    const bottom = edge.z.mul(out).sub(edge.y.mul(z)).add(y);
    const width = edge.w.mul(out);
    const ends = uv().x.mul(width).add(z).min(uv().x.oneMinus().mul(width).sub(z));
    const open = edge.w
      .greaterThan(0)
      .select(ends.min(top).min(bottom), top.min(bottom))
      .smoothstep(-0.09, 0.09);
    const factor = edge.x.greaterThan(0).select(open, 1);
    const lightColor = (data.lightColor as T.Node<'vec3'>).mul(factor);
    super.direct({ ...data, lightColor }, builder);
  }
}

function deckLights(ctx: VehicleContext): T.Material {
  const size = 64;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const edge = Math.min(x, y, size - 1 - x, size - 1 - y);
      const inner = Math.min(1, Math.max(0, (edge - 3) / 7));
      const reveal = edge < 3;
      const index = (y * size + x) * 4;
      pixels[index] = inner * (113 - 0.94 * y);
      pixels[index + 1] = reveal ? 18 : 78 + 148 * inner;
      pixels[index + 2] = reveal ? 138 : 95 - 10 * inner;
      pixels[index + 3] = 67 + 188 * inner;
    }
  }
  const pane = ctx.bag.track(new T.DataTexture(pixels, size, size));
  pane.generateMipmaps = true;
  pane.magFilter = T.LinearFilter;
  pane.minFilter = T.LinearMipmapLinearFilter;
  pane.anisotropy = 4;
  pane.needsUpdate = true;
  const lens = ctx.bag.track(
    new T.MeshPhysicalNodeMaterial({
      name: 'Selene · shielded deck lights',
      ior: 1.46,
      specularIntensity: 0.34,
      metalness: 0.05,
    }),
  );
  const pass = texture(pane);
  lens.setupLightingModel = () => new RecessedLights();
  lens.colorNode = vec3(0.024, 0.046, 0.073).add(paintedColor.rgb.mul(0.054)).mul(pass.g);
  lens.roughnessNode = pass.b;
  lens.aoNode = pass.a;
  const lamp = varying(vertexColor()).setInterpolation('perspective', 'centroid').rgb.max(0);
  lens.emissiveNode = lamp.mul(pass.r).mul(1.65);
  return lens;
}

export function finishes(ctx: VehicleContext) {
  const skin = laminate(ctx);
  return {
    ...rolledMetal(ctx, skin),
    lit: deckLights(ctx),
    shield: thermalCover(ctx, skin),
    blanket: surface(ctx, 'Selene · thermal panels', skinField(), 0.078, 1.38, 0.4),
    foil: surface(ctx, 'Selene · aluminized polyimide', foilField(), 0.66, 5.7, 1.48),
  };
}
export type Finishes = ReturnType<typeof finishes>;
