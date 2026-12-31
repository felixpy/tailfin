import {
  DataTexture,
  DoubleSide,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  MeshBasicNodeMaterial,
  MeshStandardNodeMaterial,
  PlaneGeometry,
  RGFormat,
  Vector3,
} from 'three/webgpu';
import { ImprovedNoise } from 'three/examples/jsm/math/ImprovedNoise.js';
import {
  float,
  fwidth,
  instanceIndex,
  mix,
  texture,
  uv,
  varying,
  vec2,
  vec3,
  vertexColor,
} from 'three/tsl';
import { proceduralBumpNormal } from '@/plugins/sdk/surface';
import { proximity } from './proximity';
import type { Coatings } from './sky-gate-finish';
import { Works, span, turn } from './sky-gate-works';
import type { ShipContext } from './spec';

const tableX = 0.695;
const tableZ = 0.053;
const footX = 0.341;
const footZ = 0.29;
const cloth = 8;
const metal = 16;
const stone = 24;
const teak = 0xa6764b;
const brass = 0xcfac7a;
const dark = 0x354443;

type Bend = readonly [y: number, z: number];
function lamination(w: Works, x: number, path: readonly Bend[], width: number, depth: number) {
  const section = [
    [-1, -0.61],
    [-0.72, -1],
    [0.72, -1],
    [1, -0.61],
    [1, 0.61],
    [0.72, 1],
    [-0.72, 1],
    [-1, 0.61],
    [-1, -0.61],
  ] as const;
  const rows = path.map((_, i) => i);
  const length = w.course(rows, (i) => [x, ...path[i]!]);
  const normal = path.map((_, i) => {
    const [a, b] = path[Math.max(0, i - 1)]!;
    const [c, d] = path[Math.min(path.length - 1, i + 1)]!;
    const t = Math.hypot(c - a, d - b);
    return [(b - d) / t, (c - a) / t] as const;
  });
  const loop = section.map((_, i) => i);
  const around = w.course(loop, (i) => [section[i]![0] * width, section[i]![1] * depth, 0]);
  const point = (i: number, j: number, scale = 1) => {
    const [y, z] = path[j]!;
    const [u, v] = section[i]!;
    const [dy, dz] = normal[j]!;
    return [x + u * width * scale, y + dy * v * depth * scale, z + dz * v * depth * scale] as const;
  };
  w.skin(
    'trim',
    (i, j) => (path[j]![0] === 0 ? dark : i === 1 || i === 2 ? 0x805338 : teak),
    loop,
    rows,
    point,
    (i, j) => [around(i), length(j)],
    true,
  );
  for (const j of [0, path.length - 1]) {
    if (path[j]![0] === 0) continue;
    w.skin(
      'trim',
      0x99603b,
      loop,
      [1, 0],
      (i, r) => point(i, j, r),
      (i, r) => [i * 0.011, r * 0.042],
      j !== 0,
    );
  }
}

