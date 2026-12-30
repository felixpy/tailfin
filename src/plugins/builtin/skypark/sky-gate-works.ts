import { BufferGeometry, Color, Float32BufferAttribute, Group, Mesh, Vector3 } from 'three/webgpu';
import { type DistantProfile, Profiles } from './hull-profiles';
import type { Point, ShipContext } from './spec';
import type { Coatings } from './sky-gate-finish';
import { spanX } from './sky-gate-span';

type Finish = keyof Coatings;
type Tint = number | ((u: number, v: number) => number);
type Sample = (u: number, v: number) => Point;
type Mapping = (u: number, v: number) => readonly [number, number, number?];

export const ivory = 0xf1eee5;
export const porcelain = 0xd2d5d6;
export const vermilion = 0xee5d21;
export const amber = 0xffad52;
export const ink = 0x17242e;
export const trim = 0x83929c;
export const slate = 0x394651;
export const turn = 2 * Math.PI;
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const span = (a: number, b: number, steps: number) =>
  Array.from({ length: steps + 1 }, (_, i) => lerp(a, b, i / steps));

export const waistAt = (z: number) => Math.max(0, 1 - ((z + 74) / 3100) ** 2) ** 2;
export function waistedX(x: number, z: number, waist = waistAt(z)) {
  const shoulder = Math.max(0, Math.min(1, (Math.abs(x) - 2250) / 1240));
  const pinch = waist * shoulder * shoulder * (3 - 2 * shoulder);
  return x - Math.sign(x) * pinch * 349;
}

const initialVertices = 256;
class Plating {
  positions = new Float32Array(3 * initialVertices);
  count = 0;
  private colors = new Float32Array(3 * initialVertices);
  private uv = new Float32Array(2 * initialVertices);
  private casing?: Float32Array;
  readonly indices: number[] = [];
  readonly profiles = new Profiles();
  private readonly swatches = new Map<number, Color>();

  constructor(
    private readonly place: (x: number) => number,
    private readonly rigid: () => boolean,
    finish: Finish,
  ) {
    if (finish === 'ceramic' || finish === 'hatch') this.casing = new Float32Array(initialVertices);
  }

  private grow() {
    const more = (a: Float32Array) => {
      const out = new Float32Array(a.length * 2);
      out.set(a);
      return out;
    };
    this.positions = more(this.positions);
    this.colors = more(this.colors);
    this.uv = more(this.uv);
    if (this.casing) this.casing = more(this.casing);
  }

  vertex(point: Point, tint: number, u: number, v: number, casing = 0) {
    const [x, y, z] = point;
    const i = this.count++;
    if (i === this.uv.length / 2) this.grow();
    let px = x,
      py = y;
    if (!this.rigid()) {
      const station = Math.max(0, Math.min(1, (-z - 680) / 3510));
      const rise = Math.max(0, -y - 650) * 0.48 * station * station * (3 - 2 * station);
      const waist = waistAt(z);
      const rocker = Math.max(0, -y - 725) * waist * 0.45;
      px = waistedX(x, z, waist);
      py = y + rise + rocker;
    }
    this.positions[i * 3] = this.place(px);
    this.positions[i * 3 + 1] = py;
    this.positions[i * 3 + 2] = z;
    let pigment = this.swatches.get(tint);
    if (!pigment) {
      pigment = new Color(tint);
      this.swatches.set(tint, pigment);
    }
    pigment.toArray(this.colors, i * 3);
    this.uv[2 * i] = u / 1248;
    this.uv[2 * i + 1] = v / 912;
    if (this.casing) this.casing[i] = casing;
  }

  finish(geometry: BufferGeometry) {
    const n = this.count;
    geometry.setAttribute(
      'position',
      new Float32BufferAttribute(this.positions.subarray(0, 3 * n), 3),
    );
    geometry.setAttribute('color', new Float32BufferAttribute(this.colors.subarray(0, 3 * n), 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(this.uv.subarray(0, 2 * n), 2));
    if (this.casing)
      geometry.setAttribute('casing', new Float32BufferAttribute(this.casing.subarray(0, n), 1));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    this.profiles.register(geometry);
  }

  private coincident(a: number, b: number) {
    const p = this.positions;
    return p[a * 3] === p[b * 3] && p[a * 3 + 1] === p[b * 3 + 1] && p[a * 3 + 2] === p[b * 3 + 2];
  }

  face(a: number, b: number, c: number, d: number, output = this.indices) {
    if (!this.coincident(a, b) && !this.coincident(a, d)) output.push(a, b, d);
    if (!this.coincident(c, b) && !this.coincident(c, d)) output.push(b, c, d);
  }
}

export class Works {
  private readonly surfaces = new Map<Finish, Plating>();

