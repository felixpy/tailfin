import * as THREE from 'three/webgpu';
import {
  cameraPosition,
  float,
  fwidth,
  mix,
  normalMap,
  normalWorld,
  normalize,
  positionLocal,
  positionView,
  positionWorld,
  uv,
  uniform,
  vec2,
  vec3,
  vertexColor,
} from 'three/tsl';
import {
  decodedPaint,
  paintedColor,
  proceduralBumpNormal,
  reflection,
} from '@/plugins/sdk/surface';
import { pressurePanel } from './corona-instruments';
import { fasteners } from './corona-fasteners';
import { staterooms } from './corona-staterooms';
import { horizonPools } from './corona-pool';
import { finishMap, minRoughness, repeatFinish } from './corona-texel';
import { Skin } from './corona-geometry';
import { socketTile } from './corona-sockets';
import { enamelFilm } from './hull-enamel';
import type { ShipContext } from './spec';

function grain() {
  let phase = 131;
  return () => {
    phase = (Math.imul(1664525, phase) + 1013904223) >>> 0;
    return phase / 4294967296 - 0.5;
  };
}

function waferMask(ctx: ShipContext) {
  const size = 256;
  const pixels = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = Math.abs((y + 0.5) / size - 0.5);
    for (let x = 0; x < size; x++) {
      const u = Math.abs((x + 0.5) / size - 0.5);
      const edge = Math.max(Math.max(u, v) - 0.483, u + v - 0.842);
      const gap = THREE.MathUtils.clamp(edge * size + 0.5, 0, 1);
      const tab = THREE.MathUtils.clamp((0.008 - Math.abs(u - 0.24)) * size + 0.5, 0, 1);
      pixels[y * size + x] = Math.round(255 * Math.max(0.61 * gap, 0.45 * tab));
    }
  }
  const map = new THREE.DataTexture(pixels, size, size, THREE.RedFormat);
  map.name = 'Corona · wafer contacts';
  const wafer = repeatFinish(ctx, map);
  wafer.uvNode = uv().mul(vec2(128, 192));
  return wafer.r;
}