function readingChair(w: Works) {
  const arms = [
    [0, footZ],
    [0.013, footZ],
    [0.487, 0.243],
    [0.52, 0.235],
    [0.548, 0.22],
    [0.57, 0.197],
    [0.585, 0.166],
    [0.591, 0.129],
    [0.616, -0.144],
    [0.615, -0.182],
    [0.604, -0.217],
    [0.583, -0.242],
    [0.553, -0.258],
    [0.519, -0.265],
    [0.013, -footZ],
    [0, -footZ],
  ] as const;
  const rail = [
    [0.34, 0.31],
    [0.389, 0.31],
    [0.411, 0.286],
    [0.412, 0.244],
    [0.361, -0.124],
    [0.366, -0.175],
    [0.397, -0.215],
    [0.452, -0.238],
    [0.986, -0.365],
    [1.013, -0.365],
  ] as const;
  for (const sign of [-1, 1]) {
    lamination(w, sign * footX, arms, 0.031, 0.024);
    lamination(w, sign * 0.297, rail, 0.024, 0.022);
    for (const [h, z] of [
      [0.408, 0.251],
      [0.463, -0.268],
    ] as const) {
      w.skin(
        'trim',
        (_, r) => (r > 0.011 ? 0x53341d : brass),
        span(0, turn, 8),
        [0.013, 0.01, 0],
        (u, r) => [sign * (r > 0.011 ? 0.371 : 0.375), h + r * Math.cos(u), z + r * Math.sin(u)],
        (_, r) => [metal, r],
        sign < 0,
      );
    }
  }
  w.block('trim', 0x925936, 0, 0.371, 0.306, 0.594, 0.048, 0.048);
  w.block('trim', 0x925936, 0, 0.355, -0.154, 0.594, 0.021, 0.031);
  w.block('trim', 0x925936, 0, 0.978, -0.363, 0.594, 0.038, 0.033);
  const sling = [
    [0.341, 0.298],
    [0.346, 0.32],
    [0.359, 0.341],
    [0.375, 0.354],
    [0.396, 0.357],
    [0.417, 0.349],
    [0.434, 0.33],
    [0.444, 0.301],
    [0.446, 0.244],
    [0.395, -0.116],
    [0.416, -0.168],
    [0.463, -0.192],
    [0.63, -0.224],
    [0.856, -0.303],
    [0.978, -0.333],
    [1.006, -0.342],
    [1.017, -0.364],
    [1.003, -0.388],
    [0.98, -0.395],
    [0.968, -0.376],
  ] as const;
  const run = sling.map((_, i) => i);
  const length = w.course(run, (i) => [0, ...sling[i]!]);
  w.skin(
    'trim',
    (x) => (Math.abs(x) > 0.97 ? 0xaa8964 : Math.abs(x) > 0.89 ? 0xfaf0d2 : 0xe2ddd3),
    [-1, -0.955, -0.86, -0.54, 0, 0.54, 0.86, 0.955, 1],
    run,
    (x, i) => {
      const [y, z] = sling[i]!;
      const sag = (1 - x * x) * Math.sin(Math.PI * Math.min(1, Math.max(0, (i - 7) / 7)));
      return [
        x * 0.294,
        y - 0.034 * sag,
        z - 0.055 * sag * Math.min(1, Math.max(0, (i - 9) * 0.5)),
      ];
    },
    (x, i) => [cloth + x * 0.294, length(i)],
  );
}

function sideTable(w: Works) {
  const profile = [
    [0.164, 0, dark],
    [0.166, 0.015, dark],
    [0.156, 0.026, brass],
    [0.061, 0.047, dark],
    [0.036, 0.074, dark],
    [0.028, 0.398, 0x776450],
    [0.051, 0.444, brass],
    [0.216, 0.466, 0x765039],
    [0.242, 0.475, brass],
    [0.243, 0.498, brass],
    [0.235, 0.504, 0xf4d695],
    [0.221, 0.5, 0x755444],
  ] as const;
  const sweep = span(-Math.PI, Math.PI, 32);
  w.skin(
    'trim',
    (_, i) => profile[i]![2],
    sweep,
    profile.map((_, i) => i),
    (u, i) => {
      const [r, h] = profile[i]!;
      return [tableX + r * Math.sin(u), h, tableZ + r * Math.cos(u)];
    },
    (u, i) => [metal + u * 0.2, profile[i]![1]],
  );
  w.skin(
    'trim',
    0xe9ddbf,
    sweep,
    [0.229, 0],
    (u, r) => [tableX + r * Math.sin(u), 0.502, tableZ + r * Math.cos(u)],
    (u, r) => [stone + r * Math.sin(u), r * Math.cos(u)],
  );
}

