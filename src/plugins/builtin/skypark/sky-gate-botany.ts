import {
  BufferGeometry,
  DataTexture,
  Group,
  Matrix4,
  Mesh,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  MeshLambertNodeMaterial,
} from 'three/webgpu';
import {
  cameraProjectionMatrix,
  fwidth,
  normalLocal,
  normalViewGeometry,
  positionLocal,
  positionView,
  uv,
  vec4,
  positionViewDirection,
  texture,
  transformNormalToView,
  uniform,
  vec2,
  vec3,
  vertexColor,
} from 'three/tsl';
import type { Point, ShipContext } from './spec';
import type { Coatings } from './sky-gate-finish';
import { proximity } from './proximity';
import { Works, span, turn } from './sky-gate-works';

function sampler(seed: number) {
  let k = seed | 0;
  return () => {
    k = (Math.imul(1664525, k) + 1013904223) >>> 0;
    return k / 4294967296;
  };
}

export function spray() {
  const size = 512;
  const pixels = new Uint8Array(size * size * 4);
  const random = sampler(9215);
  const stroke = (
    x: number,
    y: number,
    a: number,
    b: number,
    r: number,
    tip: number,
    light: number,
  ) => {
    const dx = a - x,
      dy = b - y;
    const len = Math.hypot(dx, dy);
    const xx = Math.min(size - 1, Math.ceil(Math.max(x, a) + r));
    const yy = Math.min(size - 1, Math.ceil(Math.max(y, b) + r));
    for (let i = Math.max(0, Math.floor(Math.min(x, a) - r)); i <= xx; i++) {
      for (let j = Math.max(0, Math.floor(Math.min(y, b) - r)); j <= yy; j++) {
        const t = ((i - x) * dx + (j - y) * dy) / (len * len);
        if (t < 0 || t > 1) continue;
        const side = ((i - x) * dy - (j - y) * dx) / (len * r);
        if (Math.abs(side) > (light ? 4 * t * (1 - t) : 1 + (tip / r - 1) * t)) continue;
        const o = (j * size + i) * 4;
        const face = side > 0 ? 1.04 : 0.76;
        const q = side / (1 + (tip / r - 1) * t);
        const l = light
          ? light * (0.72 + 0.28 * t) * (Math.abs(side) < 0.093 ? 1.3 : face)
          : 0.35 - 0.153 * q * q + q * 0.061 + 0.053 * Math.cos(8.1 * q + t);
        pixels[o] = Math.min(255, l * (light ? 228 : 255));
        pixels[o + 1] = Math.min(255, l * (light ? 252 : 111));
        pixels[o + 2] = Math.min(255, l * (light ? 194 : 60));
        pixels[o + 3] = light ? Math.min(251, 76 + 201 * light) : 255;
      }
    }
  };
  const twig = (x: number, y: number, angle: number, len: number, level: number) => {
    const bend = (random() - 0.5) * 0.45;
    const n = level === 3 ? 9 : level ? 5 : 2;
    const light = 0.38 + random() * 0.63;
    for (let i = 0; i < n; i++) {
      const a = angle + (bend * i) / n;
      const u = x + ((Math.sin(a) * len) / n) * 1.28;
      const v = y + ((Math.cos(a) * len) / n) * 0.883;
      const r = [0.75, 0.82, 1.45, 4.41][level]!;
      stroke(x, y, u, v, r * (1 - (0.79 * i) / n), r * (1 - (0.79 * (i + 1)) / n), 0);
      x = u;
      y = v;
      if (level === 3 && i < 2) continue;
      for (const s of [-1, 1]) {
        const d = a + s * (0.46 + random() * 0.8) * (1 - (0.36 * i) / n);
        if (level) {
          const reach =
            len * (level === 3 ? 0.54 : 0.49) * (1 - (0.54 * i) / n) * (0.67 + 0.41 * random());
          twig(x, y, d * 0.83, reach, level - 1);
        } else {
          const blade = 5 + random() * 9;
          stroke(
            x,
            y,
            x + Math.sin(d) * blade,
            y + Math.cos(d) * blade,
            1.1 + random() * 1.68,
            0,
            light * (0.61 + 0.41 * random()),
          );
        }
      }
    }
  };
  twig(256, -2, -0.059, 406, 3);
  const map = new DataTexture(pixels, size, size);
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.anisotropy = 4;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

export function leaves(ctx: ShipContext, map: DataTexture) {
  const foliage = ctx.bag.track(
    new MeshLambertNodeMaterial({
      vertexColors: true,
      map,
      side: DoubleSide,
      alphaTest: 0.24,
    }),
  );
  const day = uniform(1).onRenderUpdate(() =>
    MathUtils.smoothstep(ctx.lighting.sunElevation, -7, 14),
  );
  const tilt = normalLocal.y.abs().smoothstep(0.28, 0.8);
  const distal = uv().y.smoothstep(0.41, 1);
  const graft = uv().x.greaterThan(3);
  const h = uv().y.min(0.37);
  const axis = h.mul(h.mul(0.143).sub(0.096)).add(0.0007);
  const u = graft.select(uv().x.sub(4).add(axis), uv().x);
  const leaf = texture(map, vec2(u, uv().y.add(tilt.mul(distal).mul(0.34))));
  const facing = normalViewGeometry.dot(positionViewDirection).abs();
  const trunk = uv().y.smoothstep(0.28, 0.54).oneMinus();
  const projection = cameraProjectionMatrix.mul(vec4(0, 1, 0, 0)).y.abs();
  const distant = positionView.length().div(projection.max(0.01)).smoothstep(22, 31);
  const sprout = uv().y.smoothstep(0.18, 0.206).max(distant);
  foliage.opacityNode = facing
    .smoothstep(0.3, 0.76)
    .max(trunk)
    .mul(0.92)
    .add(0.08)
    .mul(graft.select(sprout, 1));
  const crown = uv().y.smoothstep(0.19, 0.83).mul(0.54).add(0.46);
  const twig = uv().y.smoothstep(0.155, 0.31);
  const coverage = leaf.a.max(0.21).max(twig);
  const wood = leaf.r.sub(leaf.g).div(coverage).smoothstep(0.031, 0.103);
  const bark = u.add(uv().y.mul(uv().y.mul(-0.142).add(0.095))).mul(539);
  const groove = bark.fract().sub(0.5).abs().mul(bark.mul(1.714).fract());
  const grain = groove.mul(-1.34).add(0.15).mul(fwidth(bark).smoothstep(0.11, 0.75).oneMinus());
  const stem = leaf.r.div(coverage).mul(wood).mul(grain.add(1)).mul(twig.mul(-0.26).add(1));
  foliage.colorNode = vec4(leaf.rgb.mul(vec3(0.58, 0.74, 0.57)).mul(crown), leaf.a);
  foliage.normalNode = transformNormalToView(
    vec3(normalLocal.x.mul(0.49), 1, normalLocal.z.mul(0.49)).normalize(),
  );
  const uplight = positionLocal.z
    .mul(0.29)
    .add(positionLocal.x.mul(0.97))
    .sin()
    .mul(0.36)
    .add(0.64);
  const bounce = vec3(1, 0.72, 0.45).mul(uplight).mul(crown.oneMinus().mul(0.66).add(0.14));
  const sky = crown.mul(crown).mul(wood.oneMinus()).mul(0.47);
  foliage.emissiveNode = vertexColor()
    .rgb.mul(leaf.rgb)
    .mul(
      vec3(0.35, 0.4, 0.32)
        .add(vec3(1.14, 1, 0.55).mul(sky))
        .mul(day)
        .add(bounce.mul(day.oneMinus())),
    )
    .add(vec3(0.175, 0.092, 0.058).mul(stem).mul(day.mul(0.88).add(0.12)));
  return foliage;
}

const leafTints = [0x829b54, 0x93ad61, 0x63845c, 0x64905d, 0xb3b760, 0x839d71, 0x749554];
const blossom = [0xffad73, 0xd26750, 0xffce8a, 0xe8a85b];
const base = [0x203c31, 0x3d5427, 0x3d6735, 0x43542b];

export const stem = [
  0, 0.099, 0.204, 0.391, 0.68, 0.84, 1.068, 1.31, 1.521, 1.731, 1.95, 2.173, 2.408, 2.631, 2.83,
  3.063, 3.29, 3.48, 3.72, 3.94, 4.16, 4.43, 4.78, 5.09,
];
export const trunkSides = 14;
export const grafts = [
  [0, 10, 0.088, 0],
  [2, 6, 1.23, 0.122],
  [7, 7, 1.18, -0.173],
  [12, 9, 1.44, 0.216],
  [4, 11, 0.97, -0.145],
  [10, 12, 1.12, 0.123],
  [6, 14, 0.82, -0.083],
] as const;
export const nurseryScale = (height: number) => height / 14;
export const azimuth = (seed: number) => turn * sampler(seed)();

export function shrub(
  w: Works,
  at: Point,
  radius: number,
  height: number,
  seed: number,
  bloom = false,
  standard = false,
) {
  const [x, y, z] = at;
  const random = sampler(seed);
  const offset = turn * random();
  const lowShrub = height < 1.5;
  if (height > 5) {
    const girth = Math.min(0.238, height * 0.014);
    const crown = height * 0.244;
    w.skin(
      'ashlar',
      (_, h) => (h === 0 ? 0x462e1a : 0x64452e),
      span(0, turn, 6),
      height > 11 ? [0, 0.23, crown] : [0, crown],
      (a, h) => {
        const r =
          girth * (h === 0 ? 1.49 + 0.19 * Math.sin(a * 3 + seed) : h === crown ? 0.63 : 1.12);
        return [x + Math.sin(a + offset) * r, y + h, z + Math.cos(a + offset) * r];
      },
      (a, h) => [1248 * a * girth, -912 * (21 + h)],
    );
  }
  const count = lowShrub ? 3 : height > 8 ? 7 : 5;
  const hues = bloom ? blossom : leafTints;
  for (let i = 0; i < count; i++) {
    const limb = standard && height > 8 ? grafts[i] : undefined;
    const angle = offset + (limb ? (turn * limb[0]) / trunkSides : 2.39996 * i);
    const dx = Math.cos(angle),
      dz = Math.sin(angle);
    const lateral = radius * (i === 0 ? 0.17 : 0.53 + 0.39 * random());
    const top = height * (i === 0 ? 1 : 0.63 + 0.36 * random());
    const extent = lowShrub ? top * 0.91 : top * 0.72;
    const reach = Math.min(lateral, extent);
    const width = Math.min(radius * (0.51 + random() * 0.21), extent);
    const bow = Math.min(height * (0.34 + 0.17 * random()), top * 0.48);
    const low = base[Math.floor(random() * base.length)]!;
    const high = hues[Math.floor(random() * hues.length)]!;
    w.skin(
      'foliage',
      (_, v) => (v ? high : low),
      [-1, 0, 1],
      [0, 0.54, 1],
      (side, v) => {
        const fold = width * v * Math.abs(side);
        const p =
          (limb && v < 1
            ? (nurseryScale(height) * limb[2] * v) / 0.19
            : reach * v * (0.41 + 0.59 * v)) -
          fold * (0.48 + 0.19 * Math.cos(angle));
        const h =
          (limb && v < 1
            ? nurseryScale(height) * (stem[limb[1]]! - 0.27 + v * 11.8)
            : top * v + bow * v * (1 - v)) -
          fold * (0.18 + side * 0.12);
        return [x + dx * p - dz * side * width, y + h, z + dz * p + dx * side * width];
      },
      (side, v) => [(1 + side + (limb ? 8 : 0)) * 624, 912 * v],
    );
  }
}

export function understorey(w: Works, from: Point, to: Point, seed: number) {
  const random = sampler(seed);
  const dx = to[0] - from[0],
    dz = to[2] - from[2];
  const run = Math.hypot(dx, dz);
  const count = Math.ceil(run / 0.663);
  const heading = Math.atan2(dz, dx);
  for (let i = 0; i < count; i++) {
    const t = (i + 0.37 + random() * 0.27) / count;
    const angle = heading + (random() - 0.5) * 1.47;
    const a = Math.cos(angle),
      b = Math.sin(angle);
    const height = 0.585 + 0.37 * random() + 0.25 * Math.sin(0.57 * i + seed);
    const width = 0.77 + 0.33 * random();
    const x = from[0] + dx * t;
    const y = from[1] + (to[1] - from[1]) * t - 0.046;
    const z = from[2] + dz * t;
    const tip =
      Math.sin(t * run * 0.83 + seed) > 0.87
        ? blossom[1]!
        : leafTints[Math.floor(random() * leafTints.length)]!;
    w.skin(
      'foliage',
      (_, v) => (v ? tip : 0x425129),
      [-1, 0, 1],
      [0, 1],
      (s, v) => {
        const reach = width * s;
        const curl = v * (0.27 - 0.47 * Math.abs(s));
        return [
          x + reach * a - b * curl,
          y + v * (height + 0.19 - 0.21 * Math.abs(s)),
          z + reach * b + a * curl,
        ];
      },
      (s, v) => [(s + 1) * 624, 912 * (0.213 + v * 0.787)],
    );
  }
}

export function plantRows(ctx: ShipContext, paint: Coatings, rows: Iterable<Point[][]>) {
  const group = new Group();
  const w = new Works();
  const length = 9.6;
  understorey(w, [0, 0, 0], [length, 0, 0], 3811);
  const clump = w
    .finish(ctx, paint)
    .children.find(
      (n): n is Mesh<BufferGeometry> => n instanceof Mesh && n.geometry instanceof BufferGeometry,
    );
  if (!clump) throw new Error('Missing understorey');
  for (const runs of rows) {
    const poses: Matrix4[] = [];
    for (const run of runs)
      for (let i = 1; i < run.length; i++) {
        const [x, y, z] = run[i - 1]!,
          to = run[i]!;
        const dx = to[0] - x,
          dy = to[1] - y,
          dz = to[2] - z;
        const distance = Math.hypot(dx, dz);
        const count = Math.max(1, Math.round(distance / length));
        for (let j = 0; j < count; j++) {
          const reverse = poses.length % 2;
          const sign = reverse ? -1 : 1;
          const t = (j + reverse) / count;
          const scale = sign / (length * count);
          const height = 0.95 + 0.154 * Math.cos(x + z + 5 * j);
          poses.push(
            new Matrix4().set(
              dx * scale,
              0,
              (-sign * dz) / distance,
              x + t * dx,
              dy * scale,
              height,
              0,
              y + t * dy,
              dz * scale,
              0,
              (sign * dx) / distance,
              z + t * dz,
              0,
              0,
              0,
              1,
            ),
          );
        }
      }
    group.add(
      proximity(ctx, 'Sky Gate • understorey', clump.geometry, paint.foliage, poses, 196, 10),
    );
  }
  return group;
}
