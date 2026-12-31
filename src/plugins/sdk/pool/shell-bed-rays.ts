import { float, mix, texture, vec2, vec3 } from 'three/tsl';
import type { DataTexture, Node } from 'three/webgpu';
import type { VehicleContext } from '../index';
import { glazedFloor } from './glazed-floor';
import { waveField } from './ripples';
import { cabinReturn } from './shell-bed-room';
import { apertureThroughShoe, perimeter } from './shell-bed-transmission';
import { aperture, poolCaustic } from './shell-caustic';
import { shellDimensions, windowTop } from './shell-dimensions';
import { bearing, glassAbsorption, laminateWidth, skirting, waterIndex } from './shell-laminate';

type V = Node<'vec3'>;
type F = Node<'float'>;

function boundary(at: V, ray: V) {
  const centered = at.xz.add(vec2(0, 1.5));
  const distance = vec2(3.8, 7.5)
    .sub(centered.mul(ray.xz.sign()))
    .max(0)
    .div(ray.xz.abs().max(0.0001));
  const end = distance.x.greaterThan(distance.y);
  const sideNormal = vec3(ray.x.sign().negate(), 0, 0);
  const endNormal = vec3(0, 0, ray.z.sign().negate());
  return { distance: distance.x.min(distance.y), normal: end.select(endNormal, sideNormal) };
}

function loss(length: F) {
  return length.mul(vec3(-0.254, -0.082, -0.051)).exp();
}

function waterColumn(ctx: VehicleContext, light: V, length: F, at: V, dir: V, day: F) {
  const mid = at.add(dir.mul(length.mul(0.45)));
  const top = windowTop(shellDimensions(ctx).height);
  const front = top > 10;
  const depth = mid.y.negate().sub(0.072).max(0);
  const range = front ? mid.z.add(9.82) : mid.x.add(7.16);
  const clear = aperture(front ? mid.x : mid.z, float(top * 0.48), top);
  const spread = range.mul(0.08).add(depth.mul(0.19)).add(0.053);
  const window = clear.div(spread).smoothstep(-1, 1).div(range.mul(0.104).add(1));
  const sky = depth.mul(-0.128).exp().mul(dir.y.mul(0.5).add(0.761)).add(window.mul(0.56));
  const scatter = vec3(0.011, 0.126, 0.162)
    .mul(sky)
    .mul(day.mul(0.87).add(0.13))
    .add(vec3(0.0041, 0.023, 0.038));
  return mix(scatter, light, loss(length));
}

export function reflectWall(ctx: VehicleContext, at: V, n: V, level: number, day: F, coherence: F) {
  const h = at.y.sub(level);
  const side = n.x.abs();
  const along = mix(n.z.mul(at.x).add(3.8), n.x.negate().mul(at.z.add(1.5)).add(7.5), side);
  const tiles = vec2(along, h.sub(skirting)).mul(vec2(5, 10));
  const half = tiles.fract().sub(0.5).abs().oneMinus().sub(0.5).mul(vec2(0.2, 0.1));
  const blur = at.fwidth().length().clamp(0.001, 0.12);
  const seam = half.x
    .min(half.y)
    .div(blur)
    .smoothstep(0, 1)
    .oneMinus()
    .mul(float(0.0028).div(blur).min(1));
  const firing = tiles.floor().dot(vec2(65.521, 83.299)).sin().mul(411.09).fract();
  const finish = firing.sub(0.5).mul(0.094).add(1).mul(seam.mul(-0.51).add(1));
  const depth = at.y.negate().sub(0.072).max(0);
  const facing = ctx.id === 'selene' ? n.z : n.x;
  const plinth = h.sub(skirting).smoothstep(0.194, 0.206).mul(0.31).add(0.69);
  const ceramic = vec3(0.061, 0.157, 0.169)
    .mul(mix(float(1), finish, coherence))
    .mul(facing.mul(-0.39).add(0.95))
    .mul(depth.mul(vec3(-0.29, -0.174, -0.093)).exp())
    .mul(day.mul(0.71).add(0.29))
    .mul(plinth);
  const bounce = poolCaustic(n, day, ctx, at).mul(coherence.mul(0.45).add(0.55));
  const led = h
    .sub(0.105)
    .abs()
    .div(blur.add(0.007))
    .smoothstep(0, 1)
    .oneMinus()
    .mul(float(0.012).div(blur).min(1))
    .mul(side);
  const trim = h
    .sub(0.148)
    .abs()
    .smoothstep(0.014, 0.027)
    .oneMinus()
    .add(h.sub(0.052).abs().smoothstep(0.007, 0.026).oneMinus().mul(0.39));
  const rail = mix(vec3(0.013, 0.023, 0.026), vec3(0.122, 0.122, 0.089), trim).add(
    vec3(1.13, 0.88, 0.54).mul(led),
  );
  const light = vec3(0.107, 0.154, 0.132).mul(h.sub(skirting).abs().mul(-5.2).exp()).mul(side);
  const corner = along.min(mix(float(7.6), float(15), side).sub(along)).smoothstep(0.02, 0.41);
  const shade = corner.mul(0.42).add(0.58).mul(h.smoothstep(0.01, 0.26).mul(0.44).add(0.56));
  const hard = h.sub(skirting).div(blur).smoothstep(-0.51, 0.51).oneMinus();
  const u = at.z.add(7.55).abs().min(at.z.add(3.08).abs()).min(at.z.sub(1.86).abs());
  const slot = mix(at.x.abs().sub(2.48).abs(), u, side);
  const lip = at.y.add(0.285).abs();
  const outer = glimmer(slot, 0.093).mul(glimmer(lip, 0.024));
  const inner = glimmer(slot, 0.076).mul(glimmer(lip, 0.0095));
  const returnJet = mix(vec3(0.134, 0.101, 0.054), vec3(0.007, 0.013, 0.012), inner);
  const facingTile = mix(ceramic.add(bounce).add(light), returnJet, outer);
  return mix(facingTile, rail, hard).mul(shade);
}

