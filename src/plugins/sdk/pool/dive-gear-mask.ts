import {
  CatmullRomCurve3,
  DoubleSide,
  Group,
  MeshPhysicalNodeMaterial,
  MeshStandardNodeMaterial,
  type Material,
  type Object3D,
} from 'three/webgpu';
import { dot, mix, normalView, positionViewDirection, uv, vec3 } from 'three/tsl';
import { reflection } from '../surface';
import { point, Shell } from './dive-gear-shell';
import type { GearColor, GearContext } from './dive-gear';

const { cos, sin, PI } = Math;
const graphite = 0x131e23;
const seal = 0x222e34;
const edge = 0x354248;
const n = 64;

const outline = new CatmullRomCurve3(
  [
    point(12, 0, 104),
    point(17, 0, 114),
    point(32, 0, 119),
    point(50, 0, 120),
    point(63, 0, 115),
    point(67, 0, 104),
    point(65, 0, 91),
    point(55, 0, 80),
    point(39, 0, 69),
    point(29, 0, 70),
    point(21, 0, 79),
    point(15, 0, 91),
  ],
  true,
).getSpacedPoints(n);
const plane = (x: number, z: number) => 151 - 0.276 * (x - 36) + 0.137 * (z - 96);

function eyepiece(rubber: Shell, bezel: Shell, glass: Shell, sign: number) {
  const flip = sign < 0;
  const lip = (i: number, scale: number, raise: number) => {
    const q = outline[i]!;
    const x = 39 + (q.x - 39) * scale;
    const z = 96 + (q.z - 96) * scale;
    return point(x * sign, plane(x, z) + raise, z);
  };
  const lens = Array.from({ length: n }, (_, i) => lip(i, 1, 0));
  glass.cap(lens, point(sign * 39, plane(39, 96), 96), 0xffffff, flip);
  const skirt = [
    [1.27, 0],
    [1.275, 0.14],
    [1.17, 0.26],
    [1.19, 0.88],
    [1.16, 1],
  ] as const;
  rubber.loft(
    n,
    skirt.length,
    (i, j) => {
      const [scale, t] = skirt[j]!;
      const q = lip(i, scale, -2);
      const cheek = 132 - 0.0094 * q.x * q.x;
      q.y = cheek + t * (q.y - cheek);
      return q;
    },
    (_, j) => (j === 1 ? edge : seal),
    flip,
  );
  const gasket = [
    [1.17, -4.5],
    [1.184, -2],
    [1.167, 0.6],
    [1.04, 1.7],
    [0.995, 1.9],
    [0.976, 0.4],
    [0.976, -1.6],
  ] as const;
  rubber.loft(
    n,
    gasket.length,
    (i, j) => lip(i, gasket[j]![0], gasket[j]![1]),
    (_, j) => (j === 4 ? edge : graphite),
    flip,
  );
  const trim = [
    [1.162, -3],
    [1.185, -1],
    [1.183, 0.9],
    [1.148, 2.8],
    [1.051, 2.8],
    [1.036, 1.35],
  ] as const;
  bezel.loft(
    n,
    trim.length,
    (i, j) => lip(i, trim[j]![0], trim[j]![1]),
    (_, j) => (j < 2 ? 0x829090 : 0xeff5f5),
    flip,
  );
}

function nose(rubber: Shell, bezel: Shell) {
  const form = [
    [40, 14, 151],
    [43, 22, 156],
    [50, 24, 161],
    [58, 23, 165],
    [65, 20.5, 166],
    [75, 17, 165],
    [86, 13, 161],
    [95, 11, 159],
    [104, 10, 157],
    [110, 9, 154],
  ] as const;
  const ring = (i: number, j: number) => {
    const a = (i * PI) / 20,
      [h, r, tip] = form[j]!;
    const x = sin(a);
    return point(r * x, tip - 21 + 21 * cos(a), h + 4 * x * x * Math.max(0, 1 - j / 5));
  };
  rubber.loft(40, form.length, ring, (_, j) => (j === 0 ? graphite : seal), true);
  rubber.cap(
    Array.from({ length: 40 }, (_, i) => ring(i, 0)),
    point(0, 132, 40),
    graphite,
  );
  rubber.cap(
    Array.from({ length: 40 }, (_, i) => ring(i, form.length - 1)),
    point(0, 134, 110),
    seal,
    true,
  );
  const bridge = [
    [97, 10, 156],
    [99, 12, 161],
    [105, 12, 162],
    [111, 16, 161],
    [115, 20, 158],
    [117, 23, 153],
  ] as const;
  const bar = (i: number, j: number) => {
    const [z, w, y] = bridge[j]!;
    const a = (PI * i) / 16;
    return point(w * sin(a), y - 6 + 6 * cos(a), z + 2 * sin(a) ** 2);
  };
  bezel.loft(32, bridge.length, bar, 0xb6c6c7, true);
  for (const j of [0, bridge.length - 1]) {
    const [, , y] = bridge[j]!;
    bezel.cap(
      Array.from({ length: 32 }, (_, i) => bar(i, j)),
      point(0, y - 6, bridge[j]![0]),
      0xb6c6c7,
      j !== 0,
    );
  }
}

