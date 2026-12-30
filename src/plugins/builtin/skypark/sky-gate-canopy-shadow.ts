import {
  ConvertNode,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  PhysicalLightingModel,
  type Node,
} from 'three/webgpu';
import {
  dFdx,
  dFdy,
  fwidth,
  modelViewMatrix,
  positionGeometry,
  positionLocal,
  texture,
  uv as coordinates,
  varying,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import type { ShipContext } from './spec';
import { planting } from './sky-gate-beds';
import { seatBays, seatBed, seatingAreas } from './sky-gate-quays';
import { spanX } from './sky-gate-span';
import { awningShadow } from './sky-gate-avenue-light';
import { groundCover, treeGroups, winterLight } from './sky-gate-winter-light';
import { enclosures as plots } from './sky-gate-districts';
import { channel } from './sky-gate-orangerie';

const seats = seatingAreas.map(([x, y, z, r]) => ({ x: spanX(x), y, z, width: 64, extent: r + 6 }));
const sites = [
  ...seats,
  ...plots.map(({ local }) => ({
    x: local.x,
    y: local.y,
    z: local.z,
    width: 2.48 * local.half,
    extent: local.run,
  })),
];
const tiles = Math.ceil(Math.sqrt(sites.length + 1));
const samples = 128;
const length = 512;
const low = 3.1;
const high = 7.9;
const rootsPerMetre = 20;

function sprigs(data: Uint8Array, stride: number) {
  const corner = (tiles - 1) * (length * stride + samples);
  let seed = 1979;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 186; i++) {
    const cx = rand() * samples,
      cz = rand() * length;
    for (let n = 0; n < 15; n++) {
      const a = rand() * Math.PI * 2;
      const x = cx + Math.cos(a) * rand() * 14,
        z = cz + Math.sin(a) * rand() * 15;
      const d = a + rand() - 0.5;
      const c = Math.cos(d),
        s = Math.sin(d),
        r = 2.1 + 3.3 * rand();
      for (let u = Math.floor(x - r); u <= x + r; u++)
        for (let v = Math.floor(z - r); v <= z + r; v++) {
          const dx = u - x,
            dz = v - z;
          const q = ((dx * c + dz * s) ** 2 + ((dz * c - dx * s) * 2.4) ** 2) / (r * r);
          if (q > 1) continue;
          const j = 4 * (corner + ((u + samples) % samples) + ((v + length) % length) * stride);
          data[j] = Math.max(data[j]!, Math.min(255, 372 * (1 - q)));
        }
    }
  }
  for (let z = 0; z < length; z++)
    for (let x = 0; x < samples; x++) {
      const j = 4 * (corner + z * stride + x);
      data[j + 1] = 38 + rand() * 116;
      data[j + 2] = 75 + rand() * 90;
    }
  for (let i = 0; i < 1820; i++) {
    const x = rand() * samples,
      z = rand() * length,
      angle = rand() * Math.PI;
    const c = Math.cos(angle),
      s = Math.sin(angle),
      r = 1.2 + rand() * 3.7;
    const tint = 68 + rand() * 165;
    for (let a = Math.floor(x - r); a <= x + r; a++)
      for (let b = Math.floor(z - r); b <= z + r; b++) {
        const u = a - x,
          v = b - z;
        const shell = 1 - ((u * c + v * s) ** 2 + 3.6 * (v * c - u * s) ** 2) / (r * r);
        if (shell <= 0) continue;
        const j = 4 * (corner + ((a + samples) % samples) + ((b + length) % length) * stride);
        data[j + 1] = tint * (0.66 + 0.34 * shell);
        data[j + 2] = 101 + 145 * shell;
      }
  }
  for (const [style, trees] of treeGroups.entries()) {
    const stamp = (x: number, z: number, r: number) => {
      const a = samples * 0.5 + rootsPerMetre * x;
      const b = samples * (style + 1) + rootsPerMetre * z;
      const reach = Math.ceil(4 * r * rootsPerMetre);
      for (let u = Math.max(0, Math.floor(a) - reach); u < Math.min(samples, a + reach); u++)
        for (let v = Math.floor(b) - reach; v < b + reach; v++) {
          const d = ((u + 0.5 - a) ** 2 + (v + 0.5 - b) ** 2) / (r * rootsPerMetre) ** 2;
          const j = 4 * (corner + v * stride + u) + 3;
          data[j] = Math.max(data[j]!, 249 / (1 + d) - 10);
        }
    };
    for (const { x, z } of groundCover(style)) stamp(x, z, 0.242);
    for (const [x, z, , r] of trees) stamp(x, z, Math.min(0.38, 0.145 * r + 0.147));
  }
}

