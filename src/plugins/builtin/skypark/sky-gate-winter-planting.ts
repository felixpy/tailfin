import {
  BufferGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  MathUtils,
  Mesh,
  type Node,
  Vector3,
} from 'three/webgpu';
import * as T from 'three/tsl';
import { proceduralBumpNormal } from '@/plugins/sdk/surface';
import { proximity } from './proximity';
import { apparent, bedShape, footprint, groundCover, treeGroups } from './sky-gate-winter-light';
import type { Coatings } from './sky-gate-finish';
import { Works, ivory, span, turn } from './sky-gate-works';
import type { Point, ShipContext } from './spec';

const stone = 0xe5d4b9;
const earth = 0x39271b;
const bronze = 0x9d7648;
const oak = 0x825135;
const soil = 0.475;
const { end, radius, axis, front } = bedShape;
const seat = 0.458;

const arc = span(0, Math.PI, 8);
const rim = [...arc, ...arc, 0].map((theta, j) => {
  const sign = j < arc.length || j === arc.length * 2 ? 1 : -1;
  return [sign, sign * Math.sin(theta), -sign * Math.cos(theta)] as const;
});
const outline = rim.map((_, i) => i);

const fade = (lo: number, hi: number) =>
  T.interleavedGradientNoise(T.screenCoordinate.xy)
    .greaterThanEqual(apparent.smoothstep(lo, hi))
    .select(1, 0);

function silhouettes(ctx: ShipContext, paint: Coatings) {
  const m = ctx.bag.track(paint.foliage.clone());
  const solid = T.uv().y.lessThan(-0.1);
  m.name = 'Sky Gate · winter garden mantles';
  m.colorNode = solid.select(T.vec4(0.83, 0.79, 0.73, 1), paint.foliage.colorNode as Node<'vec4'>);
  const stem = T.uv().x.greaterThan(3).and(T.uv().y.lessThan(0.214));
  const base = stem.select(apparent.smoothstep(11, 17), 0);
  const local = T.varying(T.positionGeometry);
  const lip = T.vec2(local.x.abs().sub(end).max(0), local.z.sub(axis)).length();
  const inside = lip.smoothstep(radius - 0.2, radius - 0.13).oneMinus();
  const clear = local.y.smoothstep(0.55, 0.71).max(inside);
  const face = T.normalViewGeometry.dot(T.positionViewDirection).abs().smoothstep(0.025, 0.157);
  const leaf = base
    .max(paint.foliage.opacityNode as Node<'float'>)
    .mul(clear)
    .mul(face);
  m.opacityNode = solid.select(T.float(1), leaf).mul(fade(211, 247));
  m.normalNode = solid.select(T.normalViewGeometry, paint.foliage.normalNode);
  const day = T.uniform(1).onRenderUpdate(() =>
    MathUtils.smoothstep(ctx.lighting.sunElevation, -7, 15),
  );
  const fill = T.mix(T.vec3(0.051, 0.036, 0.019), T.vec3(0.19), day);
  m.emissiveNode = solid.select(T.vertexColor().rgb.mul(fill), paint.foliage.emissiveNode);
  return m;
}
const shell = () => [0, -456] as const;

function tray(w: Works, fine: Works, style: number) {
  const sweep = (works: Works, profile: [number, number, number][]) =>
    works.skin(
      works === w ? 'foliage' : 'ashlar',
      (_, j) => profile[j]![2],
      works === w ? outline.filter((i) => (i % arc.length) % 2 === 0) : outline,
      profile.map((_, j) => j),
      (i, j) => {
        const [sign, u, v] = rim[i]!;
        const [y, setback] = profile[j]!;
        const r = radius - setback;
        return [sign * end + u * r, y, axis + v * r];
      },
      works === w ? shell : () => [-1248 * (style + 1), 0],
      true,
    );
  sweep(w, [
    [0, 0.071, 0x605041],
    [0.498, 0.028, stone],
  ]);
  sweep(w, [
    [soil, 0.028, earth],
    [soil, radius, 0x563b27],
  ]);
  sweep(fine, [
    [0, 0.055, 0x3d3127],
    [0.093, 0.049, 0x72604a],
    [0.115, 0.008, 0xcbbb9e],
    [0.505, 0.003, ivory],
    [0.519, -0.011, bronze],
    [0.533, -0.011, 0xe2bc84],
    [0.546, 0.003, stone],
    [0.546, 0.114, ivory],
    [soil + 0.014, 0.125, earth],
    [soil + 0.014, radius, 0x685340],
  ]);
}

