import * as T from 'three/webgpu';
import {
  attribute,
  float,
  mix,
  modelViewMatrix,
  normalLocal,
  normalMap,
  normalView,
  positionLocal,
  positionViewDirection,
  reflect,
  texture,
  uniform,
  uv,
  vec3,
  vec4,
  vertexColor,
} from 'three/tsl';
import type { VehicleContext } from '../index';
import { refractingSolid } from './refracting-solid';
import { underwaterMetal } from './underwater-metal';
import { gallery } from './glass-walk';
import { roomGloss } from './shell-finish';
import { cutMap } from './shell-texture';
import { spinePrint } from './mezzanine-press';
import { poolPrecision } from './precision';
import { poolIrradiance } from './irradiance';
import { shellDimensions } from './shell-dimensions';
import { roomShade } from './shell-light';
import { loungeContact } from './lounge-contact';
import { glazeService } from './poolside-tea-optics';
import { flaskOptics } from './club-deck-optics';
import { tableShadow, transomSpill } from './club-deck-shadow';
import { leafMap, throughLeaf } from './leaf-cuticle';

function grain(ctx: VehicleContext) {
  const n = 256;
  const noise = new Float32Array(n * n);
  const data = new Uint8ClampedArray(n * n * 4);
  let state = 773;
  function random() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  const yarn = Float32Array.from({ length: n }, random);
  const k = (2 * Math.PI) / n;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const p = x + n * y;
      const fleck = random() - 0.5;
      const cross = ((x >> 2) + (y >> 2)) % 2 === 0;
      const axis = cross ? x : y;
      const nub = ((axis % 4) - 1.5) / 1.5;
      const slub = 0.081 * Math.sin(k * (x * 7 + 3 * y)) + 0.054 * Math.sin(k * (x * 11 - y * 9));
      const relief =
        0.17 - 0.34 * nub * nub + 0.195 * (yarn[axis >> 2]! - 0.5) + slub + 0.18 * fleck;
      noise[p] = relief;
      data[p * 4] = 211 + 116 * relief;
      data[p * 4 + 1] = 215 - 55 * relief + 14 * fleck;
    }
  }
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const p = x + n * y;
      data[p * 4 + 2] = 128 + 47 * (noise[p]! - noise[((x + 1) % n) + n * y]!);
      data[p * 4 + 3] = 128 + 47 * (noise[p]! - noise[x + n * ((y + 1) % n)]!);
    }
  }
  const map = ctx.bag.track(new T.DataTexture(new Uint8Array(data.buffer), n, n));
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return texture(map);
}

function stationLight(n: T.Node<'vec3'>) {
  const p = positionLocal;
  const span = p.z.sub(5.05).abs().sub(0.662).max(0);
  const plane = float(1.546).sub(p.y);
  const delta = vec3(float(6.795).sub(p.x), plane, span.mul(p.z.sub(5.05).sign().negate()));
  const incidence = n.dot(delta).div(delta.length().max(0.018)).clamp();
  const fixture = span
    .smoothstep(0, 0.12)
    .oneMinus()
    .mul(delta.x.abs().smoothstep(0.019, 0.026).oneMinus())
    .mul(plane.abs().smoothstep(0.001, 0.005).oneMinus())
    .mul(n.y.negate().clamp());
  const direct = float(0.129)
    .div(delta.dot(delta).add(0.059))
    .mul(incidence.mul(0.85).add(0.15))
    .mul(plane.smoothstep(0, 0.136));
  const counter = p.y
    .smoothstep(0.89, 0.919)
    .mul(p.x.smoothstep(6.64, 6.732))
    .mul(span.smoothstep(0, 0.23).oneMinus());
  const lower = p.y
    .smoothstep(0.53, 0.58)
    .mul(p.y.smoothstep(0.8, 0.87).oneMinus())
    .mul(p.x.smoothstep(6.72, 7.02))
    .mul(span.smoothstep(0, 0.04).oneMinus());
  const shadow = plane
    .sub(0.616)
    .abs()
    .smoothstep(0, 0.066)
    .oneMinus()
    .mul(counter)
    .mul(n.y.abs().oneMinus())
    .mul(0.29);
  return {
    light: vec3(1, 0.727, 0.441).mul(direct.mul(counter).add(fixture.mul(1.51))),
    contact: lower.mul(-0.62).add(1).mul(shadow.oneMinus()),
  };
}

function glazing(p: T.Node<'vec3'>, blur: number) {
  return p.x
    .sub(gallery.inside - gallery.apron)
    .max(float(gallery.outside + gallery.outerShoe).sub(p.x))
    .max(p.z.sub(gallery.rear))
    .max(float(gallery.front).sub(p.z))
    .smoothstep(-blur, blur)
    .oneMinus();
}

