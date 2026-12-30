import * as T from 'three/webgpu';
import { lathed, type Kit, type Stock } from './promenade-furniture-kit';

const linen: Stock = [0x395c56, 0.768, 0.014, 2];
const piping: Stock = [0x937755, 0.617, 0.022, 2];
export const bolster = { x: 1.516, z: 0.761 };

export function lumbar(b: Kit, x: number, stock: Stock) {
  const loosened = x < -1;
  const end = [
    [0, 0.39],
    [0.43, 0.389],
    [0.72, 0.383],
    [0.85, 0.376],
    [0.918, 0.369],
    [0.94, 0.368],
    [0.966, 0.365],
    [0.955, 0.362],
    [0.954, 0.36],
    [0.971, 0.353],
    [0.986, 0.318],
    [1, 0.233],
    [1.016, 0.124],
  ] as const;
  const left = end.map(([r, t]): [number, number] => [r, -t]);
  const form = lathed(
    [...left, [1.02, 0], ...end.toReversed().map(([r, t]): [number, number] => [r, t])],
    26,
  );
  const p = form.getAttribute('position'),
    uv = form.getAttribute('uv');
  const density = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const r = p.getY(i),
      u = p.getX(i),
      v = p.getZ(i);
    const tension = 0.999 + 0.013 * Math.sin(x * 5.1 + r * 10.65) * Math.cos(v * 4.73);
    const profile =
      Math.max(0, 1 - (r / 0.362) ** 2) * (loosened ? 0.02 : x > 0 && x < 1 ? 0.015 : 0.017);
    const contact = (profile - 0.002) * T.MathUtils.smoothstep(u, 0.26, 1);
    p.setXYZ(
      i,
      r,
      -0.111 * u * tension * (1.166 - 0.163 * u * u) + contact,
      0.088 * v * tension * (1.156 - 0.157 * v * v),
    );
    uv.setXY(i, r / 0.263, uv.getX(i) * 2);
    const crease = T.MathUtils.smoothstep(Math.abs(Math.abs(r) - 0.361), 0.001, 0.005);
    density[i] =
      (0.556 + 0.444 * crease) * (0.618 + 0.382 * T.MathUtils.smoothstep(v, -0.66, 0.429));
  }
  form.setAttribute('thread', new T.BufferAttribute(density, 1));
  form.computeVertexNormals();
  const n = form.getAttribute('normal');
  const a = new T.Vector3(),
    bNormal = new T.Vector3();
  const rim = left.length * 2 + 1;
  for (let i = 0; i < rim; i++) {
    const j = p.count - rim + i;
    a.fromBufferAttribute(n, i).add(bNormal.fromBufferAttribute(n, j)).normalize();
    n.setXYZ(i, a.x, a.y, a.z);
    n.setXYZ(j, a.x, a.y, a.z);
  }
  b.add(
    stock,
    form
      .rotateX(loosened ? 0.209 : 0.09)
      .rotateY(loosened ? 0.158 : x > 1 ? 0.102 : x < 0 ? -0.019 : 0.046)
      .translate(
        x + (loosened ? 0.027 : x > 1 ? -0.023 : -0.009),
        loosened ? 0.609 : 0.611,
        loosened ? 0.632 : x > 1 ? 0.606 : 0.571,
      ),
  );
}

function section(u: number, v: number, side: number) {
  const w = Math.max(0, 1 - u * u),
    h = Math.max(0, 1 - v * v);
  const tuck =
    0.009 * Math.cos(u * 19 + v * 4) * Math.exp(-h * 5) +
    0.0087 * Math.sin(v * 14 + u * 5) * Math.exp(-w * 4);
  const loft = 0.119 * (w * h) ** 0.55;
  function fold(a: number, b: number) {
    return Math.exp(-a * a - b * b);
  }
  const pleat =
    0.041 * fold((u - 0.42 + 0.127 * v) * 9.2, (v + 0.69) * 3.5) +
    0.026 * fold((u + 0.133 + 0.34 * v) * 6.24, (v + 0.91) * 5) +
    0.017 * fold((v - 0.44 + 0.298 * u) * 9, (u + 0.74) * 5.2) +
    0.015 * fold((u - 0.126 - 0.21 * v) * 10, (v - 0.926) * 3.34);
  const base = 0.003 + loft + (tuck * 1.35 - pleat) * (w * h) ** 0.203;
  const curl = fold((u - 0.59) * 3.84, (v - 0.84) * 4.9);
  const upper = T.MathUtils.smoothstep(v, -0.48, 1);
  const heel = 1 - T.MathUtils.smoothstep(v, -0.93, 0.17);
  const set = 0.718 + 0.225 * v - 0.051 * u - 0.017 * w * h - 0.029 * curl - 0.009 * upper * w;
  const hem = 0.483 + 0.016 * T.MathUtils.smoothstep(u, -0.64, 0.61) + 0.002 * u ** 6;
  const loaded = hem + (v + 1) * (0.078 + 0.147 * T.MathUtils.smoothstep(v, -1, -0.47));
  return new T.Vector3(
    bolster.x + 0.231 * u * (1 - 0.131 * h) + 0.095 * v - 0.016 * curl,
    T.MathUtils.lerp(set, loaded, heel),
    bolster.z - 0.161 * v - 0.036 * u + side * base - upper * 0.091 + 0.031 * curl,
  );
}

export function cushion(b: Kit) {
  const geo = new T.BoxGeometry(2, 2, 2, 32, 32, 1);
  const pos = geo.getAttribute('position'),
    uv = geo.getAttribute('uv');
  const tint = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i),
      v = pos.getY(i),
      side = pos.getZ(i);
    const p = section(u, v, side);
    pos.setXYZ(i, ...p.toArray());
    uv.setXY(i, (u + v) * 0.88, (u - v) * 0.88);
    const roll = 1 - Math.max(Math.abs(u), Math.abs(v));
    const pressure = T.MathUtils.smoothstep(Math.abs(u - 0.42 + 0.127 * v), 0.018, 0.127);
    tint[i] =
      (0.76 + 0.24 * T.MathUtils.smoothstep(roll, 0, 0.166)) *
      (0.62 + 0.38 * T.MathUtils.smoothstep(v, -0.98, -0.46)) *
      (1 - 0.34 * (1 - pressure) * Math.exp(-(((v + 0.69) * 3.5) ** 2)));
  }
  geo.setAttribute('thread', new T.BufferAttribute(tint, 1));
  geo.computeVertexNormals();
  b.add(linen, geo);
  const edge: T.Vector3[] = [];
  for (const side of [1, -1]) {
    for (let i = 0; i < 20; i++) edge.push(section(side * (i * 0.1 - 1), -side, 0));
    for (let i = 0; i < 20; i++) edge.push(section(side, side * (i * 0.1 - 1), 0));
  }
  b.add(piping, new T.TubeGeometry(new T.CatmullRomCurve3(edge, true), 96, 0.0038, 7, true));
}
