import * as T from 'three/webgpu';
import { float, mix, modelWorldMatrix, positionLocal, uniform, vec2, vec3, vec4 } from 'three/tsl';
import type { VehicleContext } from '../index';
import { archStations, seats, station, type Screen } from './plan';
import { burnish, ceilingImage, fineFinish, joineryShadows, shellImage } from './gallery-surface';
import { passageWear } from './gallery-passage';

type V = T.Node<'vec3'>;
type F = T.Node<'float'>;

export const pendant = { z: 10.112, radius: 1.58, y: 3.48, inner: 1.172, lower: 3.306 };
export const sconce = { x: 1.5, y: 2.053, radius: 0.057 };
export const loungeLamp = { x: 9.669, y: 2.22, z: seats[1]!.z, pitch: 1.545 };

function contact(p: V, n: V) {
  const x = p.x.abs();
  const z = p.z;
  const car = p.x.sub(station.liftX).abs();
  const wall = x
    .negate()
    .add(9.78)
    .min(z.sub(7.71).max(x.negate().add(1.72)))
    .min(x.negate().add(1.69).max(z.sub(7.62)))
    .min(z.negate().add(12.83).max(car.negate().add(1.178)))
    .min(car.negate().add(1.706).max(z.negate().add(13.05)))
    .min(
      z
        .negate()
        .add(station.liftEnd - 0.223)
        .max(p.x.negate()),
    );
  const pedestal = x.sub(2.29).max(z.negate().add(12.04));
  const sofa = vec2(x.sub(8.85).abs(), z.sub(loungeLamp.z).abs()).sub(vec2(0.455, 1.395));
  const feet = sofa.max(0).length().sub(0.126).min(pedestal);
  const horizontal = n.y.abs().smoothstep(0.5, 0.98);
  const seam = mix(p.y, wall, horizontal);
  const skirting = mix(
    seam.smoothstep(-0.01, 0.25).mul(0.54).add(0.46),
    1,
    p.y.smoothstep(0.16, 0.58),
  );
  const shadow = mix(
    feet.smoothstep(-0.04, 0.44).mul(0.8).add(0.2),
    1,
    p.y.smoothstep(0.013, 0.32),
  );
  const reveal = car
    .sub(1.18)
    .abs()
    .max(z.sub(13.055).abs().sub(0.26))
    .min(z.sub(3.86).abs().sub(0.26).max(x.sub(0.71).abs()));
  const ceiling = mix(4.28, 3.17, z.smoothstep(7.49, 7.67).oneMinus()).sub(p.y);
  const top = mix(ceiling, wall, horizontal).smoothstep(-0.043, 0.56).mul(0.48).add(0.52);
  const cornice = mix(1, top, p.y.smoothstep(2.71, 3.09));
  const panel = vec2(x, z.sub(12.836).abs()).sub(vec2(2.051, 0.106));
  const plaque = panel.max(0).length().max(p.y.sub(1.959).abs().sub(0.876));
  const rim = plaque.smoothstep(0, 0.18).mul(0.55).add(0.45);
  const railHeight = p.y.sub(0.726).abs();
  const timber = x.sub(1.776).abs().min(x.sub(9.94).abs()).min(car.sub(1.782).abs());
  const rail = timber
    .smoothstep(0, 0.085)
    .oneMinus()
    .mul(railHeight.smoothstep(0.007, 0.21).oneMinus());
  const volume = vec2(p.x.add(1.673).abs(), z.sub(12.348).abs())
    .sub(vec2(0.242, 0.166))
    .max(0)
    .length();
  const vase = vec2(p.x.sub(2.016), z.sub(12.332)).length().sub(0.084);
  const pad = vec2(p.x.sub(0.386).abs(), z.sub(12.36).abs())
    .sub(vec2(0.468, 0.269))
    .max(0)
    .length()
    .mul(2.32);
  const writing = volume.min(vase).min(pad).smoothstep(-0.002, 0.086).mul(0.64).add(0.36);
  const desk = mix(writing, 1, p.y.sub(0.9975).abs().smoothstep(0.001, 0.003));
  return skirting
    .mul(desk)
    .mul(cornice)
    .mul(shadow)
    .mul(rim)
    .mul(rail.mul(-0.34).add(1))
    .mul(reveal.smoothstep(0.01, 0.24).mul(0.29).add(0.71));
}

