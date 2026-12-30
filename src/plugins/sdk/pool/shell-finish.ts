import { refractingSolid } from './refracting-solid';
import { stonePitch } from './paving';
import { poolPrecision } from './precision';
import * as T from 'three/webgpu';
import {
  attribute,
  float,
  Fn,
  If,
  mix,
  modelViewMatrix,
  normalLocal,
  normalMap,
  positionLocal,
  positionViewDirection,
  reflect,
  step,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
  vertexColor,
} from 'three/tsl';
import type { VehicleContext } from '../index';
import { pressureGlass, type GlassLight, type GlassRoom } from '../pressure-glass';
import { bakePressureProbe } from '../pressure-glass-probe';
import { vaultGlass } from './vault-glass';
import { plinth } from './gallery-plan';
import { bayCentre, lanternStreak } from './club-light';
import { clubStrips, poolLanterns } from './club-lanterns';
import { poolIrradiance } from './irradiance';
import { orbitLampImage } from './orbit-lamp-image';
import { terraceContact } from './orbit-terrace-contact';
import { galleryShadow } from './swim-transfer';
import { terraceLight } from './orbit-terrace-light';
import { floorGlass } from './shell-bed';
import {
  clubOpening,
  aperture as windowClearance,
  poolCaustic,
  reflectedPoolLight,
} from './shell-caustic';
import { shellDimensions, windowTop } from './shell-dimensions';
import { roomShade } from './shell-light';
import { cutMap, tilePitch, type Cut } from './shell-texture';
import { deckMoisture } from './wet-deck';

type V = T.Node<'vec3'>;
type F = T.Node<'float'>;
const colorTemp = vec3(1, 0.596, 0.308);
const innerEye = vec4(positionViewDirection, 0).mul(modelViewMatrix).xyz.normalize();

function luminaire(height: number, ray: V, blur: F, p: V) {
  const bay = clubStrips.gallery;
  const reach = float(height > 10 ? 3.152 : bay.y)
    .sub(p.y)
    .max(0)
    .div(ray.y.max(0.002));
  const hit = p.add(ray.mul(reach));
  const feather = blur.mul(reach).add(0.055);
  const width =
    height > 10
      ? hit.x
          .sub(6.933)
          .abs()
          .max(hit.z.abs().sub(8.98))
          .max(float(0.469).sub(hit.z.abs().sub(3.52).abs()))
      : hit.x
          .sub(bay.x)
          .abs()
          .max(
            hit.z
              .sub(bayCentre(hit.z))
              .abs()
              .sub(bay.length / 2),
          );
  const reflected = width
    .div(feather)
    .pow2()
    .negate()
    .exp()
    .div(feather)
    .mul(0.069)
    .mul(ray.y.smoothstep(0, 0.12));
  const length = float(9.875).sub(p.z).max(0).div(ray.z.max(0.002));
  const aft = p.add(ray.mul(length));
  const radius = blur.mul(length).add(0.096);
  const dist = aft.x.abs().sub(2.62).abs().max(aft.y.sub(1.57).abs().sub(0.78));
  const sconces = dist
    .div(radius)
    .pow2()
    .negate()
    .exp()
    .div(radius)
    .mul(0.119)
    .mul(ray.z.smoothstep(0, 0.15));
  if (height > 10) return colorTemp.mul(reflected.add(sconces)).add(orbitLampImage(p, ray, blur));
  return colorTemp.mul(reflected.add(sconces.mul(2.13)).add(lanternStreak(p, ray, blur)));
}

function outlook(height: number, ray: V, blur: F, day: F, p: V) {
  const f = height > 10;
  if (!f) {
    const { clearance, run, facing } = clubOpening(p, ray);
    const cut = clearance.div(blur.mul(run.min(25)).add(0.024)).smoothstep(-0.738, 0.83);
    const tint = mix(
      vec3(1.06, 0.872, 0.669),
      vec3(0.602, 0.74, 0.974),
      ray.y.smoothstep(0.084, 0.62),
    );
    return tint.mul(cut).mul(facing.smoothstep(-0.003, 0.26)).mul(day.mul(1.24).add(0.066));
  }
  const heading = ray.z.negate();
  const run = p.z.add(9.82).max(0).div(heading.max(0.001));
  const at = p.add(ray.mul(run));
  const size = blur.mul(run).add(0.024);
  const cut = windowClearance(at.x, at.y, windowTop(height)).div(size).smoothstep(-0.85, 0.85);
  const sky = vec3(0.364, 0.536, 0.787).mul(day.mul(0.842).add(0.061));
  return sky.mul(cut).mul(heading.smoothstep(0.09, 0.44));
}

