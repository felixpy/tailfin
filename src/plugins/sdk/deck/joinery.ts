import * as T from 'three/webgpu';
import type { VehicleContext } from '../index';

export type Pt = readonly [number, number, number];
export type Stock = readonly [
  tint: number,
  rough: number,
  metal: number,
  grain?: number,
  light?: number,
];
export const shell: Stock = [0xe1ddd0, 0.42, 0.07],
  ink: Stock = [0x19232a, 0.68, 0.08],
  carbon: Stock = [0x374048, 0.37, 0.51],
  steel: Stock = [0xbcc3be, 0.272, 0.74],
  brass: Stock = [0xba9668, 0.288, 0.66],
  oak: Stock = [0xb7855f, 0.41, 0.017, 1],
  walnut: Stock = [0x815539, 0.39, 0.025, 1],
  sand: Stock = [0xd5c0a1, 0.81, 0.012, 2],
  teal: Stock = [0x4b7872, 0.76, 0.012, 2],
  leather: Stock = [0xa95737, 0.485, 0.017, 3],
  pearl: Stock = [0xe9dfc8, 0.26, 0.045],
  light: Stock = [0xffda9a, 0.38, 0, 0, 1.65],
  ready: Stock = [0xb4e1d4, 0.35, 0.02, 0, 1.11];
export type Tile = readonly [u: number, v: number, w: number, h: number];
export const rad = Math.PI / 180;

function member([width, height, depth]: Pt, radius: number, cushion: boolean, station: number) {
  const spans = cushion ? 8 : Math.ceil(width / 0.72);
  if (!radius) return new T.BoxGeometry(width, height, depth, spans);
  const tall = cushion && height > 0.56;
  const deep = cushion && depth > 0.56;
  const rows = tall ? 7 : 1,
    steps = deep ? 7 : 1;
  const g = new T.BoxGeometry(2, 2, 2, spans + 2, rows + 2, steps + 2);
  const p = g.getAttribute('position'),
    n = g.getAttribute('normal');
  const offset = new T.Vector3(width / 2 - radius, height / 2 - radius, depth / 2 - radius);
  const corner = new T.Vector3(),
    normal = new T.Vector3();
  const side = (x: number) => (Math.abs(x) > 0.999 ? Math.sign(x) : 0);
  const set = 0.019 + 0.014 * Math.sin(station * 5.05);
  const lateral = 0.182 * Math.cos(station * 2.4);
  const rise = (u: number, w: number) => {
    const profile = (1 - u * u) * (1 - w * w);
    const compression = Math.exp(
      -4.16 * (u - lateral) ** 2 - 4.33 * (w + (deep ? -0.118 : 0.128)) ** 2,
    );
    const draw = Math.sin((u + w * 0.76) * 8 + station) * Math.abs(u) ** 3 * 0.004;
    return profile * ((deep ? 0.025 : 0.036) - set * compression + draw);
  };
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const u = T.MathUtils.clamp((x * (spans + 2)) / spans, -1, 1);
    const v = T.MathUtils.clamp((y * (rows + 2)) / rows, -1, 1);
    const w = T.MathUtils.clamp((z * (steps + 2)) / steps, -1, 1);
    normal.set(side(x), side(y), side(z)).normalize();
    corner.set(u, v, w).multiply(offset).addScaledVector(normal, radius);
    if ((deep && y > 0) || (tall && z > 0)) {
      const axis = deep ? 'y' : 'z';
      const tangent = deep ? 'z' : 'y';
      const t = deep ? w : v;
      corner[axis] += rise(u, t);
      normal.x -= (rise(u + 0.002, t) - rise(u - 0.002, t)) / (0.004 * offset.x);
      normal[tangent] -= (rise(u, t + 0.002) - rise(u, t - 0.002)) / (0.004 * offset[tangent]);
    }
    normal.normalize();
    p.setXYZ(i, corner.x, corner.y, corner.z);
    n.setXYZ(i, normal.x, normal.y, normal.z);
  }
  return g;
}