function collector(ctx: ShipContext, film: ReturnType<typeof enamelFilm>) {
  const rng = grain();
  const batches = Array.from({ length: 8 }, rng);
  const cells = Array.from({ length: 128 * 192 }, rng);
  const strings = Array.from({ length: 32 }, rng);
  const map = finishMap(ctx, 384, 576, (x, y) => {
    const u = (x | 0) % 96,
      v = (y | 0) % 288;
    const edge = Math.min(u, 95 - u, v, 287 - v) + 0.5;
    if (edge < 1) return [0.156, 0.76, 0.004, 0.016];
    if (edge < 2) return [0.89, 0.295, 0.916, 0.81];
    if (Math.abs(u - 47.5) < 1) return [0.87, 0.27, 0.58, 0.46];
    const batch = batches[Math.floor(y / 288) * 4 + Math.floor(x / 96)]!;
    const row = strings[Math.floor(x / 12)]!;
    const cell = cells[Math.floor(y / 3) * 128 + Math.floor(x / 3)]!;
    const strip = u % 24 === 0 || v % 24 === 0;
    const lead = v % 24 < 2 && u % 12 < 2;
    const wear = Math.max(0, 1 - edge / 6) * 0.074 + rng() * 0.009;
    const field = 0.9 + row * 0.16 + cell * 0.102 + batch * 0.15;
    return [
      field - wear,
      0.194 + row * 0.026 + cell * 0.009 + batch * 0.084 + wear,
      lead ? 0.5 : strip ? 0.178 : 0.018,
      lead ? 0.57 : strip ? 0.275 : 0,
    ];
  });
  const optical = finishMap(ctx, 384, 576, (x, y) => {
    const u = x % 96,
      v = y % 288;
    const turn = batches[Math.floor(y / 288) * 4 + Math.floor(x / 96)]!;
    const seal = (p: number, w: number) =>
      Math.sign(p - w / 2) * Math.max(0, 1 - Math.min(p, w - p) / 3.7) ** 2;
    const bow = u * 0.044 + v * 0.026 + turn * 12;
    const dx = seal(u, 96) * 0.39 + turn * 0.019 + 0.007 * Math.sin(bow);
    const dy = seal(v, 288) * 0.39 + turn * 0.014 + 0.005 * Math.cos(bow - v * 0.043);
    const z = 0.5 / Math.hypot(1, dx, dy);
    const cavity = Math.max(0, 1 - Math.min(u, 96 - u, v, 288 - v) / 4.3);
    return [0.5 + dx * z, 0.5 + dy * z, 0.5 + z, 1 - 0.61 * cavity];
  });
  const material = ctx.bag.track(
    new THREE.MeshPhysicalNodeMaterial({
      name: 'Corona · foil collectors',
      anisotropy: 0.33,
      envMapIntensity: ctx.reflectSky ? 0.69 : 1.21,
    }),
  );
  const view = normalize(cameraPosition.sub(positionWorld));
  const incidence = normalWorld.dot(view).abs().clamp();
  const radius = positionLocal.xz.length();
  const row = radius.sub(1105.5).mul(27 / 491);
  const w = fwidth(row).max(0.001);
  const branch = row
    .sub(5)
    .abs()
    .min(row.sub(10).abs())
    .min(row.sub(16).abs())
    .min(row.sub(21).abs());
  const edge = row.min(float(27).sub(row));
  const band = (d: typeof row, half: number) =>
    d
      .sub(half)
      .div(w)
      .smoothstep(-0.5, 0.5)
      .oneMinus()
      .mul(
        w
          .reciprocal()
          .mul(2 * half)
          .min(1),
      );
  const header = band(edge, 0.88);
  const terminal = band(branch, 0.069);
  const plate = band(branch, 0.25).max(header);
  const junction = band(edge.sub(0.75).abs(), 0.12).max(terminal);
  const body = plate.mul(0.54).max(header.mul(0.79));
  const face = optical.a.mul(body.oneMinus());
  const mist = film.roughness;
  const lot = vertexColor().rgb;
  const bloom = mix(vec3(0.96, 0.93, 1), vec3(0.63, 0.94, 1), incidence);
  if (ctx.reflectSky) {
    const antiReflection = lot.g.mul(5).add(0.67).sub(mist).clamp(0.46, 1.1);
    material.emissiveNode = reflection(ctx.reflectSky, [0.037, 0.045, 0.057])
      .mul(map.b.oneMinus())
      .mul(antiReflection)
      .mul(face)
      .mul(bloom);
  }
  material.normalNode = normalMap(optical.rgb);
  material.aoNode = optical.a;
  const silicon = lot.mul(bloom).mul(film.tint);
  const glass = mix(silicon, vec3(0.34, 0.39, 0.435), mix(waferMask(ctx), 1, map.a));
  const strip = mix(vec3(0.058, 0.067, 0.081), vec3(0.53, 0.292, 0.115), junction);
  material.colorNode = mix(glass, strip, body.max(junction)).mul(map.r);
  material.metalnessNode = map.b.max(body.mul(0.87)).max(junction.mul(0.94));
  material.roughnessNode = map.g
    .add(mist.mul(0.33))
    .add(plate.mul(0.1))
    .add(w.smoothstep(0.12, 0.89).mul(0.045))
    .clamp(0.129, 0.77);
  return material;
}

function taskLight() {
  return decodedPaint.mul(vec3(0.72, 0.88, 1)).mul(paintedColor.a.mul(255 / 230));
}

function mastLight() {
  const outer = positionLocal.x.abs().greaterThan(14.5).select(1, 0);
  const dr = vec2(positionLocal.x.abs(), positionLocal.z.negate())
    .sub(mix(vec2(0, 1591), vec2(29.009, 1593.736), outer))
    .length()
    .sub(1.318);
  const dy = positionLocal.y.sub(mix(26.912, 26.012, outer));
  const d2 = dr.mul(dr).add(dy.mul(dy));
  const energy = d2
    .mul(-1 / 47)
    .add(1)
    .saturate()
    .pow(2)
    .div(d2.mul(0.645).add(1))
    .mul(dy.smoothstep(-3.2, -1.14))
    .mul(dy.smoothstep(0.41, 1.31).oneMinus());
  return decodedPaint
    .mul(0.88)
    .add(0.09)
    .mul(vec3(0.462, 0.217, 0.08))
    .mul(energy);
}

function enamel(ctx: ShipContext) {
  const random = grain();
  const width = 256,
    height = 192;
  const points = Float32Array.from({ length: width * height }, random);
  const at = (x: number, y: number) =>
    points[((y + height) % height) * width + ((x + width) % width)]!;
  const coat = finishMap(ctx, width, height, (x, y) => {
    const u = x | 0,
      v = y | 0;
    const fleck = at(u, v);
    const roll = (at(u - 1, v) + at(u + 1, v) + at(u, v - 1) + at(u, v + 1)) * 0.25;
    const a = u & ~7,
      b = v & ~15;
    const pass = (row: number) => THREE.MathUtils.lerp(at(a, row), at(a + 8, row), (x - a) / 8);
    const tool = THREE.MathUtils.lerp(pass(b), pass(b + 16), (y - b) / 16);
    return [
      0.5 + (at(u - 1, v) - at(u + 1, v)) * 0.024,
      0.5 + (at(u, v - 1) - at(u, v + 1)) * 0.024,
      0.5 + 0.49 * fleck + 0.36 * roll + 0.105 * tool,
      0.5 + 0.285 * fleck + 0.306 * roll + 0.16 * tool,
    ];
  });
  const p = positionLocal;
  coat.uvNode = p.xz
    .mul(vec2(1.024, 0.543))
    .add(p.zx.mul(vec2(0.381, -0.321)))
    .add(p.y.mul(vec2(0.117, 1.446)));
  return coat;
}

