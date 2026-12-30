import * as T from 'three/webgpu';
import { clubFloor, galleryEdge } from './gallery-plan';
import { circle, patch, type Point, type Parts } from './furniture-parts';
import { cuticle } from './leaf-cuticle';

const bronze = 0xb39972;
const { sin, cos, PI, abs } = Math;

function blade(
  b: Parts,
  joint: Point,
  angle: number,
  slope: number,
  length: number,
  phase: number,
  position: 'crown' | 'side' | 'tip',
) {
  const crown = position === 'crown',
    tip = position === 'tip';
  const c = cos(angle),
    s = sin(angle);
  const local = (r: number, h: number, w: number): Point => [c * r - s * w, h, s * r + c * w];
  const forward = cos(slope),
    up = sin(slope);
  const stalk =
    length * (crown ? 0.166 + 0.351 * forward : tip ? 0.109 : 0.33) * (1 + 0.34 * sin(phase));
  const lift =
    length * (crown ? 0.406 + 0.434 * up + 0.071 * cos(phase) : tip ? -0.27 : 0.087 * cos(phase));
  const archHeight = tip ? 0 : 0.012 * length + 0.114 * stalk;
  const petiole = patch(5, 8, (u, t) => {
    if (t === 1) return local(stalk, lift, 0);
    const v = (t * 8) / 7;
    const run = tip ? 2 * stalk * v : stalk;
    const rise = lift + 4 * archHeight * (1 - 2 * v);
    const radius = 0.0023 - 0.00094 * v;
    const offset = (radius * sin(u * circle)) / Math.hypot(run, rise);
    return local(
      stalk * (tip ? v * v : v) + rise * offset,
      lift * v + 4 * archHeight * v * (1 - v) - run * offset,
      radius * cos(u * circle),
    );
  });
  b.add('leaf', 0x6b843f, cuticle(petiole, 'stalk'), joint);

  const width = 0.936 + 0.099 * cos(phase * 3);
  const sway = 0.083 * sin(phase + 2);
  const arch = 0.134 + 0.083 * cos(phase);
  const tiny = length < 0.137;
  const distance = (t: number) => t - 0.12 * sin(PI * t) - 0.062 * sin(circle * t);
  const shape = patch(tiny ? 4 : 6, tiny ? 20 : 28, (u, t) => {
    const v = distance(t);
    const flank = 2 * u - 1;
    if (v === 0) return local(stalk, lift, 0.00136 * flank);
    const bend = sin(PI * v);
    const margin = sin(phase + v * 16) + 0.33 * cos(phase * 2 - v * 24);
    const taper = 0.629 * Math.sqrt(bend) * (1 - v) ** 0.65 * (1 - 0.25 * v);
    const w = flank * width * taper * (1 + 0.063 * sin(phase) * flank + 0.032 * margin);
    const curl = 0.22 * sin(phase + 4 * v) + 0.55 * cos(phase * 3.1 + v * 1.27);
    const fold = abs(w) * (0.26 - 0.378 * abs(flank) + 0.043 * margin) + curl * w;
    const vein = arch * bend + fold;
    const lobes = abs(w) * (1 - v) ** 4 * 0.946;
    const radial = stalk + length * ((v - lobes) * forward - vein * up);
    const y = lift + length * ((v - lobes) * up + vein * forward);
    return local(radial, y, length * (w + sway * bend));
  });
  const uv = shape.getAttribute('uv');
  const color: number[] = [];
  const young = T.MathUtils.smoothstep(0.144 - length, 0, 0.064);
  const tint = new T.Color(0x3b764b).lerp(new T.Color(0x70924b), 0.5 + 0.5 * sin(phase));
  tint.lerp(new T.Color(0x8eab4b), young * 0.71);
  for (let i = 0; i < uv.count; i++) {
    const v = distance(uv.getY(i));
    uv.setY(i, v);
    if (v === 1) uv.setX(i, 0.5);
    const u = uv.getX(i);
    const edge = abs(2 * u - 1) ** 6;
    const vein = 0.18 * sin(phase + v * 3 + 5 * u);
    const lobe = 0.092 * sin(phase * 3 + v * 7 - u * 9);
    const gain = (crown ? 0.621 : 0.725) + 0.39 * v + 0.15 * edge + vein;
    const fleck = T.MathUtils.smoothstep(
      sin(phase * 2.7 + u * 5 - v * 3) + cos(phase * 7 + 2 * v),
      1.32,
      1.95,
    );
    color.push(
      gain + 0.153 * edge + lobe + 0.72 * fleck,
      gain + 0.23 * lobe + 0.29 * fleck,
      gain * 0.94 - lobe,
    );
  }
  shape.setAttribute('color', new T.Float32BufferAttribute(color, 3));
  b.add('leaf', tint, cuticle(shape, 'pothos', phase), joint);
}

