import * as T from 'three/webgpu';
import { promenade, promenadePoint } from './promenade-layout';
import type { ShipContext } from './spec';

export type Finish = readonly [hex: number, rough: number, metal: number, grain?: number];
export const pearl: Finish = [0xd6d3c9, 0.42, 0.07],
  porcelain: Finish = [0xe4e1d5, 0.37, 0.05],
  champagne: Finish = [0xb7a78f, 0.31, 0.64, 1],
  titanium: Finish = [0x858b8b, 0.39, 0.58, 1],
  graphite: Finish = [0x34383b, 0.44, 0.29, 1],
  rubber: Finish = [0x182026, 0.73, 0.014],
  enamel: Finish = [0xa04537, 0.48, 0.16],
  white: Finish = [0xced2d0, 0.47, 0.14],
  wood: Finish = [0x9f7050, 0.36, 0.04, 3];

const degree = Math.PI / 180;
export const interval = 15;
const runLength = 90 * degree * interval;
const scale = [runLength / 55, runLength / 102, 0.47, 0.17, runLength / 17, runLength / 26, 0.318];
type Station = readonly [r: number, h: number, shade?: number, light?: number];

export function node(degrees: number, r: number, h: number, shade = 1, light = 0) {
  const angle = degrees === interval ? degrees + 0.00002 : degrees;
  return { p: promenadePoint(r, promenade.floor + h, angle * degree), shade, light };
}

type Corner = ReturnType<typeof node>;
type Edge = readonly [Corner, Corner];
type PaneCorner = readonly [p: T.Vector3, u: number, v: number];

function direction(a: Corner, b: Corner) {
  return b.p.clone().sub(a.p);
}

class Skin {
  xyz: number[] = [];
  normals: number[] = [];
  uv: number[] = [];
  indices: number[] = [];
  tint: number[] = [];
  coat: number[] = [];

  private pair(first: number) {
    this.indices.push(first, first + 2, first + 1, first + 1, first + 2, first + 3);
  }

  run(stock: Finish, edges: readonly Edge[], arc = false, offset = 0) {
    const [hex, rough, metal, grain = 0] = stock;
    const color = new T.Color(hex);
    const pitch = scale[grain]!;
    let u = 0;
    for (let i = 0; i < edges.length; i++) {
      const [a, b] = edges[i]!;
      const previous = edges[Math.max(i - 1, 0)]![0];
      const next = edges[Math.min(i + 1, edges.length - 1)]![0];
      const tangent = arc ? new T.Vector3(-a.p.z, 0, a.p.x) : direction(previous, next);
      const across = direction(a, b);
      const normal = tangent.cross(across).normalize();
      u = arc ? Math.atan2(a.p.x, -a.p.z) * 90 : u + a.p.distanceTo(previous.p);
      if (i + 1 < edges.length) this.pair(this.xyz.length / 3);
      for (const corner of [a, b]) {
        this.xyz.push(corner.p.x, corner.p.y, corner.p.z);
        this.normals.push(normal.x, normal.y, normal.z);
        this.uv.push(
          u / (grain === 3 ? runLength / 16 : pitch),
          (offset + (corner === a ? 0 : across.length())) / pitch,
        );
        this.tint.push(color.r * corner.shade, color.g * corner.shade, color.b * corner.shade);
        this.coat.push(rough, metal, grain, corner.light);
      }
    }
  }

  flat(stock: Finish, boundary: Corner[], up: boolean) {
    const [hex, rough, metal, grain = 0] = stock;
    const tint = new T.Color(hex);
    const origin = boundary[0]!.p;
    const first = this.xyz.length / 3;
    const polygon = boundary.map(({ p, shade, light }) => {
      this.xyz.push(p.x, p.y, p.z);
      this.normals.push(0, up ? 1 : -1, 0);
      this.uv.push((p.x - origin.x) / scale[grain]!, (p.z - origin.z) / scale[grain]!);
      this.tint.push(shade * tint.r, shade * tint.g, shade * tint.b);
      this.coat.push(rough, metal, grain, light);
      return new T.Vector2(p.x, p.z);
    });
    for (const tri of T.ShapeUtils.triangulateShape(polygon, [])) {
      if (up) tri.reverse();
      for (const i of tri) this.indices.push(first + i);
    }
  }

