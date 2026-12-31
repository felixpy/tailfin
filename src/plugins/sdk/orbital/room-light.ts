import * as T from 'three/webgpu';
import {
  float,
  mix,
  modelViewMatrix,
  modelWorldMatrix,
  normalLocal,
  positionLocal,
  positionViewDirection,
  reflect,
  uniform,
  vec3,
  vec4,
} from 'three/tsl';
import { roomGrid } from './room-grid';
import { reflectedCabin, sampleBerth } from './room-irradiance';
import type { VehicleContext } from '@/plugins/sdk';

type V = T.Node<'vec3'>;
type F = T.Node<'float'>;
const p = positionLocal;
export const portDepression = 0.047;

function aperture() {
  const z = p.z.add(3.49).max(0.04).negate();
  const corner = (x: number, y: number) =>
    vec3(float(x).sub(p.x), float(y).sub(p.y), z).normalize();
  const a = corner(-2.91, 0.161),
    b = corner(-2.91, 1.735);
  const c = corner(2.91, 1.735),
    d = corner(2.91, 0.161);
  function edge(u: V, v: V) {
    const cosine = u.dot(v).clamp(-0.99996, 0.99996);
    return u.cross(v).mul(cosine.acos().div(cosine.pow2().oneMinus().sqrt()));
  }
  return edge(a, b)
    .add(edge(b, c))
    .add(edge(c, d))
    .add(edge(d, a))
    .mul(0.5 / Math.PI);
}

function visibility() {
  const bunk = p.x
    .negate()
    .smoothstep(1.85, 2.88)
    .mul(p.z.smoothstep(-2.13, -1.77))
    .mul(p.z.smoothstep(0.39, 2.36).oneMinus())
    .mul(p.y.smoothstep(2.47, 2.87).oneMinus());
  const underDesk = p.x
    .smoothstep(1.85, 2.51)
    .mul(p.z.smoothstep(-2.54, -2.21))
    .mul(p.z.smoothstep(0.42, 1.67).oneMinus())
    .mul(p.y.smoothstep(0.726, 0.811).oneMinus());
  return bunk.max(underDesk).mul(-0.76).add(1);
}

function contact(n: V) {
  const wall = float(3.37).sub(p.x.abs()).add(n.x.abs().mul(0.48));
  const floor = p.y.min(float(3.15).sub(p.y)).add(n.y.abs().mul(0.48));
  const ends = float(3.43).sub(p.z.abs()).add(n.z.abs().mul(0.48));
  const rim = wall.min(floor).min(ends).smoothstep(-0.067, 0.38).mul(0.66).add(0.34);
  const stool = p.x.sub(2.258).pow2().add(p.z.add(1.456).pow2()).sqrt();
  const plinth = stool.sub(0.235).max(0).add(p.y.abs()).smoothstep(0, 0.134);
  const berth = p.x
    .add(2.238)
    .max(p.z.add(0.739).abs().sub(1.231))
    .max(0)
    .add(p.y.abs())
    .smoothstep(0.02, 0.42);
  return rim.mul(plinth.min(berth).mul(0.51).add(0.49));
}

