import { bayRepeat, bayWidth, foldMarker, storey } from './sky-gate-cabins';
import { suites, flowers, relief, distantGlazing } from './sky-gate-resort-maps';
import { casingFinish } from './sky-gate-casing';
import { civicPaint } from './sky-gate-stone';
import { vestibuleFinishes } from './sky-gate-viaduct-finish';
import { hallFloor } from './sky-gate-viaduct-light';
import { lightVector } from './promenade-envelope-light';
import { terraceLight, suiteIdentity, suiteLamp } from './sky-gate-terrace-light';
import { cabinRoom } from './sky-gate-suite-walls';
import { bandCoverage, stripCoverage } from './strip-coverage';
import {
  CustomBlending,
  type DataTexture,
  DoubleSide,
  MathUtils,
  type Node,
  MeshStandardNodeMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
  SrcAlphaFactor,
  ZeroFactor,
} from 'three/webgpu';
import {
  cameraProjectionMatrix,
  dFdx,
  dFdy,
  modelViewMatrix,
  screenSize,
  dot,
  float,
  fwidth,
  mix,
  positionLocal,
  positionView,
  texture,
  transformNormalToView,
  normalLocal,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
  vertexColor,
  varying,
} from 'three/tsl';
import { proceduralBumpNormal, reflection } from '@/plugins/sdk/surface';
import { doorReflection, type HullReflection } from './sky-gate-reflection';
import { apronShift } from './sky-gate-span';
import type { ShipContext } from './spec';

export const paneTransmission = {
  transparent: true,
  depthWrite: false,
  blending: CustomBlending,
  blendSrc: SrcAlphaFactor,
  blendDst: OneMinusSrcAlphaFactor,
  blendSrcAlpha: ZeroFactor,
  blendDstAlpha: OneMinusSrcAlphaFactor,
} as const;

function balconyPixel(depth: Node<'float'>) {
  const tagged = uv().x.sub(foldMarker).abs().lessThan(0.5);
  const projection = cameraProjectionMatrix.mul(vec4(0, 1, 0, 0)).y.mul(screenSize.y);
  const perspective = cameraProjectionMatrix.mul(vec4(0, 0, 0, 1)).w.lessThan(0.5);
  return tagged.and(perspective).select(depth.mul(2).div(projection.max(0.001)), 0);
}

export function foldBalconies() {
  const at = uv();
  const shift = vec3(at.x.sub(foldMarker).mul(16), 0, at.y);
  const z = modelViewMatrix.mul(vec4(positionLocal, 1)).z.negate();
  return positionLocal.add(shift.mul(balconyPixel(z).smoothstep(0.147, 0.352)));
}

