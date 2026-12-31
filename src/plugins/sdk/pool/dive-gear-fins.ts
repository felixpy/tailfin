import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  MathUtils,
  Mesh,
  MeshStandardNodeMaterial,
  type Material,
  type Object3D,
} from 'three/webgpu';
import { fract, fwidth, mix, smoothstep, uv, vec3 } from 'three/tsl';
import { portReturn } from './submerged-light';
import { point, Shell } from './dive-gear-shell';
import type { GearColor, GearContext } from './dive-gear';

const { cos, sin, PI } = Math;
const { smoothstep: ease } = MathUtils;
const steps = 40;
const count = 64;

function footPocket(ctx: GearContext, parent: Object3D, sign: number, compound: Material) {
  const rubber = new Shell();
  const sole = (i: number, h: number, scale: number) => {
    const a = (2 * PI * i) / count;
    const t = cos(a);
    const y = 83 + 141 * t;
    const x = 9 + 5 * ease(y, 50, 106) - 20 * ease(y, 132, 224);
    const half = 59 + 5 * t + 12 * t * t;
    return point(sign * (x + sin(a) * half * scale), 83 + 141 * t * scale, h);
  };
  const bottom = Array.from({ length: count }, (_, i) => sole(i, -82, 0.93));
  rubber.cap(bottom, point(sign * 9, 83, -82), 0x11171c, sign < 0);
  const lower = [
    [-82, 0.93],
    [-80, 0.978],
    [-75, 1],
    [-69, 1],
    [-67, 0.978],
    [-64, 0.981],
  ] as const;
  rubber.loft(
    count,
    lower.length,
    (i, j) => sole(i, lower[j]![0], lower[j]![1]),
    (_, j) => (j === 3 ? 0x384550 : 0x161e25),
    sign > 0,
  );

  const collar = (i: number, scale: number, lift: number) => {
    const p = sole(i, 0, 0.981);
    const a = Math.atan2((p.x * sign - 6) / 42, (p.y - 4) / 49);
    return point(
      sign * (6 + 42 * scale * sin(a)),
      4 + 49 * scale * cos(a),
      21 + 14 * cos(a) + lift,
    );
  };
  const upper = (i: number, j: number) => {
    const outer = sole(i, -64, 0.981);
    if (!j) return outer;
    const p = outer.lerp(collar(i, 1, 0), (j - 1) / 8);
    const rise = 38 - 0.49 * Math.max(0, p.y - 50) + 0.00058 * Math.max(0, p.y - 100) ** 2;
    p.z = rise - 0.31 * Math.max(0, 50 - p.y) - 6.5 * ((9 - j) / 8) ** 2;
    return p;
  };
  rubber.loft(
    count,
    10,
    upper,
    (_, j) => (j === 0 ? 0x0d1317 : j === 1 ? 0x1b252b : 0x232e34),
    sign > 0,
  );
  const edge = [
    [1, 0],
    [1.03, 2],
    [1.01, 5],
    [0.94, 6],
    [0.875, 3],
    [0.81, -6],
  ] as const;
  rubber.loft(
    count,
    edge.length,
    (i, j) => {
      const [f, lift] = edge[j]!;
      return upper(i, 9).add(collar(i, f, lift).sub(collar(i, 1, 0)));
    },
    (_, j) => (j === 2 ? 0x475763 : 0x131b21),
    sign > 0,
  );
  for (const level of [3.1, 4.4, 5.7, 7]) {
    rubber.loft(
      8,
      25,
      (i, j) => {
        const u = (j - 12) / 12,
          a = (PI * i) / 4;
        const p = upper(8 * u, level + 0.17 * cos(a) + 0.27 * u * u);
        p.z += 1.45 * sin(a) + 0.38 - 2.55 * u ** 8;
        return p;
      },
      0x151e24,
      sign > 0,
    );
  }
  for (const side of [-1, 1]) {
    rubber.loft(
      8,
      18,
      (i, j) => {
        const a = (PI * i) / 4;
        const u = j / 17;
        const path = side * count * (0.293 - 0.199 * u);
        const p = sole(path, -3 - 71 * u, 0.976);
        p.x += 4 * sign * cos(a);
        p.z += 4 * sin(a);
        return p;
      },
      0x10161b,
      true,
    );
  }
  rubber.attach(
    ctx,
    parent,
    compound,
    sign < 0 ? 'Left full-foot pocket' : 'Right full-foot pocket',
  );
}

export function laminate(ctx: GearContext, dye: GearColor) {
  const plate = ctx.bag.track(
    new MeshStandardNodeMaterial({
      name: 'Twill laminate and elastomer rails',
      side: DoubleSide,
      vertexColors: true,
    }),
  );
  const x = uv().x.abs(),
    y = uv().y;
  const field = uv().mul(95);
  const thread = fract(field.x.add(field.y.mul(3.5)));
  const distance = fwidth(field.x).max(fwidth(field.y).mul(3.5));
  const twill = smoothstep(0.16, 0.81, thread).mul(smoothstep(0.13, 0.65, distance).oneMinus());
  const root = smoothstep(0.083, 0.42, y);
  const rail = smoothstep(0.907, 0.946, x);
  const mark = y.sub(0.884).sub(x.mul(0.049));
  const aa = fwidth(mark).max(0.0001);
  const stripe = smoothstep(aa.negate(), aa, mark.abs().sub(0.0037)).oneMinus();
  const tone = mix(dye.mul(0.13), dye.mul(0.66), root).mul(twill.mul(0.22).add(0.915));
  const pigment = mix(tone, dye.mul(0.4).add(0.49), stripe.mul(0.83));
  const base = mix(pigment, vec3(0.009, 0.016, 0.021), rail);
  plate.colorNode = base;
  plate.emissiveNode = portReturn(ctx, base, 0.74);
  plate.roughnessNode = mix(twill.mul(0.134).add(0.309), 0.56, rail);
  return plate;
}