function finishGrain(ctx: ShipContext) {
  const n = 128;
  const field = new ImprovedNoise();
  const channels = new Uint8ClampedArray(n * n * 2);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const u = (x + 0.53 * y) / n,
        v = (y - 0.53 * x) / n;
      const dust = field.noise(u * 85, v * 82, 1.1);
      const grain = field.noise(u * 17, v * 9, 2.8);
      const bed = field.noise(u * 4, v * 1.5, 5.2) + grain * 0.16 + dust * 0.042;
      const seam = Math.max(0, 1 - Math.abs(bed - 0.26) * 18);
      const i = (y * n + x) * 2;
      channels[i] = 191 + 36 * bed + 21 * grain + 23 * dust - 56 * seam;
      const rings = x * 0.18 + field.noise(x * 0.075, y * 0.037, 4.2) * 0.45;
      const fibre = field.noise(x * 0.725, y * 0.134, 2.8);
      channels[i + 1] = 171 + 59 * field.noise(rings, y * 0.015, 0.83) + 68 * fibre + 12 * dust;
    }
  }
  const slice = ctx.bag.track(new DataTexture(new Uint8Array(channels.buffer), n, n, RGFormat));
  slice.generateMipmaps = true;
  slice.minFilter = LinearMipmapLinearFilter;
  slice.magFilter = LinearFilter;
  slice.needsUpdate = true;
  return slice;
}

function furniture(ctx: ShipContext, paint: Coatings) {
  const w = new Works();
  readingChair(w);
  sideTable(w);
  const mesh = w.finish(ctx, paint).children[0] as Mesh;
  const positions = mesh.geometry.getAttribute('position');
  const normals = mesh.geometry.getAttribute('normal');
  const radial = new Vector3(),
    normal = new Vector3();
  for (let i = 0; i < positions.count; i++) {
    if (positions.getX(i) < tableX - 0.25) continue;
    radial.set(positions.getX(i) - tableX, 0, positions.getZ(i) - tableZ).normalize();
    normal.fromBufferAttribute(normals, i);
    radial.multiplyScalar(radial.dot(normal)).setY(normal.y).normalize();
    normals.setXYZ(i, radial.x, radial.y, radial.z);
  }
  const surface = ctx.bag.track(
    new MeshStandardNodeMaterial({
      name: 'Sky Gate · teak and canvas',
      side: DoubleSide,
      vertexColors: true,
      envMapIntensity: 0.55,
    }),
  );
  const p = uv().mul(vec2(1248, 912));
  const canvas = p.x.sub(cloth).abs().lessThan(1);
  const bronze = p.x.sub(metal).abs().lessThan(2);
  const marble = p.x.sub(stone).abs().lessThan(1);
  const chair = varying(float(instanceIndex)).mul(0.618034).fract();
  const palette = chair
    .lessThan(0.44)
    .select(
      vec3(0.103, 0.366, 0.348),
      chair.lessThan(0.76).select(vec3(1, 0.831, 0.531), vec3(0.606, 0.219, 0.091)),
    );
  const across = p.x.sub(cloth).abs();
  const hem = across.smoothstep(0.25, 0.255);
  const stripe = across.sub(0.265).abs().smoothstep(0.003, 0.005);
  const stitch = across.sub(0.242).abs().smoothstep(0.001, 0.0025).oneMinus().mul(0.8);
  const border = mix(
    hem,
    hem.mul(stripe).max(stitch),
    fwidth(across).smoothstep(0.002, 0.014).oneMinus(),
  );
  const threads = p.mul(vec2(218, 184));
  const filter = fwidth(threads).length().smoothstep(0.21, 0.8).oneMinus();
  const weave = threads.x
    .mul(turn)
    .sin()
    .add(threads.y.mul(turn).add(threads.x.mul(Math.PI).sin()).sin())
    .mul(filter)
    .mul(0.118)
    .add(1);
  const linen = mix(palette, vec3(1), border).mul(weave);
  const sample = marble.select(p.sub(vec2(stone, 0)).mul(2).add(0.5), p.mul(vec2(4.42, 0.49)));
  const pigment = texture(finishGrain(ctx), sample);
  const grain = pigment.g.mul(1.04).add(0.305);
  const inlay = pigment.r.mul(1.24);
  const colour = canvas.select(linen, bronze.select(vec3(1), vec3(marble.select(inlay, grain))));
  surface.colorNode = colour;
  surface.roughnessNode = canvas.select(
    0.851,
    bronze.select(0.338, marble.select(inlay.mul(-0.28).add(0.646), 0.49)),
  );
  surface.normalNode = proceduralBumpNormal(
    canvas.select(weave, bronze.select(1, marble.select(inlay, grain))),
    0.00051,
  );
  surface.metalnessNode = bronze.select(0.657, 0.015);
  surface.emissiveNode = vertexColor().rgb.mul(colour).mul(0.046);
  return { shape: mesh.geometry, surface };
}

