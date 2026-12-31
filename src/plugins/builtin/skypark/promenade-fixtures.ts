import * as T from 'three/webgpu';
import { atan, float, texture, uniform, vec2, vec3 } from 'three/tsl';
import { galleryArc, promenade } from './promenade-layout';
import { ledge } from './promenade-tea';
import type { ShipContext } from './spec';

export const sconce = { x: 2.575, h: 2.095, z: 0.363 };
export const pilasters = {
  start: galleryArc.lounge - 2.25,
  step: 5.25,
  count: 3,
  y: 2.109,
  front: 0.155,
  half: 0.305,
};
const headers = [
  [galleryArc.lounge, 3.282, 2.83],
  [galleryArc.pantry, 1.978, 1.328],
  [galleryArc.lift, 3.351, 2.755],
  [galleryArc.cabin, 2.671, 0.94],
] as const;

type F = T.Node<'float'>;
type V = T.Node<'vec3'>;
const fixtures = new WeakMap<ShipContext, ReturnType<typeof makeIndex>>();

function makeIndex(ctx: ShipContext) {
  const count = 720;
  const pixels = new Uint8Array(count * 4);
  for (let i = 0; i < count; i++) {
    const distance = (a: number) =>
      Math.abs(T.MathUtils.euclideanModulo(a - ((i + 0.5) * 360) / count + 180, 360) - 180);
    const [angle, h, w] = headers.reduce((a, b) => (distance(a[0]) < distance(b[0]) ? a : b));
    pixels.set(
      [galleryArc.lounge / 1.5, angle / 1.5, Math.round(h * 64), Math.round(w * 64)],
      i * 4,
    );
  }
  const image = ctx.bag.track(new T.DataTexture(pixels, count, 1));
  image.name = 'Nadir · gallery luminaire stations';
  image.wrapS = T.RepeatWrapping;
  image.needsUpdate = true;
  return { image, active: uniform(0) };
}

function index(ship: ShipContext) {
  let table = fixtures.get(ship);
  if (!table) {
    table = makeIndex(ship);
    fixtures.set(ship, table);
  }
  return table;
}

export function lightFittings(ctx: ShipContext, ship: ShipContext) {
  const { active } = index(ship);
  active.value = 1;
  ctx.bag.add(() => {
    active.value = 0;
  });
}

function lamps(ship: ShipContext, theta: F) {
  const { image, active } = index(ship);
  const station = texture(image, vec2(theta.div(360), 0.5))
    .level(float(0))
    .mul(255);
  function along(code: F) {
    const arc = theta.sub(code.mul(1.5));
    return arc
      .sub(arc.div(360).round().mul(360))
      .abs()
      .mul((Math.PI * promenade.inside) / 180);
  }
  const strip = along(station.g);
  const lamp = along(station.r);
  const azimuth = theta.sub(pilasters.start);
  const pilaster = azimuth
    .sub(
      azimuth
        .div(pilasters.step)
        .round()
        .clamp(0, pilasters.count - 1)
        .mul(pilasters.step),
    )
    .mul((Math.PI * promenade.inside) / 180);
  return {
    pilaster,
    active,
    x: lamp,
    dx: lamp.sub(sconce.x),
    strip: strip.sub(station.a.div(64)),
    height: station.b.div(64),
  };
}