export class JoineryBase {
  private readonly p: number[] = [];
  private readonly n: number[] = [];
  private readonly finish: number[] = [];
  private readonly joinery: number[] = [];
  constructor(
    private readonly soffit = 0,
    private readonly flat = true,
    private readonly radius = 0,
    private readonly floor = 0,
  ) {}
  private readonly c: number[] = [];
  private readonly uv: number[] = [];
  private readonly indices: number[] = [];
  angle = 0;
  add(stock: Stock, g: T.BufferGeometry, tile?: Tile) {
    const [colorCode, rough, metal, grain = 0, lightLevel = 0] = stock;
    const color = new T.Color(colorCode);
    const fibers = g.getAttribute('thread');
    const p = g.getAttribute('position'),
      n = g.getAttribute('normal'),
      uv = g.getAttribute('uv');
    const base = this.p.length / 3;
    const normals = new T.Vector3();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i);
      const nx = n.getX(i),
        ny = n.getY(i),
        nz = n.getZ(i);
      if (this.flat) {
        this.p.push(x, y, z);
        this.n.push(nx, ny, nz);
      } else {
        const R = this.radius;
        const angle = this.angle - x / R,
          r = R + z;
        const sn = Math.sin(angle),
          cs = Math.cos(angle);
        this.p.push(r * sn, this.floor + y, -r * cs);
        if (this.soffit) this.joinery.push(x, y, z, this.soffit);
        normals.set((-nx * cs * R) / r + nz * sn, ny, (-nx * sn * R) / r - nz * cs).normalize();
        this.n.push(normals.x, normals.y, normals.z);
      }
      const ao =
        tile || this.flat
          ? 1
          : (0.72 + 0.28 * Math.min(1, Math.max(0, y * 4.2))) *
            (0.88 + 0.12 * Math.min(1, Math.max(0, z * 6)));
      const t = ao * (fibers ? fibers.getX(i) : 1);
      this.c.push(
        Math.min(255, 255 * color.r * t),
        Math.min(255, 255 * color.g * t),
        Math.min(255, 255 * color.b * t),
        255,
      );
      const layer =
        grain === 1 ? 3 : grain === 2 ? 4 : grain === 3 ? 2 : grain === 4 ? 5 : metal > 0.3 ? 1 : 0;
      this.finish.push(rough, metal, layer, lightLevel);
      if (fibers) this.uv.push(uv.getX(i), uv.getY(i));
      else if (tile) {
        this.uv.push(tile[0] + tile[2] * uv.getX(i), tile[1] + tile[3] * uv.getY(i));
      } else if (
        g instanceof T.CylinderGeometry ||
        g instanceof T.TorusGeometry ||
        g instanceof T.LatheGeometry ||
        g instanceof T.TubeGeometry
      ) {
        this.uv.push(uv.getX(i), uv.getY(i));
      } else {
        const u = Math.abs(nx) > 0.7 ? z : x;
        const v = Math.abs(ny) > 0.7 ? z : y;
        if (grain === 1) this.uv.push(v / 1.46, u / 0.17);
        else if (grain === 3) this.uv.push(u / 0.263, v / 0.286);
        else this.uv.push(u / (grain === 2 ? 0.328 : 0.43), v / (grain === 2 ? 0.328 : 0.23));
      }
    }
    if (g.index) for (const i of g.index.array) this.indices.push(i + base);
    else for (let i = 0; i < p.count; i++) this.indices.push(base + i);
    g.dispose();
  }
  block(stock: Stock, at: Pt, size: Pt, r = 0, pitch = 0, yaw = 0) {
    const g = member(size, r, (stock[3] === 2 || stock[3] === 3) && size[0] > 0.5, at[0]);
    this.add(
      stock,
      g
        .rotateX(pitch)
        .rotateY(yaw)
        .translate(...at),
    );
  }
  pin(stock: Stock, start: Pt, end: Pt, r: number, segments = 12, top = r) {
    const a = new T.Vector3(...start);
    const axis = new T.Vector3(...end).sub(a);
    const h = axis.length();
    const spin = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize());
    this.add(
      stock,
      new T.CylinderGeometry(top, r, h, segments)
        .translate(0, h / 2, 0)
        .applyQuaternion(spin)
        .translate(...start),
    );
  }
  plate(
    at: Pt,
    w: number,
    h: number,
    tile: Tile,
    flat = false,
    stock: Stock = [0xffffff, 0.61, 0.03],
  ) {
    const g = new T.PlaneGeometry(w, h, Math.max(1, Math.ceil(w / 0.49)));
    if (flat) g.rotateX(-Math.PI / 2);
    this.add(stock, g.translate(...at), tile);
  }
  shadow(x: number, z: number, w: number, d: number, strength = 0.58, h = 0, round = false) {
    this.plate([x, h + 0.0019, z], w, d, [0, 0, 1, 1], true, [
      0xffffff,
      0.1,
      round ? 1 : 0,
      0,
      strength,
    ]);
  }
  wallShadow(x: number, w: number, h: number, strength = 0.57) {
    this.plate([x, h / 2, 0.022], w, h, [0, 0, 1, 1], false, [0xffffff, 0.1, 0, 0, strength]);
  }
  bake(
    ctx: Pick<VehicleContext, 'bag'>,
    root: T.Group,
    material: T.Material,
    name: string,
    angles?: number[],
  ) {
    if (!this.indices.length) return;
    const g = ctx.bag.track(new T.BufferGeometry());
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new T.Uint8BufferAttribute(this.c, 4, true));
    g.setAttribute('coat', new T.Float32BufferAttribute(this.finish, 4));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    if (this.soffit) g.setAttribute('joinery', new T.Float32BufferAttribute(this.joinery, 4));
    g.setIndex(this.indices);
    const mesh = angles
      ? ctx.bag.track(new T.InstancedMesh(g, material, angles.length))
      : new T.Mesh(g, material);
    if (angles && mesh instanceof T.InstancedMesh) {
      for (const [i, a] of angles.entries()) mesh.setMatrixAt(i, new T.Matrix4().makeRotationY(-a));
      mesh.computeBoundingSphere();
    }
    mesh.name = this.flat ? name : 'Nadir · ' + name;
    mesh.receiveShadow = mesh.castShadow = !material.transparent;
    if (material.transparent) mesh.renderOrder = -6;
    root.add(mesh);
    return mesh;
  }
}

