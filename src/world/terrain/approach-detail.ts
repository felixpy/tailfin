import {
  clamp,
  color,
  dot,
  float,
  floor,
  fract,
  hash,
  If,
  ivec2,
  max,
  min,
  mix,
  normalize,
  shadow,
  smoothstep,
  sqrt,
  uint,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { ConvertNode, type DirectionalLight, type Node } from 'three/webgpu';

type Scalar = Node<'float'>;
type Pair = Node<'vec2'>;
type Vector = Node<'vec3'>;

export function createGroundShadow(sun: DirectionalLight | undefined) {
  if (!sun?.castShadow) return () => {};
  const shared = (sun.shadow.shadowNode ??= shadow(sun));
  const transmission = new ConvertNode<'float'>(shared, 'float');
  return (direct: Scalar, distance: Scalar, water: Scalar, sunY: Scalar) => {
    If(distance.lessThan(128).and(water.lessThan(0.001)).and(sunY.greaterThan(0)), () => {
      const fade = smoothstep(float(77), float(128), distance);
      direct.mulAssign(mix(transmission, float(1), fade));
    });
  };
}

function corners(cell: Node<'ivec2'>) {
  const dx = 0x8da6b343;
  const dz = 0xd8163841;
  const key = uint(cell.x)
    .mul(uint(dx))
    .add(uint(cell.y).mul(uint(dz)))
    .toVar();
  return vec4(
    hash(key),
    hash(key.add(uint(dx))),
    hash(key.add(uint(dz))),
    hash(key.add(uint((dx + dz) >>> 0))),
  )
    .mul(2)
    .sub(1)
    .toVar();
}

function band(
  xz: Pair,
  origin: Node<'ivec2'>,
  pixel: Scalar,
  width: number,
  angle: number,
  aspect = 1,
) {
  const c = (Math.cos(angle) * 64) / width;
  const s = (Math.sin(angle) * 64) / width;
  const a = Math.round(c);
  const b = Math.round(s);
  const d = Math.round(-s / aspect);
  const e = Math.round(c / aspect);
  const x = vec2(a / 64, b / 64);
  const z = vec2(d / 64, e / 64);
  const p = vec2(dot(xz, x), dot(xz, z)).toVar();
  const offset = ivec2(a, d).mul(origin.x).add(ivec2(b, e).mul(origin.y));
  const h = corners(ivec2(floor(p)).add(offset).toVar());
  const f = fract(p).toVar();
  const t = f.mul(f).mul(f.mul(-2).add(3)).toVar();
  const row = mix(h.xy, h.zw, t.y).toVar();
  const height = mix(row.x, row.y, t.x);
  const grad = vec2(row.y.sub(row.x), mix(h.z.sub(h.x), h.w.sub(h.y), t.x))
    .mul(f.mul(f.oneMinus()).mul(6))
    .toVar();
  const filter = smoothstep(float(width * 0.32), float(width * 1.59), pixel).oneMinus();
  return vec3(height, x.mul(grad.x).add(z.mul(grad.y)))
    .mul(vec3(1, width, width))
    .mul(filter)
    .toVar();
}

interface Ground {
  xz: Pair;
  offset: Pair;
  distance: Scalar;
  footprint: Scalar;
  albedo: Vector;
  normal: Vector;
  satellite: Vector;
  luma: Scalar;
  chroma: Scalar;
  snow: Scalar;
  rock: Scalar;
  water: Scalar;
  lamps: Scalar;
  deck: Scalar;
}

export function applyApproachDetail(g: Ground) {
  If(g.distance.lessThan(180).and(g.water.lessThan(0.999)), () => {
    const fade = smoothstep(float(28), float(180), g.distance).oneMinus().toVar();
    const pixel = sqrt(g.footprint.mul(min(g.footprint, g.distance.mul(0.0013)))).toVar();
    const tile = g.xz.div(64);
    const shift = g.offset.div(64);
    const origin = ivec2(floor(tile).add(floor(shift))).toVar();
    const p = fract(tile).add(fract(shift)).mul(64).toVar();
    const patch = band(p, origin, pixel, 3.42, 0.42);
    const mound = band(p.add(patch.x.mul(0.52)), origin, pixel, 0.68, -0.68);
    const local = p.add(vec2(patch.x, mound.x).mul(0.116)).toVar();
    const tuft = band(local, origin, pixel, 0.164, 1.23, 1.18);
    const thatch = band(local.add(tuft.x.mul(0.053)), origin, pixel, 0.081, -0.91, 1.41);
    const flecks = local.add(vec2(tuft.x, thatch.x).mul(0.032)).toVar();
    const grain = band(flecks, origin, pixel, 0.043, -0.24);
    const tips = band(flecks, origin, pixel, 0.022, 0.92, 2.18);
    const grit = band(local, origin, pixel, 0.012, -1.12);

    const hard = max(
      g.deck,
      smoothstep(float(0.04), float(0.32), g.chroma)
        .oneMinus()
        .mul(smoothstep(float(0.018), float(0.26), g.lamps).mul(0.55).add(0.45)),
    ).toVar();
    const vegetation = g.satellite.g
      .sub(g.satellite.r.mul(0.72).add(g.satellite.b.mul(0.28)))
      .div(g.luma.add(0.008));
    const grass = smoothstep(float(-0.025), float(0.21), vegetation)
      .mul(max(max(g.snow, g.rock), hard).oneMinus())
      .toVar();
    const cover = patch.x
      .mul(0.57)
      .add(mound.x.mul(0.51))
      .add(tuft.x.mul(0.31))
      .add(thatch.x.mul(0.27))
      .add(grain.x.mul(0.24))
      .toVar();
    const bare = smoothstep(float(0.3), float(0.74), cover.negate()).toVar();
    const meadow = grass.mul(bare.oneMinus()).toVar();
    const straw = smoothstep(
      float(0.23),
      float(0.7),
      tips.x.add(grain.x.mul(0.52)).sub(cover.mul(0.46)),
    );
    const stems = mix(color('#596f32'), color('#aba263'), straw);
    const soil = mix(color('#59402a'), color('#90704e'), grain.x.mul(0.5).add(0.5));
    const pigment = mix(stems, soil, bare);
    const value = smoothstep(float(0.009), float(0.21), g.luma).mul(0.72).add(0.71);
    const base = mix(g.albedo, pigment.mul(value), grass.mul(0.48));
    const facets = mix(grain, tips, meadow.mul(0.62)).toVar();
    const relief = mound
      .mul(0.086)
      .add(tuft.mul(0.115))
      .add(thatch.mul(0.14))
      .add(facets.mul(0.27))
      .add(grit.mul(0.18))
      .mul(float(1).sub(hard.mul(0.65)))
      .mul(float(1).sub(g.snow.mul(0.62)))
      .toVar();
    const stone = smoothstep(float(0.51), float(0.77), grain.x.add(grit.x.mul(0.31))).mul(
      max(meadow, g.snow).oneMinus(),
    );
    const chip = mix(base, base.mul(1.26).add(vec3(0.096, 0.091, 0.08)), stone);
    const shade = clamp(cover.mul(0.21).add(relief.x.mul(1.48)), float(-0.63), float(0.74));
    const tint = shade.mul(float(1).sub(max(g.snow, hard).mul(0.58))).add(1);
    g.albedo.assign(mix(g.albedo, chip.mul(tint), fade));
    const slope = relief.yz.add(patch.yz.mul(0.038)).mul(fade);
    g.normal.assign(normalize(g.normal.sub(vec3(slope.x, 0, slope.y))));
  });
}
