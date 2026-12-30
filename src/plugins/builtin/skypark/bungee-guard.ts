import {
  BufferGeometry,
  DataTexture,
  DynamicDrawUsage,
  Float32BufferAttribute,
  LatheGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  Mesh,
  MeshStandardNodeMaterial,
  RepeatWrapping,
  Vector2,
} from 'three/webgpu';
import { deckHalf, far, half, netTop, rim, wall } from './bungee-bed';
import { netCoverage } from './bungee-weave';
import type { DeckFrame } from './deck-frame';
import type { ShipContext, Point } from './spec';

function diamond(ctx: ShipContext) {
  const size = 256;
  const pixels = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = (i + 0.5) / size,
        y = (j + 0.5) / size;
      const u = x + y - Math.round(x + y),
        v = x - y - Math.round(x - y);
      const a = Math.abs(u),
        b = Math.abs(v);
      const radius = Math.hypot(u * 0.91, v * 1.16);
      const knot = radius < 0.056;
      const d = Math.min(a, b);
      const relief = Math.sqrt(Math.max(0, 1 - (d / 0.026) ** 2));
      const twist = Math.cos(Math.PI * 2 * (a < b ? 23 * v + 7 * u : 23 * u - 7 * v));
      const tie = Math.sin((v * 3 + u) * Math.PI * 16);
      const shade = knot
        ? 0.64 + tie * 0.132 - MathUtils.smoothstep(radius, 0.025, 0.057) * 0.291
        : (0.33 + 0.57 * relief + twist * 0.101) *
          (0.743 + 0.257 * MathUtils.smoothstep(radius, 0.046, 0.096));
      const k = (j * size + i) * 4;
      pixels[k] = 103 * shade;
      pixels[k + 1] = 132 * shade;
      pixels[k + 2] = 137 * shade;
      pixels[k + 3] =
        255 *
        (1 -
          Math.min(
            MathUtils.smoothstep(d, 0.017, 0.025),
            MathUtils.smoothstep(radius, 0.052, 0.057),
          ));
    }
  const map = ctx.bag.track(new DataTexture(pixels, size, size));
  map.wrapS = map.wrapT = RepeatWrapping;
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = map.generateMipmaps = true;
  return ctx.bag.track(
    new MeshStandardNodeMaterial({
      name: 'Skybound · knotted catch net',
      map,
      roughness: 0.79,
      metalness: 0,
      ...netCoverage,
    }),
  );
}

