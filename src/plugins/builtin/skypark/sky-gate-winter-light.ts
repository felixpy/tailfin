import {
  DataTexture,
  FloatType,
  LOD,
  MeshBasicNodeMaterial,
  type Matrix4,
  type Node,
  RGBAFormat,
  Vector3,
} from 'three/webgpu';
import * as T from 'three/tsl';
import { lightVector } from './promenade-envelope-light';
import { winterScreens, rakerSize } from './sky-gate-prows';
import { spanX } from './sky-gate-span';
import type { ShipContext } from './spec';

const end = 1.98;
const radius = 1.16;
const axis = 0.16;
const front = axis - radius;
export const bedShape = { end, radius, axis, front };
export function groundCover(kind: number) {
  return Array.from({ length: 11 }, (_, i) => {
    const row = i % 2;
    const x = -2.58 + (i + 0.24 * Math.sin(i * 1.43 + kind)) * 0.499;
    const z = axis + (row ? 0.55 : -0.41) + 0.12 * Math.sin(i);
    return { x, z, row };
  });
}
const lens = T.cameraProjectionMatrix.mul(T.vec4(0, 1, 0, 0)).y.abs();
export const apparent = T.positionView.length().div(lens.max(0.01));

export function footprint(ctx: ShipContext, style: number) {
  const shade = ctx.bag.track(
    new MeshBasicNodeMaterial({
      name: 'Sky Gate · winter garden contact',
      color: 0x20160d,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const p = T.uv().sub(0.5).mul(T.vec2(7.86, -3.96));
  const r = T.vec2(p.x.abs().sub(end).max(0), p.y.sub(axis)).length().sub(radius);
  const foot = r.smoothstep(-0.059, 0.062).oneMinus().mul(0.49);
  const kick = p
    .sub(T.vec2(style === 0 ? 0.32 : -0.48, front - 0.26))
    .abs()
    .sub(T.vec2(1.23, 0.21))
    .max(0)
    .length();
  const chair = kick
    .smoothstep(0, 0.19)
    .oneMinus()
    .mul(style === 2 ? 0 : 0.57);
  shade.opacityNode = foot.max(chair).mul(apparent.smoothstep(12, 17.7).oneMinus());
  return shade;
}

export const treeGroups = [
  [
    [-0.63, 0.04, 6.97, 2.43, 1],
    [1.78, 0.18, 3.18, 1.33, 3],
  ],
  [
    [0.84, 0.07, 5.73, 2.24, 2],
    [-1.85, 0.36, 5.94, 0.78, 4],
    [-1.09, -0.18, 3.86, 0.57, 1],
  ],
  [
    [-1.44, 0.37, 4.26, 1.73, 2],
    [1.21, 0.08, 3.31, 1.64, 1],
  ],
] as const;

type F = Node<'float'>;
type V = Node<'vec2'>;
const width = 2048;
const floors = [-150, -124, -98, -5, 21, 47];
const originX = 512,
  originZ = -6016;
const cells = 64;
const tile = 16;
const directory = 3 * width * 4;
const header = directory + floors.length * cells * cells;

export function winterChart(beds: readonly Matrix4[][]) {
  const pages = new Map<number, Uint16Array>();
  const frames = [0, 0, 0, 0];
  for (const [style, poses] of beds.entries())
    for (const { elements: e } of poses) {
      const level = floors.findIndex((y) => Math.abs(y - e[13]) < 0.01);
      if (level < 0) continue;
      const id = frames.length / 4;
      frames.push(e[12], e[14], e[0] * (style + 1), e[2] * (style + 1));
      const x = Math.floor((e[12] - originX) / 2);
      const z = Math.floor((e[14] - originZ) / 2);
      for (let b = z - 3; b <= z + 3; b++)
        for (let a = x - 3; a <= x + 3; a++) {
          const address = (level * cells + Math.floor(b / tile)) * cells + Math.floor(a / tile);
          let page = pages.get(address);
          if (!page) pages.set(address, (page = new Uint16Array(tile * tile)));
          const offset = (b % tile) * tile + (a % tile);
          const other = page[offset]! * 4;
          const distance = (cx: number, cz: number) =>
            (cx - originX - a * 2 - 1) ** 2 + (cz - originZ - b * 2 - 1) ** 2;
          if (!other || distance(e[12], e[14]) < distance(frames[other]!, frames[other + 1]!))
            page[offset] = id;
        }
    }
  const height = Math.ceil((header + frames.length + (pages.size + 1) * tile * tile) / (width * 4));
  const data = new Float32Array(width * height * 4);
  data.set(frames, header);
  let cursor = header + frames.length;
  data.fill(cursor, directory, header);
  cursor += tile * tile;
  for (const [index, page] of pages) {
    data[directory + index] = cursor;
    data.set(page, cursor);
    cursor += page.length;
  }

  for (const [row, { run, jamb }] of winterScreens().entries()) {
    const edge = (h: number) =>
      run.map((u) => {
        const [x, , z] = jamb(u, h);
        return { x: spanX(x), z, angle: Math.atan2(spanX(x) - 1512, -4040 - z) };
      });
    const bottom = edge(0),
      top = edge(1);
    for (const [i, a] of bottom.entries()) {
      const b = top[i]!,
        l = bottom[Math.max(0, i - 1)]!,
        r = bottom[Math.min(i + 1, run.length - 1)]!;
      const len = Math.hypot(r.x - l.x, r.z - l.z);
      const dx = (b.x - a.x) / 79,
        dz = (b.z - a.z) / 79;
      const u = (r.x - l.x) / len,
        v = (r.z - l.z) / len;
      const [w, d] = rakerSize(i % 4 === 0, dx * v - dz * u);
      const pos = 4 * (width * 2 + row * 256 + 2 * i);
      data.set([a.x, a.z, dx, dz, u, v, w, d], pos);
    }
    for (const [j, ring] of [bottom, top].entries()) {
      let k = 1;
      for (let i = 0; i < width; i++) {
        const a = ((i + 0.5) / width - 0.5) * Math.PI;
        while (k < ring.length - 1 && a > ring[k]!.angle) k++;
        const start = ring[k - 1]!.angle;
        const index = 4 * (width * row + i);
        data[index + j] = k - 1 + (a - start) / (ring[k]!.angle - start);
        data[index + 2] = run.length - 2;
      }
    }
  }
  return { data, width, height };
}

const p = T.positionLocal;
const deckHeight = (y: F) => y.sub(y.greaterThan(-60).select(-5, -150));
const elevation = deckHeight(p.y);
const tier = elevation.div(26).round();
const level = tier.add(p.y.greaterThan(-60).select(3, 0));

function bed(map: DataTexture, point: V) {
  const at = (i: F) => T.textureLoad(map, T.vec2(i.mod(width), i.div(width).floor()));
  const index = (i: F) => {
    const lane = T.vec4(0, 1, 2, 3).sub(i.mod(4)).abs().oneMinus().max(0);
    return at(i.div(4).floor()).dot(lane);
  };
  const cell = point
    .sub(T.vec2(originX, originZ))
    .div(2)
    .floor()
    .clamp(0, cells * tile - 1);
  const page = cell.div(tile).floor();
  const address = index(level.mul(cells).add(page.y).mul(cells).add(page.x).add(directory));
  const sub = cell.mod(tile);
  const m = at(index(address.add(sub.y.mul(tile)).add(sub.x)).add(header / 4));
  const style = m.zw.length().round();
  const dir = m.zw.div(style.max(1));
  const d = point.sub(m.xy);
  const q = T.vec2(d.dot(dir), d.dot(T.vec2(dir.y.negate(), dir.x)));
  const gap = T.vec2(q.x.abs().sub(end).max(0), q.y.sub(axis)).length().sub(radius);
  const foot = q
    .sub(T.vec2(style.equal(1).select(0.32, -0.48), front - 0.27))
    .abs()
    .sub(T.vec2(1.29, 0.28));
  const side = style.equal(1).or(style.equal(2)).select(foot.x.max(foot.y), 10);
  const distance = style.greaterThan(0).select(gap.min(side), 10);
  return { q, style, distance, side, axis: dir };
}

function stationAt(map: DataTexture, point: V, y: F, upper: Node<'bool'>) {
  const angle = T.atan(point.x.sub(1512), point.y.negate().sub(4040));
  const at = angle
    .div(Math.PI)
    .add(0.5)
    .mul(width)
    .clamp(0, width - 1);
  const station = T.textureLoad(map, T.vec2(at, upper.select(1, 0)));
  return T.mix(station.x, station.y, y.div(79).clamp()).round().clamp(1, station.z);
}

function glasshouse(map: DataTexture, across: V, pixel: F, receiver: Node<'vec3'>) {
  const upper = receiver.y.greaterThan(-60);
  const rise = deckHeight(receiver.y);
  const frame = (i: F) => {
    const x = i.mul(2).add(upper.select(256, 0));
    const line = T.textureLoad(map, T.vec2(x, 2));
    const size = T.textureLoad(map, T.vec2(x.add(1), 2));
    const normal = T.vec2(size.y, size.x.negate());
    const start = line.xy.add(line.zw.mul(rise));
    return { start, slope: line.zw, tangent: size.xy, normal, w: size.z, d: size.w };
  };
  const first = stationAt(map, receiver.xz, rise, upper).toConst();
  const last = stationAt(
    map,
    receiver.xz.add(across.mul(rise.negate().add(79))),
    T.float(79),
    upper,
  ).toConst();
  const lo = first.min(last).toVar(),
    hi = first.max(last).toVar();
  const miss = (i: F) => {
    const s = frame(i);
    const d = across.sub(s.slope);
    return receiver.xz.sub(s.start).dot(T.vec2(d.y.negate(), d.x));
  };
  T.Loop(7, () => {
    T.If(hi.sub(lo).lessThanEqual(1), () => {
      T.Break();
    });
    const mid = lo.add(hi).mul(0.5).floor().toConst();
    const before = miss(mid).greaterThan(0).toConst();
    lo.assign(before.select(mid, lo));
    hi.assign(before.select(hi, mid));
  });
  const closest = (a: F, b: F) => miss(a).abs().lessThan(miss(b).abs()).select(a, b);
  const root = frame(first);
  const bar = frame(closest(first, closest(lo, hi)));
  const h = bar.start
    .sub(receiver.xz)
    .dot(bar.normal)
    .div(across.sub(bar.slope).dot(bar.normal).max(0.08))
    .clamp(0, 79);
  const ray = across.sub(bar.slope);
  const n = T.vec2(ray.y.negate(), ray.x).div(ray.length().max(0.001));
  const dist = n.dot(receiver.xz.sub(bar.start)).abs();
  const half = n.dot(bar.tangent).abs().mul(bar.w).add(n.dot(bar.normal).abs().mul(bar.d));
  const blur = h.mul(across.length().max(1)).mul(0.011).add(0.063).max(pixel);
  const beam = dist.sub(half).div(blur).add(0.5).clamp().oneMinus();
  const opening = ray
    .dot(bar.normal)
    .smoothstep(0, 0.22)
    .mul(h.add(rise).smoothstep(78, 80).oneMinus());
  const relative = receiver.xz.sub(root.start);
  const shoe = T.vec2(
    relative.dot(root.tangent).abs().sub(root.w.mul(1.16)).sub(0.246),
    relative.dot(root.normal).add(0.15).abs().sub(root.d.mul(1.16)).sub(0.298),
  );
  const contact = shoe.x
    .max(shoe.y)
    .smoothstep(0, 0.57)
    .oneMinus()
    .max(relative.dot(root.normal).abs().smoothstep(0.2, 1.61).oneMinus().mul(0.54));
  return { cast: beam.mul(0.98).max(opening.oneMinus().mul(0.91)), contact };
}

function foliage(s: ReturnType<typeof bed>, across: V, height: number, index: 0 | 1) {
  const shape = (group: 0 | 1 | 2) => {
    const [x, z, top, spread] = treeGroups[group][index];
    return T.vec4(x, z, top, spread);
  };
  const tree = s.style.equal(1).select(shape(0), s.style.equal(2).select(shape(1), shape(2)));
  const along = T.vec2(across.dot(s.axis), across.dot(T.vec2(s.axis.y.negate(), s.axis.x)));
  const r = T.vec3(tree.w, tree.w.min(1.62), tree.z.mul(0.302));
  const delta = T.vec3(s.q.sub(tree.xy), tree.z.mul(-0.69).add(height)).div(r);
  const ray = T.vec3(along, 1).div(r);
  const t = delta.dot(ray).negate().div(ray.dot(ray));
  const distance = delta.add(ray.mul(t)).length();
  return s.style.greaterThan(0).select(distance.smoothstep(0.56, 1.09).oneMinus(), 0);
}

export function winterLight(ctx: ShipContext, leaves: F, grain: Node<'vec3'>) {
  const map = ctx.bag.track(new DataTexture(new Float32Array(4), 1, 1, RGBAFormat, FloatType));
  map.name = 'Sky Gate · winter garden frames';
  const sun = lightVector(ctx);
  const across = sun.xz.div(sun.y.max(0.115));
  const register = (beds: Matrix4[][]) => {
    map.image = winterChart(beds);
    map.needsUpdate = true;
    const centre = new Vector3();
    const shift = T.uniform(centre).onObjectUpdate(({ object }) => {
      centre.set(0, 0, 0);
      for (let ancestor = object?.parent; ancestor; ancestor = ancestor.parent)
        if (ancestor instanceof LOD) centre.add(ancestor.position);
      return centre;
    });
    const shadow = T.Fn(() => {
      const pixel = T.fwidth(p).length().max(0.065);
      const panel = glasshouse(map, across, pixel, p.add(shift));
      return T.vec3(panel.cast.mul(sun.y.smoothstep(0.015, 0.19)).oneMinus());
    });
    return { shadow, grain };
  };
  const floor = T.uv()
    .y.greaterThan(58)
    .and(elevation.sub(tier.mul(26)).abs().lessThan(0.05));
  const light = T.Fn(() => {
    const result = T.vec3(0).toVar();
    const pixel = T.fwidth(p.xz).length().max(0.042).toVar();
    const pattern = leaves.toVar();
    T.If(floor, () => {
      const near = apparent.smoothstep(211, 247).oneMinus();
      const panel = glasshouse(map, across, pixel, p);
      const sill = T.uv().y.sub(64);
      const planter = bed(map, p.xz);
      const occlusion = planter.distance
        .smoothstep(-0.11, 0.32)
        .oneMinus()
        .mul(0.49)
        .add(planter.distance.smoothstep(-0.24, 1.72).oneMinus().mul(0.29))
        .mul(near);
      const wall = sill.smoothstep(0, 1.64).oneMinus().mul(0.49);
      const glow = planter.side.smoothstep(0, 1.56).oneMinus().pow2().mul(near).mul(0.21);
      const room = sill.mul(sill).mul(0.086).add(1).reciprocal().mul(0.42);

      const pot = bed(map, p.xz.add(across.mul(0.49)));
      const stone = pot.distance.div(pixel).add(0.5).clamp().oneMinus().mul(0.96);
      const shrub = bed(map, p.xz.add(across.mul(1.08)));
      const bank = shrub.distance.smoothstep(-0.48, 0.34).oneMinus().mul(0.86);
      const low = bed(map, p.xz.add(across.mul(2.75)));
      const high = bed(map, p.xz.add(across.mul(4.26)));
      const crown = foliage(high, across, 4.26, 0)
        .max(foliage(low, across, 2.75, 1))
        .max(bank)
        .mul(pattern.mul(0.57).add(0.68))
        .min(0.96);
      const shadow = panel.cast.max(crown.max(stone).mul(near)).mul(sun.y.smoothstep(0.015, 0.19));
      result.assign(
        T.vec3(occlusion.max(wall).max(panel.contact.mul(0.76)), glow.add(room), shadow),
      );
    });
    return result;
  })();
  return { light, register };
}