function ceramic(
  ctx: ShipContext,
  coat: ReturnType<typeof enamel>,
  film: ReturnType<typeof enamelFilm>,
) {
  const rng = grain();
  const width = 768;
  const height = 384;
  const relief = new Float32Array(width * height);
  const streak = Array.from({ length: width }, rng);
  const tooling = Array.from({ length: height }, rng);
  const map = finishMap(ctx, width, height, (x, y) => {
    const port = y > 234;
    const upright = port ? 502 : 269;
    const dx = Math.min(x, width - x, Math.abs(x - upright));
    const dy = Math.min(y, height - y, Math.abs(y - 234));
    const seam = Math.min(dx, dy);
    const xcut = port
      ? Math.min(Math.abs(x - 177), Math.abs(x - 354), Math.abs(x - 638))
      : Math.min(Math.abs(x - 114), Math.abs(x - 421), Math.abs(x - 609));
    const ycut =
      x < upright
        ? Math.min(Math.abs(y - 77), Math.abs(y - 163), Math.abs(y - 306))
        : Math.min(Math.abs(y - 115), Math.abs(y - 328));
    const butt = Math.min(xcut, ycut);
    const join = butt < 0.76;
    const adjacent = (x > 114 && x < 269) || (x > 421 && x < 609);
    const r2 = (x - 101) ** 2 + (y - 91) ** 2;
    const lathe = r2 < 225 ? Math.abs(Math.sqrt(r2) - 8) : 7;
    const recess = Math.max(Math.abs(x - 575) - 21, Math.abs(y - 287) - 13);
    const bevel = Math.min(seam, Math.abs(recess), lathe);
    const dirt = Math.max(0, 1 - bevel / 7);
    const pin = recess < 0 && (x < 562 || x > 588) && Math.abs(y - 287) < 5;
    const dust = (0.45 + streak[x | 0]!) * Math.max(0, 1 - dy / 59) * 0.085;
    const wash = 0.013 * Math.sin(x * 0.069 + y * 0.011) + 0.009 * Math.cos(y * 0.11);
    const scuff = rng() * 0.042 + tooling[y | 0]! * 0.013 + wash - dust;
    const joint = bevel < 0.91;
    const lip = bevel > 1 && bevel < 2.5;
    const abrade = lip && rng() > 0.36;
    const land = Math.max(0, 1 - Math.min(seam, butt) / 8);
    const panel = 0.078 * Math.cos(x * 0.032 - y * 0.005) * Math.sin(y * 0.041 + x * 0.021);
    const surface = panel - 0.12 * land * land + (recess < 0 ? -0.054 : join ? -0.1 : 0);
    relief[(y | 0) * width + (x | 0)] =
      surface + (joint ? -0.33 : pin ? -0.27 : lip ? 0.07 : 0) + scuff * 0.53;
    if (joint) return [seam < 1 ? 0.43 : 0.63, 0.59, 0.091, 0.11];
    if (join) return [0.8, 0.53, 0.056, 0.028];
    if (pin) return [0.37, 0.3, 0.79, 0.53];
    if (abrade) return [0.87, 0.29, 0.49, 0.26];
    const tint =
      (port ? 0.034 : 0) +
      (x > upright ? 0.029 : 0) +
      (recess < 0 ? 0.036 : 0) +
      (adjacent && y > 122 ? 0.022 : 0);
    const baseGloss = 0.395 + (adjacent ? 0.048 : 0) + (port ? 0.017 : 0) + 0.035 * panel;
    return [
      0.949 + scuff - tint - 0.127 * dirt,
      baseGloss - scuff * 0.88 + 0.117 * dirt,
      0.032 + tint * 0.32,
      0,
    ];
  });
  const normals = finishMap(ctx, width, height, (x, y) => {
    const u = x | 0,
      v = y | 0,
      i = v * width + u;
    const west = i + (u === 0 ? width - 1 : -1);
    const east = i + (u === width - 1 ? 1 - width : 1);
    const north = i + (v === 0 ? relief.length : 0) - width;
    const south = i - (v === height - 1 ? relief.length : 0) + width;
    const dx = (relief[west]! - relief[east]!) * 0.77;
    const dy = (relief[north]! - relief[south]!) * 0.77;
    const scale = 0.5 / Math.sqrt(1 + dx * dx + dy * dy);
    return [0.5 + dx * scale, 0.5 + dy * scale, 0.5 + scale, 1];
  });
  const material = ctx.bag.track(
    new THREE.MeshStandardNodeMaterial({
      name: 'Corona · porcelain fairings',
      envMapIntensity: 1.09,
    }),
  );
  const close = uv().x.smoothstep(socketTile - 1, socketTile);
  const swatch = uv().y.sub(1).clamp();
  const sheet = uv()
    .sub(vec2(socketTile, swatch.mul(2)))
    .clamp();
  const unbroken = sheet.mul(vec2(0.15, 0.21)).add(vec2(swatch.mul(0.45).add(0.37), 0.34));
  const steel = mix(uv(), unbroken, close);
  map.uvNode = normals.uvNode = steel;
  const { footprint, metal, bevel } = fasteners(steel, width, height);
  const side = sheet.mul(2).sub(1);
  const resolved = fwidth(sheet).length().smoothstep(0.012, 0.049).oneMinus();
  const curl = side.mul(side.abs().smoothstep(0.982, 1)).mul(close).mul(resolved);
  const wear = coat.a.sub(0.5);
  const edge = side.x.abs().max(side.y.abs()).smoothstep(0.88, 1).mul(close);
  const dust = edge.mul(wear.add(0.49));
  const gloss = map.g.add(film.roughness).add(wear.mul(0.33)).add(dust.mul(0.24));
  const micro = coat.rg.sub(0.5).mul(close.mul(0.47).add(0.24));
  const slope = normals.rg.add(micro).add(curl.mul(0.162));
  const porcelain = mix(decodedPaint, vec3(0.35, 0.34, 0.32), map.a)
    .mul(map.r)
    .mul(film.tint)
    .mul(wear.mul(0.115).add(1))
    .mul(dust.mul(-0.21).add(1));
  material.colorNode = mix(porcelain, vec3(0.043, 0.057, 0.062), footprint).add(
    vec3(0.36, 0.336, 0.314).mul(metal),
  );
  material.metalnessNode = map.b.max(metal.mul(0.84));
  material.roughnessNode = gloss
    .sub(metal.mul(0.17))
    .sub(close.mul(0.097))
    .clamp(0.208, 0.72)
    .max(minRoughness.mul(0.71));
  material.normalNode = normalMap(vec3(slope.add(bevel), normals.b));
  material.emissiveNode = taskLight().mul(map.r);
  return material;
}

