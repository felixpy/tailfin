import { BufferAttribute, CatmullRomCurve3, MathUtils, PlaneGeometry, Vector3 } from 'three/webgpu';
import { type Joinery, type Stock, type Pt, located, ebony, tint } from './suite-kit';
import { readingChair, type Suite } from './suite-plan';

const hide: Stock = [0x944724, 0.462, 0.026, 3];
const smooth = MathUtils.smoothstep;
const mm = [0, 0.55, 1.3, 2.4, 3.7, 5.1, 7, 8.5, 11, 14, 18, 22, 28, 39, 51];
const levels = [
  [0, 0.23],
  [0.38, 0.63],
  [0.56, 0.85],
  [0.67, 0.82],
  [0.702, 1.14],
  [0.691, 0.977],
  [0.683, 0.5],
  [0.691, 0.727],
  [0.737, 0.996],
  [0.772, 0.895],
  [0.799, 0.961],
  [0.82, 0.955],
  [0.86, 1],
  [0.903, 1],
  [0.941, 1],
] as const;
function profile(half: number, divisions: number) {
  const outer = mm.map((d) => half - 0.001 * d);
  const core = Array.from(
    { length: divisions + 1 },
    (_, i) => (half - 0.062) * ((2 * i) / divisions - 1),
  );
  return [...outer.map((d) => -d), ...core, ...outer.toReversed()];
}

function panel(k: Joinery, wood: Stock, back: boolean) {
  const span = back ? 0.38 : 0.314;
  const xs = profile(0.304, 44);
  const zs = profile(span, back ? 56 : 34);
  for (const padded of [false, true]) {
    const surface = new PlaneGeometry(1, 1, xs.length - 1, zs.length - 1);
    const p = surface.getAttribute('position'),
      uv = surface.getAttribute('uv');
    const shade = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const a = i % xs.length,
        b = Math.floor(i / xs.length);
      let x = xs[a]!,
        z = zs[b]!;
      const u = Math.abs(x) / 0.304;
      const v = z / span;
      const dx = Math.max(0, Math.abs(x) - 0.22),
        dz = Math.max(0, Math.abs(z) - span + 0.084);
      if (dx * dz > 0) {
        const corner = 1 - Math.max(dx, dz) / Math.hypot(dx, dz);
        x -= Math.sign(x) * dx * corner;
        z -= Math.sign(z) * dz * corner;
      }
      x *= 1 - (back ? 0.107 : 0.037) * v * v;
      const L = Math.min(a, b, xs.length - 1 - a, zs.length - 1 - b);
      const bend = (back ? 0.054 : 0.027) * u * u + (back ? 0.022 : 0.012) * v * v;
      let y = bend;
      if (padded) {
        const [height, tone] = levels[L] ?? [1, 1];
        const free = smooth(L, 6, 21);
        const seam = back ? Math.exp(-(((z + 0.135) / 0.013) ** 2)) : 0;
        const fold = 0.0017 * Math.sin(63 * x + 2 * v) + 0.0013 * Math.sin(137 * z - 13 * x);
        const crease = Math.exp(-(((Math.abs(x) - 0.175 + 0.024 * v) / 0.013) ** 2));
        const pressure = Math.exp(
          -((x + 0.017) ** 2 * 21 + (z - (back ? -0.081 : -0.101)) ** 2 * 25),
        );
        const bolster = back ? 0.023 * Math.exp(-(((z + 0.251) / 0.076) ** 2)) : 0;
        y +=
          height *
          (0.122 +
            free * (bolster - 0.022 * seam - 0.009 * crease - 0.023 * pressure) +
            (1 - free) * fold);
        shade[i] = tone * (1 - free * (0.28 * seam + 0.107 * crease + 0.042 * pressure));
        const turn = Math.max(0, 0.11 - y + bend);
        uv.setXY(
          i,
          (x + Math.sign(x) * turn * smooth(Math.abs(x), 0.22, 0.292)) / 0.24,
          (z + Math.sign(z) * turn * smooth(Math.abs(z), span - 0.079, span - 0.001)) / 0.26,
        );
      } else {
        const rim = L;
        y -= rim === 0 ? 0 : rim === 1 ? 0.014 : rim === 2 ? 0.018 : rim === 3 ? 0.02 : 0.021;
        shade[i] = rim < 2 ? 0.81 : 1;
        uv.setXY(i, z / 1.46, x / 0.17);
      }
      p.setXYZ(i, x, y, z);
    }
    if (!padded) {
      const faces = surface.getIndex()!;
      for (let i = 0; i < faces.count; i += 3) {
        const first = faces.getX(i);
        faces.setX(i, faces.getX(i + 2));
        faces.setX(i + 2, first);
      }
    }
    surface.setAttribute('thread', new BufferAttribute(shade, 1));
    surface.computeVertexNormals();
    k.add(padded ? hide : wood, surface);
  }
}