  pane(edges: readonly (readonly [PaneCorner, PaneCorner])[]) {
    for (let i = 0; i < edges.length; i++) {
      if (i + 1 < edges.length) this.pair(this.xyz.length / 3);
      for (const [p, u, v] of edges[i]!) {
        this.xyz.push(p.x, p.y, p.z);
        this.uv.push(u, v);
      }
    }
  }

  geometry(ctx: ShipContext) {
    const g = ctx.bag.track(new T.BufferGeometry());
    g.setIndex(this.indices);
    g.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    if (this.normals.length) {
      g.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(this.tint, 3));
      g.setAttribute('coat', new T.Float32BufferAttribute(this.coat, 4));
    } else g.computeVertexNormals();
    return g;
  }
}

export class Envelope {
  shell = new Skin();
  glass = new Skin();

  sweep(
    stock: Finish,
    section: readonly Station[],
    from = 0,
    to = interval,
    steps = Math.ceil(to - from),
    round = false,
  ) {
    let offset = 0;
    for (let j = 1; j < section.length; j++) {
      const prev = section[j - 1]!,
        current = section[j]!;
      const start = this.shell.normals.length;
      this.shell.run(
        stock,
        Array.from({ length: steps + 1 }, (_, i): Edge => {
          const angle = from + ((to - from) * i) / steps;
          return [node(angle, ...prev), node(angle, ...current)];
        }),
        true,
        offset,
      );
      offset += Math.hypot(prev[0] - current[0], prev[1] - current[1]);
      if (round && j > 1) {
        const normals = this.shell.normals;
        for (let k = 0; k <= steps; k++) {
          const a = start + 6 * k;
          const b = a - 6 * (steps + 1) + 3;
          const normal = new T.Vector3()
            .fromArray(normals, a)
            .add(new T.Vector3().fromArray(normals, b))
            .normalize();
          normal.toArray(normals, a);
          normal.toArray(normals, b);
        }
      }
    }
  }

  rolled(stock: Finish, section: readonly Station[]) {
    this.sweep(stock, section, 0, interval, interval, true);
  }

  spar(
    angle: number,
    face: Finish,
    side: Finish,
    profile: readonly (readonly [
      height: number,
      inner: number,
      outer: number,
      halfWidth: number,
      shade?: number,
    ])[],
  ) {
    const rings = profile.map(([h, a, b, w, shadow = 1]) => {
      const backlight = b > promenade.outside ? -1 : 0;
      const edge = Math.min((b - a) * 0.19, w * 0.24);
      const at = (x: number, r: number, shade: number, light = 0) =>
        node(angle + x / (degree * r), r, h, shade * shadow, light);
      return [
        at(-w + edge, a, 1),
        at(w - edge, a, 1),
        at(w, a + edge, 0.91),
        at(w, b - edge, 0.68, backlight),
        at(w - edge, b, 0.93, backlight),
        at(-w + edge, b, 0.93, backlight),
        at(-w, b - edge, 0.68, backlight),
        at(-w, a + edge, 0.91),
      ];
    });
    for (let i = 1; i < rings.length; i++) {
      const bottom = rings[i - 1]!,
        top = rings[i]!;
      for (let j = 0; j < 8; j++) {
        const k = (j + 1) % 8;
        this.shell.run(j === 0 || j === 4 ? face : j % 2 ? champagne : side, [
          [bottom[j]!, top[j]!],
          [bottom[k]!, top[k]!],
        ]);
      }
    }
  }

  assemble(ctx: ShipContext, paint: T.Material, glazing: T.Material) {
    const group = new T.Group();
    const rotation = new T.Matrix4();
    for (const [sheet, finish] of [
      [this.shell, paint],
      [this.glass, glazing],
    ] as const) {
      const mesh = ctx.bag.track(new T.InstancedMesh(sheet.geometry(ctx), finish, 360 / interval));
      for (let i = 0; i < mesh.count; i++)
        mesh.setMatrixAt(i, rotation.makeRotationY(-i * degree * interval));
      mesh.name = finish.name;
      mesh.castShadow = mesh.receiveShadow = sheet === this.shell;
      group.add(mesh);
    }
    return group;
  }
}