  private place: (x: number) => number;
  private rigid = false;

  constructor(frame: 'hull' | 'local' = 'local') {
    this.place = frame === 'hull' ? spanX : (x) => x;
  }

  cantilever(shift: number, build: (w: Works) => void) {
    const place = this.place;
    const rigid = this.rigid;
    this.rigid = true;
    this.place = (x) => x - shift;
    try {
      build(this);
    } finally {
      this.place = place;
      this.rigid = rigid;
    }
  }

  stern(build: (w: Works) => void) {
    const from = new Map(
      [...this.surfaces].map(([k, p]) => [
        k,
        { vertex: 3 * p.count, face: p.indices.length, coarse: p.profiles.coarse.length },
      ]),
    );
    build(this);
    for (const [key, p] of this.surfaces) {
      const start = from.get(key);
      for (let i = (start?.vertex ?? 0) + 2; i < 3 * p.count; i += 3)
        p.positions[i] = -p.positions[i]!;
      for (const [indices, first] of [
        [p.indices, start?.face],
        [p.profiles.coarse, start?.coarse],
      ] as const)
        for (let i = first ?? 0; i < indices.length; i += 3) {
          const a = indices[i]!;
          indices[i] = indices[i + 1]!;
          indices[i + 1] = a;
        }
    }
  }

  private plate(finish: Finish) {
    let surface = this.surfaces.get(finish);
    if (!surface) {
      surface = new Plating(
        (x) => this.place(x),
        () => this.rigid,
        finish,
      );
      this.surfaces.set(finish, surface);
    }
    return surface;
  }

  skin(
    finish: Finish,
    tint: Tint,
    us: readonly number[],
    vs: readonly number[],
    at: Sample,
    mapping?: Mapping,
    flip = false,
    distant?: DistantProfile,
  ) {
    const plate = this.plate(finish);
    const base = plate.count;
    const width = us.length;
    for (const v of vs) {
      for (const u of us) {
        const coord = mapping?.(u, v);
        plate.vertex(
          at(u, v),
          typeof tint === 'number' ? tint : tint(u, v),
          coord?.[0] ?? u,
          coord?.[1] ?? v,
          coord?.[2],
        );
      }
    }
    const first = plate.indices.length;
    for (let y = 0; y < vs.length - 1; y++) {
      for (let x = 0; x < width - 1; x++) {
        const i = base + y * width + x;
        if (flip) plate.face(i, i + width, i + width + 1, i + 1);
        else plate.face(i, i + 1, i + width + 1, i + width);
      }
    }
    if (!distant) return;
    const { profiles } = plate;
    profiles.add(first, plate.indices.length, distant === 'folded');
    if (distant === 'folded') return;
    const { rows, columns } = distant;
    for (let y = 1; y < (rows?.length ?? vs.length); y++) {
      const v0 = base + (rows?.[y - 1] ?? y - 1) * width;
      const v1 = base + (rows?.[y] ?? y) * width;
      for (let x = 1; x < (columns?.length ?? width); x++) {
        const left = columns?.[x - 1] ?? x - 1,
          right = columns?.[x] ?? x;
        if (flip) plate.face(v0 + left, v1 + left, v1 + right, v0 + right, profiles.coarse);
        else plate.face(v0 + left, v0 + right, v1 + right, v1 + left, profiles.coarse);
      }
    }
  }