function doorLight(
  p: V,
  n: V,
  ray: V,
  rough: F,
  lighting: VehicleContext['lighting'],
  doors: Screen,
) {
  const d = new T.Vector3();
  const sunWorld = uniform(d).onRenderUpdate(() => {
    const a = T.MathUtils.degToRad(lighting.sunAzimuth),
      e = T.MathUtils.degToRad(lighting.sunElevation);
    return d.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
  });
  const sun = vec4(sunWorld, 0).mul(modelWorldMatrix).xyz.normalize();
  const gate = uniform(0).onRenderUpdate(() => doors.card);
  const day = sunWorld.y.smoothstep(-0.132, 0.31);
  const across = sun.z.negate().max(0.068);
  const depth = p.z.sub(3.16).max(0);
  const portal = p.xy.add(sun.xy.mul(depth.div(across)));
  const window = p.xy.add(sun.xy.mul(p.z.add(3.21).div(across)));
  const reveal = gate.mul(0.751).sub(portal.x.abs()).min(portal.y.negate().add(2.356));
  const aperture = window.x
    .abs()
    .negate()
    .add(2.17)
    .min(window.y.sub(1.643).abs().negate().add(1.37));
  const beam = aperture
    .min(reveal)
    .smoothstep(-0.062, 0.074)
    .mul(across.smoothstep(0.06, 0.23))
    .mul(sun.y.smoothstep(0.003, 0.138))
    .mul(gate.smoothstep(0.02, 0.07));
  const spread = p.x.abs().sub(gate.mul(0.75)).max(0).pow2().add(depth.pow2().mul(0.72));
  const bounce = gate.mul(day).mul(0.31).div(spread.add(0.68));
  const sky = vec3(0.5, 0.695, 1).mul(bounce).mul(n.z.mul(-0.59).add(0.7));
  const direct = mix(vec3(1, 0.582, 0.312), vec3(1, 0.902, 0.79), sun.y.smoothstep(0.01, 0.56)).mul(
    beam,
  );
  const bright = direct.mul(n.dot(sun).clamp().mul(3.1));
  const glint = ray.dot(sun).clamp().pow(rough.oneMinus().mul(121).add(4));
  const gateRay = p.xy.add(ray.xy.mul(depth.div(ray.z.negate().max(0.06))));
  const edge = gateRay.x.abs().sub(0.75).max(gateRay.y.sub(1.176).abs().sub(1.19));
  const blur = rough.pow2().mul(depth).mul(0.83).add(0.08);
  const light = edge
    .smoothstep(blur.negate(), blur)
    .oneMinus()
    .mul(day)
    .mul(gate)
    .mul(ray.z.negate().smoothstep(0.075, 0.43))
    .mul(depth.smoothstep(2.3, 6.3).oneMinus());
  return {
    day,
    fill: sky.add(bright),
    image: direct.mul(glint.mul(5.4)).add(vec3(0.64, 0.835, 1).mul(light)),
  };
}