function dapple(map: DataTexture, position: Node<'vec2'>, mirror = false) {
  const st = position.div(vec2(5.12, 20.48));
  const cell = mirror ? st.mul(0.5).fract().mul(2).sub(1).abs().clamp(0.004, 0.996) : st.fract();
  const uv = cell.add(tiles - 1).div(tiles);
  return texture(map, uv).grad(dFdx(st).div(tiles), dFdy(st).div(tiles));
}

function crowns(ctx: ShipContext) {
  const stride = samples * tiles;
  const data = new Uint8Array(stride * length * tiles * 4);
  sprigs(data, stride);
  for (const [j, site] of sites.entries()) {
    const density = samples / site.width;
    const start = (Math.floor(j / tiles) * length * stride + (j % tiles) * samples) * 4;
    const shade = (x: number, z: number, r: number, h: number, key: number) => {
      const cx = samples * 0.5 + x * density;
      const cz = length * 0.5 + z;
      const split = Math.min(1, Math.max(0, (h * 0.67 + 0.61 - low) / (high - low)));
      for (
        let a = Math.max(0, Math.floor(cx - r * density));
        a <= Math.min(samples - 1, cx + r * density);
        a++
      )
        for (let b = Math.max(0, Math.floor(cz - r)); b <= Math.min(length - 1, cz + r); b++) {
          const dx = (a + 0.5 - cx) / density,
            dz = b + 0.5 - cz;
          const d2 = dx * dx + dz * dz;
          const m = Math.max(0, 1 - d2 / (r * r));
          const dappling =
            Math.sin(a * 2.18 + b * 1.07 + key) * 0.14 + Math.cos(a * 1.7 - b * 2.23) * 0.12;
          const coverage = Math.max(0, Math.min(0.92, 1.25 * m * (0.89 + dappling)));
          const at = start + (b * stride + a) * 4;
          data[at] = Math.max(data[at]!, 255 * coverage * (1 - split));
          data[at + 1] = Math.max(data[at + 1]!, 255 * coverage * split);
          const root = Math.max(0, 1 - d2 * 0.53);
          data[at + 2] = Math.max(data[at + 2]!, Math.min(241, 153 * root + 80 * coverage));
        }
    };
    const seating = seatingAreas[j];
    if (seating) {
      const [x, , z, extent, gap] = seating;
      const bays = seatBays(extent);
      const pitch = (2 * extent) / bays;
      for (let i = 0; i < bays; i++)
        for (const sign of [-1, 1]) {
          const bed = planting(...seatBed(x, z, i, sign, pitch));
          for (const { u, d, r, h, key } of bed)
            shade(sign * (spanX(gap) + 1.37 + d), -extent + (i + 0.5) * pitch + u, r, h, key);
        }
      continue;
    }
    const { banks, bank, roof, local } = plots[j - seats.length]!;
    for (const { trees } of banks)
      for (const { trunk, width, tall, seed, lowerWidth, under } of trees) {
        shade(trunk[0] - site.x, trunk[2] - site.z, width, tall, seed);
        if (local.half > 21)
          shade(under[0] - site.x, under[2] - site.z, lowerWidth, local.half * 0.16, seed);
      }
    for (let b = 0; b < length; b++) {
      const v = (b + 0.5 - length * 0.5) / (2 * roof.length) + 0.5;
      if (v < bank[0]! || v > bank.at(-1)!) continue;
      const { center, radius } = roof.arch(v);
      for (let a = 0; a < samples; a++) {
        const x = Math.abs(site.x + (a + 0.5 - samples * 0.5) / density - center);
        const at = start + (b * stride + a) * 4;
        const toe = radius * 0.39 - x;
        const rim = x - radius * channel - 0.31;
        const shadow = Math.max(0, 1 - Math.min(Math.abs(toe) * 0.84, Math.abs(rim) * 1.4));
        data[at + 2] = Math.max(data[at + 2]!, shadow * 163);
        if (toe > -0.1 && rim > 0) data[at + 3] = Math.min(255, 244 / (1 + toe * toe * 0.91));
      }
    }
  }
  const map = ctx.bag.track(new DataTexture(data, stride, tiles * length));
  map.name = 'Sky Gate · crown coverage';
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

function sampleChart(map: DataTexture, chart: Node<'vec4'>, offset: Node<'vec2'>) {
  const st = offset.div(vec2(chart.w, length)).add(0.5).clamp(0.025, 0.975);
  const i = chart.z.div(tiles);
  return texture(map, st.div(tiles).add(vec2(i.fract(), i.floor().div(tiles))));
}

class OrchardLight extends PhysicalLightingModel {
  constructor(
    private readonly map: DataTexture,
    private readonly chart: Node<'vec4'>,
    private readonly fixture: Node<'vec4'>,
    private readonly height: Node<'float'>,
    private readonly winter: Node<'float'>,
  ) {
    super();
  }
  override direct(...[data, builder]: Parameters<PhysicalLightingModel['direct']>) {
    const ray = new ConvertNode<'vec3'>(data.lightDirection, 'vec3');
    const local = vec4(ray, 0).mul(modelViewMatrix).xyz.normalize();
    const uv = positionLocal.xz.sub(this.chart.xy);
    const across = local.xz.div(local.y.max(0.17));

    const sample = (h: number) =>
      sampleChart(this.map, this.chart, uv.add(across.mul(this.height.negate().add(h))));
    const fade = uv.abs().div(vec2(this.chart.w, length));
    const edge = fade.x.max(fade.y).smoothstep(0.37, 0.48).oneMinus();
    const visible = fwidth(uv).length().smoothstep(1.3, 7).oneMinus();
    const fine = dapple(this.map, uv.add(across.mul(this.height.negate().add(5.1)))).r;
    const opacity = sample(low).r.add(sample(high).g).mul(fine.mul(0.61).add(0.59)).min(0.94);
    const f = this.fixture;
    const dir = across.mul(vec2(f.w, 1));
    const plank = f.xy.add(dir.mul(0.43)).abs().sub(vec2(0.276, 1.48));
    const slats = f.xy.add(dir.mul(0.74)).sub(vec2(0.249, 0)).abs().sub(vec2(0.048, 1.48));
    const pole = f.xz;
    const hit = pole.dot(dir).negate().div(dir.dot(dir).max(0.001)).clamp(0, 5.79);
    const cast = pole.add(dir.mul(hit)).length().sub(0.11);
    const margin = plank.x.max(plank.y).min(slats.x.max(slats.y)).min(cast);
    const penumbra = fwidth(uv).length().max(0.067);
    const furniture = margin.div(penumbra).add(0.5).clamp().oneMinus().mul(f.w.abs()).mul(0.87);
    const blocked = opacity
      .mul(edge)
      .max(furniture)
      .max(awningShadow(across))
      .mul(local.y.smoothstep(0.16, 0.37))
      .max(this.winter)
      .mul(visible);
    const lightColor = new ConvertNode<'vec3'>(data.lightColor, 'vec3').mul(blocked.oneMinus());
    super.direct({ ...data, lightColor }, builder);
  }
}

export function orchardLight(ctx: ShipContext, fixture: Node<'vec4'>, soil: Node<'float'>) {
  const map = crowns(ctx);

  let floor: Node<'float'> = positionLocal.y;
  let chart: Node<'vec4'> = vec4(-5000, 0, 0, 1);
  for (const [i, { x, y, z, width, extent }] of sites.entries()) {
    const side = positionLocal.x
      .sub(x)
      .abs()
      .lessThan(width * 0.5);
    const along = positionLocal.z.sub(z).abs().lessThan(extent);
    const level = positionLocal.y
      .sub(y)
      .abs()
      .lessThan(i < seats.length ? 1.1 : 5.6);
    const inside = side.and(along).and(level);
    chart = inside.select(vec4(x, z, i, width), chart);
    floor = inside.select(y, floor);
  }
  const uv = positionLocal.xz.sub(chart.xy);
  const near = sampleChart(map, chart, uv);
  const height = positionLocal.y.sub(floor).max(0);
  const grade = height.smoothstep(0.17, 0.46).oneMinus();
  const overlap = near.r.add(near.g).min(1);
  const branches = dapple(
    map,
    soil.greaterThan(0.5).select(positionLocal.xz.mul(5.9), uv.add(height.mul(vec2(0.74, 0.36)))),
  );
  const canopy = overlap.mul(branches.r.mul(0.55).add(0.45));
  const local = varying(positionGeometry);
  const grain = dapple(map, local.xy.add(local.z.mul(vec2(0.71, 0.86))).mul(5.9), true).gb;
  const strip = coordinates().x.negate().clamp(1, 3);
  const rootUV = local.xz
    .mul(rootsPerMetre)
    .add(vec2(0.5, strip).mul(samples))
    .div(vec2(samples, length))
    .add(tiles - 1)
    .div(tiles);
  const winter = winterLight(ctx, branches.r, vec3(grain, texture(map, rootUV).a));
  const crown = canopy.mul(0.43).mul(grade.oneMinus());
  const kerb = near.b.mul(grade.max(soil.mul(near.b)).mul(0.72).add(0.28));
  const light = chart.w
    .greaterThan(1)
    .select(vec2(kerb.add(crown).min(0.94), near.a.mul(grade)), vec2(0));
  return {
    model: () => new OrchardLight(map, chart, fixture, height, winter.light.z),
    registerBeds: winter.register,
    mulch: branches.gb,
    occlusion: light.x.max(winter.light.x),
    path: light.y.add(winter.light.y),
    sky: chart.z.greaterThanEqual(seats.length).select(canopy.mul(-0.72).add(1), 0),
  };
}