function settee(w: Works, fine: Works, x: number) {
  const low = [
    [-0.31, 0, 0x3d2f20],
    [-0.37, 0.186, oak],
    [-0.533, 0.356, oak],
    [-0.532, 0.413, stone],
    [-0.018, 0.416, stone],
    [0.072, 0.727, ivory],
    [0.124, 0.538, stone],
  ] as const;
  w.skin(
    'foliage',
    (_, j) => low[j]![2],
    [-1, 1],
    low.map((_, j) => j),
    (s, j) => [x + 1.211 * s, low[j]![1], front + low[j]![0]],
    shell,
  );
  fine.block('ashlar', 0x433022, x, 0.174, front - 0.18, 2.47, 0.348, 0.39);
  fine.block('ashlar', oak, x, 0.27, front - 0.268, 2.59, 0.213, 0.536);
  fine.block('ashlar', 0xd9c3a1, x, 0.397, front - 0.254, 2.58, 0.078, 0.512);
  const pad = [
    [-0.556, 0.411, 0x8c6c48],
    [-0.556, 0.441, stone],
    [-0.537, seat, ivory],
    [-0.066, seat, stone],
    [-0.031, 0.454, 0x877457],
    [-0.032, 0.497, 0xc9b79a],
    [0.031, 0.737, ivory],
    [0.054, 0.757, ivory],
    [0.134, 0.757, stone],
    [0.143, 0.54, 0x947e5d],
  ] as const;
  for (const i of [-1, 0, 1]) {
    const p = (u: number, j: number): Point => {
      const [z, y] = pad[j]!;
      const bevel = Math.abs(u) === 1 ? 0.017 : 0;
      return [x + 0.861 * i + u * 0.427, y - bevel, front + z + bevel];
    };
    fine.skin(
      'ashlar',
      (_, j) => pad[j]![2],
      [-1, -0.955, 0.955, 1],
      pad.map((_, j) => j),
      p,
    );
    for (const side of [-1, 1]) {
      fine.skin('ashlar', 0xbfa886, [0, 1], [0, 1, 2, 3, 4], (u, j) =>
        u ? p(side, j) : [x + 0.861 * i + side * 0.427, 0.383, front + pad[j]![0]],
      );
      fine.skin('ashlar', 0xcab191, [0, 1], [5, 6, 7], (u, j) =>
        u ? p(side, j) : p(side, j === 7 ? 8 : 9),
      );
    }
  }
  for (let k = -19; k <= 19; k++) {
    const c = x + k * 0.064;
    fine.skin(
      'ashlar',
      (i) => (i === 0 || i === 3 ? 0x43291b : k % 3 ? 0xad7850 : 0x9a613e),
      [0, 1, 2, 3],
      [0.168, 0.374],
      (i, y) => [c + (i - 1.5) * 0.019, y, front - (i === 0 || i === 3 ? 0.535 : 0.549)],
    );
  }
  for (const s of [-1, 1]) {
    fine.block('ashlar', bronze, x + 1.311 * s, 0.312, front - 0.273, 0.043, 0.302, 0.568);
    fine.block('ashlar', oak, x + 1.311 * s, 0.464, front - 0.273, 0.058, 0.029, 0.574);
  }
}

type Twig = readonly [x: number, top: number, z: number, width: number, tilt: number];

