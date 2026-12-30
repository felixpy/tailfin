import * as T from 'three/webgpu';
import { circle, patch, type Parts, type Point } from './furniture-parts';
import { contactLine, lip, service, spoonCenter, teaLevel } from './poolside-tea-form';

type Profile = readonly (readonly [number, number])[];

const body = [
  [37.91, 20.2],
  [41.84, 27.1],
  [44.61, 35.7],
  [45.38, 45.5],
  [44.64, 54],
  [43.22, 62],
  [42.89, 69],
  [43.8, 76],
] as const;

function wallAt(y: number) {
  const i = body.findIndex(([, h]) => h >= y);
  const [r0, y0] = body[i - 1]!;
  const [r1, y1] = body[i]!;
  const slope = (r1 - r0) / (y1 - y0);
  return { radius: r0 + (y - y0) * slope, slope };
}

function thrown(section: Profile, segments = 64) {
  const rows = section.length - 1;
  const lathe = patch(segments, rows, (u, v) => {
    const [r, y] = section[Math.round(v * rows)]!;
    return [r * Math.cos(circle * u), y, -r * Math.sin(circle * u)];
  });
  const angles = section.map(([r, y], i) => {
    const [x0, y0] = section[i - 1] ?? [r, y];
    const [x1, y1] = section[i + 1] ?? [r, y];
    return new T.Vector2(y - y0, x0 - r)
      .normalize()
      .add(new T.Vector2(y1 - y, r - x1).normalize())
      .normalize();
  });
  const uv = lathe.getAttribute('uv');
  const n = lathe.getAttribute('normal');
  for (let i = 0; i < n.count; i++) {
    const row = Math.round(uv.getY(i) * rows);
    const a = uv.getX(i) * circle;
    const { x, y } = angles[row]!;
    n.setXYZ(i, x * Math.cos(a), y, -x * Math.sin(a));
  }
  return lathe.scale(0.001, 0.001, 0.001);
}

function ear() {
  const upper = new T.Vector3(wallAt(62.1).radius, 62.1, 0);
  const lower = new T.Vector3(wallAt(27.9).radius, 27.9, 0);
  const curve = new T.CubicBezierCurve3(
    upper,
    new T.Vector3(78.5, 75.2, 0),
    new T.Vector3(72, 34.9, 0),
    lower,
  );
  const handle = patch(16, 28, (u, t) => {
    const v = t + 0.83 * t * (1 - t) * (2 * t - 1);
    const { x, y } = curve.getPoint(v);
    const tangent = curve.getTangent(v);
    const foot = (2 * v - 1) ** 8;
    const flare = 0.82 * foot ** 8;
    const offset = Math.cos(circle * u) * (3.19 + foot * 3.46 + flare);
    const h = y + offset * tangent.x;
    const z = Math.sin(circle * u) * (5.2 + foot * 2.3 + flare);
    const depth = Math.min(v, 1 - v);
    const free = x - offset * tangent.y;
    if (depth >= 0.12) return [free, h, z];
    const seat = Math.sqrt((wallAt(h).radius - 0.6) ** 2 - z * z);
    const stem = x - (v < 0.5 ? upper : lower).x;
    return [T.MathUtils.lerp(seat + stem, free, T.MathUtils.smoothstep(depth, 0.015, 0.12)), h, z];
  });
  const p = handle.getAttribute('position');
  const n = handle.getAttribute('normal');
  const normal = new T.Vector3();
  const side = new T.Vector3();
  for (let i = 0; i < p.count; i++) {
    const r = Math.hypot(p.getX(i), p.getZ(i));
    if (r > 48) continue;
    const { radius, slope } = wallAt(p.getY(i));
    side.set(p.getX(i), -slope * r, p.getZ(i)).normalize();
    normal
      .fromBufferAttribute(n, i)
      .lerp(side, 1 - T.MathUtils.smoothstep(r - radius, 0, 2.3))
      .normalize();
    n.setXYZ(i, normal.x, normal.y, normal.z);
  }
  return handle.rotateY(1.66).scale(0.001, 0.001, 0.001);
}

