import {
  DataTexture,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshStandardNodeMaterial,
  type Node,
  RepeatWrapping,
} from 'three/webgpu';
import {
  float,
  fwidth,
  mix,
  normalLocal,
  uv,
  positionLocal,
  texture,
  vec2,
  vec3,
  vec4,
  vertexColor,
} from 'three/tsl';
import { proceduralBumpNormal } from '@/plugins/sdk/surface';
import type { ShipContext } from './spec';
import { seatingAreas, seatBays } from './sky-gate-quays';
import { spanX } from './sky-gate-span';
import { orchardLight } from './sky-gate-canopy-shadow';
import { promenadeContact } from './sky-gate-avenue-light';
import { bandCoverage, stripCoverage } from './strip-coverage';

function seatingLight() {
  const p = positionLocal;
  let row: Node<'vec4'> = vec4(-5000, 0, 0, 1);
  let floor: Node<'float'> = p.y.add(20);
  for (const [x, y, z, length, gap] of seatingAreas) {
    const ax = spanX(x),
      width = spanX(gap);
    const bounds = vec3(ax, y, z)
      .sub(p)
      .abs()
      .sub(vec3(width + 14, 1.16, length));
    const inside = bounds.x.max(bounds.y).max(bounds.z).lessThan(0);
    row = inside.select(vec4(ax, width, z - length, (2 * length) / seatBays(length)), row);
    floor = inside.select(y, floor);
  }
  const grade = p.y.sub(floor).abs().lessThan(0.14);
  const dx = p.x.sub(row.x).abs().sub(row.y);
  const along = p.z.sub(row.z).div(row.w).fract().mul(row.w);
  const run = along.sub(row.w.mul(0.5));
  const dz = run.abs();
  const ends = dz.sub(5).abs();
  const bench = vec2(dx, ends).abs().sub(vec2(0.27, 1.48)).max(0).length();
  const leg = vec2(dx, ends.sub(1.01)).abs().sub(vec2(0.228, 0.083)).max(0).length();
  const curb = dx
    .sub(1.37)
    .abs()
    .sub(0.94)
    .max(dz.sub(row.w.mul(0.39)));
  const lamp = vec2(dx, along.sub(7)).length();
  const footlight = vec2(dx.add(0.39).mul(1.74), dz.sub(5).abs().sub(1.06).max(0))
    .length()
    .smoothstep(0, 2.16)
    .oneMinus()
    .pow2();
  const window = dx.abs().smoothstep(0, 9).oneMinus().mul(0.19);
  const distance = bench.min(curb).min(lamp.sub(0.27));
  const foot = leg.smoothstep(0.012, 0.18).mul(0.8).add(0.2);
  const contact = distance.smoothstep(0.03, 0.57).mul(0.56).add(0.44).mul(foot);
  const shade = distance.smoothstep(-0.31, 2.96).mul(0.32).add(0.68);
  const pool = lamp
    .smoothstep(0, 10.8)
    .oneMinus()
    .pow2()
    .mul(0.77)
    .add(window)
    .add(footlight.mul(grade.select(0.88, 0.33)));
  const fixture = vec4(
    dx,
    run.sub(run.lessThan(0).select(-5, 5)),
    along.sub(7),
    grade.select(p.x.sub(row.x).sign(), 0),
  );
  return { shade: grade.select(contact.mul(shade), 1), pool, fixture };
}

function timberSheet(ctx: ShipContext) {
  const n = 512;
  const data = new Uint8ClampedArray(n * n * 4);
  const period = (Math.PI * 2) / n;
  let seed = 581;
  const sample = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let j = 0; j < 16; j++) {
    const offset = Math.round(sample() * 256);
    const patina = sample();
    const warmth = sample();
    for (let y = 0; y < n; y++) {
      const v = (y + offset) % 256;
      const roll = y * period;
      const curl = 1.3 * Math.sin(3 * roll + 5 * j) + 0.62 * Math.sin(8 * roll + 2 * j);
      const aged = v < 5 || v > 250 ? 0.12 : 0;
      for (let i = 0; i < 32; i++) {
        const wave = i + curl;
        const seam = Math.min(i, 32 - i, v, 256 - v);
        const reed = Math.cos(wave * 2.7 + Math.sin(wave * 0.47 + 2 * roll));
        const fleck = sample();
        const pores = 13 * reed + 11 * Math.cos(wave * 0.31 + roll) + 16 * fleck;
        const edge = Math.max(0, 1 - 0.38 * seam);
        const a = (n * y + j * 32 + i) * 4;
        data[a] = 177 + 38 * patina + pores - 119 * edge - 105 * aged;
        data[a + 1] = 99 + 26 * warmth + 17 * fleck + 43 * edge;
        data[a + 2] = 147 + 30 * warmth + 28 * patina + 6 * reed;
        data[a + 3] = 142 + pores * 0.57 - 58 * edge;
      }
    }
  }
  const map = ctx.bag.track(new DataTexture(new Uint8Array(data.buffer), n, n));
  map.name = 'Sky Gate · teak boarding';
  map.wrapS = map.wrapT = RepeatWrapping;
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.anisotropy = 4;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

