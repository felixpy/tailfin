import type { DataTexture, Node } from 'three/webgpu';
import { atan, float, Fn, If, texture, vec2, vec3 } from 'three/tsl';
import { clubStrips } from './club-lanterns';
import { bayCentre } from './club-light';
import { barShelf } from './irradiance-sources';
import type { poolGrid } from './irradiance-grid';

type F = Node<'float'>;
type V = Node<'vec3'>;

function strip(x: F, y: F, z: F, nx: F, ny: F, nz: F, length: F) {
  const radial = x.mul(nx).add(y.mul(ny));
  const slope = nz.abs();
  const centre = nz.lessThan(0).select(z.negate(), z);
  const upper = centre.add(length.mul(0.5));
  const lower = centre
    .sub(length.mul(0.5))
    .max(radial.negate().div(slope.max(0.0001)))
    .min(upper);
  const ends = vec2(lower, upper).toVar();
  const r2 = x.pow2().add(y.pow2()).add(0.012).toVar();
  const r = r2.sqrt();
  const inverse = vec2(1).div(ends.mul(ends).add(r2)).toVar();
  const primitive = atan(ends.div(r)).div(r).add(ends.mul(inverse)).toVar();
  return primitive.y
    .sub(primitive.x)
    .mul(radial)
    .div(r2)
    .add(inverse.x.sub(inverse.y).mul(slope))
    .mul(y.max(0))
    .mul(0.5 / Math.PI)
    .max(0);
}

export function cabinetLight(p: V, normal: V) {
  const s = barShelf;
  return Fn(() => {
    const power = float(0).toVar();
    const along = float(s.z).sub(p.z);
    const across = float(s.x).sub(p.x);
    const inside = p.y
      .greaterThan(8.54)
      .and(p.y.lessThan(s.upper))
      .and(across.abs().lessThan(0.33))
      .and(along.abs().lessThan(1.07));
    If(inside, () => {
      const upper = p.y.greaterThan(9.032);
      const y = upper.select(float(s.upper), float(s.lower)).sub(p.y);
      const integral = strip(across, y, along, normal.x, normal.y, normal.z, float(s.length));
      const column = p.z.sub(s.first).div(s.pitch).round().clamp(0, 4);
      const gap = p.z.sub(column.mul(s.pitch).add(s.first)).abs();
      const floor = p.y.sub(upper.select(float(9.06), float(8.576)));
      const foot = vec2(p.x.sub(s.jarX), gap).length().smoothstep(0.092, 0.162);
      const contact = floor.abs().smoothstep(0.006, 0.039).max(foot);
      const shade = p.x
        .smoothstep(s.jarX - 0.093, s.jarX - 0.042)
        .max(gap.smoothstep(0.054, 0.149))
        .max(floor.smoothstep(0.167, 0.274));
      const spill = along
        .abs()
        .smoothstep(0.94, 1.07)
        .oneMinus()
        .mul(across.abs().smoothstep(0.254, 0.33).oneMinus());
      power.assign(
        integral
          .mul(s.width * s.gain * 3.4)
          .mul(spill)
          .mul(shade.mul(0.72).add(0.28))
          .mul(contact),
      );
    });
    return vec3(1, 0.68, 0.392).mul(power);
  })();
}

export function clubFixtures(
  normal: V,
  id: string,
  atlas: DataTexture,
  grid: ReturnType<typeof poolGrid>,
  glass: F,
  p: V,
) {
  const { gallery, port, wash } = clubStrips;
  const bay = p.x.greaterThan(3.75);
  const work = p.x.lessThan(-4.01);
  const source = (a: number, b: number, c: number) =>
    bay.select(float(a), work.select(float(b), float(c)));
  const x = source(gallery.x, port.z, wash.z).sub(bay.select(p.x, p.z)).toVar();
  const y = source(gallery.y, port.y, wash.y).sub(p.y).toVar();
  const centre = bayCentre(p.z);
  const z = bay.select(centre.sub(p.z), work.select(float(port.x), float(wash.x)).sub(p.x)).toVar();
  const length = bay.select(
    float(gallery.length),
    work.select(float(port.length), float(wash.length)),
  );
  const nx = bay.select(normal.x, normal.z);
  const nz = bay.select(normal.z, normal.x);
  const direct = strip(x, y, z, nx, normal.y, nz, length);
  const end = z
    .abs()
    .sub(length.mul(0.5))
    .smoothstep(bay.select(float(0.018), float(-0.17)), 0.504)
    .oneMinus();
  const cutoff = bay.select(p.x.smoothstep(3.86, 5.31), x.smoothstep(-0.47, -0.073));
  const beam = end.mul(cutoff).mul(p.y.smoothstep(-0.047, 0));
  const tint = work.select(vec3(1, 0.864, 0.689), vec3(1, 0.742, 0.51));
  const across = bay.select(x.negate(), x);
  const u = across
    .div(x.abs().add(y.max(0)).max(0.001))
    .mul(0.625)
    .add(0.375)
    .clamp(0.003, 0.997);
  const move = id === 'nadir' ? 0 : id === 'corona' ? 1.16 : 0.58;
  const kit = p.y.greaterThan(1.46).and(
    p.z
      .add(0.87 - move)
      .abs()
      .lessThan(0.29),
  );
  const along = move ? kit.select(p.z.sub(move), p.z) : p.z;
  const row = bay.select(
    along
      .sub(gallery.start)
      .mul(384 / (gallery.pitch * gallery.count))
      .clamp(0.5, 383.5),
    work.select(
      p.x
        .sub(port.x)
        .mul(128 / port.length)
        .add(64)
        .clamp(0.5, 127.5)
        .add(384),
      p.x
        .sub(wash.x)
        .mul(256 / wash.length)
        .add(128)
        .clamp(0.5, 255.5)
        .add(512),
    ),
  );
  const sample = texture(atlas, vec2(u, row.add(grid.contactRows).div(grid.atlasRows)))
    .level(float(0))
    .rg.toVar();
  const radial = vec2(x, y).length();
  const delta = radial.sub(sample.r.mul(3.6)).sub(0.027);
  const blocked = delta.div(sample.g.mul(3).add(0.082)).smoothstep(0, 1);
  const movable = p.z.lessThan(-3.52).or(p.x.lessThan(4.38));
  const edge = p.x
    .sub(wash.x)
    .abs()
    .smoothstep(wash.length * 0.5 - 0.08, wash.length * 0.5 + 0.06)
    .oneMinus();
  const presence = bay.select(
    movable.select(glass, float(1)),
    work.select(float(0.76), edge.mul(0.87)),
  );
  const shadow = blocked.mul(presence).mul(0.82).oneMinus();
  return tint
    .mul(direct.mul(source(gallery.flux, port.flux, wash.flux)).min(0.84))
    .mul(beam)
    .mul(shadow);
}