function contacts(ctx: ShipContext) {
  const pad = ctx.bag.track(
    new PlaneGeometry(1.92, 1.19).rotateX(-Math.PI / 2).translate(0.26, 0.005, 0),
  );
  const shadow = ctx.bag.track(
    new MeshBasicNodeMaterial({
      name: 'Sky Gate · veranda contact',
      color: 0x1f1714,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const p = uv().sub(0.5).mul(vec2(1.92, -1.19)).add(vec2(0.26, 0));
  const foot = p.abs().sub(vec2(footX, footZ)).length();
  const leg = foot
    .smoothstep(0.018, 0.063)
    .oneMinus()
    .mul(0.598)
    .add(foot.smoothstep(0.025, 0.163).oneMinus().mul(0.168));
  const wash = p.length().smoothstep(0.082, 0.594).oneMinus().mul(0.49);
  const base = p.sub(vec2(tableX, tableZ)).length();
  const tabletop = base
    .smoothstep(0.164, 0.203)
    .oneMinus()
    .mul(0.665)
    .add(base.smoothstep(0.11, 0.4).oneMinus().mul(0.301));
  shadow.opacityNode = leg.add(wash).max(tabletop).min(0.873);
  return { pad, shadow };
}

function arrange(placements: readonly Matrix4[], side: number) {
  const occupied: Matrix4[] = [];
  for (const pose of placements) {
    const e = pose.elements;
    const seed =
      Math.imul(Math.round(e[12] * 10), 16807) ^
      Math.imul(Math.round(e[13] * 10), 92141) ^
      Math.imul(Math.round(e[14] * 10), 13007) ^
      Math.imul(side, 347);
    let n = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b);
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    const id = (n ^ (n >>> 16)) >>> 0;
    if ((id & 255) >= 66) continue;
    const end = id & 256 ? -1 : 1;
    const x = end * (1.928 + ((id >>> 9) & 255) * 0.00082);
    const z = 0.833 + (((id >>> 17) & 255) - 128) * 0.00025;
    const yaw = -end * (0.064 + ((id >>> 25) & 127) * 0.00105);
    const bay = new Matrix4().makeRotationY(yaw).setPosition(x, 0, z);
    occupied.push(bay.premultiply(pose));
  }
  return occupied;
}

export function verandaSets(ctx: ShipContext, paint: Coatings, placements: Matrix4[]): Group {
  const group = new Group();
  group.name = 'Sky Gate · reading terraces';
  if (!placements.length) return group;
  const { shape, surface } = furniture(ctx, paint);
  const { pad, shadow } = contacts(ctx);
  for (const side of [-1, 1]) {
    const bays = arrange(placements, side);
    if (!bays.length) continue;
    const sets = proximity(ctx, surface.name, shape, surface, bays, 43, 24, {
      name: shadow.name,
      geometry: pad,
      material: shadow,
      order: -2,
    });
    sets.scale.x = side;
    group.add(sets);
  }
  return group;
}
