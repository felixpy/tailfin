import { BufferGeometry, Color, Float32BufferAttribute, Matrix4, Vector3 } from 'three/webgpu';
import type { Point, ShipContext } from './spec';
import type { Coatings } from './sky-gate-finish';
import { type Works, ivory, turn } from './sky-gate-works';
import type { Route } from './sky-gate-walks';
import { azimuth, grafts, nurseryScale, shrub, stem, trunkSides } from './sky-gate-botany';
import { proximity } from './proximity';

const corner = [
  [-1, -1, 1, 0],
  [-1, -1, 0, 1],
  [-1, 1, 0, -1],
  [-1, 1, 1, 0],
  [1, 1, -1, 0],
  [1, 1, 0, -1],
  [1, -1, 0, 1],
  [1, -1, -1, 0],
] as const;
const ring = [0, 1, 2, 3, 4, 5, 6, 7, 0];
export function retainingWall(
  w: Works,
  run: readonly number[],
  at: Route,
  grade: (u: number) => number,
) {
  const lining = [
    [0.023, 0.007, 0x544539],
    [0.023, 0.091, 0xc09c68],
    [0.013, 0.107, 0x78674e],
    [0, 0.11, 0x594d43],
  ] as const;
  w.skin(
    'trim',
    (_, i) => lining[i]![2],
    run,
    [0, 1, 2, 3],
    (u, i) => at(u, lining[i]![1], lining[i]![0]),
  );
  const stations = run.map((_, i) => i);
  const course = w.course(stations, (i) => at(run[i]!, 0, 0));
  const length = course(run.length - 1);
  const panels = Math.max(1, Math.round(length / 1.23));
  w.skin(
    'paving',
    (_, i) => [0xad8e66, 0xe3d2b4, 0xf1e4cb, 0xa28b6a][i]!,
    stations,
    [0, 1, 2, 3],
    (u, i) => {
      const step = run[u]!,
        h = grade(step);
      return at(step, [0.11, 0.19, h - 0.063, h + 0.013][i]!, 0);
    },
    (u, i) => [(1248 * panels * course(u)) / length, -912 * (10 + i / 3)],
  );
  const rim = [
    [0, 0.013, 0x75634e],
    [-0.023, 0.019, 0xc2a986],
    [-0.023, 0.07, 0xf1e2c5],
    [-0.011, 0.085, ivory],
    [0.154, 0.085, ivory],
    [0.17, 0.073, 0xe1cca6],
    [0.17, -0.015, 0x705642],
  ] as const;
  w.skin(
    'ceramic',
    (_, i) => rim[i]![2],
    run,
    rim.map((_, i) => i),
    (u, i) => at(u, grade(u) + rim[i]![1], rim[i]![0]),
  );
  if (run[0] !== run.at(-1)) {
    const ends = [...rim.slice(0, 6), [0.17, 0], [0, 0], rim[0]] as const;
    for (const u of [run[0]!, run.at(-1)!]) {
      w.skin(
        'ceramic',
        0xe3d0ab,
        ends.map((_, i) => i),
        [0, 1],
        (i, face) => {
          const [d, h] = ends[i]!;
          return at(u, grade(u) + (face ? h : 0.042), face ? d : 0.074);
        },
      );
    }
  }
}

export function parterre(
  w: Works,
  at: Route,
  length: number,
  radius: number,
  canopy: number,
  seed: number,
) {
  const cornerCut = Math.min(1.45, 0.6 * radius);
  const rim = (i: number, d: number, h: number): Point => {
    const [u, v, a, b] = corner[i]!;
    return at((length - d) * u + cornerCut * a, h, (radius - d) * v + cornerCut * b);
  };
  retainingWall(
    w,
    ring,
    (i, h, d) => rim(i, d, h),
    () => 0.65,
  );
  const centre = at(0, 0.64, 0);
  w.skin('paving', 0x493a26, ring, [0, 1], (i, t) => (t ? rim(i, 0.154, 0.65) : centre));
  for (const { u, d, r, h, key, blossom } of planting(length, radius, canopy, seed))
    shrub(w, at(u, 0.61, d), r, h, key, blossom);
}