  fascia(
    run: readonly number[],
    profile: readonly (readonly [offset: number, height: number, tint: number, fold?: boolean])[],
    at: (station: number, offset: number, height: number) => Point,
  ) {
    const stations = profile.map((_, i) => i);
    let start = 0;
    for (let end = 1; end < stations.length; end++) {
      if (!profile[end]![3] && end !== stations.length - 1) continue;
      this.skin(
        'ceramic',
        (_, i) => profile[i]![2],
        run,
        stations.slice(start, end + 1),
        (z, i) => at(z, profile[i]![0], profile[i]![1]),
      );
      start = end;
    }
  }

  course(stations: readonly number[], at: (u: number) => Point) {
    const distance = new Map<number, number>();
    let length = 0;
    let previous: Point | undefined;
    for (const u of stations) {
      const next = at(u);
      if (previous)
        length += Math.hypot(
          this.place(next[0]) - this.place(previous[0]),
          next[1] - previous[1],
          next[2] - previous[2],
        );
      distance.set(u, length);
      previous = next;
    }
    return (u: number) => distance.get(u)!;
  }

  windows(
    at: (u: number, h: number, depth: number) => Point,
    half: number,
    bays: number,
    flip = false,
  ) {
    const steps = Math.min(bays * 2, Math.max(40, bays));
    const run = span(0, 1, steps);
    const arc = this.course(run, (u) => at(u, 0, 9));
    const length = arc(1);
    const h = half - 4;
    const deckHeight = Math.round((2 * h) / 3.9) * 3.9;
    this.skin(
      'rooms',
      0xffffff,
      run,
      span(-h, h, 4),
      (u, v) => at(u, v, 9),
      (u, v) => [arc(u), ((v / h + 1) * deckHeight) / 2],
      flip,
    );
    for (const side of [-1, 1]) {
      const rim = [
        [half + 3, -1, ink],
        [half + 2, 10, slate],
        [half, 13.4, porcelain],
        [h + 1, 13.4, trim],
        [h, 12, slate],
        [h - 0.4, 8.5, ink],
      ] as const;
      this.skin(
        'alloy',
        (_, i) => rim[i]![2],
        run,
        rim.map((_, i) => i),
        (u, i) => at(u, rim[i]![0] * side, rim[i]![1]),
        (u, i) => [arc(u), i * 2],
        side > 0 ? !flip : flip,
      );
    }
    for (let k = 0; k <= bays; k++) {
      const main = k % 4 === 0 || k === bays;
      const r = (main ? 2.4 : 0.94) / length;
      const u = k === 0 ? r : k === bays ? 1 - r : k / bays;
      const profile = main
        ? ([
            [u - r, k === 0 ? -1 : 7.2, ink],
            [u - r, 12.8, slate],
            [u - r * 0.68, 14.6, main ? porcelain : trim],
            [u + r * 0.68, 14.6, main ? porcelain : trim],
            [u + r, 12.8, slate],
            [u + r, k === bays ? -1 : 7.2, ink],
          ] as const)
        : ([
            [u - r, 7.8, ink],
            [u - r * 0.8, 13.2, trim],
            [u + r * 0.8, 13.2, trim],
            [u + r, 7.8, ink],
          ] as const);
      this.skin(
        'alloy',
        (i) => profile[i]![2],
        profile.map((_, i) => i),
        [-half, 0, half],
        (i, v) => {
          const [t, depth] = profile[i]!;
          return at(t, v, v === 0 ? depth : Math.min(depth, 13.2));
        },
        undefined,
        flip,
      );
    }
  }

  quad(finish: Finish, tint: number, a: Point, b: Point, c: Point, d: Point) {
    const plate = this.plate(finish);
    const base = plate.count;
    const w = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const h = Math.hypot(a[0] - d[0], a[1] - d[1], a[2] - d[2]);
    plate.vertex(a, tint, 0, 0);
    plate.vertex(b, tint, w, 0);
    plate.vertex(c, tint, w, h);
    plate.vertex(d, tint, 0, h);
    plate.face(base, base + 1, base + 2, base + 3);
  }

  prism(
    finish: Finish,
    tint: number,
    a: Point,
    b: Point,
    c: Point,
    d: Point,
    e: Point,
    f: Point,
    g: Point,
    h: Point,
  ) {
    this.quad(finish, tint, a, d, c, b);
    this.quad(finish, tint, e, f, g, h);
    this.quad(finish, tint, a, b, f, e);
    this.quad(finish, tint, d, h, g, c);
    this.quad(finish, tint, b, c, g, f);
    this.quad(finish, tint, a, e, h, d);
  }

