import { Vector3, type Node } from 'three/webgpu';
import {
  atan,
  float,
  mix,
  modelWorldMatrix,
  positionLocal,
  positionView,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { promenade } from './promenade-layout';
import { lampSpill } from './promenade-fixtures';
import type { ShipContext } from './spec';

type F = Node<'float'>;
type V = Node<'vec3'>;

export function lightVector(ctx: ShipContext) {
  const direction = new Vector3();
  const world = uniform(direction).onRenderUpdate(() => {
    const az = (ctx.lighting.sunAzimuth * Math.PI) / 180;
    const el = (ctx.lighting.sunElevation * Math.PI) / 180;
    return direction.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
  });
  return vec4(world, 0).mul(modelWorldMatrix).xyz.normalize();
}

function nearest(angle: F, period: number) {
  return angle.sub(angle.div(period).round().mul(period)).abs();
}

function opening(angle: F, altitude: F, width: F) {
  const main = nearest(angle, 15).mul(1.619).sub(0.166);
  const jamb = nearest(angle, 3).mul(1.619).sub(0.068);
  const edge = altitude.sub(0.425).min(altitude.negate().add(4.663));
  return main.min(jamb).min(edge).smoothstep(width.negate(), width);
}

function dust(
  theta: F,
  altitude: F,
  run: F,
  key: F,
  east: F,
  tangent: Node<'vec2'>,
  sun: V,
  eye: V,
  day: F,
) {
  const distance = positionView.length().min(15);
  const radial = vec2(tangent.y, tangent.x.negate());
  const drift = eye.xz.dot(radial).div(key.max(0.167));
  const dx = eye.xz.dot(tangent).sub(east.mul(drift)).mul(distance);
  const dy = eye.y.sub(sun.y.mul(drift)).mul(distance);
  const x = theta.add(run.mul(east).mul(0.623));
  const h = altitude.add(run.mul(sun.y));
  const penumbra = dx.abs().add(dy.abs()).mul(0.104).add(0.042);
  const sample = (u: number) => opening(x.add(dx.mul(0.623 * u)), h.add(dy.mul(u)), penumbra);
  const sky = sample(0.113).mul(0.278).add(sample(0.5).mul(0.444)).add(sample(0.887).mul(0.278));
  const incidence = eye.dot(sun).negate().clamp();
  const haze = incidence.pow(6).mul(0.0092).add(0.00125);
  const exposure = day.mul(key.smoothstep(0.19, 0.58)).mul(sun.y.smoothstep(0.009, 0.15));
  return mix(vec3(1, 0.494, 0.202), vec3(1, 0.812, 0.612), sun.y.smoothstep(0.071, 0.561))
    .mul(haze)
    .mul(sky)
    .mul(exposure)
    .mul(distance);
}

export function cabinIrradiance(ctx: ShipContext, n: V, day: F, eye: V) {
  const p = positionLocal;
  const h = p.y.sub(promenade.floor);
  const r = p.xz.length();
  const inside = r.sub(promenade.inside).max(0);
  const side = r.negate().add(promenade.outside).max(0);
  const normal = p.xz.normalize();
  const theta = atan(p.x, p.z.negate()).mul(180 / Math.PI);
  const sunlight = lightVector(ctx);
  const tangent = vec2(normal.y.negate(), normal.x);
  const east = tangent.dot(sunlight.xz);
  const key = normal.dot(sunlight.xz);
  const face = n.xz.dot(normal);
  const skyward = n.y.mul(0.43).add(face.mul(0.58)).add(0.57).clamp();

  const drift = east.mul(0.24);
  const diffuseAngle = theta.add(side.mul(drift).mul(0.623));
  const soft = opening(diffuseAngle, h.add(side.mul(0.475)), side.mul(0.113).add(0.088));
  const sky = soft.mul(0.77).add(0.23).mul(skyward).mul(day).div(side.mul(0.147).add(1));
  const run = side.div(key.max(0.167));
  const portal = opening(
    theta.add(run.mul(east).mul(0.623)),
    h.add(run.mul(sunlight.y)),
    run.mul(0.022).add(0.035),
  );
  const keylight = portal
    .mul(key.smoothstep(0.21, 0.61))
    .mul(n.dot(sunlight).clamp())
    .mul(sunlight.y.smoothstep(0.002, 0.09))
    .mul(sunlight.y.smoothstep(0.38, 0.56).oneMinus());

  const upper = h.sub(5.1).abs();
  const edge = inside
    .add(face.abs().mul(0.37))
    .min(side.add(face.abs().mul(0.21)))
    .min(h.abs().add(n.y.abs().mul(0.38)))
    .min(upper.add(n.y.abs().mul(0.49)));
  const contact = edge.smoothstep(-0.014, 0.315).mul(0.59).add(0.41);
  const nearStile = nearest(theta, 3).mul(1.612).min(nearest(theta, 15).mul(0.92));
  const sill = nearStile.pow2().add(side.sub(0.225).pow2());
  const post = float(0.019).div(sill.add(0.043)).mul(h.smoothstep(0.39, 0.87).oneMinus());
  const { spill, occlusion } = lampSpill(ctx, theta, inside, h, n, face);
  const ao = contact.mul(post.oneMinus()).mul(occlusion.oneMinus());
  const cove = float(0.163).div(inside.sub(0.55).pow2().add(h.sub(4.83).pow2()).add(0.41));
  const overhead = nearest(theta.sub(7.5), 15)
    .smoothstep(2.63, 4.15)
    .oneMinus()
    .mul(r.sub(90.52).abs().smoothstep(0.92, 2.61).oneMinus());
  const roof = overhead.mul(n.y.clamp()).mul(day).mul(0.128);
  const warm = vec3(1, 0.582, 0.321).mul(cove.add(0.078));
  const skyTint = vec3(0.311, 0.494, 0.684).mul(sky.add(roof));
  const returnLight = vec3(0.062, 0.064, 0.078)
    .mul(day.mul(0.69).add(0.31))
    .add(warm)
    .add(spill)
    .add(skyTint)
    .add(vec3(1.02, 0.649, 0.378).mul(keylight));
  const exposure = sky.mul(0.42).add(0.564).sub(day.mul(0.117)).add(keylight.mul(0.439));
  const shafts = dust(theta, h, run, key, east, tangent, sunlight, eye, day);
  return { ao, returnLight, exposure, theta, sky, shafts };
}

export function tileSeam(theta: F, layer: F) {
  const width = theta.fwidth().abs().max(0.0015).min(0.22);
  const gap = nearest(theta, 1.5)
    .div(width.add(0.0011))
    .smoothstep(0, 1)
    .oneMinus()
    .mul(float(0.00184).div(width))
    .clamp();
  return mix(float(1), gap.mul(-0.54).add(1), layer.sub(5).abs().smoothstep(0.11, 0.34).oneMinus());
}