function reflectedDeckLight(n: T.Node<'vec3'>, day: T.Node<'float'>) {
  const p = positionLocal;
  const across = p.x.negate().sub(3.8).max(0);
  const along = p.z.add(1.5).abs().sub(7.5).max(0);
  const drop = p.y.add(0.072);
  const water = vec3(across.add(1), drop.negate(), along.mul(p.z.sign()).negate());
  const lobe = n
    .dot(water.normalize())
    .add(0.21)
    .clamp()
    .mul(drop.smoothstep(0.067, 0.32))
    .mul(p.x.negate().smoothstep(3.9, 4.62))
    .div(water.dot(water).mul(0.184).add(1));
  const panel = n.y.mul(-0.76).add(0.54).clamp().mul(glazing(p, 0.85)).mul(day);
  return vec3(0.097, 0.148, 0.195)
    .mul(panel)
    .add(vec3(0.066, 0.151, 0.165).mul(lobe).mul(day.mul(0.73).add(0.27)));
}

function deckReturn(ctx: VehicleContext, day: T.Node<'float'>, detail: T.Node<'vec3'>) {
  const { bottom } = shellDimensions(ctx);
  const p = positionLocal;
  const view = vec4(positionViewDirection, 0).mul(modelViewMatrix).xyz.normalize();
  const polished = vec4(detail, 0).mul(modelViewMatrix).xyz.normalize();
  const ray = reflect(view.negate(), polished).toVar();
  const down = ray.y.negate().smoothstep(0, 0.14).mul(p.y.smoothstep(0, 0.08));
  const landing = p.add(ray.mul(p.y.div(ray.y.negate().max(0.03))));
  const water = landing.x
    .abs()
    .sub(3.8)
    .max(landing.z.add(1.5).abs().sub(7.5))
    .smoothstep(-0.14, 0.14)
    .oneMinus();
  const stone = vec3(0.118, 0.095, 0.084).mul(day.mul(0.73).add(0.27));
  const base =
    ctx.id === 'selene'
      ? stone
      : mix(stone, vec3(0.39, 0.536, 0.714).mul(day), glazing(landing, 0.174));
  const floor = mix(base, vec3(0.037, 0.228, 0.26).mul(day.mul(0.79).add(0.21)), water).mul(down);
  const recess = float(3.7832).sub(p.x.mul(ray.x.sign())).max(0).div(ray.x.abs().max(0.04));
  const wash = p.y
    .add(recess.mul(ray.y))
    .sub(bottom + 0.086)
    .div(recess.mul(0.058).add(0.07))
    .pow2()
    .negate()
    .exp()
    .mul(p.y.smoothstep(-0.24, -0.09).oneMinus());
  return floor.add(vec3(0.89, 0.81, 0.66).mul(wash));
}