function bulbs(n: V) {
  const crown = p.y.sub(2.91).pow2().add(p.z.sub(1.4).pow2()).add(p.x.pow2());
  const back = p.z
    .sub(3.105)
    .pow2()
    .add(p.y.sub(2.51).pow2())
    .add(p.x.abs().sub(0.55).max(0).pow2());
  const jamb = p.x
    .abs()
    .sub(0.935)
    .pow2()
    .add(p.z.sub(3.273).pow2())
    .add(p.y.sub(1.285).abs().sub(0.31).max(0).pow2());
  function panel(x: number, y: number, z: number, length: number, sill: number) {
    const along = p.z.sub(z);
    const ray = vec3(float(x).sub(p.x), float(y).sub(p.y), along.clamp(-length, length).sub(along));
    const run = ray.dot(ray).add(0.052);
    const v = ray.div(run.sqrt());
    const angular = n.dot(v).max(0).mul(0.74).add(0.26);
    return angular
      .mul(v.y.smoothstep(0, 0.55))
      .div(run)
      .mul(p.y.smoothstep(sill - 0.025, sill + 0.018));
  }
  const desk = panel(2.876, 1.784, -0.609, 0.49, 0.79)
    .mul(0.172)
    .add(panel(2.99, 1.868, 2.472, 0.35, 1.146).mul(0.108));
  const tools = panel(2.927, 1.863, 1.32, 0.66, 1.027).mul(0.093);
  const shelf = panel(-2.73, 1.544, 1.879, 0.391, 1.049).mul(0.048);
  const cove = p.x
    .add(2.46)
    .pow2()
    .add(p.y.sub(2.554).pow2())
    .add(p.z.add(0.952).abs().sub(0.664).max(0).pow2());
  const warm = float(0.172).div(cove.add(0.095)).mul(p.y.smoothstep(1.79, 2.56));
  const inset = p.x
    .add(3.132)
    .pow2()
    .add(p.y.sub(1.866).pow2())
    .add(p.z.add(0.427).abs().sub(0.438).max(0).pow2());
  const reading = float(0.149).div(inset.add(0.113)).mul(p.y.smoothstep(1.85, 1.94).oneMinus());
  const indirect = float(0.162).div(crown.add(0.48)).mul(n.y.mul(0.28).add(0.72));
  return vec3(1, 0.704, 0.436)
    .mul(indirect.add(float(0.105).div(back.add(0.12))))
    .add(vec3(1, 0.614, 0.343).mul(warm.add(reading).add(shelf)))
    .add(vec3(0.534, 0.819, 1).mul(tools))
    .add(vec3(1, 0.846, 0.659).mul(desk.add(float(0.017).div(jamb.add(0.036)))));
}

