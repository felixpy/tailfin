import * as THREE from 'three/webgpu';
import {
  cameraPosition,
  cameraNear,
  positionView,
  float,
  fwidth,
  positionLocal,
  dot,
  normalLocal,
  normalWorld,
  positionWorld,
  mix,
  texture,
  uniform,
  uv,
  vec3,
} from 'three/tsl';
import { lightVector } from './promenade-envelope-light';
import { lining } from './nadir-salon';
import { paneReflection, poolReflection } from './nadir-reflection';
import { apronLight } from './nadir-apron-light';
import { cabinLight } from './nadir-cabin-light';
import { suiteGlass } from './nadir-suite-light';
import { brushed, cladding, portLights } from './nadir-surface-panels';
import { enamelFilm } from './hull-enamel';
import {
  ceramicReturn,
  jamb,
  lacquer,
  mullions,
  porcelain,
  roofRibs,
  underplate,
} from './nadir-coatings';
import { bandCoverage, stripCoverage } from './strip-coverage';
import type { ShipContext } from './spec';

type Reflected = Parameters<THREE.PhysicalLightingModel['direct']>[0]['reflectedLight'];

type Float = THREE.Node<'float'>;

function terraceGlass() {
  const metre = uv();
  const local = metre.x.abs();
  const promenade = metre.y.lessThan(-23.96);
  const rise = metre.y.negate().sub(promenade.select(24, 8));
  const registered = metre.y.lessThan(-7.96).and(promenade.not().or(rise.lessThan(4.31)));
  const pixel = fwidth(metre).max(0.001);
  const detail = pixel.x.max(pixel.y).smoothstep(0.077, 0.272).oneMinus();
  const x = local.sub(promenade.select(0.56, 2.303));
  const y = rise.sub(2.339);
  const at = (d: Float, half: number, filter: Float) => bandCoverage(d, float(half), filter);
  const stile = x.abs().sub(0.56);
  const below = y.smoothstep(0.0, 0.036).oneMinus();
  const post = at(stile, 0.045, pixel.x).mul(below);
  const lintel = at(y, 0.049, pixel.y).mul(stile.smoothstep(0.036, 0.058).oneMinus());
  const seal = at(rise.sub(0.081), 0.082, pixel.y).max(at(rise.sub(2.872), 0.041, pixel.y));
  const battens = at(local.sub(5.688), 0.028, pixel.x)
    .max(at(local.sub(0.986), 0.027, pixel.x))
    .max(at(local.sub(3.734), 0.043, pixel.x));
  const lock = at(x.add(0.421), 0.033, pixel.x).mul(at(rise.sub(1.159), 0.184, pixel.y));
  const lever = at(x.add(0.37), 0.096, pixel.x).mul(at(rise.sub(1.201), 0.024, pixel.y));
  const sidelight = at(stile, 0.038, pixel.x)
    .mul(y.smoothstep(0, 0.024))
    .mul(rise.smoothstep(2.854, 2.884).oneMinus());
  const frame = seal.max(post).max(lintel).max(sidelight).max(promenade.select(0, battens));
  const hardware = lock.max(lever);
  const border = at(stile.sub(0.023), 0.013, pixel.x).mul(below).max(lintel);
  const gate = registered.select(detail, 0);
  const rail = metre.y.greaterThanEqual(-2.001).and(metre.y.lessThan(-0.002));
  const seam = stripCoverage(metre.x, float(0.012), pixel.x);
  const base = metre.y.smoothstep(-0.189, -0.126);
  const rim = rail.select(seam.mul(0.43).max(base), 0);
  const channel = frame.max(hardware).mul(gate).max(rim);
  const patina = mix(
    vec3(0.042, 0.037, 0.032),
    vec3(0.375, 0.217, 0.098),
    border.mul(0.488).max(hardware),
  );
  const etch = at(rise.sub(1.424), 0.028, pixel.y).max(at(rise.sub(1.495), 0.009, pixel.y));
  const leaf = stile.smoothstep(-0.095, -0.057).oneMinus().mul(below).mul(gate);
  return { channel, patina, trimmed: hardware.max(border).mul(gate), leaf, frost: leaf.mul(etch) };
}