export function galleryLight(
  n: V,
  ray: V,
  rough: F,
  metal: F,
  facing: F,
  dye: V,
  lighting: VehicleContext['lighting'],
  doors: Screen & { salon?: boolean; passage?: string },
  surfaces: T.DataArrayTexture,
) {
  const offset = new T.Vector3();
  const translation = uniform(offset).onObjectUpdate(
    ({ object }) => object?.parent?.position ?? offset,
  );
  const p = positionLocal.add(translation).toVar();
  const salon = doors.salon;
  const finish = salon ? fineFinish(dye, surfaces) : undefined;
  const wear = doors.passage ? passageWear(p, n, rough, doors.passage) : undefined;
  if (wear) rough = rough.add(wear.y).clamp(0.126, 0.96).toVar();
  if (finish) rough = burnish(p, n, rough.add(finish.scuff)).toVar();
  const z = p.z;
  const side = p.x.greaterThanEqual(0).select(1, -1);
  const corridor = z.smoothstep(7.34, 8.73).oneMinus();
  const cabin = z.smoothstep(12.78, 13.38);
  const hall = corridor.oneMinus().mul(cabin.oneMinus());
  const brass = vec3(1, 0.708, 0.431);
  const cool = vec3(0.655, 0.827, 1);
  const signal = vec3(0.27, 0.768, 1);
  const patina = dye.y.smoothstep(0.021, 0.23).oneMinus();
  const alloy = mix(dye, vec3(0.234, 0.259, 0.276), patina.mul(salon ? 0.831 : 0.493));
  const specular = mix(vec3(0.043), alloy, metal);
  const fresnel = mix(
    wear ? specular.mul(wear.z.add(1)) : specular,
    vec3(0.94),
    facing.oneMinus().pow(5),
  );
  const gloss = rough.oneMinus().pow2();
  const bounce = mix(vec3(0.13, 0.087, 0.058), vec3(0.225, 0.245, 0.278), n.y.mul(0.5).add(0.5));
  const daylight = doorLight(p, n, ray, rough, lighting, doors);
  let radiance: V = bounce.mul(salon ? 0.67 : 1).add(daylight.fill.mul(salon ? 1.36 : 1));
  let reflected: V = daylight.image;
  function lamp(center: V, flux: V, radius: number) {
    const delta = center.sub(p);
    const dist = delta.length().max(0.01);
    const l = delta.div(dist);
    const area = float(radius).div(dist.add(radius));
    const face = n.dot(l).add(area.mul(0.62)).clamp();
    const response = flux.div(dist.pow2().add(radius * radius));
    radiance = radiance.add(response.mul(face.mul(0.835).add(salon ? 0.022 : 0.049)));
    const spread = rough.pow2().add(area).max(0.095);
    const cone = ray.dot(l).clamp().oneMinus().mul(2).div(spread.pow2()).add(1).reciprocal().pow2();
    reflected = reflected.add(response.mul(cone).mul(face).mul(0.62).div(spread));
  }

  for (const at of archStations)
    for (const sign of [-1, 1])
      lamp(
        vec3(sign * sconce.x, sconce.y, at),
        brass.mul(salon ? 0.522 : 0.46).mul(corridor),
        salon ? 0.19 : 0.26,
      );
  lamp(vec3(0, 2.34, 3.67), brass.mul(0.44).mul(corridor), 0.62);
  const lounge = brass
    .mul(salon ? 0.687 : 0.934)
    .mul(hall)
    .mul(p.x.abs().smoothstep(2, 6));
  for (const j of [-1, 0, 1])
    lamp(
      vec3(side.mul(loungeLamp.x), loungeLamp.y, loungeLamp.z + j * loungeLamp.pitch),
      lounge,
      salon ? 0.325 : 0.42,
    );
  lamp(vec3(0, pendant.y, pendant.z), brass.mul(salon ? 7.28 : 8.34).mul(hall), pendant.radius);
  lamp(vec3(p.x.clamp(-1.78, 1.78), 2.04, 12.53), cool.mul(0.29).mul(hall), 0.89);
  const bronze = vec3(1, 0.608, 0.342);
  const beam = p.x.abs().sub(4.64).pow2().mul(0.48).add(p.z.sub(7.79).pow2().mul(0.22));
  const wash = beam.div(p.y.negate().add(4.319).pow2().add(0.16)).smoothstep(0.08, 0.45).oneMinus();
  lamp(vec3(side.mul(4.64), 4.226, 8.221), brass.mul(wash.mul(4.23).add(0.25)).mul(hall), 0.346);
  const cone = p.x
    .abs()
    .sub(7.92)
    .pow2()
    .add(p.z.sub(10.89).pow2())
    .div(p.y.negate().add(4.214).pow2().add(0.049))
    .smoothstep(0.025, 0.304)
    .oneMinus();
  lamp(
    vec3(side.mul(7.92), 4.214, 10.89),
    cool.mul(hall).mul(salon ? cone.mul(4.17).add(0.553) : 1.82),
    0.48,
  );
  const pelmet = z.sub(12.38).pow2().add(p.y.sub(2.898).pow2());
  const picture = bronze
    .mul(0.129)
    .div(pelmet.add(0.114))
    .mul(p.x.abs().smoothstep(1.74, 2.26).oneMinus())
    .mul(p.y.smoothstep(2.8, 2.926).oneMinus());
  radiance = radiance.add(picture.mul(n.z.negate().add(n.y).add(0.09).clamp()));
  const recess = p.y.negate().add(3.92).smoothstep(0.02, 0.42);
  const edge = p.z.sub(7.756).abs().min(p.z.sub(12.793).abs());
  const lip = edge.pow2().add(p.y.sub(3.819).pow2());
  radiance = radiance.add(bronze.mul(recess).mul(hall).mul(0.085).div(lip.add(0.12)));
  const lane = float(station.liftX);
  const rimZ = z.greaterThan(13.055).select(13.343, 12.758);
  const spill = signal.mul(0.187).mul(p.x.smoothstep(1.42, 3.6));
  for (const sign of [-1, 1])
    lamp(vec3(lane.add(sign * 1.251), p.y.clamp(0.45, 2.4), rimZ), spill, 0.337);
  lamp(vec3(lane, 2.868, 15), mix(cool, brass, 0.51).mul(3.93).mul(cabin), 1.05);
  if (salon) {
    const trim = p.x.sub(station.liftX).abs().sub(1.666).pow2();
    const led = trim.add(p.y.sub(2.711).pow2()).add(0.091);
    const arch = p.x.abs().sub(1.72).pow2().add(p.y.sub(2.884).pow2()).add(0.089);
    const pools = cabin.mul(0.077).div(led).add(corridor.mul(0.092).div(arch));
    const halo = vec3(1, 0.832, 0.591).mul(pools).mul(n.y.clamp().add(0.409));
    const accent = p.x
      .abs()
      .smoothstep(1.73, 2.48)
      .oneMinus()
      .mul(p.z.sub(12.21).abs().smoothstep(0.14, 1.75).oneMinus());
    const task = vec3(1, 0.826, 0.593).mul(accent).mul(n.y.clamp()).mul(0.422);
    const plate = p.y.sub(2.048).pow2().add(p.z.sub(16.541).pow2());
    const hood = p.x
      .sub(station.liftX)
      .abs()
      .smoothstep(1.217, 1.51)
      .oneMinus()
      .mul(p.y.smoothstep(2.017, 2.071).oneMinus())
      .mul(0.12)
      .div(plate.add(0.102));
    const edgeLight = vec3(1, 0.762, 0.466).mul(hood).mul(n.z.negate().clamp().add(0.097));
    radiance = radiance.add(halo).add(task).add(edgeLight);
  }

  function ring(y: number, radius: number) {
    const path = p.y.negate().add(y).div(ray.y.max(0.035)).max(0);
    const delta = p.xz.add(ray.xz.mul(path)).sub(vec2(0, pendant.z)).length().sub(radius).abs();
    const blur = rough.pow2().mul(path).mul(0.54).add(0.042);
    return delta.div(blur).pow2().negate().exp().div(blur.add(0.08));
  }
  const pendantImage = ring(pendant.y, pendant.radius)
    .add(ring(pendant.lower, pendant.inner).mul(0.58))
    .mul(ray.y.smoothstep(0.1, 0.39))
    .mul(p.y.smoothstep(2.97, 3.32).oneMinus())
    .mul(z.smoothstep(12.56, 13.01).oneMinus());
  reflected = reflected.add(brass.mul(pendantImage).mul(salon ? 1.79 : 1.6));
  const bezel = z.negate().add(13.055).div(ray.z.abs().max(0.05)).abs();
  const hit = p.xy.add(ray.xy.mul(bezel));
  const distance = hit.x.sub(station.liftX).abs().sub(1.251).abs();
  const strip = distance
    .div(rough.pow2().mul(bezel).mul(0.56).add(0.046))
    .pow2()
    .negate()
    .exp()
    .mul(hit.y.smoothstep(0, 0.44))
    .mul(hit.y.smoothstep(2.38, 2.76).oneMinus())
    .mul(z.negate().add(13.055).mul(ray.z).smoothstep(0, 0.25));
  reflected = reflected.add(signal.mul(strip).mul(1.18));
  const wallX = ray.x.greaterThan(0).select(1, -1).mul(sconce.x);
  const sidePath = wallX.sub(p.x).abs().div(ray.x.abs().max(0.06));
  const uv = p.yz.add(ray.yz.mul(sidePath));
  const pitch = archStations[1]! - archStations[0]!;
  const stationZ = uv.y
    .sub(archStations[0]!)
    .div(pitch)
    .round()
    .clamp(0, 2)
    .mul(pitch)
    .add(archStations[0]!);
  const delta = vec2(uv.x.sub(sconce.y).abs().sub(0.122).max(0), uv.y.sub(stationZ));
  const smear = rough.pow2().mul(sidePath).mul(0.57).add(0.056);
  const lampImage = delta
    .dot(delta)
    .div(smear.pow2())
    .negate()
    .exp()
    .mul(0.092)
    .div(smear.pow2().add(0.005))
    .mul(corridor)
    .mul(wallX.sub(p.x).mul(ray.x).smoothstep(0.009, 0.082));
  reflected = reflected.add(brass.mul(lampImage));
  const ceilingPath = p.y.negate().add(2.89).div(ray.y.max(0.041)).max(0.012);
  const header = p.x.add(ray.x.mul(ceilingPath)).abs().sub(1.72);
  const ledBlur = rough.pow2().mul(ceilingPath).mul(0.56).add(0.029);
  const ribbon = header
    .div(ledBlur)
    .pow2()
    .negate()
    .exp()
    .mul(corridor)
    .mul(ray.y.smoothstep(0.026, 0.19))
    .mul(0.343)
    .div(ledBlur);
  const wallGlint = ray.y.sub(0.254).abs().div(rough.mul(0.306).add(0.077)).pow2().negate().exp();
  if (wear) radiance = radiance.mul(wear.x.add(1));
  if (finish) {
    const { tone, nap, panel, occ } = joineryShadows(p, n, facing);
    const reflectedRoom = shellImage(p, ray, rough).mul(rough.mul(-0.56).add(1.14));
    const practicals = reflected.add(brass.mul(ribbon)).add(ceilingImage(p, ray, rough));
    const surface = practicals.mul(gloss).add(reflectedRoom);
    const velvet = mix(dye, vec3(0.22, 0.247, 0.24), 0.445)
      .mul(nap)
      .mul(0.615);
    const ambience = mix(vec3(0.729, 0.681, 0.622), vec3(1), daylight.day);
    return {
      lights: radiance.mul(tone).mul(finish.tone).mul(metal.mul(-0.793).add(1)).mul(ambience),
      shine: surface.mul(fresnel).mul(panel.mul(-0.756).add(1)).add(velvet).mul(ambience),
      occlusion: contact(p, n).mul(occ),
    };
  }
  const sheen = reflected
    .add(brass.mul(ribbon))
    .add(vec3(0.32, 0.233, 0.165).mul(wallGlint))
    .mul(gloss)
    .add(
      mix(vec3(0.042, 0.029, 0.022), vec3(0.45, 0.39, 0.325), ray.y.smoothstep(-0.21, 0.52)).mul(
        rough.mul(-0.6).add(0.83),
      ),
    );
  return {
    lights: radiance.mul(metal.mul(-0.68).add(1)),
    shine: sheen
      .mul(fresnel)
      .add(brass.mul(facing.oneMinus().pow2()).mul(0.083).mul(rough.smoothstep(0.57, 0.85))),
    occlusion: contact(p, n),
  };
}
