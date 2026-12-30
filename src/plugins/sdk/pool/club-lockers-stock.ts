import * as T from 'three/webgpu';

function profile() {
  const normals: number[] = [],
    index: number[] = [];
  function face(sign: number, a: number, b: number, c: number, d?: number) {
    if (sign > 0) index.push(a, b, c);
    else index.push(a, c, b);
    if (d !== undefined) face(sign, a, c, d);
  }
  for (let corner = 0; corner < 8; corner++) {
    const dir = (axis: number) => (corner & (1 << axis) ? 1 : -1);
    const first = corner * 3;
    face(dir(0) * dir(1) * dir(2), first, first + 1, first + 2);
    for (let i = 0; i < 3; i++) {
      normals.push(i === 0 ? dir(0) : 0, i === 1 ? dir(1) : 0, i === 2 ? dir(2) : 0);
      const j = (i + 1) % 3,
        k = (i + 2) % 3;
      const next = (axis: number) => first + 3 * (1 << axis);
      if (dir(j) < 0 && dir(k) < 0)
        face(dir(i), first + i, next(j) + i, next(j) + next(k) - first + i, next(k) + i);
      if (dir(i) < 0) face(-dir(j) * dir(k), first + j, next(i) + j, next(i) + k, first + k);
    }
  }
  return { normals, index };
}
const stock = profile();

export function bevel(w: number, h: number, d: number, r: number) {
  const a = Math.min(r, w * 0.46, h * 0.46, d * 0.46);
  const pos: number[] = [],
    uv: number[] = [];
  for (let i = 0; i < 8; i++) {
    for (let axis = 0; axis < 3; axis++) {
      const x = (i & 1 ? 1 : -1) * (w * 0.5 - (axis === 0 ? 0 : a));
      const y = (i & 2 ? 1 : -1) * (h * 0.5 - (axis === 1 ? 0 : a));
      const z = (i & 4 ? 1 : -1) * (d * 0.5 - (axis === 2 ? 0 : a));
      pos.push(x, y, z);
      uv.push(axis === 0 ? z : x, axis === 1 ? z : y);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(stock.normals, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(stock.index);
  return g;
}