function tree(
  w: Works,
  fine: Works,
  x: number,
  z: number,
  top: number,
  width: number,
  seed: number,
) {
  const narrow = width < 1;
  const canopy: Twig[] = narrow
    ? [
        [-0.44, 0.86, 0.28, 0.69, 0.47],
        [0.41, 0.91, 0.21, 0.66, -0.38],
        [0.14, 0.85, -0.38, 0.9, 1.22],
        [-0.16, 1, -0.08, 0.73, -0.22],
        [0.19, 0.77, 0.12, 1, -0.63],
      ]
    : [
        [-0.72, 0.78, -0.21, 0.66, -0.62],
        [-0.67, 0.87, 0.31, 0.67, 0.48],
        [-0.23, 0.96, 0.57, 0.89, 0.12],
        [0.15, 0.92, -0.56, 0.84, -0.21],
        [0.57, 0.86, -0.18, 0.76, 0.57],
        [0.63, 0.77, 0.27, 0.78, -0.49],
        [-0.09, 1, 0.01, 0.84, 0.76],
        [0.16, 0.83, 0.03, 0.87, -0.91],
      ];
  const colours = narrow
    ? [0x799444, 0x578245, 0x8aa25b]
    : seed === 1
      ? [0xb0b77b, 0xc2c887, 0x9cab73, 0x92a874]
      : [0x82974b, 0x99a856, 0xa4b25e, 0x679354];
  const height = top - soil;
  const grafted = !narrow && top > 4;
  const neck = grafted ? height * 0.17 : 0;
  const stemX = x + width * Math.sin(seed * 4.3) * 0.079;
  if (grafted) {
    for (const along of [false, true]) {
      w.skin(
        'foliage',
        0x593823,
        [-1, 1],
        [0, 1],
        (s, v) => {
          const r = height * 0.014 * s;
          return [x + (stemX - x) * v + (along ? r : 0), soil + neck * v, z + (along ? 0 : r)];
        },
        shell,
      );
    }
  }
  for (const [i, [reach, tip, depth, spread, yaw]] of canopy.entries()) {
    const a = yaw + Math.sin(seed + i * 2.1) * 0.18;
    const u = Math.cos(a) * spread * width;
    const d = Math.sin(a) * Math.min(width, 1.35) * spread;
    if (grafted) {
      const tangent = width * reach * 1.182;
      const drift = depth * Math.min(width, 1.59) * 1.182;
      const rise = height * (0.52 + 0.48 * tip) - neck;
      const offset = (i - 3.5) * 0.008;
      const thick = height * (i === 6 ? 0.017 : 0.0114);
      fine.skin(
        'ashlar',
        (_, v) => (v <= 0 ? 0x463425 : 0x59402a),
        span(0, turn, 5),
        [-0.255, -0.062, 0, 0.081, 0.163, 0.258],
        (angle, v) => {
          const reachAt =
            v < 0
              ? 0.011
              : v +
                Math.max(0, 0.041 - v) * 0.46 +
                Math.sin(i * 3.01 + v) * 0.029 * Math.sin(Math.PI * Math.min(1, v / 0.187));
          const fan = (1 - Math.min(1, Math.abs(v) * 4.6)) ** 2;
          const r =
            thick * (v < 0 ? 1.35 : 1.15 - 3.45 * v) * (1 + 0.09 * Math.sin(angle * 3 + v * 4));
          const X = v < 0 ? stemX + (stemX - x) * v * 4 : stemX;
          return [
            X + tangent * reachAt + Math.sin(angle) * r + fan * offset,
            soil + neck + (v < 0 ? v * 4 * neck : v * rise),
            z + drift * reachAt + Math.cos(angle) * r + fan * Math.sin(a) * 0.037,
          ];
        },
        (theta, v) => [1248 * theta * thick, -912 * (21 + neck + v * rise)],
      );
    }
    const high = colours[(i + seed) % colours.length]!;
    const folded = i % 2 === 0 && !narrow;
    w.skin(
      'foliage',
      (_, v) => (v === 0 ? 0x625031 : high),
      folded ? [-1, 0, 1] : [-1, 1],
      grafted ? [0, 0.48, 1] : [0, 1],
      (s, v) => {
        const t = v * (1.35 - 0.35 * v);
        const lift = tip * v + (1 - tip) * v * (1 - v);
        const side = (s === 0 || !folded ? 0 : 1) * v;
        return [
          stemX + reach * width * t + s * u * (1 - 0.18 * v),
          soil + neck * (1 - v) + height * lift - side * 0.15 * width,
          z + depth * Math.min(width, 1.59) * t + s * d * (1 - 0.14 * v) + side * 0.13,
        ];
      },
      (s, v) => [(s + (grafted ? 9 : 1)) * 624, 912 * v],
    );
  }
}

const accents = [0x3b673d, 0x7e9945, 0x94b565, 0x87a16c, 0xb7be74, 0x7a9c5b];
function bank(w: Works, kind: number) {
  for (const [i, { x, z, row }] of groundCover(kind).entries()) {
    const wave = Math.sin(i * 0.76 + kind);
    const width = 0.91 + wave * 0.16;
    const height = 0.96 + wave * 0.24 + row * 0.35;
    const a = Math.sin(i * 2.46) * 0.79;
    const tone = accents[(i + kind) % accents.length]!;
    w.skin(
      'foliage',
      (_, v) => (v ? tone : 0x304738),
      row ? [-1, 1] : [-1, 0, 1],
      [0, 1],
      (s, v) => [
        x + Math.cos(a) * s * width,
        soil - 0.041 + v * (height - Math.abs(s) * 0.17),
        Math.max(
          -0.76,
          z + Math.sin(a) * s * width + (v * 0.28 - Math.abs(s) * 0.13) * (row ? 1 : -1),
        ),
      ],
      (s, v) => [(s + 1) * 624, (0.228 + 0.772 * v) * 912],
    );
  }
}