export function roomGloss(
  height: number,
  detail: V,
  rough: F,
  day: F,
  reflectance: V,
  p: V = positionLocal,
  basis?: T.Node<'mat3'>,
) {
  const n = vec4(detail, 0).mul(modelViewMatrix).xyz.normalize();
  const local = basis ? basis.mul(n).normalize() : n;
  const eye = basis ? basis.mul(innerEye).normalize() : innerEye;
  const ray = reflect(eye.negate(), local).toVar();
  const grazing = local.dot(eye).clamp().oneMinus().pow(5);
  const fresnel = mix(reflectance, vec3(1), grazing).mul(rough.mul(-0.71).add(1));
  const blur = rough.pow2().mul(0.55);
  const aperture = outlook(height, ray, blur, day, p);
  const streak = luminaire(height, ray, blur, p);
  return aperture.add(streak).mul(fresnel);
}

function soffit(height: number) {
  const p = positionLocal;
  const bay = clubStrips.gallery;
  const station =
    height > 10
      ? p.z.abs().sub(3.52).abs().sub(0.446)
      : float(bay.pitch / 2 - 0.115).sub(p.z.sub(bayCentre(p.z)).abs());
  const bracket = station.smoothstep(0, 0.165).oneMinus().mul(0.264);
  return bracket.mul(p.y.smoothstep(height - 1.56, height - 0.21)).oneMinus();
}

function irradiance(height: number, bottom: number, normal: V, day: F) {
  const p = positionLocal;
  const x = p.x.abs();
  const extent =
    height > 10
      ? float(7.2).sub(p.x).min(p.x.add(13.21))
      : float(10.14).sub(p.x).min(p.x.add(7.16));
  const wall = extent.add(normal.x.abs().mul(0.31));
  const entry = float(10).sub(p.z).add(normal.z.abs().mul(0.37));
  const foot = p.y.abs().add(normal.y.abs().mul(0.26));
  const roof = float(height).sub(p.y).add(normal.y.abs().mul(0.54));
  const corners = wall.min(entry).min(foot).min(roof).smoothstep(-0.07, 0.22);
  const rim = p.x.abs().sub(3.8).max(p.z.add(1.5).abs().sub(7.5));
  const ground = p.y.abs().smoothstep(0.01, 0.091).oneMinus();
  const channel = rim.sub(0.36).abs().smoothstep(0.034, 0.081).oneMinus().mul(0.31);
  const post =
    height > 10
      ? p.z.abs().sub(3.52).abs().sub(0.447).max(float(5.08).sub(p.x))
      : float(clubStrips.gallery.pitch / 2)
          .sub(p.z.sub(bayCentre(p.z)).abs())
          .abs()
          .sub(0.208)
          .max(p.x.sub(7.54).abs().sub(0.13));
  const reveal = x.sub(1.365).abs().max(p.y.sub(2.91)).smoothstep(0.028, 0.21);
  const frame = reveal.oneMinus().mul(p.z.smoothstep(9.57, 9.97)).mul(0.32).oneMinus();
  const waterDepth = p.y.negate().sub(0.072).max(0);
  const submerged = waterDepth.smoothstep(0, 0.084);
  const basinAO = p.y.sub(bottom).smoothstep(0.015, 0.33).mul(0.44).add(0.56);
  const footShade = post.smoothstep(0, 0.172).oneMinus().mul(0.28);
  const support = height > 10 ? ground : p.y.sub(plinth).abs().smoothstep(0.01, 0.091).oneMinus();
  const deckAO = channel.mul(ground).add(footShade.mul(support)).oneMinus();
  const ao = corners.mul(0.49).add(0.51).mul(frame).mul(deckAO).mul(basinAO).toVar();

  const ceilingReturn =
    height < 10
      ? float(0)
      : float(0.067).div(
          p.x
            .sub(6.933)
            .pow2()
            .add(p.y.sub(height > 10 ? 3.152 : 2.754).pow2())
            .add(0.078),
        );
  const sconceGap = p.y.sub(1.57).abs().sub(0.78).max(0);
  const sconces = float(0.067).div(
    x.sub(2.62).pow2().add(p.z.sub(9.875).pow2()).add(sconceGap.pow2()).add(0.079),
  );
  const window = float(0.847)
    .div((height > 10 ? p.z.add(9.82) : p.x.add(6.2)).max(0).mul(0.136).add(1))
    .mul((height > 10 ? normal.z : normal.x).mul(-0.329).add(0.67));
  const blue = vec3(0.248, 0.367, 0.482).mul(day.mul(0.84).add(0.16)).mul(window);
  const surfaceReturn = p.y.max(0).mul(0.49).add(rim.max(0).mul(0.36)).add(1).pow2();
  const aqua = vec3(0.016, 0.102, 0.099)
    .mul(day.mul(0.7).add(0.3))
    .mul(normal.y.oneMinus().max(0))
    .div(surfaceReturn);
  const soft = colorTemp.mul(sconces.add(ceilingReturn).add(0.113)).add(blue).add(aqua);
  const poolLights = float(0.039).div(
    p.y
      .sub(bottom + 0.09)
      .pow2()
      .add(x.sub(3.786).pow2())
      .add(0.081),
  );
  const under = vec3(0.28, 0.64, 0.65)
    .mul(float(0.36).div(waterDepth.mul(0.73).add(1)))
    .add(vec3(0.37, 0.5, 0.45).mul(poolLights));
  const light = mix(soft, under, submerged);
  const fixtures = mix(
    colorTemp.mul(sconces.add(ceilingReturn)),
    vec3(0.37, 0.5, 0.45).mul(poolLights),
    submerged,
  );
  return { ao, light, fixtures, rim, submerged, ground };
}