class HullLighting extends THREE.PhysicalLightingModel {
  override ambientOcclusion(
    builder: Parameters<THREE.PhysicalLightingModel['ambientOcclusion']>[0],
  ) {
    super.ambientOcclusion(builder);
    const { reflectedLight } = builder.context as { reflectedLight: Reflected };
    const sky = reflectedLight.indirectDiffuse as THREE.Node<'vec3'>;
    const sun = reflectedLight.directDiffuse as THREE.Node<'vec3'>;
    const level = dot(sky.add(sun), vec3(0.2126, 0.7152, 0.0722));
    const cloud = normalWorld.y.negate().smoothstep(-0.46, 0.62).mul(0.73).add(0.66);
    const gain = cloud.div(level.mul(10.5).pow(2).add(1));
    sky.mulAssign(vec3(2.45, 2.04, 1.56).mul(gain).add(1));
  }
}

function windows(ctx: ShipContext, backdrop: THREE.Texture) {
  const { bag } = ctx;
  const view = cameraPosition.sub(positionWorld).normalize();
  const grazing = dot(normalWorld, view).abs().clamp().oneMinus().pow(4);
  const { sky, gallery, atrium } = paneReflection(ctx);
  const glass = bag.track(
    new THREE.MeshStandardNodeMaterial({
      name: 'Nadir · smoked glass',
      color: 0x142533,
      roughness: 0.126,
      metalness: 0.03,
      envMapIntensity: 0.61,
      vertexColors: true,
    }),
  );
  const p = positionLocal;
  const roof = p.y.smoothstep(1066, 1069).mul(p.z.add(221).abs().smoothstep(319, 335).oneMinus());
  const pixel = fwidth(uv()).length().max(0.0001);
  const pane = uv().fract().sub(0.5).abs();
  const edge = pane.x.max(pane.y).oneMinus().sub(0.5);
  const detail = roof.mul(pixel.smoothstep(0.055, 0.23).oneMinus());
  const bond = edge.sub(0.014).div(pixel).smoothstep(-0.5, 0.5).oneMinus().mul(detail);
  const frit = edge.smoothstep(0.015, 0.085).oneMinus().mul(detail);
  const transmission = roof.mul(edge.smoothstep(0, 0.115).mul(0.24).add(0.74));
  const smoked = mix(vec3(0.007, 0.017, 0.028), vec3(0.009, 0.036, 0.047), transmission);
  const rib = stripCoverage(uv().y, float(1.56 / (632 / 42)), fwidth(uv().y)).mul(roofRibs());
  const sealed = mix(smoked, vec3(0.078, 0.105, 0.118), bond);
  glass.colorNode = mix(sealed, vec3(0.152, 0.178, 0.201), rib);
  glass.roughnessNode = frit.mul(0.101).add(bond.mul(0.244)).add(rib.mul(0.217)).add(0.124);
  glass.emissiveNode = sky
    .mul(frit.mul(-0.26).sub(bond.mul(0.49)).add(0.94))
    .add(vec3(0.014, 0.011, 0.006).mul(transmission).mul(grazing.oneMinus()));

  const cabin = bag.track(
    new THREE.MeshStandardNodeMaterial({
      name: 'Nadir · pressure windows',
      color: 0x182934,
      roughness: 0.165,
      metalness: 0.04,
      envMapIntensity: 0.64,
      vertexColors: true,
    }),
  );
  const service = uniform(0.49);
  cabinLight(cabin, backdrop, portLights(ctx), ctx.reflectSky, grazing, service);

  const glazing = bag.track(
    new THREE.MeshStandardNodeMaterial({
      name: 'Nadir · laminated gallery glazing',
      color: 0x152d39,
      metalness: 0.025,
      roughness: 0.101,
      envMapIntensity: 0.55,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.SrcAlphaFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      vertexColors: true,
    }),
  );
  const water = positionLocal.y
    .add(0.072)
    .abs()
    .lessThan(0.034)
    .and(normalLocal.y.greaterThan(0.942));
  const galleryOpacity = grazing.mul(0.65).add(0.27);
  const tide = uniform(0);
  const opacity = water.select(grazing.mul(0.38).add(0.568), galleryOpacity);
  const near = positionView.z
    .negate()
    .sub(cameraNear)
    .smoothstep(0.02, cameraNear.mul(0.403).add(0.179));
  const distance = dot(cameraPosition.sub(positionWorld), normalWorld).abs();
  const crossing = distance.sub(cameraNear).smoothstep(-0.079, 0.723).mul(near);
  const { channel, patina, trimmed, leaf, frost } = terraceGlass();
  const returnLight = uv()
    .y.lessThan(-23.96)
    .select(ceramicReturn(service, 0.43 / 4.8), vec3(0));
  const etched = mix(opacity, 0.985, leaf.mul(0.078).add(frost.mul(0.411)));
  glazing.opacityNode = water.select(opacity, mix(etched, 1, channel).mul(crossing));
  glazing.emissiveNode = water.select(
    poolReflection(tide, backdrop).div(opacity),
    mix(
      gallery
        .mul(0.89)
        .div(galleryOpacity)
        .add(returnLight)
        .add(vec3(0.071, 0.086, 0.083).mul(frost)),
      patina.mul(trimmed.mul(0.169).add(0.061)),
      channel,
    ),
  );
  const pressureGlass = bag.track(glazing.clone());
  pressureGlass.name = 'Nadir · atrium pressure glass';
  pressureGlass.color.setHex(0x193442);
  pressureGlass.roughness = 0.119;
  const shellOpacity = grazing.mul(0.53).add(0.42);
  pressureGlass.opacityNode = shellOpacity.mul(crossing);
  pressureGlass.emissiveNode = atrium.mul(0.94).div(shellOpacity);
  const tint = mix(
    mix(vec3(0.0075, 0.0263, 0.041), vec3(0.417, 0.429, 0.424), frost),
    patina,
    channel,
  );
  glazing.roughnessNode = mix(0.103, 0.275, channel);
  glazing.metalnessNode = mix(0.025, 0.643, channel);
  suiteGlass(glazing, tint, service, crossing);
  return { glass, cabin, glazing, service, pressureGlass, tide };
}