type Rail = readonly [number, number, number][];
function rail(k: Joinery, wood: Stock, x: number, stations: Rail) {
  const path = new CatmullRomCurve3(stations.map(([y, z, r]) => new Vector3(r, y, z)));
  const g = new PlaneGeometry(1, 1, 16, 46);
  const p = g.getAttribute('position'),
    uv = g.getAttribute('uv');
  const shade = new Float32Array(p.count);
  const length = path.getLength();
  for (let j = 0; j <= 46; j++) {
    const v = j / 46;
    const at = path.getPointAt(v);
    const d = path.getTangentAt(v);
    const inset = Math.min(1, (1 - v) * 38);
    const r = at.x * inset;
    for (let i = 0; i <= 16; i++) {
      const a = (i * Math.PI) / 8;
      const w = Math.cos(a),
        h = Math.sin(a);
      const y = Math.sign(h) * Math.abs(h) ** 0.57 * r;
      const u = Math.sign(w) * Math.abs(w) ** 0.57 * r;
      const t = j * 17 + i;
      p.setXYZ(t, x + u, at.y - d.z * y, at.z + d.y * y);
      uv.setXY(t, (v * length) / 1.46, i * 0.054);
      shade[t] = 0.81 + 0.19 * inset;
    }
  }
  g.setAttribute('thread', new BufferAttribute(shade, 1));
  g.computeVertexNormals();
  k.add(wood, g);
}

export function recliner(room: Joinery, s: Suite) {
  const k = located(room, [readingChair.x, 0, readingChair.z], readingChair.yaw);
  const wood = tint(s.wood, 1.33);
  panel(located(k, [0, 0.292, 0.055], 0, -0.121), wood, false);
  panel(located(k, [0, 0.67, -0.367], 0, 1.29), wood, true);
  for (const side of [-1, 1]) {
    const arm = side * readingChair.feetX;
    rail(k, wood, arm, [
      [0.012, 0.328, 0.017],
      [0.232, 0.286, 0.024],
      [0.451, 0.286, 0.023],
      [0.537, 0.314, 0.027],
      [0.591, 0.283, 0.036],
      [0.602, 0.135, 0.033],
      [0.573, -0.101, 0.032],
      [0.593, -0.254, 0.022],
      [0.642, -0.304, 0.019],
    ]);
    rail(k, wood, arm, [
      [0.012, -0.325, 0.018],
      [0.233, -0.228, 0.024],
      [0.362, -0.225, 0.032],
      [0.5, -0.257, 0.03],
      [0.681, -0.318, 0.023],
      [0.816, -0.348, 0.022],
      [0.851, -0.356, 0.016],
    ]);
    for (const z of [-0.325, 0.328]) {
      k.disc(ebony, [arm, 0.0065, z], 0.019, 0.013);
      k.disc(s.trim, [arm, 0.015, z], 0.019, 0.005);
    }
    for (const [y, z] of [
      [0.343, 0.281],
      [0.28, -0.224],
      [0.644, -0.306],
      [0.789, -0.34],
    ] as const) {
      const axis = (dx: number): Pt => [arm + side * dx, y, z];
      k.pin(wood, axis(-0.086), axis(0.006), 0.024, 16);
      k.pin(s.trim, axis(0.01), axis(0.026), 0.011, 16);
      k.pin(ebony, axis(0.026), axis(0.0265), 0.005, 12);
    }
  }
  for (const [y, z] of [
    [0.315, 0.281],
    [0.252, -0.224],
  ] as const)
    k.block(wood, [0, y, z], [0.657, 0.041, 0.038], 0.01);
}
