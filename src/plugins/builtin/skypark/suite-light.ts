import * as T from 'three/webgpu';
import {
  float,
  mix,
  modelViewMatrix,
  normalLocal,
  output,
  positionLocal,
  positionViewDirection,
  reflect,
  varying,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import {
  floorLamp,
  readingLamps,
  wrist,
  rugZ,
  breakfastTable,
  chairBase,
  readingChair,
  sideTable,
  nursery,
  seatPlinth,
  type Suite,
} from './suite-plan';
import { openingDistance } from './suite-window';
import type { ShipContext } from './spec';
import { promenadeDay } from './promenade-envelope-finish';
import { lightVector } from './promenade-envelope-light';
import { roomVisibility, reflectedRoom } from './suite-field';
import { surfaces } from './suite-material';

type V = T.Node<'vec3'>;
type F = T.Node<'float'>;
const p = positionLocal;
const warm = vec3(1, 0.625, 0.347);

function falloff(distance: F, radius: number) {
  return float(radius).div(distance.pow2().add(radius));
}

function fixtures(s: Suite, n: V, ray: V, rough: F) {
  const v = vec3(p.x.abs(), p.y, p.z);
  const cove = falloff(v.x.sub(2.975).abs().add(p.y.sub(3.15).abs().mul(0.91)), 0.163);
  const dz = p.z.add(1.201).div(1.643).round().clamp(-1, 2).mul(1.643).sub(1.201);
  const sideSign = p.x.sign();
  const last = mix(dz, 2.961, p.z.smoothstep(2.408, 2.614));
  const down = vec3(sideSign.mul(1.458), 3.102, last).sub(p);
  const wash = down.normalize().y.smoothstep(0.54, 0.94).mul(0.73).add(0.08);
  let specular: F = float(0);
  function source(to: V, flux: number, size: number, cone: F = float(1)) {
    const unit = to.normalize();
    const ndl = unit.dot(n).clamp();
    const distance = to.dot(to).add(size);
    const width = rough.pow2().pow2().add(float(size).mul(0.11).div(distance)).max(0.0026);
    const lobe = ray.dot(unit).clamp().oneMinus().add(width);
    const highlight = width
      .div(lobe.pow2())
      .mul(flux * 0.45)
      .div(distance);
    specular = specular.add(highlight.min(22).mul(ndl.smoothstep(0, 0.19)).mul(cone));
    return ndl.mul(flux).div(distance).mul(cone);
  }
  const side = source(down, 0.69, 0.067, wash).add(
    s.id === 'nadir' ? source(vec3(sideSign.mul(3.117), 2.78, p.z).sub(p), 0.108, 0.137) : 0,
  );
  const rear = source(vec3(sideSign.mul(1.313), 1.82, 2.793).sub(p), 0.374, 0.079);
  const lamp = s.id === 'sky-gate' ? source(vec3(...floorLamp).sub(p), 0.605, 0.11) : float(0);
  const deskRay = vec3(...wrist).sub(p);
  const deskBeam = deskRay.normalize().y.smoothstep(0.261, 0.881);
  const study = source(deskRay, 0.576, 0.062, deskBeam.mul(0.823).add(0.177));
  let reading: F = float(0);
  for (const bulb of readingLamps) {
    const to = vec3(...bulb).sub(p);
    const cone = to
      .normalize()
      .dot(vec3(0, 0.84, 0.543))
      .smoothstep(0.54, 0.938);
    reading = reading.add(source(to, 0.307, 0.044, cone.mul(0.953).add(0.047)));
  }
  const head = falloff(
    p.y.sub(1.955).abs().add(p.x.add(3.084).abs()).add(p.z.sub(0.17).abs().sub(1.028).max(0)),
    0.118,
  );
  const desk = falloff(
    p.y.sub(1.91).abs().add(p.x.sub(2.983).abs()).add(p.z.sub(0.23).abs().sub(1.047).max(0)),
    0.118,
  );
  const cases =
    s.id === 'sky-gate'
      ? falloff(
          p.x
            .add(2.81)
            .abs()
            .add(p.y.sub(2.645).abs().mul(0.511))
            .add(p.z.add(1.831).abs().sub(0.826).max(0)),
          0.181,
        ).mul(0.658)
      : float(0);
  const book = head.add(desk).add(cases).mul(n.y.add(1.067).mul(0.464));
  const diffuse = lamp.add(rear).add(study).add(reading).add(side).add(book);
  return { diffuse, specular, cove };
}

function contact(s: Suite) {
  const carpet = p.xz.sub(vec2(0, rugZ)).abs();
  const edge =
    s.id === 'corona' ? carpet.length().sub(1.419) : carpet.x.sub(1.22).max(carpet.y.sub(1.8));
  const chair = p.xz.sub(vec2(chairBase.x, chairBase.z)).length().sub(0.294);
  const bed = p.x.add(2.532).abs().sub(0.697).max(p.z.sub(0.481).abs().sub(1.096));
  const desk = p.x
    .sub(2.917)
    .abs()
    .sub(0.349)
    .max(p.z.sub(0.23).abs().sub(0.849).abs().sub(0.2445));
  let gap = chair.min(edge).min(bed).min(desk);
  if (s.id === 'corona')
    gap = gap.min(p.xz.sub(vec2(breakfastTable.x, breakfastTable.z)).length().sub(0.321));
  if (s.id === 'sky-gate') {
    gap = gap.min(p.xz.sub(vec2(floorLamp[0], floorLamp[2])).length().sub(0.221));
    gap = gap.min(p.xz.sub(vec2(sideTable.x, sideTable.z)).length().sub(0.225));
  }
  if (s.id !== 'nadir') {
    const { x, z, yaw, feetX, feetZ } = s.id === 'sky-gate' ? readingChair : nursery;
    const d = p.xz.sub(vec2(x, z));
    const cs = Math.cos(yaw),
      sn = Math.sin(yaw);
    const local = vec2(d.dot(vec2(cs, -sn)), d.dot(vec2(sn, cs)));
    gap = gap.min(local.abs().sub(vec2(feetX, feetZ)).length().sub(0.018));
  }
  const near = gap.smoothstep(-0.007, 0.024).oneMinus().mul(0.346);
  const penumbra = gap.smoothstep(-0.006, 0.084).oneMinus().mul(0.146);
  return near.add(penumbra).mul(p.y.abs().smoothstep(0.0002, 0.003).oneMinus()).oneMinus();
}

function plinthShadow() {
  const { x, z, width, depth, radius } = seatPlinth;
  const offset = p.xz
    .sub(vec2(x, z))
    .abs()
    .sub(vec2(width / 2 - radius, depth / 2 - radius));
  const edge = offset.max(0).length().sub(radius);
  const toe = edge.smoothstep(0.001, 0.022).oneMinus();
  return toe.mul(p.y.abs().smoothstep(0.002, radius).oneMinus()).oneMinus();
}

function shadowBars(s: Suite, x: F, y: F, blur: F) {
  let d: F;
  if (s.id === 'nadir') d = x.abs().add(y.mul(0.163)).sub(2.285).abs().sub(0.075);
  else {
    const [a, b] = s.id === 'corona' ? ([2.355, 2.701] as const) : ([1.81, 2.02] as const);
    d = x.abs().sub(a).abs().min(x.abs().sub(b).abs()).sub(0.024);
  }
  const trace = d.smoothstep(blur.negate(), blur);
  return mix(trace.mul(0.806).add(0.194), 1, blur.smoothstep(0.009, 0.148));
}

function daylight(ctx: ShipContext, s: Suite, n: V, ray: V, rough: F, day: F, exposure: F) {
  const depth = p.z.add(3.11).max(0.015);
  const facing = n.z.negate().mul(0.62).add(n.y.mul(0.175)).add(0.535).max(0.08);
  const sun = lightVector(ctx);
  const soft = facing.div(depth.mul(0.524).add(0.593)).mul(exposure);
  const sky = vec3(0.53, 0.744, 1)
    .mul(soft.mul(1.136))
    .add(vec3(0.24, 0.344, 0.488).mul(exposure.sqrt()));
  const secondary = sun.z
    .negate()
    .smoothstep(0, 0.514)
    .mul(sun.y.smoothstep(0, 0.14))
    .mul(exposure);
  const fill = sky.add(vec3(0.217, 0.142, 0.082).mul(secondary)).mul(day);
  const t = depth.div(ray.z.negate().max(0.0001));
  const point = p.xy.add(ray.xy.mul(t));
  const blur = rough.pow2().mul(t.add(0.43)).mul(0.627).max(0.013);
  const border = openingDistance(ctx.id, point);
  const port = border.smoothstep(blur.negate(), blur).mul(ray.z.negate().smoothstep(0.015, 0.08));
  const skyColor = mix(
    vec3(1.97, 1.86, 1.627),
    vec3(0.39, 0.692, 1.086),
    ray.y.smoothstep(-0.142, 0.56),
  );
  const frame = shadowBars(s, point.x, point.y, blur);
  const cloud = falloff(ray.y.add(0.112), 0.039).mul(0.937);
  const solar = ray.dot(sun).clamp().pow(11).mul(sun.y.smoothstep(-0.09, 0.128));
  const reflection = skyColor
    .add(vec3(1, 0.944, 0.846).mul(cloud))
    .add(vec3(2.93, 1.98, 1.17).mul(solar));
  const reflected = reflection.mul(port).mul(frame).mul(day.mul(1.814).add(0.038));
  return { fill, reflected };
}

export function suiteFinish(ctx: ShipContext, suite: Suite) {
  const mat = ctx.bag.track(
    new T.MeshStandardNodeMaterial({ name: 'Suite · timber, upholstery and hardware' }),
  );
  const { metal, fabric, rough, dye, relief, fine, glaze, timber, hide, emissive } = surfaces(ctx);
  const n = varying(normalLocal).normalize();
  const local = vec4(relief, 0).mul(modelViewMatrix).xyz.normalize();
  const eye = vec4(positionViewDirection, 0).mul(modelViewMatrix).xyz.normalize();
  const normal = mix(n, local, timber.mul(0.18).add(0.493)).normalize();
  const ray = reflect(eye.negate(), normal);
  const day = promenadeDay(ctx);
  const field = roomVisibility(ctx, n);
  const { bounce } = field;
  const ao = mix(field.ao, 1, fine.mul(0.614)).mul(contact(suite));
  const visible = mix(field.visible, 1, fine.mul(0.367));
  const exposure = field.exposure.max(fine.mul(0.297));
  const lights = fixtures(suite, normal, ray, rough);
  const { fill, reflected } = daylight(ctx, suite, normal, ray, rough, day, exposure);
  const practical = lights.diffuse
    .mul(visible)
    .add(lights.cove.mul(0.176))
    .mul(day.mul(-0.286).add(1));
  const tint = vec3(0.038, 0.041, 0.053)
    .add(warm.mul(practical))
    .add(fill)
    .add(vec3(1.24, 0.866, 0.528).mul(bounce));
  const irradiance = tint.mul(dye).mul(metal.mul(-0.747).add(1));
  const rim = normal.dot(eye).abs().clamp().oneMinus();
  const fuzz = rim
    .pow2()
    .mul(fabric)
    .mul(tint.add(0.186))
    .mul(vec3(0.081, 0.073, 0.059));
  const f0 = mix(vec3(0.038).add(glaze.mul(0.025)).add(hide.mul(0.012)), dye, metal);
  const fresnel = f0.add(f0.oneMinus().mul(rim.pow(5)));
  const room = reflectedRoom(field.room, ray, rough, day);
  const glint = warm.mul(lights.specular).mul(visible).mul(0.591);
  const sky = reflected.mul(exposure.smoothstep(0.011, 0.496));
  const polish = glaze.mul(0.68).add(timber.mul(0.12)).add(hide.mul(0.136)).add(1);
  const specular = room
    .mul(1.49)
    .add(glint)
    .add(sky)
    .mul(fresnel)
    .mul(rough.oneMinus().pow(1.38))
    .mul(polish);
  mat.colorNode = dye.mul(0.893);
  mat.aoNode = ao.mul(exposure.mul(0.436).add(0.038));
  mat.metalnessNode = metal;
  mat.roughnessNode = rough;
  mat.normalNode = relief;
  mat.emissiveNode = irradiance
    .add(fuzz)
    .add(specular)
    .mul(ao)
    .add(dye.mul(emissive).mul(day.mul(-0.19).add(1)));
  const returnLight = irradiance.mul(ao).mul(0.34);
  mat.outputNode = vec4(mix(returnLight, output.rgb, plinthShadow()), output.a);
  return mat;
}