export function makePaint(ctx: ShipContext) {
  const { bag } = ctx;
  const sheets = cladding(ctx);
  const trim = brushed(ctx);
  function plating(
    name: string,
    color: number,
    metalness: number,
    roughness: number,
    clearcoat = 0,
  ) {
    const coating = bag.track(
      new THREE.MeshPhysicalNodeMaterial({
        name,
        color,
        metalness,
        roughness,
        clearcoat,
        clearcoatRoughness: 0.32,
        ...sheets,
        vertexColors: true,
      }),
    );
    coating.setupLightingModel = () => new HullLighting(clearcoat > 0);
    return coating;
  }
  function metal(name: string, color: number, metalness: number, roughness: number) {
    const surface = bag.track(
      new THREE.MeshStandardNodeMaterial({
        name,
        color,
        metalness,
        roughness,
        ...trim,
        vertexColors: true,
      }),
    );
    surface.setupLightingModel = () => new HullLighting(false);
    return surface;
  }
  function lamp(name: string, color: number) {
    return bag.track(new THREE.MeshBasicMaterial({ name, color, vertexColors: true }));
  }
  const film = {
    ...enamelFilm(ctx),
    packed: texture(sheets.aoMap),
    relief: texture(sheets.normalMap),
  };
  const white = plating('Porcelain enamel', 0xc8cac7, 0.016, 0.51, 0.132);
  const red = plating('Oxide red lacquer', 0x933c33, 0.052, 0.47, 0.282);
  const slate = plating('Weathered nickel', 0x8c949a, 0.56, 0.54);
  const ivory = metal('White ceramic', 0xd3d1ca, 0.18, 0.5);
  porcelain(white, film, lightVector(ctx));
  lacquer(red, film);
  underplate(slate, film);
  jamb(ivory);
  const silver = metal('Machined edges', 0xb8bdbe, 0.7, 0.327);
  mullions(silver);
  const apron = plating('Hangar deck', 0x7e868a, 0.31, 0.48, 0.13);
  apronLight(apron);
  const salon = lining(ctx);
  return {
    apron,
    ...windows(ctx, salon.map!),
    salon,
    red,
    white,
    slate,
    dark: metal('Recesses', 0x1c2228, 0.19, 0.72),
    iron: metal('Blue iron', 0x596268, 0.4, 0.5),
    silver,
    ivory,
    ochre: metal('Service yellow', 0xe4a232, 0.15, 0.52),
    vermilion: metal('Warning paint', 0x923f34, 0.15, 0.496),
    warm: lamp('Cabin light', 0xffd5a1),
    cool: lamp('Work light', 0xd9edff),
    signal: lamp('Obstruction light', 0xff280e),
  };
}