export function catchNet(
  ctx: ShipContext,
  frame: DeckFrame,
  covers: DeckFrame['graphite'],
  accent: number,
) {
  const { painted, steel, graphite } = frame;
  const shade = 0x263946,
    zinc = 0x83959c;
  const geometry = ctx.bag.track(new BufferGeometry());
  const xyz: number[] = [],
    uv: number[] = [],
    normals: number[] = [],
    indices: number[] = [];
  const slack: number[] = [];
  function ferrule(x: number, z: number) {
    const ring = (batch: DeckFrame['steel'], colour: number, profile: [number, number][]) => {
      const outline = profile.map(([r, y]) => new Vector2(r, netTop + y));
      batch.add(colour, new LatheGeometry(outline, 20).translate(x, 0, z));
    };
    ring(steel, 0x8b979c, [
      [0.072, -0.238],
      [0.096, -0.234],
      [0.112, -0.202],
      [0.112, -0.082],
      [0.117, -0.069],
      [0.117, 0.021],
      [0.104, 0.035],
      [0.071, 0.035],
    ]);
    ring(covers, accent, [
      [0.111, -0.194],
      [0.117, -0.189],
      [0.117, -0.103],
      [0.111, -0.097],
    ]);
    ring(covers, 0x30414c, [
      [0.092, 0.031],
      [0.113, 0.03],
      [0.111, 0.044],
      [0.097, 0.053],
      [0.063, 0.057],
      [0, 0.059],
    ]);
  }
  function mast(x: number, z: number) {
    const base: Point = [x, rim - 0.4, z],
      cap: Point = [x, netTop, z];
    const outX = Math.abs(x) === half ? Math.sign(x) : 0;
    const outZ = z === wall ? 1 : z === far ? -1 : 0;
    steel.beam(zinc, base, [x + outX * 0.479, rim - 0.4, z + outZ * 0.479], 0.283, 0.335);
    graphite.beam(
      shade,
      [x, rim + 0.38, z],
      [x + outX * 0.522, rim - 0.31, z + outZ * 0.522],
      0.163,
      0.174,
    );
    graphite.rod(shade, base, cap, 0.078, 12);
    steel.rod(zinc, base, [x, rim + 0.51, z], 0.132, 12);
    covers.rod(0x273b47, [x, rim + 0.12, z], [x, rim + 2.12, z], 0.158, 16);
    covers.rod(accent, [x, rim + 1.96, z], [x, rim + 2.061, z], 0.164, 16);
    if (z === wall && Math.abs(x) === deckHalf) {
      graphite.rod(0x18242b, [x, -0.081, z], [x, 0.068, z], 0.164, 20);
      steel.rod(zinc, [x, 0.059, z], [x, 0.098, z], 0.144, 20);
      covers.rod(0x384951, [x, 0.082, z], [x, 1.385, z], 0.128, 18);
      covers.rod(accent, [x, 1.269, z], [x, 1.341, z], 0.131, 18);
    }
    ferrule(x, z);
  }
  function section(x: number, z: number, ex: number, ez: number, bays: number, last = false) {
    const dx = (ex - x) / bays,
      dz = (ez - z) / bays;
    const width = Math.hypot(dx, dz);
    const nx = -dz / width,
      nz = dx / width;
    const top = (u: number) => netTop - 0.128 * 4 * u * (1 - u);
    const col = 12,
      rows = 36;
    for (let b = 0; b < bays; b++) {
      const x0 = x + dx * b,
        z0 = z + dz * b;
      const point = (u: number, y: number): Point => [x0 + dx * u, y, z0 + dz * u];
      mast(x0, z0);
      graphite.rod(shade, point(0, rim + 0.033), point(1, rim + 0.033), 0.062, 10);
      for (const end of [0, 1]) {
        const at = (distance: number, h = 0): Point => {
          const u = end + (end ? -distance : distance) / width;
          return point(u, top(u) + h);
        };
        for (const h of [-0.041, 0.041])
          steel.beam(zinc, at(0.086, h), at(0.223, h), 0.089, 0.027, 0.007);
        graphite.rod(0x23313a, at(0.179, -0.066), at(0.179, 0.067), 0.028, 12);
        steel.rod(0x949f9f, at(0.179, 0.063), at(0.179, 0.077), 0.035, 6);
        steel.rod(zinc, at(0.151), at(0.334), 0.033, 12);
        painted.rod(accent, at(0.24), at(0.351), 0.041, 12);
        covers.rod(shade, at(0.342), at(0.421), 0.036, 10);
      }
      const inset = 0.358 / width;
      for (let i = 0; i < col; i++) {
        const u = Math.max(inset, i / col),
          r = Math.min(1 - inset, (i + 1) / col);
        graphite.rod(shade, point(u, top(u)), point(r, top(r)), 0.029, 8);
      }
      for (let i = 0; i <= col; i++)
        for (let j = 0; j <= rows; j++) {
          const u = i / col,
            v = j / rows;
          const k = xyz.length / 3;
          const y = MathUtils.lerp(rim, top(u), v);
          const taper = Math.sin(Math.PI * u) * Math.sin(Math.PI * v);
          xyz.push(x0 + u * dx - nx * taper * 0.043, y, z0 + u * dz - nz * taper * 0.043);
          normals.push(nx, 0, nz);
          uv.push(u * Math.round(width / 0.165), (y - rim) / 0.211);
          slack.push(Math.min(1, taper * 4));
          if (i < col && j < rows) {
            const next = k + rows + 1;
            indices.push(k, next, k + 1, k + 1, next, next + 1);
          }
        }
    }
    if (last) mast(ex, ez);
  }
  section(-deckHalf, wall, -half, wall, 2);
  section(-half, wall, -half, far, 5);
  section(-half, far, half, far, 4);
  section(half, far, half, wall, 5);
  section(half, wall, deckHalf, wall, 2, true);
  const positions = new Float32BufferAttribute(xyz, 3).setUsage(DynamicDrawUsage);
  geometry.setAttribute('position', positions);
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  const mesh = new Mesh(geometry, diamond(ctx));
  mesh.name = 'Skybound · perimeter';
  mesh.renderOrder = 1;
  mesh.receiveShadow = true;
  let bent = false;
  const update = (x: number, y: number, z: number) => {
    const gap = Math.max(0, deckHalf - Math.abs(x));
    const close = Math.min(half - Math.abs(x), z - far, Math.hypot(gap, wall - z)) < 1.22;
    if (!close && !bent) return;
    bent = close;
    for (let i = 0; i < xyz.length; i += 3) {
      const dx = x - xyz[i]!,
        dy = y - xyz[i + 1]!,
        dz = z - xyz[i + 2]!;
      const w = Math.max(0, 1 - (dx * dx + dy * dy + dz * dz) / 1.46);
      const bow = 0.28 * w * w * slack[i / 3]!;
      positions.array[i] = xyz[i]! - normals[i]! * bow;
      positions.array[i + 2] = xyz[i + 2]! - normals[i + 2]! * bow;
    }
    positions.needsUpdate = true;
  };
  return { mesh, update };
}