function strap(rubber: Shell, bezel: Shell, sign: number) {
  const points = [
    [70, 129, 100],
    [76, 111, 105],
    [79, 92, 111],
    [79, 69, 117],
    [82, 46, 122],
    [85, 24, 126],
    [80, 0, 128],
    [73, -21, 127],
    [56, -45, 125],
    [32, -64, 124],
    [0, -71, 123],
  ] as const;
  const band = new CatmullRomCurve3(points.map(([x, y, z]) => point(sign * x, y, z)));
  const section = [
    [0, 1],
    [0.65, 1],
    [1, 0.84],
    [1, -0.84],
    [0.55, -1],
    [-0.55, -1],
    [-1, -0.84],
    [-1, 0.84],
    [-0.65, 1],
  ] as const;
  const samples = 56;
  for (const split of [-1, 1]) {
    const path = Array.from({ length: samples + 1 }, (_, i) => {
      const t = i / samples;
      const p = band.getPointAt(t);
      const d = band.getTangentAt(t);
      const normal = point(-d.y * sign, d.x * sign, 0).normalize();
      const width = normal.clone().cross(d).multiplyScalar(-sign).normalize();
      const opening = Math.max(0, (t - 0.51) / 0.49);
      const lift = opening * opening * (3 - 2 * opening);
      p.addScaledVector(width, split * (4.2 + 10 * lift));
      p.addScaledVector(normal, (-1.8 + 0.72 * split) * lift);
      return { p, normal, width };
    });
    rubber.loft(
      section.length,
      path.length,
      (i, j) => {
        const { p, normal, width } = path[j]!;
        const [x, y] = section[i]!;
        return p
          .clone()
          .addScaledVector(normal, x * 1.62)
          .addScaledVector(width, y * 4.25);
      },
      (_, j) => (j % 2 ? 0x182227 : 0x1d282c),
      sign < 0,
    );
  }
  const keeper = [
    [0.154, 1],
    [0.159, 1.35],
    [0.184, 1.35],
    [0.189, 1],
  ] as const;
  rubber.loft(
    section.length,
    keeper.length,
    (i, j) => {
      const [t, k] = keeper[j]!;
      const p = band.getPointAt(t),
        d = band.getTangentAt(t);
      const normal = point(-d.y * sign, d.x * sign, 0).normalize();
      const width = normal.clone().cross(d).multiplyScalar(-sign).normalize();
      const [x, y] = section[i]!;
      return p.addScaledVector(normal, x * 2.95 * k).addScaledVector(width, y * (7.5 + 2 * k));
    },
    (_, j) => (j === 1 ? seal : edge),
    sign < 0,
  );
  const buckle = (i: number, r: number, x: number) => {
    const a = (i * PI) / 18;
    const y = r * cos(a);
    return point(sign * (75 + x - 0.21 * y), 114 + y, 103 + sin(a) * r - 0.18 * y);
  };
  const hub = [
    [11, -6],
    [12.5, -2],
    [12, 3],
    [10, 5],
    [7.2, 5],
    [6.5, 4],
  ] as const;
  rubber.loft(
    36,
    hub.length,
    (i, j) => buckle(i, hub[j]![0], hub[j]![1]),
    (_, j) => (j === 2 ? edge : graphite),
    sign < 0,
  );
  const dial = [
    [7.4, 3],
    [7.4, 5],
    [6.5, 6],
    [5.2, 6],
    [4.7, 5.4],
  ] as const;
  bezel.loft(36, dial.length, (i, j) => buckle(i, dial[j]![0], dial[j]![1]), 0xb8c7c8, sign < 0);
  rubber.cap(
    Array.from({ length: 36 }, (_, i) => buckle(i, 4.7, 5.4)),
    buckle(0, 0, 5.4),
    seal,
    sign < 0,
  );
}

export function faceMask(ctx: GearContext, head: Object3D, compound: Material, dye: GearColor) {
  const group = new Group();
  group.name = 'Low volume mask';
  head.add(group);
  const rubber = new Shell(),
    bezel = new Shell(),
    glass = new Shell();
  for (const side of [-1, 1]) {
    eyepiece(rubber, bezel, glass, side);
    strap(rubber, bezel, side);
  }
  nose(rubber, bezel);
  const frame = ctx.bag.track(
    new MeshStandardNodeMaterial({
      name: 'Reinforced mask frame',
      side: DoubleSide,
      vertexColors: true,
      roughness: 0.319,
    }),
  );
  frame.colorNode = dye.mul(0.72);
  frame.emissiveNode = dye.mul(0.054);

  const optics = ctx.bag.track(
    new MeshPhysicalNodeMaterial({
      name: 'Tempered coated glass',
      roughness: 0.081,
      metalness: 0.34,
      ior: 1.51,
      clearcoat: 0.47,
      clearcoatRoughness: 0.105,
      side: DoubleSide,
    }),
  );
  const fresnel = dot(normalView, positionViewDirection).abs().clamp().oneMinus().pow(4);
  const gradient = mix(vec3(0.007, 0.019, 0.035), vec3(0.021, 0.077, 0.095), uv().y);
  optics.colorNode = gradient.add(fresnel.mul(vec3(0.045, 0.078, 0.103)));
  optics.emissiveNode = reflection(ctx.reflectSky, [0.046, 0.091, 0.106])
    .mul(0.34)
    .add(gradient.mul(0.43));
  rubber.attach(ctx, group, compound, 'Silicone skirt and split strap');
  bezel.attach(ctx, group, frame, 'Mask rim and pivot buckles');
  glass.attach(ctx, group, optics, 'Inclined glass lenses');
  return group;
}