export function promenadePaint(ctx: ShipContext, sheet: DataTexture, day: Node<'float'>) {
  const base = {
    vertexColors: true,
    side: DoubleSide,
    metalness: 0.018,
    envMapIntensity: 0.5,
  } as const;
  const p = positionLocal;
  const v = vertexColor().rgb;
  const top = normalLocal.y.abs().greaterThan(0.64);
  const side = normalLocal.x.abs().greaterThan(0.65);
  const coords = vec2(
    top.select(p.x, side.select(p.y, p.x)),
    top.select(p.z, side.select(p.z, p.y)),
  );
  const boarding = uv()
    .y.lessThan(-60)
    .select(vec2(uv().y.add(64), uv().x), coords);
  const grain = texture(timberSheet(ctx), boarding.div(vec2(2.496, 6.4)));
  const seats = seatingLight();
  const street = promenadeContact(day);
  const soil = v.r.max(v.g).max(v.b).smoothstep(0.092, 0.15).oneMinus();
  const orchard = orchardLight(ctx, seats.fixture, soil);
  const shade = seats.shade.mul(street.shade).mul(orchard.occlusion.mul(-0.84).add(1));
  const garden = vec3(0.96, 0.52, 0.17).mul(orchard.path).mul(day.mul(-0.62).add(0.91));
  const skylight = vec3(0.355, 0.317, 0.277).mul(orchard.sky).mul(day.pow2());
  const spill = vec3(0.93, 0.58, 0.27)
    .mul(seats.pool)
    .mul(day.oneMinus())
    .add(street.spill)
    .add(garden)
    .add(skylight);
  const timber = vec3(0.37, 0.195, 0.088)
    .mul(grain.r)
    .mul(vec3(1, grain.b.mul(0.48).add(0.64), grain.b.mul(0.8).add(0.43)));
  const teak = ctx.bag.track(new MeshStandardNodeMaterial(base));
  teak.colorNode = timber.mul(shade);
  teak.roughnessNode = grain.g;
  teak.normalNode = proceduralBumpNormal(grain.a, 0.014);
  teak.aoNode = grain.r.mul(1.31).min(1);
  teak.emissiveNode = timber.mul(v).mul(spill.add(day.mul(0.11).add(0.066)));

  const paving = ctx.bag.track(new MeshStandardNodeMaterial(base));
  const stone = texture(sheet, coords.div(7.68));
  const mottling = texture(sheet, coords.div(31.83));
  const honed = stone.r.mul(0.92).add(mottling.b.mul(0.21)).add(0.045);
  const roots = uv().y.lessThan(-31);
  const shadeAtStem = uv()
    .x.abs()
    .add(orchard.mulch.x.mul(0.12))
    .smoothstep(0.08, 0.59)
    .mul(0.68)
    .add(0.32);
  const humus = orchard.mulch.x.mul(2.04).add(0.17).mul(roots.select(shadeAtStem, 1));
  const liner = uv().y.lessThan(-9).and(roots.not());
  const terrace = uv().y.greaterThan(58);
  const course = uv().x;
  const width = fwidth(course).max(0.0001);
  const seam = stripCoverage(course, float(0.0066), width);
  const block = stone.b.mul(0.24).add(mottling.g.mul(0.18)).add(0.735).mul(seam.mul(-0.61).add(1));
  const at = uv().y.sub(64);
  const footprint = fwidth(at).max(0.0001);
  const cut = (gap: Node<'float'>, radius: number) => bandCoverage(gap, float(radius), footprint);
  const row = at.div(0.8);
  const grout = stripCoverage(row, float(0.0078 / 0.8), footprint.div(0.8));
  const joint = grout.add(seam.mul(grout.oneMinus()));
  const threshold = cut(at.sub(2.4), 0.086)
    .add(cut(at.sub(2.61), 0.017))
    .clamp();
  const metal = cut(at.sub(2.458), 0.012);
  const track = joint.mul(0.58).max(threshold.mul(0.57));
  const tint = uv().x.floor().mul(1.474).add(row.floor().mul(4.839)).sin().mul(0.044);
  const court = stone.b
    .mul(0.43)
    .add(mottling.g.mul(0.31))
    .add(0.568)
    .add(tint.mul(footprint.div(0.8).max(width).smoothstep(0.16, 0.5).oneMinus()))
    .mul(track.oneMinus());
  const value = terrace
    .select(court.add(metal.mul(0.3)), liner.select(block, mix(honed, humus.mul(1.32), soil)))
    .mul(shade);
  paving.colorNode = vec3(value);
  paving.normalNode = proceduralBumpNormal(
    terrace.select(
      stone.b.mul(0.48).sub(track.mul(0.39)),
      liner.select(stone.b.mul(0.29).sub(seam.mul(0.31)), mix(stone.a, orchard.mulch.y, soil)),
    ),
    0.008,
  );
  paving.roughnessNode = terrace.select(
    stone.g.mul(0.32).add(0.259).add(track.mul(0.16)).sub(metal.mul(0.19)),
    mix(stone.g.mul(0.4).add(0.37), 0.93, soil),
  );
  paving.aoNode = shade.mul(liner.or(soil.greaterThan(0.5)).select(1, stone.r.mul(1.34).min(1)));
  const wash = vec3(0.092, 0.087, 0.073).mul(day.mul(0.55).add(0.45));
  paving.emissiveNode = v.mul(value).mul(wash.add(spill).add(soil.mul(0.23)));
  paving.setupLightingModel = orchard.model;
  teak.setupLightingModel = orchard.model;
  return { paving: Object.assign(paving, { registerBeds: orchard.registerBeds }), teak };
}