export function finishes(ctx: ShipContext) {
  const clock = uniform(0);
  const random = grain();
  const grainLines = Array.from({ length: 192 }, random);
  const brushed = finishMap(ctx, 384, 192, (x, y) => {
    const variation = grainLines[y | 0]! * 0.071 + random() * 0.034;
    const edge = Math.min(y, 192 - y);
    const scratch = 0.012 * Math.cos(0.2 * y + 0.003 * x);
    const haze = Math.max(0, 1 - edge / 13);
    return [
      0.93 + variation + scratch - 0.09 * haze,
      0.285 + variation + scratch * 0.72 + 0.064 * haze,
      0.885 - variation * 0.55,
      0,
    ];
  });
  brushed.uvNode = uv().mul(vec2(4, 27));
  const coat = enamel(ctx);
  const film = enamelFilm(ctx);
  const standard = (name: string, metalness: number, roughness: number) => {
    const material = ctx.bag.track(
      new THREE.MeshStandardNodeMaterial({
        name: 'Corona · ' + name,
        metalness,
        roughness,
      }),
    );
    material.colorNode = decodedPaint;
    if (metalness > 0.7) {
      const polish = coat.a.sub(0.5);
      material.colorNode = decodedPaint.mul(brushed.r).mul(film.tint).mul(polish.mul(0.093).add(1));
      material.roughnessNode = brushed.g
        .add(film.roughness.mul(0.69))
        .add(polish.mul(0.141))
        .max(minRoughness)
        .max(0.186);
      material.metalnessNode = brushed.b;
      material.normalNode = proceduralBumpNormal(coat.b, 0.0007);
      material.emissiveNode = taskLight().add(mastLight()).mul(brushed.r);
      material.envMapIntensity = 1.18;
    } else material.emissiveNode = taskLight();
    return material;
  };
  const lights = (name: string) =>
    ctx.bag.track(
      new THREE.MeshBasicMaterial({
        name: 'Corona · ' + name,
        vertexColors: true,
      }),
    );
  const windscreen = ctx.bag.track(
    new THREE.MeshStandardNodeMaterial({
      name: 'Corona · pressure glazing',
      transparent: true,
      depthWrite: false,
      color: 0x567988,
      roughness: 0.111,
      metalness: 0.32,
      envMapIntensity: 1.24,
    }),
  );
  const cosine = normalize(normalWorld)
    .dot(normalize(cameraPosition.sub(positionWorld)))
    .saturate();
  const reflectedPane = reflection(ctx.reflectSky, [0.048, 0.068, 0.084], 'glazing');
  const laminate = vertexColor().r.oneMinus().saturate();
  const edge = uv().x.fract().sub(0.5).abs();
  const pixel = fwidth(uv().x).max(0.005);
  const seam = edge.sub(0.49).div(pixel).smoothstep(-0.5, 0.5);
  const joint = seam.mul(pixel.smoothstep(0.012, 0.06).oneMinus());
  const guard = laminate.mul(0.26).add(joint.mul(laminate).mul(0.74));
  const smudge = film.roughness.mul(0.19).add(coat.a.sub(0.5).mul(0.032));
  const coverage = cosine
    .oneMinus()
    .pow(4)
    .mul(0.68)
    .add(0.129)
    .add(smudge)
    .add(guard)
    .clamp(0.113, 0.96);
  windscreen.opacityNode = coverage;
  const range = fwidth(positionView).length().smoothstep(0.096, 0.68);
  const haze = range.mul(0.294);
  windscreen.roughnessNode = haze.add(smudge).add(0.16).max(0.13);
  windscreen.emissiveNode = reflectedPane
    .mul(laminate.mul(0.48).add(0.54))
    .mul(haze.oneMinus())
    .div(coverage);
  const paint = standard('enamel', 0.064, 0.302);
  paint.emissiveNode = taskLight().add(mastLight());
  paint.envMapIntensity = 1.13;
  paint.roughnessNode = coat.a
    .mul(0.315)
    .add(0.152)
    .add(film.roughness.mul(0.58))
    .max(minRoughness)
    .max(0.179);
  paint.normalNode = proceduralBumpNormal(coat.b, 0.0016);
  paint.colorNode = decodedPaint.mul(coat.a.mul(0.14).add(0.93)).mul(film.tint);
  const carbon = standard('thermal lining', 0.035, 0.78);
  carbon.colorNode = decodedPaint.mul(film.tint).mul(coat.a.mul(0.25).add(0.87));
  carbon.normalNode = proceduralBumpNormal(coat.b, 0.0016);
  carbon.roughnessNode = film.roughness.add(coat.a.mul(0.23)).add(0.615).clamp(0.45, 0.89);
  const glass = standard('glazing', 0.075, 0.144);
  glass.envMapIntensity = 0.49;
  glass.roughnessNode = haze.add(smudge).add(0.156).max(0.129);
  glass.emissiveNode = reflectedPane.mul(haze.oneMinus()).mul(0.86).add(taskLight());
  return {
    windscreen,
    wheelhouse: pressurePanel(ctx, smudge, reflectedPane),
    array: collector(ctx, film),
    suites: staterooms(ctx),
    clock,
    pool: horizonPools(ctx, clock),
    ceramic: ceramic(ctx, coat, film),
    paint,
    alloy: standard('titanium', 0.76, 0.29),
    carbon,
    glass,
    lit: lights('cabin lights'),
    beacon: lights('obstruction lights'),
  };
}

export type Finishes = ReturnType<typeof finishes>;
export function surfaces(m: Finishes) {
  return {
    windscreen: new Skin(m.windscreen, { mapped: true }),
    array: new Skin(m.array, { mapped: true }),
    suites: new Skin(m.suites, { mapped: true }),
    pool: new Skin(m.pool, { mapped: true }),
    ceramic: new Skin(m.ceramic, { mapped: true, packed: true }),
    paint: new Skin(m.paint, { packed: true }),
    alloy: new Skin(m.alloy, { mapped: true, packed: true }),
    carbon: new Skin(m.carbon, { packed: true }),
    glass: new Skin(m.glass, { packed: true }),
    wheelhouse: new Skin(m.wheelhouse, { mapped: true, packed: true }),
    lit: new Skin(m.lit),
    beacon: new Skin(m.beacon),
  };
}
export type Surfaces = ReturnType<typeof surfaces>;
