import * as T from 'three/webgpu';
import type { VehicleContext } from '../index';

export type Panel = { n: number; m: number; xyz: Float32Array };
type Fabric = 'cotton' | 'wool' | 'ticking';
type Tailor = (g: T.BufferGeometry, fabric: Fabric) => void;
export function decodeLinen(data: Int16Array) {
  let offset = 0;
  const panels: Panel[] = [];
  for (let i = 0; i < 4; i++) {
    const code = data[offset++]!,
      n = data[offset++]!,
      m = data[offset++]!;
    const end = offset + n * m * 3;
    if (code !== i + 1 || n < 4 || m < 4 || n > 160 || m > 160 || end > data.length) return;
    const xyz = new Float32Array(n * m * 3);
    for (let j = 0; j < xyz.length; j += 3) {
      xyz[j] = data[offset + j]! * 0.0001;
      xyz[j + 1] = data[offset + j + 2]! * 0.0001;
      xyz[j + 2] = -data[offset + j + 1]! * 0.0001;
    }
    panels.push({ n, m, xyz });
    offset = end;
  }
  return offset === data.length ? panels : undefined;
}
function sew(panel: Panel, reverse: boolean, kind: Fabric) {
  const { n, m, xyz } = panel;
  const count = n * m;
  const g = new T.BufferGeometry();
  const colors = new Float32Array(count * 3),
    uv = new Float32Array(count * 2);
  const indices: number[] = [];
  g.setAttribute('position', new T.BufferAttribute(xyz.slice(), 3));
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const k = i * m + j;
      uv[k * 2] = 0.043 * i;
      uv[k * 2 + 1] = 0.043 * j;
      if (i === n - 1 || j === m - 1) continue;
      if (reverse) indices.push(k, k + 1, k + m, k + m, k + 1, k + m + 1);
      else indices.push(k, k + m, k + 1, k + m, k + m + 1, k + 1);
    }
  g.setIndex(indices);
  g.computeVertexNormals();
  const normals = g.getAttribute('normal');
  const pos = g.getAttribute('position');
  const v = new T.Vector3(),
    normal = new T.Vector3(),
    a = new T.Vector3();
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const k = i * m + j;
      const edge = Math.min(i, j, n - i - 1, m - j - 1);
      normal.fromBufferAttribute(normals, k);
      v.fromBufferAttribute(pos, k);
      let crease = 0;
      for (const step of [-4, -1, 1, 4]) {
        if (i + step >= 0 && i + step < n)
          crease += Math.max(
            0,
            a
              .fromBufferAttribute(pos, k + m * step)
              .sub(v)
              .normalize()
              .dot(normal),
          );
        if (j + step >= 0 && j + step < m)
          crease += Math.max(
            0,
            a
              .fromBufferAttribute(pos, k + step)
              .sub(v)
              .normalize()
              .dot(normal),
          );
      }
      const seam = edge === 0 ? 0.52 : edge === 1 ? 1.16 : edge === 2 ? 0.81 : 1;
      const selvedge = kind === 'wool' && [3, 5, m - 4, m - 6].includes(j) ? 1.36 : 1;
      const occlusion = 1 / (1 + 0.385 * crease);
      const contact =
        kind === 'cotton'
          ? 0.72 + 0.28 * T.MathUtils.smoothstep(Math.abs(v.z + 0.13), 0.18, 0.39)
          : 1;
      const value = seam * selvedge * occlusion * contact;
      colors.fill(value, k * 3, k * 3 + 3);
    }
  g.setAttribute('color', new T.BufferAttribute(colors, 3));
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  return g;
}

function piping(
  top: T.BufferGeometry,
  base: T.BufferGeometry | undefined,
  n: number,
  m: number,
  d: number,
) {
  const topPos = top.getAttribute('position');
  const normals = top.getAttribute('normal');
  const bottom = base?.getAttribute('position');
  const edge: number[] = [];
  for (let i = 0; i < n - 1; i++) edge.push(i * m);
  for (let j = 0; j < m - 1; j++) edge.push((n - 1) * m + j);
  for (let i = n - 1; i > 0; i--) edge.push(i * m + m - 1);
  for (let j = m - 1; j > 0; j--) edge.push(j);
  const g = new T.PlaneGeometry(1, 1, edge.length, 3);
  const p = g.getAttribute('position'),
    uv = g.getAttribute('uv');
  const colors = new Float32Array(p.count * 3);
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3();
  const stride = edge.length + 1;
  for (let i = 0; i < stride; i++) {
    const k = edge[i % edge.length]!;
    a.fromBufferAttribute(topPos, k);
    if (bottom) b.fromBufferAttribute(bottom, k);
    else b.copy(a).addScaledVector(c.fromBufferAttribute(normals, k), -d);
    const out = c
      .fromBufferAttribute(topPos, edge[(i + 1) % edge.length]!)
      .sub(a)
      .normalize()
      .cross(new T.Vector3().fromBufferAttribute(normals, k))
      .normalize();
    for (let j = 0; j < 4; j++) {
      const l = i + j * stride;
      const v = a
        .clone()
        .lerp(b, j / 3)
        .addScaledVector(out, j === 0 || j === 3 ? 0 : 0.0035);
      p.setXYZ(l, v.x, v.y, v.z);
      uv.setXY(l, i * 0.057, j * 0.023);
      colors.fill([0.86, 1.14, 0.78, 0.43][j]!, l * 3, l * 3 + 3);
    }
  }
  g.setAttribute('color', new T.BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

export function madeBed(panels: Panel[], add: Tailor) {
  for (const [i, kind] of (['cotton', 'wool'] as const).entries()) {
    const panel = panels[i]!;
    const face = sew(panel, false, kind);
    const edge = piping(face, undefined, panel.n, panel.m, i ? 0.012 : 0.022);
    add(face, kind);
    add(edge, kind);
  }
  pillows(panels, add, false);
}
export function pillows(panels: Panel[], add: Tailor, orbital: boolean) {
  const panel = panels[2]!;
  const face = sew(panel, false, 'ticking'),
    back = sew(panels[3]!, true, 'ticking');
  const edging = piping(face, back, panel.n, panel.m, 0.003);
  for (const side of orbital ? [0] : [-1, 1]) {
    for (const g of [face, back, edging]) {
      const p = g.clone();
      if (!orbital)
        p.rotateX(-0.035 + side * 0.012)
          .rotateY(side * 0.041)
          .translate(side * 0.35, 0.099, 1.144 + side * 0.01);
      add(p, 'ticking');
    }
  }
  for (const g of [face, back, edging]) g.dispose();
}

export function loadLinen(ctx: Pick<VehicleContext, 'bag'>, place: (panels: Panel[]) => void) {
  if (import.meta.env.SSR) return;
  const abort = new AbortController();
  ctx.bag.add(() => abort.abort());
  async function load() {
    const response = await fetch(new URL('./linen.bin', import.meta.url), { signal: abort.signal });
    if (!response.ok || !response.body) return;
    const raw = await new Response(
      response.body.pipeThrough(new DecompressionStream('gzip')),
    ).arrayBuffer();
    if (ctx.bag.isDisposed || raw.byteLength % 2) return;
    const values = decodeLinen(new Int16Array(raw));
    if (values) place(values);
  }
  void load().catch(() => undefined);
}