function basket(
  b: Parts,
  railAt: (z: number, inset?: number) => number,
  span: number,
  reach: number,
  seed: number,
) {
  let state = seed;
  const rand = () => ((state = Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  const x = Math.min(railAt(-span / 2), railAt(0), railAt(span / 2)) - 0.224;
  const z = 0,
    y = 0.351;
  b.box('ceramic', 0x2a5f59, [x, y - 0.113, z], [0.226, 0.195, span], 0.016);
  b.box('metal', bronze, [x, y - 0.199, z], [0.229, 0.023, span + 0.003]);
  const bedding = patch(9, 38, (u, v) => [
    0.214 * (0.5 - u),
    0.001 + 0.0036 * sin(53 * u + 29 * v) * sin(47 * u - 151 * v + seed),
    (span - 0.013) * (v - 0.5),
  ]);
  b.add('earth', 0x573e2c, bedding, [x, y, z]);
  for (let i = 0; i < 33; i++) {
    const angle = i * 2.4 + seed;
    const chip = new T.IcosahedronGeometry(0.013 + 0.005 * sin(2.58 * angle));
    chip.scale(0.53, 0.42, 1).rotateY(angle);
    b.add('earth', i % 3 ? 0x483120 : 0x876446, chip, [
      x + 0.084 * sin(angle),
      y + 0.002,
      (span - 0.047) * (i / 32 - 0.5),
    ]);
  }
  for (const sign of [-1, 1]) {
    b.box('metal', 0xd4bc95, [x + sign * 0.111, y - 0.006, z], [0.014, 0.027, span + 0.009], 0.003);
    b.box(
      'metal',
      0xd4bc95,
      [x, y - 0.006, z + sign * (span / 2 - 0.002)],
      [0.213, 0.027, 0.013],
      0.003,
    );
    const u = z + sign * span * 0.329;
    const bracket = railAt(u);
    b.box('metal', bronze, [x, y - 0.115, u], [0.234, 0.2, 0.023]);
    b.box('metal', bronze, [(bracket + x) * 0.5, 0.133, u], [bracket - x + 0.044, 0.023, 0.028]);
    b.box('metal', bronze, [bracket + 0.015, 0.194, u], [0.012, 0.131, 0.028]);
    b.box('metal', bronze, [bracket, 0.262, u], [0.042, 0.014, 0.028], 0.003);
    b.box('metal', bronze, [bracket - 0.015, 0.246, u], [0.012, 0.029, 0.028]);
    const heel = railAt(u, 0.057);
    const brace = x + 0.104;
    b.box('metal', bronze, [brace, 0.041, u], [0.016, 0.193, 0.027]);
    b.box('metal', bronze, [(brace + heel) / 2, -0.052, u], [heel - brace, 0.016, 0.027]);
    b.box('metal', 0x514433, [heel - 0.003, -0.052, u], [0.015, 0.024, 0.032], 0.002);
  }
  const clumps = Math.round(span / 0.126);
  for (let i = 0; i < clumps; i++) {
    const z0 = span * ((i + 0.5) / clumps - 0.5);
    const root: Point = [x + 0.028 + 0.022 * cos(i * 2.4 + seed), y - 0.005, z0];
    const spread = sin(seed + 2.4 * i);
    for (const [turn, tilt, size] of [
      [PI + 0.527 * spread, 0.91 + 0.213 * spread, 0.124 + 0.014 * cos(i * 2.9 + seed)],
      [PI - 0.242, 0.102 - 0.14 * spread, 0.113],
      [-0.465 * spread, 0.876 - 0.243 * spread, 0.106],
      [1.533, 0.197, 0.073],
    ] as const) {
      const angle = turn + 0.714 * (rand() - 0.5);
      blade(b, root, angle, tilt + 0.325 * rand(), size + 0.026 * rand(), rand() * circle, 'crown');
    }
  }
  const vines = Math.round(span / 0.109);
  const leader = seed % vines;
  for (let j = 0; j < vines; j++) {
    const u = span * ((j + 0.414 + rand() * 0.175) / vines - 0.5);
    const length = (j === leader ? 1 : 0.29 + 0.605 * rand() ** 1.56) * reach;
    const steps = Math.ceil(length / (0.083 + 0.034 * rand()));
    const phase = rand() * circle;
    const skew = (rand() - 0.5) * 0.093;
    const outer = j % 2;
    const knots = Math.max(steps, 10);
    const curve = new T.CatmullRomCurve3([
      new T.Vector3(x - 0.019, y - 0.006, u),
      new T.Vector3(x - 0.104, y + 0.041, u),
      ...Array.from({ length: knots + 1 }, (_, i) => {
        const t = i / knots;
        return new T.Vector3(
          x - 0.172 - 0.016 * sin(phase + 6 * t) - 0.065 * t - outer * 0.059,
          y + 0.018 - length * t,
          u + 0.021 * cos(phase + t * 7) + t * skew,
        );
      }),
    ]);
    const rings = Math.ceil(curve.getLength() / 0.007);
    const ringAt = (distance: number) => Math.round((distance * rings) / curve.getLength());
    const runner = new T.TubeGeometry(curve, rings, 0.0027, 5);
    const uv = runner.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i));
    b.add('leaf', 0x637d44, cuticle(runner, 'stalk'), [0, 0, 0]);
    const rim = ringAt(0.202 + 0.09 * outer + 0.015 * cos(phase));
    const shoot = curve.getPointAt(ringAt(0.111 + 0.048 * outer) / rings);
    blade(
      b,
      [shoot.x, shoot.y, shoot.z],
      PI + 0.142 + 0.111 * cos(phase),
      -0.175 + 0.242 * sin(phase),
      0.136 + 0.014 * cos(phase),
      phase + 1,
      'side',
    );
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const ring = Math.round(rim + t * (rings - rim));
      const point = curve.getPointAt(ring / rings);
      const side = i % 2 ? 1 : -1;
      const turn = 0.585 + 0.22 * sin(phase + 5 * t) + 0.31 * (rand() - 0.5);
      const angle = PI + side * turn * (i ? 1 : 0.62) + 0.265 * cos(phase + 3 * t);
      const slope = i === steps ? -1.31 : -0.592 - 0.537 * rand() - 0.166 * t + 0.195 * outer;
      const size = (0.117 + 0.036 * rand()) * (1 - 0.484 * t * t);
      blade(
        b,
        [point.x, point.y, point.z],
        angle,
        slope,
        size,
        circle * rand(),
        i === steps ? 'tip' : 'side',
      );
    }
  }
}

export function galleryIvy(b: Parts) {
  for (const [z, span, reach, seed] of [
    [-7.72, 0.79, 0.83, 14],
    [-10.34, 0.89, 0.87, 19],
    [-0.209, 1.095, 1.196, 31],
    [2.494, 0.762, 0.885, 78],
    [5.96, 0.825, 1.014, 83],
  ] as const) {
    const x = galleryEdge(z);
    const yaw = Math.atan2(galleryEdge(z + span * 0.5) - galleryEdge(z - span * 0.5), span);
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    const railAt = (v: number, inset = 0) => {
      let u = 0;
      for (let i = 0; i < 6; i++) u = (galleryEdge(z - s * u + c * v) - inset - x - s * v) / c;
      return u;
    };
    b.place(x, z, yaw, (local) => basket(local, railAt, span, reach, seed), clubFloor);
  }
}