function surfaceReturn(ctx: VehicleContext, at: V, ray: V, clock: F, wake: V, day: F) {
  const { slope, altitude } = waveField(at.xz, clock, wake);
  const normal = vec3(slope.x.negate(), 1, slope.y.negate()).normalize();
  const facing = ray.dot(normal).clamp(0.0001, 1);
  const reflected = ray.sub(normal.mul(facing.mul(2))).toVar();
  const tangent = ray.sub(normal.mul(facing)).mul(waterIndex);
  const exitCos = tangent.dot(tangent).oneMinus().max(0).sqrt();
  const s = facing.mul(waterIndex);
  const p = exitCos.mul(waterIndex);
  const rs = s.sub(exitCos).div(s.add(exitCos).max(0.0001)).pow2();
  const rp = facing.sub(p).div(facing.add(p).max(0.0001)).pow2();
  const escape = rs.add(rp).mul(0.5).oneMinus();
  const exit = tangent.add(normal.mul(exitCos)).toVar();
  const room = cabinReturn(ctx, at.add(vec3(0, altitude, 0)), exit, day);
  return { room, reflected, escape };
}

function glimmer(distance: F, width: number) {
  const blur = distance.fwidth().clamp(0.002, 0.074);
  return distance
    .sub(width)
    .div(blur)
    .smoothstep(-0.45, 0.55)
    .oneMinus()
    .mul(
      float(width * 2)
        .div(blur)
        .min(1),
    );
}

function ladder(at: V, ray: V, stop: F) {
  const x = float(3.52).sub(at.x);
  const z = float(4).sub(at.z);
  const vertical = at.y.add(1.145);
  const t0 = x.mul(ray.x);
  const span = ray.xz.dot(ray.xz).max(0.00001);
  const footSpan = ray.yz.dot(ray.yz).max(0.00001);
  let rails: F = float(0);
  for (const sign of [-1, 1]) {
    const dz = z.add(0.27 * sign);
    const t = t0.add(dz.mul(ray.z)).div(span).clamp(0, stop);
    const length = vec2(x, dz)
      .sub(ray.xz.mul(t))
      .length()
      .max(vertical.add(t.mul(ray.y)).negate());
    const run = dz.mul(ray.z).sub(vertical.mul(ray.y)).div(footSpan).clamp(0, stop);
    const over = ray.x.mul(run).sub(x);
    const foot = vec2(vertical, dz.negate())
      .add(ray.yz.mul(run))
      .length()
      .max(over.negate())
      .max(over.sub(0.28));
    rails = rails.max(glimmer(length, 0.021)).max(glimmer(foot, 0.019));
  }
  const inv = ray.xz.abs().max(0.00001).reciprocal();
  const face = x.add(0.245).mul(inv.x).clamp(0, stop);
  const legs = z.sub(face.mul(ray.z)).abs().sub(0.27);
  const rim = vec2(vertical.add(face.mul(ray.y)), legs).length();
  const offset = face.mul(ray.x).sub(x).sub(0.245).abs();
  const pad = glimmer(rim, 0.0455).mul(offset.smoothstep(0.004, 0.018).oneMinus());
  const dir = vec2(0).step(ray.xz).mul(2).sub(1);
  const near = vec2(x, z).mul(dir).sub(vec2(0.053, 0.258)).mul(inv);
  const far = vec2(x, z).mul(dir).add(vec2(0.053, 0.258)).mul(inv);
  const enter = near.x.max(near.y).max(0);
  const leave = far.x.min(far.y).min(stop);
  const low = at.y.add(enter.mul(ray.y));
  const high = at.y.add(leave.mul(ray.y));
  const rung = low.add(0.2185).div(0.3).ceil().clamp(-3, 0).mul(0.3).sub(0.24);
  const slope = ray.y.mul(inv.x);
  const bevel = slope.mul(0.024).div(slope.add(1).add(vec2(1, slope).length()));
  const cap = slope.mul(0.0095).sub(0.0045).min(bevel);
  const distance = low.sub(rung).add(cap).max(rung.sub(high).add(bevel)).max(enter.sub(leave));
  const step = glimmer(distance, 0.017).mul(leave.sub(enter).smoothstep(-0.008, 0.008));
  const glint = ray.y.mul(0.74).add(0.26);
  const steel = mix(vec3(0.17, 0.33, 0.36), vec3(0.76, 0.97, 1), glint);
  const metal = step.max(rails);
  const rubber = pad.mul(metal.oneMinus());
  return {
    coverage: metal.max(pad),
    light: mix(steel.mul(step.mul(-0.46).add(1)), vec3(0.018, 0.028, 0.025), rubber),
  };
}

