import { MathUtils, Triangle, Vector3 } from 'three/webgpu';
import type { Panel } from '@/plugins/sdk/deck/linen';

const reach = 0.067;
const cell = (v: number) => Math.floor(v / reach);
const key = (x: number, y: number, z: number) => cell(x) + 64 * cell(y) + 4096 * cell(z);
const neighbors: number[] = [];
for (let x = -1; x <= 1; x++)
  for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) neighbors.push(x + 64 * y + 4096 * z);

function nearest({ xyz }: Panel) {
  const cells = new Map<number, number[]>();
  for (let i = 0; i < xyz.length; i += 3) {
    const id = key(xyz[i]!, xyz[i + 1]!, xyz[i + 2]!);
    const set = cells.get(id);
    if (set) set.push(i);
    else cells.set(id, [i]);
  }
  return (x: number, y: number, z: number) => {
    const id = key(x, y, z);
    let best = -1,
      distance = reach * reach;
    for (const offset of neighbors) {
      const points = cells.get(id + offset);
      if (!points) continue;
      for (const i of points) {
        const d = (x - xyz[i]!) ** 2 + (y - xyz[i + 1]!) ** 2 + (z - xyz[i + 2]!) ** 2;
        if (d < distance) {
          best = i;
          distance = d;
        }
      }
    }
    return { best, distance };
  };
}

export function contacts(wool: Panel) {
  const find = nearest(wool);
  return (x: number, y: number, z: number) => {
    const { distance } = find(x, y, z);
    return 0.39 + 0.61 * MathUtils.smoothstep(Math.sqrt(distance), 0.012, reach);
  };
}

function support(panel: Panel) {
  const { xyz, n, m } = panel;
  const seed = nearest(panel);
  const tri = new Triangle();
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3(),
    d = new Vector3();
  const hit = new Vector3();
  const patches = [0, -1, -m, -m - 1];
  return (point: Vector3, out: Vector3) => {
    const { best } = seed(point.x, point.y, point.z);
    if (best < 0) return 0;
    let shortest = Infinity;
    function project() {
      tri.closestPointToPoint(point, hit);
      const ds = hit.distanceToSquared(point);
      if (ds < shortest) {
        shortest = ds;
        out.copy(hit);
      }
    }
    for (const step of patches) {
      const i = best / 3 + step;
      if (i < 0 || i >= (n - 1) * m || i % m === m - 1) continue;
      a.fromArray(xyz, 3 * i);
      b.fromArray(xyz, 3 * (i + m));
      c.fromArray(xyz, 3 * (i + 1));
      d.fromArray(xyz, 3 * (i + m + 1));
      tri.set(a, b, c);
      project();
      tri.set(b, d, c);
      project();
    }
    return Math.sqrt(shortest);
  };
}

function redistribute(xyz: Float32Array, m: number) {
  const count = Math.min(14, xyz.length / (3 * m));
  const points = Array.from({ length: count }, () => new Vector3());
  const distances = new Float32Array(count);
  const q = new Vector3();
  for (let j = 0; j < m; j++) {
    for (let i = 0; i < count; i++) {
      points[i]!.fromArray(xyz, (i * m + j) * 3);
      if (i) distances[i] = distances[i - 1]! + points[i - 1]!.distanceTo(points[i]!);
    }
    let index = 1;
    for (let i = 1; i < count - 1; i++) {
      const at = (distances[count - 1]! * i) / (count - 1);
      while (index < count - 1 && distances[index]! < at) index++;
      const t =
        (at - distances[index - 1]!) /
        Math.max(0.000001, distances[index]! - distances[index - 1]!);
      q.lerpVectors(points[index - 1]!, points[index]!, t).toArray(xyz, (i * m + j) * 3);
    }
  }
}

function finishWelt(xyz: Float32Array, m: number) {
  const prev = new Vector3(),
    line = new Vector3(),
    edge = new Vector3();
  for (let i = 3 * (m - 1); i < xyz.length; i += 3 * m) {
    prev.fromArray(xyz, i - 3);
    edge.fromArray(xyz, i);
    const ease = MathUtils.smoothstep(edge.z - prev.z, -0.012, -0.004);
    if (ease === 0) continue;
    line
      .fromArray(xyz, i - 12)
      .sub(prev)
      .multiplyScalar(-1 / 3)
      .add(prev);
    edge.lerp(line, ease).toArray(xyz, i);
  }
}

export function fitThrow(cotton: Panel, wool: Panel) {
  const supportAt = support(cotton);
  const { n, m } = wool;
  const xyz = wool.xyz.slice();
  redistribute(xyz, m);
  finishWelt(xyz, m);
  const point = new Vector3(),
    hit = new Vector3();
  for (let i = 0; i < xyz.length; i += 3) {
    point.fromArray(xyz, i);
    const weight = MathUtils.smoothstep(point.y, -0.21, -0.091);
    if (!weight) continue;
    const distance = supportAt(point, hit);
    if (distance < 0.001) continue;
    const col = (i / 3) % m;
    const body = MathUtils.smoothstep(Math.min(col, m - 1 - col), 2, 13);
    const lift = MathUtils.clamp(
      (distance - 0.014) * (0.088 + 0.213 * body),
      0,
      0.0028 + 0.004 * body,
    );
    const selvedge = 0.0019 * (1 - MathUtils.smoothstep(Math.floor(i / (3 * m)), 3, 7));
    const contact = 0.01315 + lift + selvedge;
    point.lerp(hit, weight * (1 - contact / distance));
    point.toArray(xyz, i);
  }
  return { n, m, xyz };
}