export function berthLight(ctx: VehicleContext) {
  const bounce = new T.Vector3();
  const day = uniform(bounce).onRenderUpdate(() => {
    const light = T.MathUtils.smoothstep(ctx.lighting.sunElevation, -12, 13);
    const dusk = 4 * light * (1 - light);
    return bounce.set(
      0.08 + 0.92 * light + 0.21 * dusk,
      0.1 + 0.9 * light,
      0.16 + 0.84 * light - 0.07 * dusk,
    );
  });
  const n = normalLocal.normalize();
  const irradiance = aperture();
  const projected = n.dot(irradiance).max(0).add(irradiance.length().mul(0.32));
  const field = sampleBerth(ctx, n);
  const open = field ? mix(visibility(), field.exposure, field.ready) : visibility();
  const source = vec3(...roomGrid.earth).mul(day);
  const ao = field
    ? contact(n).mul(mix(float(1), field.clearance.mul(0.57).add(0.43), field.ready))
    : contact(n);
  const base = vec3(0.112, 0.129, 0.137).add(
    vec3(0.14, 0.185, 0.221).mul(day).mul(n.y.mul(0.15).add(0.49)),
  );
  const returned = field
    ? mix(
        base,
        field.sky
          .mul(day)
          .mul(5.7)
          .add(field.practicals.mul(1.86))
          .add(vec3(0.086, 0.097, 0.106)),
        field.ready,
      )
    : base;
  const scatter = source.mul(projected).mul(open).add(returned).add(bulbs(n));
  function specular(
    pigment: V,
    metal: F,
    rough: F,
    finish: V,
    resolve?: (ray: V, blurred: V) => V,
  ) {
    const facet = vec4(finish, 0).mul(modelViewMatrix).xyz.normalize();
    const eye = vec4(positionViewDirection, 0).mul(modelViewMatrix).xyz.normalize();
    const ray = reflect(eye.negate(), facet);
    const run = p.z.add(3.49).max(0).div(ray.z.negate().max(0.025));
    const hit = p.add(ray.mul(run));
    const width = rough.pow2().mul(run).mul(0.86).add(0.037);
    const horizontal = hit.x.abs(),
      vertical = hit.y.sub(1.55).abs();
    const edge = horizontal
      .sub(3)
      .max(vertical.sub(1.4))
      .max(horizontal.add(vertical).sub(3.96).mul(Math.SQRT1_2));
    const coverage = edge
      .div(width)
      .smoothstep(-1, 1)
      .oneMinus()
      .mul(ray.z.negate().smoothstep(0, 0.18))
      .mul(open);
    const tangent = vec3(0, Math.sin(portDepression), -Math.cos(portDepression));
    const limb = modelWorldMatrix.mul(vec4(ray.sub(tangent), 0)).y;
    const sigma = rough.pow2().mul(1.26).add(0.018);
    const sea = limb.div(sigma).smoothstep(-1, 1).oneMinus();
    const haze = limb.div(sigma).pow2().negate().exp();
    const fresnel = facet.dot(eye).clamp().oneMinus().pow(5);
    const reflectance = mix(vec3(0.042), pigment, metal);
    const lobe = mix(reflectance, vec3(0.82), fresnel).mul(rough.mul(-0.72).add(1));
    const spec = lobe.mul(coverage);
    const cabin = reflectedCabin(ctx, ray, rough).mul(lobe).mul(coverage.oneMinus());
    const band = vec3(0.148, 0.386, 0.726).mul(haze);
    const overhead = float(2.675).sub(p.y).max(0).div(ray.y.max(0.043));
    const returnAt = p.add(ray.mul(overhead));
    const spread = rough.pow2().mul(overhead).add(0.21);
    const spill = returnAt.x
      .add(2.46)
      .pow2()
      .add(returnAt.z.add(0.952).abs().sub(0.66).max(0).pow2())
      .div(spread.pow2())
      .negate()
      .exp()
      .mul(ray.y.smoothstep(0, 0.22));
    const amber = vec3(1, 0.54, 0.261)
      .mul(spill)
      .mul(0.084)
      .div(spread)
      .mul(reflectance.add(fresnel.mul(0.33)));
    function strip(x: number, y: number, z: number, length: number, radius: number, lower: number) {
      const travel = float(y).sub(p.y).max(0).div(ray.y.max(0.054));
      const lamp = p.add(ray.mul(travel));
      const blur = rough.pow2().mul(travel).mul(0.86).add(radius);
      const d = lamp.x.sub(x).pow2().add(lamp.z.sub(z).abs().sub(length).max(0).pow2());
      return d
        .div(blur.pow2())
        .negate()
        .exp()
        .mul(p.y.smoothstep(y - 0.021, y).oneMinus())
        .mul(p.y.smoothstep(lower - 0.007, lower + 0.006))
        .mul(ray.y.smoothstep(0.04, 0.28))
        .mul(radius * length)
        .div(blur.mul(blur.add(length)));
    }
    const highlight = vec3(1, 0.84, 0.694)
      .mul(strip(2.876, 1.784, -0.609, 0.485, 0.045, 0.814).mul(5.62))
      .add(vec3(1, 0.873, 0.688).mul(strip(2.99, 1.868, 2.472, 0.35, 0.029, 1.197).mul(4.623)))
      .add(vec3(0.61, 0.87, 1).mul(strip(2.927, 1.863, 1.32, 0.66, 0.031, 1.047).mul(4.15)))
      .add(vec3(1, 0.755, 0.486).mul(strip(-2.924, 2.119, 1.875, 0.421, 0.026, 1.605).mul(3.414)))
      .add(vec3(1, 0.697, 0.411).mul(strip(-2.932, 1.287, -1.51, 0.048, 0.057, 0.634).mul(5.36)))
      .add(vec3(1, 0.745, 0.416).mul(strip(-2.73, 1.544, 1.879, 0.391, 0.022, 1.055).mul(2.99)))
      .add(vec3(1, 0.798, 0.583).mul(strip(0, 2.915, 1.4, 0.371, 0.164, -0.107).mul(1.758)))
      .mul(lobe);
    const mean = source.mul(sea.mul(0.46).add(0.019)).add(band.mul(day));
    return (resolve ? resolve(ray, mean) : mean)
      .mul(spec)
      .add(amber)
      .add(highlight)
      .add(cabin.mul(1.75));
  }
  return { ao, scatter, specular };
}