export function resortFinishes(
  ctx: ShipContext,
  mirror: HullReflection,
  sheet: DataTexture,
  trim: MeshStandardNodeMaterial,
) {
  const daylight = uniform(1).onRenderUpdate(() =>
    MathUtils.smoothstep(ctx.lighting.sunElevation, -7, 15),
  );
  const daylightFill = daylight.mul(0.74).add(0.26);
  const colors = vertexColor().rgb;
  const reflected = reflection(ctx.reflectSky, [0.04, 0.062, 0.078]);
  const make = (roughness: number, metalness = 0.05) =>
    ctx.bag.track(
      new MeshStandardNodeMaterial({
        vertexColors: true,
        side: DoubleSide,
        roughness,
        metalness,
        envMapIntensity: 0.52,
      }),
    );
  const detail = relief(ctx);
  const lens = cameraProjectionMatrix
    .mul(vec4(0, 1, 0, 0))
    .y.abs()
    .max(0.01);
  const transfer = positionView.length().div(lens).smoothstep(24, 40);
  const plates = suites(ctx);
  const terraceTrim = ctx.bag.track(trim.clone());
  terraceTrim.vertexColors = false;
  const hardware = varying(vertexColor())
    .setInterpolation('perspective', 'centroid')
    .rgb.mul(trim.colorNode as Node<'vec3'>);
  terraceTrim.colorNode = hardware;
  terraceTrim.emissiveNode = hardware.mul(terraceLight(plates.near, daylight, mirror.glancing));
  terraceTrim.blending = CustomBlending;
  terraceTrim.blendSrc = SrcAlphaFactor;
  terraceTrim.blendDst = OneMinusSrcAlphaFactor;
  terraceTrim.blendSrcAlpha = OneFactor;
  terraceTrim.blendDstAlpha = OneMinusSrcAlphaFactor;
  terraceTrim.opacityNode = transfer.oneMinus();
  terraceTrim.maskNode = transfer.lessThan(1);
  const rooms = make(0.245, 0.08);
  const cells = uv().mul(vec2(1248 / bayWidth, 912 / storey));
  const address = cells.div(vec2(bayRepeat, 24));
  const suite = texture(plates.near, address);
  const bank = texture(plates.far, address).grad(dFdx(address).mul(1.26), dFdy(address).mul(1.26));
  const relative = vec4(positionView, 0).mul(modelViewMatrix).xyz;
  const ray = relative.normalize();
  const tangent = vec2(normalLocal.z.negate(), normalLocal.x).mul(
    normalLocal.x.lessThan(0).select(-1, 1),
  );
  const scale = cells.y
    .div(24)
    .fract()
    .lessThan(1 / 12)
    .select(0.5, 1);
  const grid = vec2(cells.x, cells.y.mul(scale));
  const sun = lightVector(ctx);
  const axis = dFdx(relative.xz)
    .mul(dFdx(cells).x)
    .add(dFdy(relative.xz).mul(dFdy(cells).x));
  const run = tangent.mul(tangent.dot(axis).sign());
  const lateral = run.dot(sun.xz);
  const incidence = normalLocal.dot(sun).mul(normalLocal.dot(ray).sign().negate());

  const interval = fwidth(relative.y).div(fwidth(cells.y).max(0.00001)).clamp(3.2, 5.6);
  const deck = interval.sub(5).abs().smoothstep(0.117, 0.26);
  const regular = interval.sub(storey).abs().smoothstep(0.035, 0.103);
  const rise = mix(5, mix(storey, interval, regular), deck);
  const reach = vec2(5.8 / bayWidth, scale.mul(5.8).div(rise));
  const near = fwidth(cells).length().smoothstep(0.16, 0.79).oneMinus();
  const bearing = vec2(run.dot(ray.xz), ray.y).mul(reach);
  const slope = bearing.div(normalLocal.dot(ray).abs().max(0.05));
  const paneUV = grid.fract();
  const crossing = paneUV.sub(0.5).mul(slope.sign()).negate().add(0.5);
  const limit = crossing.div(slope.abs().max(0.001));
  const depth = limit.x.min(limit.y).min(1);
  const hit = paneUV.add(slope.mul(depth));
  const margin = hit.min(hit.oneMinus());
  const joint = margin.x.min(margin.y).smoothstep(0, 0.095).mul(0.19).add(0.81);
  const reveal = mix(0.81, depth.mul(0.53).add(0.39).mul(joint), near);
  const back = depth.oneMinus().smoothstep(0, 0.06).mul(near).oneMinus();
  const roomWall = vec3(0.056, 0.055, 0.052).mul(back.oneMinus());
  const sample = hit.clamp(vec2(0.058, 0.098), vec2(0.942, 0.902)).sub(paneUV).mul(near);
  const projected = address.add(sample.div(vec2(bayRepeat, scale.mul(24))));
  const rear = suite.sample(projected).grad(dFdx(address), dFdy(address));
  const pixelM = fwidth(cells).mul(vec2(bayWidth, rise)).max(vec2(0.002));
  const bay = grid.floor();
  const { seed, id, reading: taskLight } = suiteIdentity(bay);
  const family = id.mul(0.1772).add(seed.x.mul(0.18)).fract();
  const design = id.mul(0.7431).fract();
  const layout = dot(bay, vec2(0.368, 0.299)).add(id.fract().mul(0.16)).fract();
  const salon = layout.lessThan(0.4 / 3).select(0, layout.lessThan(0.8 / 3).select(3, 5));
  const bedroom = layout.lessThan(0.8).select(4, 2);
  const plan = layout.lessThan(0.4).select(salon, layout.lessThan(0.6).select(1, bedroom));
  const x = cells.x.fract().sub(0.5).abs().mul(bayWidth);
  const y = cells.y.mul(scale).fract().mul(rise).div(scale);
  const clear = (d: Node<'float'>, width: Node<'float'>) => d.div(width).add(0.5).clamp();
  const sideGap = x.negate().add(bayWidth / 2 - 0.19);
  const outgoing = slope.y.mul(rise).div(scale.mul(5.8));
  const terrace = scale.equal(1).select(transfer.mul(deck.oneMinus()), 0);
  const bladeLow = rise.mul(3.078 / 5).add(outgoing.mul(0.64));
  const bladeHigh = rise.mul(3.442 / 5).add(outgoing.mul(0.07));
  const blade = bandCoverage(
    y.sub(bladeLow.add(bladeHigh).mul(0.5)),
    bladeHigh.sub(bladeLow).abs().mul(0.5).add(0.03),
    pixelM.y,
  );
  const bladeOffset = cells.x
    .sub(slope.x.mul(0.355 / 5.8))
    .fract()
    .sub(0.5)
    .abs()
    .mul(bayWidth);
  const shade = blade.mul(clear(bladeOffset.negate().add(3.775), pixelM.x)).mul(terrace);
  const head = y.negate().add(rise.div(scale)).sub(0.52);
  const sill = y.sub(0.084);
  const meeting = x.sub(0.041);
  const entrance = scale.equal(1).or(bay.x.add(0.5).div(3).fract().sub(0.5).abs().lessThan(0.16));
  const rails = entrance.select(
    x.sub(2.05).abs().sub(0.031).max(y.sub(2.48)).min(meeting),
    meeting,
  );
  const transom = entrance.select(y.sub(2.48).abs().sub(0.031).max(x.sub(2.05)), 2.48);
  const panel = clear(sideGap, pixelM.x).mul(clear(head.min(sill), pixelM.y));
  const upright = bandCoverage(x, float(0.041), pixelM.x);
  const track = bandCoverage(x.sub(2.05), float(0.031), pixelM.x).mul(
    clear(y.negate().add(2.48), pixelM.y).max(terrace),
  );
  const header = bandCoverage(y.sub(2.48), float(0.031), pixelM.y).mul(
    clear(x.negate().add(2.05), pixelM.x),
  );
  const openingMask = panel
    .mul(upright.oneMinus())
    .mul(entrance.select(track.max(header).oneMinus(), 1));
  const plate = bandCoverage(x.sub(0.134), float(0.018), pixelM.x).mul(
    bandCoverage(y.sub(1.022), float(0.233), pixelM.y),
  );
  const anchor = vec2(x.sub(0.134), y.sub(1.022).abs().sub(0.179)).length();
  const mount = clear(anchor.negate().add(0.037), pixelM.x);
  const grip = entrance.select(
    plate.max(mount).mul(pixelM.x.smoothstep(0.037, 0.147).oneMinus()),
    0,
  );
  const jamb = rails.min(sideGap);
  const lintel = transom.min(sill).min(head);
  const border = jamb.min(lintel);
  const rimPixel = jamb.lessThan(lintel).select(pixelM.x, pixelM.y);
  const gasket = bandCoverage(border.add(0.002), float(0.011), rimPixel).mul(near);
  const flat = pixelM.x.max(pixelM.y).smoothstep(0.166, 0.458);
  const aperture = mix(suite.a.mul(1.08).min(1), openingMask.mul(grip.oneMinus()), near).mul(
    shade.oneMinus(),
  );
  const film = mix(float(0.15), 0.19, ray.y.smoothstep(-0.061, 0.185));
  const fresnel = mix(film, 0.958, mirror.glancing.pow(3));
  const bevel = x.sub(0.126).abs().smoothstep(0.002, 0.025).mul(-0.612).add(1.04);
  const pull = vec3(0.82, 0.499, 0.194).mul(bevel).mul(plate.mul(0.706).add(0.294));
  const gilt = bandCoverage(border.add(0.021), float(0.005), rimPixel).mul(near);
  const stile = mix(vec3(0.041, 0.049, 0.053), pull, grip.max(gilt));
  const surface = mix(stile, vec3(0.009, 0.022, 0.033), aperture).mul(suite.r);
  rooms.colorNode = mix(surface, vec3(0.009, 0.018, 0.027), flat);
  rooms.normalNode = proceduralBumpNormal(
    openingMask.oneMinus(),
    near.mul(0.006).mul(flat.oneMinus()).mul(transfer),
  );
  const gloss = mix(mix(0.39, suite.r.mul(0.06).add(0.121), aperture), 0.276, flat);
  rooms.roughnessNode = gloss
    .pow2()
    .add(daylight.oneMinus().mul(0.089).mul(aperture.max(flat)))
    .sqrt();
  rooms.metalnessNode = mix(0.54, 0.02, aperture.max(flat));
  rooms.aoNode = mix(mix(0.48, 1, reveal).mul(suite.r.mul(0.51).add(0.81).min(1)), 0.86, flat);
  rooms.envMapIntensity = 0.24;
  const frame = stile
    .mul(daylightFill)
    .mul(suite.r)
    .mul(grip.max(gilt).mul(0.712).add(0.217))
    .mul(gasket.mul(0.794).oneMinus());
  const flux = mix(suite.gb, rear.gb, back.mul(0.94));
  const reading = taskLight.max(scale.lessThan(1).select(0.374, 0));
  const lamps = suiteLamp(flux, reading)
    .mul(daylight.mul(-0.813).add(1.193))
    .mul(mix(colors, vec3(1), 0.76));
  const sky = vec3(0.386, 0.448, 0.51).mul(daylight.mul(0.838).add(0.162)).mul(colors);
  const lining = bank.r.mul(0.43).add(bank.a.mul(0.134)).add(0.078);
  const bounce = lamps.mul(lining).mul(daylight.mul(0.36).add(0.536));
  const distant = vec3(0.087, 0.082, 0.075)
    .mul(rear.r)
    .add(roomWall)
    .mul(daylightFill)
    .mul(colors)
    .add(bounce);
  const interior = cabinRoom(ctx, {
    cells,
    pane: paneUV,
    height: rise.div(scale),
    rise,
    slope,
    depth,
    pixels: pixelM,
    seed: family,
    design,
    plan,
    lamps,
    sky,
    distant,
    sun: vec3(lateral, sun.y, incidence),
    flowers: flowers(ctx),
  })
    .mul(reveal)
    .mul(fresnel.mul(0.92).oneMinus());
  const reflectedRooms = doorReflection(
    mirror,
    y,
    rise.div(scale),
    outgoing,
    pixelM.y,
    daylightFill,
  )
    .mul(fresnel)
    .mul(vec3(0.81, 0.914, 0.96))
    .mul(1.037);
  const broad = distantGlazing(
    grid,
    rise.div(scale),
    pixelM,
    bank,
    reading,
    daylight,
    incidence,
    outgoing,
    mirror.grazing,
    mirror.reflected,
  );
  rooms.emissiveNode = mix(
    mix(frame.mul(colors), interior.add(reflectedRooms.mul(mix(colors, vec3(1), 0.81))), aperture),
    broad.mul(colors),
    flat,
  );
  const ceramic = make(0.43, 0.13);
  ceramic.positionNode = foldBalconies();
  casingFinish(ceramic, sheet, daylight, balconyPixel(positionView.z.negate()));
  const tarmac = make(0.64, 0.13);
  const delta = positionLocal.xz.sub(vec2(1640 - apronShift, 890));
  const across = dot(delta, vec2(0.6, 0.8));
  const along = dot(delta, vec2(0.8, -0.6));
  const course = vec2(across, along);
  const steel = texture(sheet, course.mul(vec2(1 / 52, 1 / 41)));
  const grit = texture(detail, course.mul(1 / 16)).a;
  const wear = across
    .abs()
    .sub(36)
    .abs()
    .smoothstep(1.5, 7)
    .oneMinus()
    .mul(along.smoothstep(-396, -303));
  const patch = course.add(vec2(0, 440)).length().smoothstep(72, 93);
  const soot = wear.mul(0.14).add(patch.mul(0.08)).oneMinus();
  const skin = vec3(0.145, 0.163, 0.175).mul(steel.a).mul(grit.mul(0.19).add(0.9)).mul(soot);
  const opening = across.abs().smoothstep(126, 169).oneMinus().mul(along.smoothstep(-22, 17));
  const spill = across.abs().sub(101).abs().smoothstep(1, 49).oneMinus().mul(opening);
  const gate = along
    .sub(207)
    .abs()
    .smoothstep(2, 47)
    .oneMinus()
    .mul(across.abs().smoothstep(8, 66).oneMinus());
  const muster = vec2(across.abs().sub(192.4), along.add(26)).length().smoothstep(1, 21).oneMinus();
  tarmac.colorNode = skin;
  tarmac.roughnessNode = steel.g.mul(0.49).add(soot.mul(0.43));
  tarmac.aoNode = steel.r.mul(1.38).min(1);
  tarmac.emissiveNode = skin
    .mul(daylightFill)
    .mul(opening.mul(-0.053).add(0.135))
    .add(vec3(0.036, 0.041, 0.047).mul(spill))
    .add(vec3(0.063, 0.068, 0.081).mul(gate))
    .add(vec3(0.11, 0.086, 0.051).mul(muster));
  const crystal = make(0.18);
  crystal.positionNode = foldBalconies();
  const guard = uv().x.sub(foldMarker).abs().lessThan(0.5);
  crystal.colorNode = guard.select(vec3(0.122, 0.14, 0.157), vec3(0.387, 0.723, 0.839));
  Object.assign(crystal, paneTransmission);
  crystal.opacityNode = guard.select(mirror.grazing.mul(0.339).add(0.131), 0.22);
  crystal.forceSinglePass = true;
  crystal.emissiveNode = reflected.mul(0.62);
  const pane = uv();
  const pixel = fwidth(pane).max(vec2(0.0001));
  const visible = pixel.length().smoothstep(0.19, 0.81).oneMinus();
  const incident = vec2(dot(ray.xz, tangent), ray.y.add(ray.x.mul(0.173)));
  const offset = incident.mul(vec2(0.026, 0.019)).mul(visible);
  const edge = (distance: Node<'vec2'>) => {
    const u = stripCoverage(distance.x, float(0.024), pixel.x);
    const v = stripCoverage(distance.y, float(0.018), pixel.y);
    return u.add(v.mul(u.oneMinus()));
  };
  const seal = edge(pane);
  const spacer = edge(pane.add(offset));
  const paneRim = seal.max(spacer.mul(0.76));
  const canopy = make(0.2);
  canopy.colorNode = mix(vec3(0.017, 0.061, 0.074), vec3(0.015, 0.025, 0.029), paneRim);
  canopy.roughnessNode = mix(0.174 ** 2, 0.39 ** 2, paneRim).sqrt();
  canopy.envMapIntensity = 0.34;
  Object.assign(canopy, paneTransmission);
  const clearAlpha = mirror.grazing.mul(0.643).add(0.196);
  const paneAlpha = mix(clearAlpha, 0.91, paneRim);
  canopy.opacityNode = paneAlpha;
  canopy.forceSinglePass = true;
  canopy.emissiveNode = mirror.reflected
    .mul(mix(vec3(0.106, 0.128, 0.136), vec3(0.786, 0.812, 0.826), mirror.grazing))
    .mul(mix(float(1), float(0.091).div(clearAlpha), paneRim))
    .div(paneAlpha)
    .add(vec3(0.026, 0.044, 0.048).mul(spacer).mul(seal.oneMinus()).mul(daylightFill));
  const water = texture(detail, positionLocal.xz.mul(1 / 25));
  const lagoon = make(0.14, 0.11);
  lagoon.colorNode = vec3(0.011, 0.44, 0.49).mul(water.b.mul(0.49).add(0.73));
  lagoon.normalNode = transformNormalToView(
    normalLocal.add(vec3(water.r.sub(0.5), 0, water.g.sub(0.5)).mul(0.12)),
  );
  lagoon.emissiveNode = reflected
    .mul(0.38)
    .add(vec3(0.012, 0.42, 0.49).mul(colors).mul(water.b.add(0.52)).mul(daylightFill));
  const aqua = make(0.19, 0.13);
  const caustic = texture(
    detail,
    vec2(positionLocal.z.add(positionLocal.x), positionLocal.y).mul(1 / 26),
  ).b;
  aqua.colorNode = vec3(0.036, 0.55, 0.61);
  aqua.emissiveNode = reflected
    .mul(0.33)
    .add(vec3(0.024, 0.56, 0.58).mul(colors).mul(caustic.add(0.56)).mul(daylightFill));
  const { stone: ashlar, copper, basin, foliage, paving, teak } = civicPaint(ctx, detail, daylight);
  return {
    pavingLobby: hallFloor(make(0.34, 0.018), paving, daylight),
    ...vestibuleFinishes(
      Object.assign(make(0.1), paneTransmission),
      make(0.32, 0.69),
      mirror,
      detail,
      daylight,
    ),
    ashlar,
    copper,
    basin,
    foliage,
    rooms,
    terraceTrim,
    ceramic,
    tarmac,
    paving,
    teak,
    crystal,
    canopy,
    lagoon,
    aqua,
  };
}