export function* planting(length: number, radius: number, canopy: number, seed: number) {
  const count = Math.max(3, Math.round((2 * length) / Math.max(7, canopy * 0.52)));
  const pitch = (2 * (length - Math.min(radius, 2.1))) / count;
  for (let i = 0; i < count; i++) {
    const h = 0.72 + 0.24 * Math.sin(seed + i * 1.24);
    const tall = i % 2 === 0;
    const u = (i - (count - 1) * 0.5) * pitch;
    const d = radius * 0.33 * Math.cos(i * 1.83 + seed);
    const r = tall ? canopy * (0.29 + h * 0.19) : Math.min(1.35 * radius, canopy * 0.32);
    yield {
      u,
      d,
      r,
      h: tall ? h * canopy : Math.min(4.5, canopy * 0.38) * h,
      key: seed + i * 3559,
      blossom: !tall && i % 3 === 1,
    };
    if (radius > 1.15 || i === count - 1) continue;
    const centre = u + pitch * (0.52 + 0.079 * Math.cos(i + seed));
    for (const side of [-1, 1]) {
      const f = Math.sin(i * 5.17 + side + seed);
      yield {
        u: centre + side * 0.58,
        d: -side * 0.19,
        r: 0.93 + 0.13 * f,
        h: 1.09 + 0.33 * f,
        key: seed + i * 7297 + side * 289,
        blossom: i % 5 === 0 && side === 1,
      };
    }
  }
}

const outline = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
] as const;
const limbs = grafts.slice(1);
const stride = trunkSides + 1;
const angle = turn / trunkSides;
const girth = (y: number) => 0.342 - y * 0.046 - Math.max(0, y - 3.55) * 0.063;