export function lampSpill(ship: ShipContext, theta: F, z: F, y: F, n: V, face: F) {
  const { active, x, dx, strip, height, pilaster } = lamps(ship, theta);
  const gap = y.sub(sconce.h);
  const side = z.sub(sconce.z);
  const falloff = dx.pow2().add(side.pow2()).add(gap.pow2()).add(0.164);
  const cosine = n.y.mul(gap).add(face.mul(side)).negate().div(falloff.sqrt()).clamp();
  const wall = dx
    .abs()
    .smoothstep(1.14, 2.88)
    .oneMinus()
    .mul(cosine.mul(0.83).add(0.17))
    .mul(0.509)
    .div(falloff);
  const run = height.sub(y);
  const edge = strip.max(0);
  const distance = run.pow2().add(edge.pow2()).add(z.sub(0.408).pow2());
  const lintel = run
    .smoothstep(0, 0.38)
    .mul(edge.smoothstep(0.43, 1.62).oneMinus())
    .mul(0.473)
    .div(distance.add(0.54));
  const envelope = z
    .smoothstep(0.018, 0.081)
    .oneMinus()
    .max(y.smoothstep(0.012, 0.128).oneMinus())
    .max(y.smoothstep(4, 4.5));
  const coaming = pilaster.pow2().add(z.sub(pilasters.front).pow2());
  const margin = y.sub(pilasters.y).abs().sub(pilasters.half).max(0);
  const light = float(0.072).div(coaming.add(margin.pow2()).add(0.061));
  const foot = (endDistance: F, depth: number, level: number, power: number) => {
    const clearance = z.sub(depth);
    const radius = level * level;
    return float(radius * power)
      .div(clearance.pow2().add(endDistance.max(0).pow2()).add(radius))
      .mul(clearance.smoothstep(-0.053, 0.071));
  };
  const pantry = height.sub(1.978).abs().step(0.035).oneMinus();
  const low = foot(x.sub(1.656), 0.998, 0.225, 0.89).add(
    foot(strip.add(0.087), 0.715, 0.112, 0.91).mul(pantry),
  );
  const scatter = float(0.489)
    .div(coaming.add(1.63))
    .add(float(0.423).div(falloff.add(1.1)));
  const floor = n.y.clamp().mul(y.smoothstep(0.018, 0.125).oneMinus());
  const outside = x
    .sub(1.778)
    .max(z.sub(0.964))
    .min(strip.sub(0.011).max(z.sub(0.695)).add(pantry.oneMinus()))
    .min(vec2(x.sub(ledge.x), z.sub(ledge.z)).length().sub(0.247));
  const occlusion = outside
    .smoothstep(-0.004, 0.077)
    .oneMinus()
    .mul(0.524)
    .add(outside.smoothstep(0.017, 0.29).oneMinus().mul(0.226))
    .mul(floor)
    .mul(active);
  const tread = low.add(scatter).mul(floor);
  const spill = vec3(1, 0.602, 0.309)
    .mul(wall.add(lintel).add(light).mul(envelope).add(tread))
    .mul(active);
  return { spill, occlusion };
}

export function reflectedWall(ship: ShipContext, hit: V, h: F, blur: F) {
  const { active, x, dx, strip, height, pilaster } = lamps(
    ship,
    atan(hit.x, hit.z.negate()).mul(180 / Math.PI),
  );
  const offset = h.sub(sconce.h).abs();
  const band = strip.max(0).pow2().add(h.sub(height).pow2());
  const spread = blur.add(0.016);
  const header = float(0.009).div(spread).mul(band.div(spread.pow2()).negate().exp());
  const rod = pilaster.abs().sub(0.046).max(h.sub(pilasters.y).abs().sub(pilasters.half));
  const capsule = dx.abs().sub(0.096).max(offset.sub(0.199)).min(rod);
  const milk = capsule
    .smoothstep(spread.negate(), spread)
    .oneMinus()
    .mul(float(0.115).div(spread).min(1));
  const halo = float(0.034).div(dx.pow2().add(offset.pow2()).add(0.091).add(blur.pow2()));
  const veneer = x.smoothstep(2.81, 3.06).oneMinus().mul(h.smoothstep(3.256, 3.387).oneMinus());
  const warm = milk.mul(1.46).add(header.mul(0.886)).add(halo);
  return { light: vec3(1, 0.642, 0.322).mul(warm).mul(active), veneer: veneer.mul(active) };
}

export function lampGlints(ship: ShipContext, p: V, ray: V, across: F, rough: F) {
  const gap = p.xz.length().sub(promenade.inside + sconce.z);
  const run = gap.div(across.negate().max(0.096)).clamp(0.08, 17);
  const hit = p.add(ray.mul(run));
  const { active, dx, strip, height, pilaster } = lamps(
    ship,
    atan(hit.x, hit.z.negate()).mul(180 / Math.PI),
  );
  const level = hit.y.sub(promenade.floor);
  const span = run.mul(rough.pow2()).mul(0.57).add(0.086);
  const vertical = level.sub(sconce.h).abs().sub(0.145).max(0);
  const width = span.pow2().add(0.009);
  const beam = pilaster
    .pow2()
    .add(level.sub(pilasters.y).abs().sub(pilasters.half).max(0).pow2())
    .add(0.0014);
  const glow = dx
    .pow2()
    .add(vertical.pow2())
    .min(beam)
    .div(width)
    .negate()
    .exp()
    .mul(0.104)
    .div(width);
  const bar = strip
    .max(0)
    .pow2()
    .add(level.sub(height).pow2())
    .div(width)
    .negate()
    .exp()
    .mul(0.074)
    .div(span);
  const inboard = across.negate().smoothstep(0.095, 0.262).mul(gap.smoothstep(0.01, 0.28));
  return vec3(1, 0.658, 0.357).mul(glow.add(bar)).mul(active).mul(inboard);
}