export function surfaces(ctx: VehicleContext) {
  const dawn = uniform(1).onRenderUpdate(() =>
    T.MathUtils.smoothstep(ctx.lighting.sunElevation, -8, 15),
  );
  const pigment = vertexColor().rgb;
  const { height } = shellDimensions(ctx);
  const exposure = roomShade(ctx);
  const normal = normalLocal.normalize();
  const { light, contact } =
    ctx.id === 'selene' ? { light: vec3(0), contact: float(1) } : stationLight(normal);
  const window = normal.x.mul(positionLocal.x.sign()).sub(normal.z.mul(0.52)).mul(0.23).add(0.55);
  const gi = poolIrradiance(ctx, normal, dawn);
  const indirect = gi.diffuse(
    vec3(0.27, 0.34, 0.42)
      .mul(window)
      .mul(dawn)
      .add(vec3(0.127, 0.085, 0.053).mul(normal.y.mul(0.41).add(0.59))),
    ctx.id === 'selene' ? vec3(0) : reflectedDeckLight(normal, dawn),
  );
  const lighting = indirect.add(light).mul(contact);
  const tableLight = ctx.id === 'selene' ? lighting : lighting.add(transomSpill(normal));
  function solid(name: string, roughness: number, metalness = 0) {
    const mat = ctx.bag.track(
      new T.MeshStandardNodeMaterial({
        name: 'Pool · ' + name,
        vertexColors: true,
        roughness,
        metalness,
      }),
    );
    mat.contextNode = poolPrecision();
    mat.colorNode = vec3(exposure);
    mat.aoNode = gi.occlusion.mul(contact);
    mat.emissiveNode = pigment.mul(lighting);
    return mat;
  }
  const binding = solid('Bookcloth', 0.625);
  const imprint = spinePrint(ctx);
  if (imprint) {
    const stamp = texture(imprint);
    const shelfLight = attribute('shelfLight', 'float');
    const page = shelfLight.lessThan(0);
    const foil = mix(
      vec3(0.967, 0.684, 0.293),
      vec3(0.008, 0.029, 0.033),
      pigment.g.smoothstep(0.23, 0.33),
    );
    const ink = shelfLight.lessThan(-1.5).select(stamp.b, stamp.g);
    const inked = mix(pigment, vec3(0.013, 0.039, 0.041), ink);
    const dye = page.select(inked, mix(pigment, foil, stamp.r));
    binding.vertexColors = false;
    binding.colorNode = dye.mul(exposure);
    binding.roughnessNode = page.select(float(0.81), stamp.r.mul(-0.31).add(0.646));
    const spill = shelfLight.max(shelfLight.negate().sub(2)).max(0);
    const shelf = vec3(1, 0.631, 0.301).mul(spill);
    binding.emissiveNode = dye.mul(lighting.add(shelf));
  }
  const linen = solid('Basket weave', 0.85);
  const teak = solid('Oiled teak', 0.4);
  if (ctx.id !== 'selene') teak.outputNode = tableShadow(ctx);
  const leaf = solid('Wax cuticle', 0.49);
  leaf.side = T.DoubleSide;
  for (const [mat, kind] of [
    [linen, 'linen'],
    [teak, 'teak'],
    [leaf, 'leaf'],
  ] as const) {
    const g =
      kind === 'teak' ? texture(cutMap(ctx, 'wood')) : kind === 'leaf' ? leafMap(ctx) : grain(ctx);
    const tint = kind === 'teak' ? g.r.sub(0.82).mul(1.21).add(0.87) : g.r;
    const pressure = kind === 'leaf' ? float(1) : loungeContact(ctx).visibility;
    mat.colorNode = vec3(tint.mul(exposure).mul(pressure));
    mat.aoNode = gi.occlusion.mul(contact).mul(pressure);
    const detail = normalMap(vec3(g.ba, 1));
    const rough = (kind === 'teak' ? g.g.sub(0.52).mul(0.87).add(0.364) : g.g).clamp(0.23, 0.96);
    const sheen =
      kind === 'linen'
        ? pigment
            .sqrt()
            .mul(lighting)
            .mul(detail.dot(positionViewDirection).abs().oneMinus().pow(3).mul(0.65))
        : roomGloss(height, detail, rough, dawn, vec3(0.041)).mul(contact);
    const diffuse =
      kind === 'leaf'
        ? throughLeaf(ctx, lighting, detail, tint, rough, dawn)
        : kind === 'teak'
          ? tableLight
          : lighting;
    mat.emissiveNode = pigment
      .mul(tint)
      .mul(diffuse)
      .add(sheen.mul(kind === 'leaf' ? 0.521 : 1))
      .mul(pressure);
    mat.roughnessNode = rough;
    mat.normalNode = detail;
  }
  const metal = solid('Satin fittings', 0.225, 0.78);
  const submerged = positionLocal.y.smoothstep(-0.19, -0.055);
  const tint = mix(vec3(0.24, 0.62, 0.61), vec3(1), submerged);
  const p = positionLocal;
  const metric = p.xy.add(p.zz.mul(0.678));
  const brushing = underwaterMetal(ctx, metric.mul(2.67));
  const grit = brushing.g.mul(0.49).add(0.043);
  const polished = normalMap(vec3(brushing.ba, 1));
  refractingSolid(metal, p);
  metal.normalNode = polished;
  metal.roughnessNode = grit;
  const gleam = roomGloss(height, polished, grit, dawn, pigment.mul(0.93));
  const scattered = pigment.mul(deckReturn(ctx, dawn, polished).add(lighting.mul(0.48)));
  metal.emissiveNode = scattered.add(gleam).mul(brushing.r).mul(tint).mul(contact);
  const earth = solid('Bark mulch', 0.965);
  const ceramic = solid('Celadon glaze', 0.24, 0.04);
  refractingSolid(ceramic, p);
  const sheen = roomGloss(height, normalView, float(0.238), dawn, vec3(0.043));
  const orbitalDeck = ctx.id === 'selene' ? deckReturn(ctx, dawn, normalView) : undefined;
  glazeService(
    ceramic,
    normal,
    dawn,
    tableLight,
    pigment,
    sheen.mul(contact),
    exposure,
    orbitalDeck,
  );
  const shade = ctx.bag.track(
    new T.MeshBasicNodeMaterial({
      name: 'Pool · contacts',
      color: 0x271a12,
      depthWrite: false,
      transparent: true,
      blending: T.CustomBlending,
      blendSrc: T.SrcAlphaFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneFactor,
    }),
  );
  shade.contextNode = poolPrecision();
  shade.opacityNode = vertexColor().r.mul(uv().sub(0.5).length().smoothstep(0.13, 0.5).oneMinus());
  const glass = ctx.bag.track(
    new T.MeshStandardNodeMaterial({
      name: 'Pool · soda glass',
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      roughness: 0.095,
      metalness: 0.01,
      blending: T.CustomBlending,
      blendSrc: T.SrcAlphaFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneMinusSrcAlphaFactor,
    }),
  );
  glass.contextNode = poolPrecision();
  const glancing = normalView.dot(positionViewDirection).abs().clamp().oneMinus().pow(3.15);
  const alpha = glancing.mul(0.71).add(0.067);
  if (ctx.id !== 'selene') glass.outputNode = flaskOptics(ctx, dawn);
  const sparkle = roomGloss(height, normalView, float(0.089), dawn, vec3(0.039));
  glass.colorNode = pigment.mul(0.36);
  glass.emissiveNode = pigment
    .mul(indirect)
    .add(sparkle.div(alpha))
    .add(deckReturn(ctx, dawn, normalView).mul(glancing.mul(0.74).add(0.26)));
  glass.opacityNode = alpha;
  return { linen, teak, metal, ceramic, leaf, earth, shade, glass, binding };
}