function flowers(w: Works, fine: Works, x: number, z: number, seed: number) {
  const height = 1.44 + 0.13 * Math.sin(seed);
  for (let k = 0; k < 2; k++) {
    const a = k * 1.43 + seed;
    w.skin(
      'foliage',
      (_, v) => (v === 0 ? 0x50713c : 0xe3d597),
      [-1, 1],
      [0, 1],
      (s, v) => [
        x + s * 0.78 * Math.cos(a) + v * Math.sin(a) * 0.28,
        soil + (height - soil) * v - Math.abs(s) * v * 0.18,
        Math.max(-0.76, z + s * 0.73 * Math.sin(a) - v * Math.cos(a) * 0.18),
      ],
      (s, v) => [(s + 1) * 624, (0.18 + 0.82 * v) * 912],
    );
  }
  for (let j = 0; j < 13; j++) {
    const a = seed + j * 2.39996;
    const reach = 0.103 * Math.sqrt(j);
    const cx = x + Math.cos(a) * reach,
      cz = z + Math.sin(a) * reach * 0.82;
    const cy = height - 0.4 * reach + 0.036 * Math.sin(7 * a);
    const r = 0.053 + 0.019 * Math.cos(j * 1.13);
    fine.skin('ashlar', 0x4c6939, [-1, 1], [0, 1], (s, v) => [
      x + (cx - x) * (0.61 + v * 0.39) + s * 0.004,
      cy + (v - 1) * 0.36,
      z + (cz - z) * (0.59 + v * 0.41) - s * 0.002,
    ]);
    const tilt = 0.28 + 0.42 * Math.sin(a * 2);
    fine.skin(
      'ashlar',
      j % 4 ? ivory : 0xffefd7,
      [-1, 0, 1],
      [-1, 0, 1],
      (u, v) => {
        const dx = (u * Math.cos(a) - v * Math.sin(a)) * r;
        const dz = (u * Math.sin(a) + v * Math.cos(a)) * r;
        return [
          cx + dx,
          cy + (u * u + v * v) * r * 0.428 + dz * tilt + Math.cos(a) * dx * 0.41,
          cz + dz,
        ];
      },
      (u, v) => [1248 * (u + 12), 912 * v],
    );
  }
}

function finishes(ctx: ShipContext, paint: Coatings, grain: Node<'vec3'>) {
  const m = ctx.bag.track(paint.ashlar.clone());
  m.name = 'Sky Gate · winter garden petals';
  const p = T.uv().sub(T.vec2(12, 0));
  const bloom = T.uv().x.greaterThan(10);
  const angle = T.atan(p.y, p.x);
  const radial = p.length();
  const edge = angle.mul(2.5).cos().abs().pow(0.36).mul(0.73).add(0.23);
  const veins = angle.mul(35).cos().mul(0.062).add(0.94);
  const ivoryPetals = T.mix(
    T.vec3(0.76, 0.38, 0.089),
    T.vec3(0.89, 0.84, 0.75).mul(veins),
    radial.smoothstep(0.12, 0.36),
  );
  m.alphaTest = 0.37;
  m.opacityNode = bloom.select(edge.sub(radial).smoothstep(-0.056, 0.05), 1).mul(fade(13, 17.7));
  const local = T.varying(T.positionGeometry);
  const wood = T.uv().y.lessThan(-20);
  const dirt = local.y
    .sub(soil + 0.014)
    .abs()
    .lessThan(0.001)
    .and(T.normalLocal.y.abs().greaterThan(0.55));
  const root = grain.z.mul(-0.79).add(1);
  const tint = dirt.select(grain.x.mul(1.86).add(0.39).mul(root), grain.y.mul(0.152).add(0.817));
  const finish = wood.select(m.colorNode as Node<'vec3'>, T.vec3(tint));
  m.colorNode = bloom.select(ivoryPetals, finish);
  const stoneNormal = proceduralBumpNormal(grain.y, dirt.select(0.006, 0.00067));
  m.normalNode = wood.select(m.normalNode ?? T.normalViewGeometry, stoneNormal);
  m.roughnessNode = wood.or(dirt).select(0.93, grain.y.mul(0.13).add(0.61));
  m.aoNode = wood.select(m.aoNode ?? T.float(1), dirt.select(root, 1));
  const night = T.uniform(0).onRenderUpdate(
    () => 1 - MathUtils.smoothstep(ctx.lighting.sunElevation, -7, 15),
  );
  const kick = local.y
    .sub(0.141)
    .abs()
    .smoothstep(0.005, 0.016)
    .oneMinus()
    .mul(local.z.negate().smoothstep(1.25, 1.36));
  const lamp = T.vec3(0.76, 0.39, 0.13)
    .mul(T.vertexColor().rgb.mul(0.054).add(kick.mul(0.72)))
    .mul(night);
  m.emissiveNode = bloom.select(
    ivoryPetals.mul(night.mul(-0.11).add(0.15)),
    wood.select(m.emissiveNode as Node<'vec3'>, lamp),
  );
  return m;
}