function teaspoon(k: Parts, at: Point) {
  const section: Profile = [
    [0, 0],
    [0.24, 0.33],
    [0.48, 1.36],
    [0.71, 3.2],
    [0.88, 5.44],
    [0.984, 7.74],
    [1, 8.12],
    [0.992, 8.48],
    [0.959, 8.55],
    [0.915, 7.89],
    [0.8, 5.4],
    [0.58, 3.02],
    [0.3, 1.44],
    [0, 1.05],
  ];
  const bowl = patch(36, section.length - 1, (u, v) => {
    const a = circle * u;
    const [r, y] = section[Math.round(v * (section.length - 1))]!;
    return [14 * r * Math.cos(a) * (1 - 0.162 * r * Math.sin(a)), y, -20.5 * r * Math.sin(a)];
  });
  const neck = [
    [17.1, 5.53, 2.05, 0.4],
    [18.2, 6.55, 2.96, 1.01],
    [20.5, 7.65, 3.63, 1.21],
    [24, 8.47, 3.3, 1.32],
    [31, 8.68, 2.8, 1.41],
    [42, 7.8, 2.77, 1.34],
    [59, 5, 3.13, 1.21],
    [76, 2.6, 4.24, 1.09],
    [92, 1.22, 5.88, 1.08],
    [104, 1.07, 6.86, 1.07],
    [114, 1.13, 7.51, 1.03],
    [121, 1.47, 7.2, 1.02],
    [125, 1.78, 6.3, 0.98],
    [128, 2.12, 4.59, 0.87],
    [129.6, 2.37, 2.7, 0.64],
    [130.4, 2.5, 0, 0],
  ] as const;
  const shank = patch(16, neck.length - 1, (u, v) => {
    const [depth, y, w, d] = neck[Math.round(v * (neck.length - 1))]!;
    return [w * Math.cos(circle * u), y - d * Math.sin(circle * u), -depth];
  });
  for (const part of [bowl, shank]) {
    part.translate(...spoonCenter).scale(0.001, 0.001, 0.001);
    k.add('ceramic', 0xe5e1d9, part, at, 0, service.spoon);
  }
  const [x, y, z] = at;
  const sx = x + spoonCenter[0] * 0.001;
  const sz = z + spoonCenter[2] * 0.001;
  k.contact([sx, y, sz], 0.049, 0.066, 0.68);
  k.contact([sx, y, sz - 0.068], 0.021, 0.125, 0.43);
  k.contact([sx, y, sz - 0.107], 0.027, 0.07, 0.72);
}

export function teaSetting(k: Parts, p: Point, glaze = 0x699289) {
  k.contact(p, 0.23, 0.23, 0.61);
  k.contact([p[0] - 0.008, p[1], p[2]], 0.173, 0.163, 0.66);
  const saucer = thrown([
    [0, 3.9],
    [30, 3.9],
    [32.5, 3.45],
    [34, 0.8],
    [34.8, 0],
    [37.8, 0],
    [38.6, 0.8],
    [39.3, 3.5],
    [40.2, 4],
    [49, 4.95],
    [60.1, 7.11],
    [71.8, 11.13],
    [74.1, 12.34],
    [75, 13.64],
    [74.9, 14.5],
    [74.3, 15.2],
    [73.12, 15.45],
    [71, 15.14],
    [60, 11.44],
    [50, 9.26],
    [38.69, 8.46],
    [33, 8.36],
    [31, 7.26],
    [29.45, 7],
    [0, 7],
  ]);
  const cup = thrown([
    [0, 10],
    [19, 10],
    [20, 7.5],
    [21, 7],
    [24.7, 7],
    [25.4, 7.7],
    [25.6, 10.8],
    [27, 12.5],
    [31.9, 15],
    ...body,
    [43.76, 77.64],
    [43.1, 78.4],
    [42.44, lip],
    [41.6, 78.3],
    [41.2, 77.6],
    contactLine,
  ]);
  const tea = thrown([
    contactLine,
    [40.78, 67.91],
    [40.5, 67.28],
    [39.92, 66.88],
    [39.26, 66.735],
    [38.42, teaLevel],
    [37.1, teaLevel],
    [0, teaLevel],
  ]);
  k.add('ceramic', 0xf6f1e5, saucer, p, 0, service.saucer);
  k.add('ceramic', glaze, cup, p, 0, service.cup);
  k.add('ceramic', glaze, ear(), p, 0, service.handle);
  k.add('ceramic', 0x532205, tea, p, 0, service.tea);
  teaspoon(k, p);
}