  block(
    finish: Finish,
    tint: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    const short = Math.min(w, h, d);
    const long = Math.max(w, h, d);
    if ((finish === 'alloy' || finish === 'trim') && short >= 8 && long >= 32) {
      const u = (long === d ? w : long === h ? d : h) / 2;
      const v = (long === d ? h : long === h ? w : d) / 2;
      const radius = Math.min(2.4, short * 0.125);
      const profile = [
        [-u + radius, -v],
        [u - radius, -v],
        [u, -v + radius],
        [u, v - radius],
        [u - radius, v],
        [-u + radius, v],
        [-u, v - radius],
        [-u, -v + radius],
      ] as const;
      const corners = (a: number) =>
        profile.map(([i, j]): Point =>
          long === d
            ? [x + i, y + j, z + a]
            : long === h
              ? [x + j, y + a, z + i]
              : [x + a, y + i, z + j],
        );
      const start = corners(-long / 2);
      const end = corners(long / 2);
      for (let i = 0; i < 8; i++) {
        const j = (i + 1) % 8;
        this.quad(finish, tint, start[i]!, start[j]!, end[j]!, end[i]!);
      }
      for (const [a, b, c, e] of [
        [0, 1, 4, 5],
        [1, 2, 3, 4],
        [5, 6, 7, 0],
      ] as const) {
        this.quad(finish, tint, start[a]!, start[e]!, start[c]!, start[b]!);
        this.quad(finish, tint, end[a]!, end[b]!, end[c]!, end[e]!);
      }
      return;
    }
    const l = x - w / 2,
      r = x + w / 2,
      b = y - h / 2,
      t = y + h / 2,
      n = z - d / 2,
      f = z + d / 2;
    this.prism(
      finish,
      tint,
      [l, b, n],
      [r, b, n],
      [r, t, n],
      [l, t, n],
      [l, b, f],
      [r, b, f],
      [r, t, f],
      [l, t, f],
    );
  }

  beam(finish: Finish, tint: number, from: Point, to: Point, w: number, h = w) {
    const axis = new Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalize();
    const up = Math.abs(axis.y) < 0.99 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0);
    const u = up
      .cross(axis)
      .normalize()
      .multiplyScalar(w / 2);
    const v = new Vector3()
      .crossVectors(axis, u)
      .normalize()
      .multiplyScalar(h / 2);
    const corner = ([x, y, z]: Point, i: number, j: number): Point => [
      x + u.x * i + v.x * j,
      y + u.y * i + v.y * j,
      z + u.z * i + v.z * j,
    ];
    this.prism(
      finish,
      tint,
      corner(from, -1, -1),
      corner(from, 1, -1),
      corner(from, 1, 1),
      corner(from, -1, 1),
      corner(to, -1, -1),
      corner(to, 1, -1),
      corner(to, 1, 1),
      corner(to, -1, 1),
    );
  }

  barrel(
    finish: Finish,
    tint: number,
    x: number,
    z: number,
    y0: number,
    r0: number,
    y1: number,
    r1: number,
    sides = 12,
  ) {
    this.skin(
      finish,
      tint,
      span(0, turn, sides),
      [0, 1],
      (u, v) => {
        const radius = lerp(r0, r1, v);
        return [x + Math.sin(u) * radius, lerp(y0, y1, v), z + Math.cos(u) * radius];
      },
      (u, v) => [u * r0, lerp(y0, y1, v)],
    );
  }

  finish(ctx: ShipContext, paint: Coatings) {
    const group = new Group();
    for (const [key, buffers] of this.surfaces) {
      const geometry = ctx.bag.track(new BufferGeometry());
      buffers.finish(geometry);
      const mesh = new Mesh(geometry, paint[key]);
      mesh.name = 'Sky Gate • ' + key;
      mesh.castShadow = mesh.receiveShadow =
        key !== 'light' && key !== 'pulse' && key !== 'hot' && !paint[key].transparent;
      group.add(mesh);
    }
    return group;
  }
}