function planter(style: number) {
  const w = new Works(),
    fine = new Works();
  tray(w, fine, style);
  if (style !== 2) settee(w, fine, style === 0 ? 0.32 : -0.48);
  for (const [x, z, top, width, seed] of treeGroups[style]!) tree(w, fine, x, z, top, width, seed);
  bank(w, style);
  flowers(w, fine, style === 0 ? -1.91 : -0.31, -0.51, style + 5);
  flowers(w, fine, style === 1 ? 1.77 : 1.02, style === 0 ? -0.41 : 0.54, style + 3);
  fine.skin(
    'ashlar',
    0xffffff,
    [0, 1],
    [0, 1],
    (u, v) => [(u - 0.5) * 7.86, 0.005, (0.5 - v) * 3.96],
    (u, v) => [1248 * u, 912 * v],
  );
  return { w, fine };
}

export function gardenDetails(ctx: ShipContext, paint: Coatings, placements: Matrix4[]) {
  const group = new Group();
  group.name = 'Sky Gate · winter garden';
  if (!placements.length) return group;
  const distant = silhouettes(ctx, paint);
  const mesh = (work: Works) => {
    const part = work
      .finish(ctx, paint)
      .children.find(
        (m): m is Mesh<BufferGeometry> => m instanceof Mesh && m.geometry instanceof BufferGeometry,
      );
    if (!part) throw new Error('Missing planter');
    return part.geometry;
  };
  const beds: Matrix4[][] = [[], [], []];
  for (const [i, m] of placements.entries()) {
    const e = m.elements;
    const variant = Math.sin(491 * e[12] + 23.3 * e[14] + 124.31 * i) * 0.5 + 0.5;
    beds[variant < 0.41 ? 0 : variant < 0.78 ? 1 : 2]!.push(m);
  }
  const garden = paint.paving.registerBeds(beds);
  const near = finishes(ctx, paint, garden.grain);
  distant.receivedShadowNode = near.receivedShadowNode = () => garden.shadow();
  for (const [style, poses] of beds.entries()) {
    if (!poses.length) continue;
    const { w, fine } = planter(style);

    const order = ({ elements: e }: Matrix4) =>
      Math.atan2(e[12] - 1512, -4340 - e[14]) + (e[13] < -60 ? -4 : 4);
    poses.sort((a, b) => order(a) - order(b));
    const main = mesh(w);
    const trim = mesh(fine);
    const ground = trim.index!.count - 6;
    trim.addGroup(0, ground, 0);
    trim.addGroup(ground, 6, 1);
    const layers = [near, footprint(ctx, style)];
    for (const side of [-1, 1]) {
      const line = proximity(ctx, distant.name, main, distant, poses, 532, 18);
      line.scale.x = side;
      group.add(line);
      for (const cell of line.children) {
        const batch = cell.children[0];
        if (!(batch instanceof InstancedMesh)) continue;
        const local = Array.from({ length: batch.count }, (_, i) => {
          const m = new Matrix4();
          batch.getMatrixAt(i, m);
          return m;
        });
        const origin = new Vector3(),
          p = new Vector3();
        const distance = (m: Matrix4) => p.setFromMatrixPosition(m).distanceToSquared(origin);
        for (let i = 0; i < local.length;) {
          origin.setFromMatrixPosition(local[i++]!);
          const next = local.splice(i);
          next.sort((a, b) => distance(a) - distance(b));
          local.push(...next);
          for (const item of next.slice(0, 4)) {
            if (distance(item) > 46.8 ** 2) break;
            i++;
          }
        }
        const close = proximity(ctx, near.name, trim, near, local, 39, 5);
        batch.add(close);
        for (const lod of close.children) {
          const parts = lod.children[0];
          if (!(parts instanceof InstancedMesh)) continue;
          parts.material = layers;
          parts.renderOrder = -2;
        }
      }
    }
  }
  return group;
}