export function returnFromPool(
  ctx: VehicleContext,
  at: V,
  ray: V,
  bottom: number,
  day: F,
  clock: F,
  wake: V,
  table: DataTexture,
  wet: F,
) {
  const h = -0.072 - bottom;
  const first = boundary(at, ray);
  const upward = float(h).div(ray.y.max(0.0001));
  const length = upward.min(first.distance).toVar();
  const hit = at.add(ray.mul(length)).toVar();
  const surface = first.distance.sub(upward).smoothstep(-0.006, 0.006);
  const { reflected, room, escape } = surfaceReturn(ctx, hit, ray, clock, wake, day);
  const next = boundary(hit, reflected);
  const point = hit.add(reflected.mul(next.distance));
  const travel = reflected.y.abs().mul(next.distance);
  const folded = travel
    .div(2 * h)
    .fract()
    .mul(2 * h)
    .sub(h)
    .abs()
    .add(bottom);
  const end = mix(hit, vec3(point.x, folded, point.z), surface).toVar();
  const secondary = next.distance.mul(surface);
  const coherence = end.fwidth().length().smoothstep(0.021, 0.21).oneMinus();
  const wall = reflectWall(
    ctx,
    end,
    mix(first.normal, next.normal, surface),
    bottom,
    day,
    coherence,
  );
  const behind = waterColumn(ctx, wall, secondary, hit, reflected, day);

  const down = float(h).div(reflected.y.negate().max(0.0001));
  const returnRun = down.min(next.distance);
  const tangent = reflected.xz.mul(waterIndex);
  const index = tangent.length().mul(1000).add(0.5).div(laminateWidth);
  const second = texture(table, vec2(index, 0.5)).level(float(0));
  const front = hit.xz.add(reflected.xz.mul(returnRun));
  const rear = front.add(tangent.mul(second.z));
  const bed = next.distance.sub(down).smoothstep(-0.005, 0.005).mul(wet);
  const clear = perimeter(rear)
    .sub(bearing)
    .smoothstep(-0.004, 0.004)
    .mul(apertureThroughShoe(rear, tangent));
  const open = second.y.oneMinus().mul(bed);
  const panel = ctx.id === 'selene' ? undefined : glazedFloor(ctx, front, rear, tangent, day);
  const glazing = panel ? panel.opacity.oneMinus().mul(panel.well.open) : float(1);
  const lining = panel
    ? mix(panel.well.light.mul(panel.well.open.oneMinus()), panel.color, panel.opacity)
    : vec3(0);
  const seat = mix(vec3(0.012, 0.022, 0.019), lining, clear);
  const returned = mix(behind, waterColumn(ctx, seat, returnRun, hit, reflected, day), open);
  const bounced = mix(wall, mix(returned, room, escape), surface);
  const stairs = ladder(at, ray, length);
  const light = waterColumn(ctx, mix(bounced, stairs.light, stairs.coverage), length, at, ray, day);
  const weight = loss(length.add(returnRun))
    .mul(
      vec3(...glassAbsorption)
        .mul(second.w.negate())
        .exp(),
    )
    .mul(
      open
        .mul(clear)
        .mul(glazing)
        .mul(surface)
        .mul(escape.oneMinus())
        .mul(stairs.coverage.oneMinus()),
    );
  return { light, weight, tangent, rear };
}