const pitch: Record<Cut, readonly [number, number]> = {
  stone: [stonePitch, stonePitch],
  wood: [0.46, 2.12],
  metal: [0.19, 0.91],
  tile: [tilePitch, tilePitch],
};

function wetStone(ctx: VehicleContext, rim: F, ground: F, normal: V, porosity: F) {
  const coverage = deckMoisture(ctx);
  if (coverage) return coverage.mul(normal.y.clamp()).mul(ground);
  const here = positionLocal.xz;
  const flow = here
    .dot(vec2(4.24, 6.9))
    .sin()
    .mul(0.038)
    .add(here.dot(vec2(-11.3, 15.67)).cos().mul(0.021));
  const pores = porosity.sub(0.88).mul(0.29);
  const reach = rim.max(0).add(flow).add(pores);
  const lip = reach.smoothstep(0.05, 0.287).oneMinus();
  const steps = here
    .sub(vec2(4.047, 4))
    .length()
    .add(flow.mul(2))
    .add(pores)
    .smoothstep(0.095, 0.55)
    .oneMinus();
  return lip.max(steps).mul(normal.y.clamp()).mul(ground);
}

function lanternWash(detail: V) {
  const p = positionLocal;
  return Fn(() => {
    const energy = float(0).toVar();
    If(p.y.abs().lessThan(0.086).and(normalLocal.y.greaterThan(0.14)), () => {
      for (const side of [true, false]) {
        const axis = side ? 'z' : 'x';
        const row = poolLanterns
          .filter((lamp) => lamp.side === side)
          .toSorted((a, b) => a[axis] - b[axis]);
        if (!row.length) continue;
        const source = (i: number) => {
          const { x, y, z, half } = row[i]!;
          return vec4(x, y, z, half);
        };
        let fixture: T.Node<'vec4'> = source(0);
        for (let i = 1; i < row.length; i++) {
          const split = (row[i - 1]![axis] + row[i]![axis]) / 2;
          fixture = mix(fixture, source(i), step(split, p[axis]));
        }
        const d = fixture.xyz.sub(p);
        const across = d.xz.dot(d.xz);
        const radius = 0.071;
        const projected = across
          .sqrt()
          .mul(fixture.w)
          .mul(4 * radius)
          .add(d.y.mul(Math.PI * radius ** 2));
        const screen = (side ? d.x : d.z.negate()).smoothstep(-radius, 0.16);
        const falloff = across.smoothstep(1.56, 7.84).oneMinus();
        const light = projected.mul(d.dot(detail).max(0)).div(d.dot(d).pow2().max(0.001));
        energy.addAssign(light.mul(screen).mul(falloff));
      }
    });
    const { r, g, b } = new T.Color(0xffcf91).multiplyScalar(8 / Math.PI);
    return vec3(r, g, b).mul(energy);
  })();
}