const profile = [
  [0, 1],
  [0.21, 1],
  [0.43, 1],
  [0.61, 1],
  [0.8, 1],
  [0.899, 1],
  [0.93, 1.4],
  [0.948, 3.9],
  [0.961, 7.1],
  [0.982, 7.1],
  [1, 5],
] as const;
const across = [
  ...profile
    .slice(1)
    .toReversed()
    .map(([x, z]) => [-x, z] as const),
  ...profile,
];
const ring = [...across, ...across.toReversed().map(([x, z]) => [x, -Math.min(3, z)] as const)];
const width = ring.length;
const ds = 0.721 / steps;

export function fin(
  ctx: GearContext,
  ankle: Object3D,
  sign: number,
  rubber: Material,
  plate: Material,
) {
  footPocket(ctx, ankle, sign, rubber);
  const geo = ctx.bag.track(new BufferGeometry());
  const heelCap = (steps + 1) * width;
  const tipCap = heelCap + width;
  const vertices = tipCap + width;
  const position = new BufferAttribute(new Float32Array(vertices * 3), 3).setUsage(
    DynamicDrawUsage,
  );
  const normal = new BufferAttribute(new Float32Array(vertices * 3), 3).setUsage(DynamicDrawUsage);
  const uv0 = new BufferAttribute(new Float32Array(vertices * 2), 2);
  const color = new BufferAttribute(new Float32Array(vertices * 3), 3);
  const faces: number[] = [];
  const sections = Array.from({ length: steps + 1 }, (_, j) => {
    const t = j / steps;
    const heel = ease(t, 0.02, 0.47);
    const half = 54 + 46 * heel - 3 * ease(t, 0.86, 1);
    const thickness = 1.73 - 0.95 * t;
    return ring.map(([x, z], i) => {
      const k = j * width + i;
      const h = j * width + ((i + 1) % width);
      if (j > 0) faces.push(k - width, h - width, k, k, h - width, h);
      uv0.setXY(k, x, t);
      const value = z < 0 ? 0.79 : 1;
      color.setXYZ(k, value, value, value);
      const notch = 27 * (1 - x * x) * ease(t, 0.885, 1);
      const p = {
        x: (sign * 9 + x * half) / 1000,
        back: notch / 1000,
        h: (z * thickness + 3.25 * x * x * heel) / 1000,
      };
      position.setXYZ(k, p.x, j * ds - p.back, p.h);
      return p;
    });
  });
  for (let i = 0; i < across.length - 1; i++) {
    const other = width - i - 1;
    faces.push(
      heelCap + i,
      heelCap + other,
      heelCap + other - 1,
      heelCap + i,
      heelCap + other - 1,
      heelCap + i + 1,
    );
    faces.push(
      tipCap + i,
      tipCap + i + 1,
      tipCap + other - 1,
      tipCap + i,
      tipCap + other - 1,
      tipCap + other,
    );
  }
  for (let i = 0; i < width; i++) {
    uv0.copyAt(heelCap + i, uv0, i);
    uv0.copyAt(tipCap + i, uv0, steps * width + i);
    color.setXYZ(heelCap + i, 0.29, 0.29, 0.29);
    color.setXYZ(tipCap + i, 0.29, 0.29, 0.29);
  }
  geo.setIndex(faces);
  geo.setAttribute('position', position);
  geo.setAttribute('normal', normal);
  geo.setAttribute('uv', uv0);
  geo.setAttribute('color', color);
  const sealEnds = () => {
    position.array.copyWithin(3 * heelCap, 0, 3 * width);
    position.array.copyWithin(3 * tipCap, 3 * steps * width, 3 * heelCap);
  };
  sealEnds();
  geo.computeVertexNormals();
  const rest = normal.clone();
  const tilt = (k: number, c: number, s: number) => {
    const ny = rest.getY(k),
      nz = rest.getZ(k);
    normal.setXYZ(k, rest.getX(k), c * ny - s * nz, s * ny + c * nz);
  };
  const blade = new Mesh(geo, plate);
  blade.name = sign < 0 ? 'Left long fin' : 'Right long fin';
  blade.castShadow = blade.receiveShadow = true;
  blade.frustumCulled = false;
  ankle.add(blade);

  let last = -1,
    previous = 0,
    load = 0;
  return (time: number, kick: number) => {
    const dt = time - last;
    if (dt === 0 && kick === previous) return;
    if (last < 0 || dt <= 0 || dt > 0.25) load = kick * 0.24;
    else {
      const drag = Math.tanh(((kick - previous) * 0.28) / dt);
      load += (drag + 0.16 * kick - load) * (1 - Math.exp(-dt * 10));
    }
    previous = kick;
    last = time;
    let y = 0.13,
      z = -0.081;
    for (let j = 0; j <= steps; j++) {
      const t = j / steps;
      const angle = -0.395 * ease(t, 0.092, 0.177) + 0.62 * load * ease(t, 0.158, 1);
      const c = cos(angle),
        s = sin(angle);
      if (j) {
        y += c * ds;
        z += s * ds;
      }
      const row = sections[j]!;
      for (let i = 0; i < width; i++) {
        const q = row[i]!;
        const index = j * width + i;
        position.setXYZ(index, q.x, y - c * q.back - s * q.h, z - s * q.back + c * q.h);
        tilt(index, c, s);
        if (j === steps) tilt(tipCap + i, c, s);
      }
    }
    sealEnds();
    position.needsUpdate = normal.needsUpdate = true;
  };
}