function branchSurface() {
  const p: number[] = [],
    hues: number[] = [],
    st: number[] = [],
    index: number[] = [];
  const vertex = (x: number, y: number, z: number, u: number, v: number, shade: number) => {
    const j = p.length / 3;
    p.push(x, y, z);
    const c = new Color(0x62452f).multiplyScalar(shade);
    hues.push(c.r, c.g, c.b);
    st.push(u, -21 - v);
    return j;
  };
  const quad = (a: number, b: number, c: number, d: number) => index.push(a, b, d, b, c, d);
  for (const [j, y] of stem.entries()) {
    const leader = Math.min(1, Math.max(0, (y - 3.32) / 0.78));
    for (let i = 0; i <= trunkSides; i++) {
      const socket = limbs.find(([a, b]) => Math.abs(i - a) <= 1 && Math.abs(j - b) <= 1);
      const du = socket ? i - socket[0] : 0,
        dv = socket ? j - socket[1] : 0;
      const trim = Math.abs(du * dv);
      const a = angle * (i - trim * du * 0.27) + 0.041 * Math.sin(y * 2.86);
      const h = y - dv * trim * 0.057;
      const fold = Math.sin(5 * a + 0.91 * h) + 0.41 * Math.sin(3 * a - h);
      const flare = Math.exp(-5.7 * h) * (0.033 + 0.106 * Math.max(0, fold));
      const swell = socket ? 0.009 + 0.024 * Math.abs(du) - 0.017 * dv : 0;
      const r = girth(h) + flare + (0.011 * fold + swell) * (1 - leader);
      const x =
        0.017 * Math.sin(2.71 * h) * (1 - leader) + (leader * grafts[0][2] * (h - 1.68)) / 2.242;
      const z = 0.018 * Math.sin(3.89 * h) * (1 - leader);
      const shade = (1 - 0.41 * Math.exp(-3.3 * h)) * (1 + 0.09 * fold - 0.38 * Math.max(0, dv));
      vertex(x + Math.cos(a) * r, h, z + Math.sin(a) * r, (a / turn) * 1.235, h, shade);
      if (
        j === 0 ||
        i === 0 ||
        limbs.some(([slot, level]) => i >= slot && i <= slot + 1 && j >= level && j <= level + 1)
      )
        continue;
      const id = j * stride + i;
      quad(id - stride - 1, id - 1, id, id - stride);
    }
  }
  for (const [slot, level, reach, drift] of limbs) {
    let last = outline.map(([i, j]) => (level + j) * stride + slot + i);
    const yaw = angle * slot;
    const base = stem[level]!;
    const shoulder = girth(base);
    const neck = 0.96 + 0.17 * Math.sin(slot);
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    const join = 1.89,
      slope = reach / 2.242;
    const arc = (h: number) => {
      if (h >= join) return slope * (h + 0.27);
      const t = h / join,
        r = 1 - t;
      const at = shoulder + 0.088,
        end = slope * (join + 0.27);
      const departure = 0.55 + 0.25 * reach;
      return at + (end - at) * t * t * (1 + 2 * r) + h * r * (departure * r - slope * t);
    };
    const sweep = (h: number) => drift * 0.93 * Math.sin(Math.PI * Math.min(1, h / join)) ** 2;
    const path = [
      [0.051, 0.123],
      [0.146, 0.115],
      [0.293, 0.098],
      [0.482, 0.087],
      [0.696, 0.084],
      [0.933, 0.079],
      [1.178, 0.077],
      [1.434, 0.075],
      [1.679, 0.072],
      [1.971, 0.067],
      [2.286, 0.037],
      [2.588, 0.006],
    ] as const;
    for (const [j, [y, radius]] of path.entries()) {
      const distance = arc(y),
        lean = sweep(y);
      const roll = Math.atan((sweep(y + 0.01) - sweep(y - 0.01)) * 50);
      const pitch = Math.min(
        0.26 + 2.51 * y,
        Math.atan2(0.02 / Math.cos(roll), arc(y + 0.01) - arc(y - 0.01)),
      );
      const next = last.map((_, k) => {
        const a = (k * turn) / last.length,
          q = Math.sin(a);
        const r = radius * neck * (1 + 0.067 * Math.sin(3 * a + 3 * y));
        const side = Math.cos(a) * r;
        const lift = q * r * (j < 2 ? 1.28 : 1);
        const along = distance - Math.sin(pitch) * lift;
        const rise = Math.cos(pitch) * lift;
        const shift = lean + Math.cos(roll) * side + Math.sin(roll) * rise;
        const h = y + base + Math.cos(roll) * rise - Math.sin(roll) * side;
        const tint = 1 - Math.max(0, q) * Math.exp(-3.3 * y) * 0.64 - 0.12 * Math.max(0, -q);
        const around = (Math.abs(k - 4) * 0.5 - 1) * radius * neck;
        return vertex(
          c * along - s * shift,
          h,
          s * along + c * shift,
          (slot / trunkSides) * 1.235 + around * 0.706 + lean * 0.035,
          h + 0.31 * y,
          tint,
        );
      });
      for (let k = 0; k < last.length; k++) {
        const after = (k + 1) % last.length;
        quad(last[k]!, next[k]!, next[after]!, last[after]!);
      }
      last = next;
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(p, 3));
  g.setAttribute('color', new Float32BufferAttribute(hues, 3));
  g.setAttribute('uv', new Float32BufferAttribute(st, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

type Tree = { trunk: Point; tall: number; seed: number };

export function treeForks(ctx: ShipContext, paint: Coatings, banks: readonly Tree[][]) {
  const poses: Matrix4[] = [];
  for (const trees of banks)
    for (const { trunk, tall, seed } of trees) {
      if (tall <= 8) continue;
      poses.push(
        new Matrix4()
          .makeRotationY(-azimuth(seed))
          .scale(new Vector3().setScalar(nurseryScale(tall)))
          .setPosition(...trunk),
      );
    }
  const geometry = ctx.bag.track(branchSurface());
  return proximity(ctx, 'Sky Gate • boughs', geometry, paint.ashlar, poses, 76, 6);
}