function opaque(ctx: VehicleContext, kind: Cut, name: string, day: F) {
  const p = positionLocal;
  const { height, bottom } = shellDimensions(ctx);
  const mat = ctx.bag.track(new T.MeshStandardNodeMaterial({ name: 'Pool · ' + name }));
  mat.contextNode = poolPrecision();
  const surface = texture(cutMap(ctx, kind), uv().div(vec2(...pitch[kind])));
  const prop = attribute('finish', 'vec2');
  const n = normalLocal.normalize();
  const gi = poolIrradiance(ctx, n, day);
  const {
    ao: exposure,
    light,
    fixtures,
    rim,
    submerged,
    ground,
  } = irradiance(height, bottom, n, day);
  let ao: F = exposure;
  if (kind === 'wood') ao = ao.mul(soffit(height));
  if (ctx.id === 'selene' && (kind === 'wood' || kind === 'metal')) {
    ao = ao.mul(terraceContact(p, n));
  }
  if (kind === 'stone' && ctx.id === 'selene') {
    const foot = p.xz.sub(vec2(3.543, 8.472)).div(vec2(0.764, 1.273)).length().sub(1);
    const landing = p.x.abs().sub(1.296).max(p.z.sub(8.625).abs().sub(1.025));
    const pier = foot.min(landing).max(0);
    const contact = float(0.38).div(pier.mul(11).add(1).pow2());
    ao = ao.mul(contact.mul(ground).oneMinus());
  }
  const damp = kind === 'stone' ? wetStone(ctx, rim, ground, n, surface.r) : float(0);
  let tint: V = vertexColor().rgb.mul(surface.r).mul(damp.mul(-0.121).add(1)).toVar();
  if (kind === 'tile') {
    const tile = uv().mul(vec2(5, 10)).floor();
    const firing = tile.dot(vec2(65.521, 83.299)).sin().mul(411.09).fract();
    const depth = p.y.negate().sub(0.072).max(0);
    const daylight = depth.mul(vec3(-0.29, -0.174, -0.093)).exp();
    const baseShade = uv().y.smoothstep(0.194, 0.206).mul(0.31).add(0.69);
    const corner = p.x
      .abs()
      .sub(3.8)
      .min(p.z.add(1.5).abs().sub(7.5))
      .negate()
      .smoothstep(0.01, 0.51)
      .mul(0.39)
      .add(0.61);
    ao = ao.mul(corner);
    tint = tint
      .mul(mix(vec3(0.95, 0.974, 1.011), vec3(1.05, 1.026, 0.989), firing))
      .mul(daylight)
      .mul(baseShade);
  }
  const under = mix(vec3(1), vec3(0.58, 0.884, 0.92), submerged);
  const shade = kind === 'tile' ? float(1) : roomShade(ctx).toVar();
  const grout = kind === 'tile' ? surface.g.smoothstep(0.73, 0.927).mul(0.25) : float(0);
  const rough = prop.x
    .add(surface.g.sub(0.5).mul(0.48))
    .add(grout)
    .sub(damp.mul(0.386))
    .clamp(0.115, 0.93)
    .toVar();
  if (kind === 'metal') refractingSolid(mat, p);
  mat.colorNode = tint.mul(under).mul(shade);
  mat.metalnessNode = prop.y;
  mat.roughnessNode = rough;
  mat.aoNode = ao.mul(gi.occlusion);
  const slopes =
    kind === 'stone'
      ? surface.ba
          .sub(128 / 255)
          .mul(2 / 3)
          .add(0.5)
      : surface.ba;
  const relief = mix(slopes, vec2(0.5), damp.mul(0.66));
  const detail = normalMap(vec3(relief, 1));
  mat.normalNode = detail;

  const reflectance = mix(vec3(0.038), tint, prop.y);
  const bounce = gi.diffuse(light, fixtures).mul(tint).mul(prop.y.mul(-0.58).add(1));
  const highlights = roomGloss(height, detail, rough, day, reflectance).mul(under);
  const localNormal = vec4(detail, 0).mul(modelViewMatrix).xyz.normalize();
  const lamps =
    kind === 'stone' && ctx.id !== 'selene'
      ? lanternWash(localNormal).mul(tint).mul(gi.occlusion)
      : vec3(0);
  const spill =
    kind === 'tile'
      ? poolCaustic(n, day, ctx, p, localNormal)
          .add(vec3(0.107, 0.154, 0.132).mul(uv().y.max(0).mul(-5.2).exp()).mul(n.x.abs()))
          .mul(surface.r.mul(1.14))
      : kind === 'metal'
        ? vec3(0)
        : reflectedPoolLight(n, day, ctx).mul(tint);
  const sunlight = height > 10 ? bounce : bounce.mul(day.mul(0.413).add(1.09));
  const practical =
    ctx.id === 'selene' && kind !== 'tile'
      ? terraceLight(p, localNormal).mul(tint).mul(prop.y.mul(-0.66).add(1))
      : vec3(0);
  mat.emissiveNode = sunlight.add(highlights).add(spill).add(lamps).add(practical).mul(ao);
  return mat;
}