export const iron: Stock = [0x252e31, 0.354, 0.69];
export const charcoal: Stock = [0x101a20, 0.75, 0.02];
export const enamel: Stock = [0x143838, 0.266, 0.234];
export const garnet: Stock = [0x962c22, 0.316, 0.32];
export const chalk: Stock = [0xe5dec8, 0.81, 0.023, 2];
export const flax: Stock = [0xa08467, 0.85, 0, 2];
export const opal: Stock = [0xffdfa8, 0.39, 0.03, 0, 3.26];
export const warm: Stock = [0xffcb85, 0.48, 0.03, 0, 1.72];
export const copper: Stock = [0x985634, 0.32, 0.63];
export const ebony: Stock = [0x36231e, 0.415, 0.05, 1];
export const slate: Stock = [0x384248, 0.64, 0.05, 4];
export const ivory: Stock = [0xeee3c8, 0.38, 0.06, 4];

export function tint(stock: Stock, tone: number): Stock {
  return [
    new T.Color(stock[0]).multiplyScalar(tone).getHex(),
    stock[1],
    stock[2],
    stock[3] ?? 0,
    stock[4] ?? 0,
  ];
}

export class Joinery extends JoineryBase {
  hoop(
    stock: Stock,
    at: Pt,
    radius: number,
    r: number,
    flat = false,
    sweep = Math.PI * 2,
    start = 0,
  ) {
    const g = new T.TorusGeometry(
      radius,
      r,
      9,
      Math.max(28, Math.ceil(radius * 48)),
      sweep,
    ).rotateZ(start);
    if (flat) g.rotateX(-Math.PI / 2);
    this.add(stock, g.translate(...at));
  }
  disc(stock: Stock, at: Pt, radius: number, depth: number, flat = true, top = radius) {
    const g = new T.CylinderGeometry(top, radius, depth, radius > 0.42 ? 64 : 32);
    if (!flat) g.rotateX(Math.PI / 2);
    this.add(stock, g.translate(...at));
  }
  bead(stock: Stock, at: Pt, size: Pt, angle = 0) {
    this.add(
      stock,
      new T.SphereGeometry(1, 24, 16)
        .scale(...size)
        .rotateZ(angle)
        .translate(...at),
    );
  }
  curve(stock: Stock, points: Pt[], radius: number, closed = false) {
    const c = new T.CatmullRomCurve3(
      points.map((p) => new T.Vector3(...p)),
      closed,
    );
    this.add(stock, new T.TubeGeometry(c, Math.max(24, points.length * 3), radius, 8, closed));
  }
  profile(stock: Stock, at: Pt, points: readonly (readonly [number, number])[]) {
    const g = new T.LatheGeometry(
      points.map(([r, h]) => new T.Vector2(r, h)),
      40,
    );
    this.add(stock, g.translate(...at));
  }
}

export function panel(
  stock: Stock,
  k: Joinery,
  face: T.Shape,
  depth: number,
  z: number,
  edge = 0.006,
) {
  const g = new T.ExtrudeGeometry(face, {
    depth,
    bevelEnabled: edge > 0,
    bevelSize: edge,
    bevelThickness: edge,
    bevelSegments: 2,
    curveSegments: 28,
  });
  k.add(stock, g.translate(0, 0, z));
}