function glazing(ctx: VehicleContext, root: T.Group) {
  const { height } = shellDimensions(ctx);

  const p = positionLocal;
  const lights: GlassLight[] = [];
  if (height > 10) {
    for (const z of [-6.53, 0, 6.53])
      lights.push({
        center: [6.933, 3.152, z],
        u: [0.0235, 0, 0],
        v: [0, 0, z ? 2.4405 : 2.971],
        color: [1.42, 0.852, 0.401],
      });
  } else {
    const b = clubStrips.gallery;
    for (let i = 0; i < b.count; i++)
      lights.push({
        center: [b.x, b.y, b.start + (i + 0.5) * b.pitch],
        u: [b.width / 2, 0, 0],
        v: [0, 0, b.length / 2],
        color: [1.86, 1.12, 0.526],
      });
  }
  for (const s of [-1, 1]) {
    lights.push({
      center: [s * 2.62, 1.57, 9.875],
      u: [0.066, 0, 0],
      v: [0, 0.78, 0],
      color: height > 10 ? [1.57, 1.03, 0.557] : [3.35, 2.2, 1.19],
    });
  }
  if (height < 10)
    for (const { x, y, z, half, side } of poolLanterns)
      lights.push({
        center: [x, y, z],
        u: side ? [0, 0, 0.071] : [0.071, 0, 0],
        v: [0, half, 0],
        color: [8, 4.98, 2.27],
      });
  const room: GlassRoom = {
    min: [height > 10 ? -13.21 : -7.16, 0, height > 10 ? -10 : -12.55],
    max: [height > 10 ? 7.2 : 10.14, height > 10 ? height : 6.824, 10],
  };
  room.probe = bakePressureProbe(ctx, room, [root]);
  const pane =
    height > 10
      ? {
          edge: p.z.lessThan(-9.4).select(windowClearance(p.x, p.y, windowTop(height)), float(0.3)),
        }
      : vaultGlass();
  return pressureGlass(ctx, {
    name: 'Pool · panoramic glazing',
    ...pane,
    thickness: height > 10 ? 0.076 : 0.053,
    room,
    lights,
  });
}

export function shellFinishes(ctx: VehicleContext, root: T.Group) {
  const day = uniform(1).onRenderUpdate(() =>
    T.MathUtils.smoothstep(ctx.lighting.sunElevation, -9, 19),
  );
  const wood = opaque(ctx, 'wood', 'quarter cut teak', day);
  if (ctx.id !== 'selene') galleryShadow(root, wood);
  return {
    stone: opaque(ctx, 'stone', 'honed limestone', day),
    wood,
    metal: opaque(ctx, 'metal', 'satin bronze', day),
    tile: opaque(ctx, 'tile', 'celadon ceramic', day),
    light: ctx.bag.track(
      new T.MeshBasicMaterial({ name: 'Pool · indirect lights', vertexColors: true }),
    ),
    get window() {
      return glazing(ctx, root);
    },
    bottom: floorGlass(ctx, shellDimensions(ctx).bottom),
  };
}
