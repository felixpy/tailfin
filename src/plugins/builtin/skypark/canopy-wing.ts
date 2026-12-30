import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  MathUtils,
  Mesh,
  Vector3,
  Sphere,
} from 'three/webgpu';
import type { Dye } from './outfit';
import { ripstop } from './canopy-fabric';
import type { JumpPose, ShipContext } from './spec';

const profile = [
  [0.018, 0.068, 0.046],
  [0.006, 0.066, 0.057],
  [0, 0.068, 0.071],
  [0.004, 0.074, 0.088],
  [0.018, 0.084, 0.104],
  [0.049, 0.1, 0.121],
  [0.095, 0.13, 0.136],
  [0.15, 0.168, 0.146],
  [0.22, 0.22, 0.151],
  [0.3, 0.3, 0.149],
  [0.38, 0.38, 0.144],
  [0.47, 0.47, 0.133],
  [0.555, 0.555, 0.119],
  [0.636, 0.636, 0.105],
  [0.708, 0.708, 0.088],
  [0.77, 0.77, 0.073],
  [0.824, 0.824, 0.058],
  [0.874, 0.874, 0.043],
  [0.918, 0.918, 0.029],
  [0.954, 0.954, 0.017],
  [0.98, 0.98, 0.008],
  [1, 1, 0],
] as const;
const loadPoints = [6, 9, 12, 15, profile.length - 1];
const bays = 18;
const divisions = 7;
const stride = profile.length * 2;
const tracks = bays * (divisions + 1);
const smooth = MathUtils.smoothstep;

function column(index: number) {
  const bay = Math.floor(index / (divisions + 1));
  const across = (index % (divisions + 1)) / divisions;
  const u = (bay + across) / bays;
  const x = 2 * u - 1;
  const s = Math.abs(x);
  const theta = x * 0.812;
  const side = Math.sin(theta);
  const up = Math.cos(theta);
  const taper = 1 - 0.14 * x * x - 0.103 * s ** 6;
  const chord = 2.84 * taper;
  const bulge = Math.pow(across * (1 - across) * 4, 0.78);
  const rib = Math.cos(Math.PI * (bay + across));
  const seam = Math.pow(Math.abs(rib), 6) * (rib > 0 ? 1 : 0.73);
  const topShade = 0.962 + 0.07 * bulge - 0.24 * seam;
  const lowerShade = 0.936 + 0.076 * bulge - 0.264 * seam;
  const samples = profile.map(([upper, lower, height], row) => {
    const pressure = Math.min(1, (1 - lower) * 4.8) * taper;
    const tension = Math.cos(Math.PI * (lower - 0.13) * 9);
    const tab = loadPoints.includes(row) && rib > 0 ? seam : 0;
    const bias = Math.sin(23 * lower + 67 * x) + 0.51 * Math.cos(45 * lower - 83 * x);
    const wrinkle = bias * bulge * (0.003 + 0.004 * Math.abs(rib));
    const top = height * chord + pressure * (0.047 * bulge - 0.008 * rib + wrinkle);
    const bottom =
      pressure * (-0.048 * bulge - 0.012 + 0.009 * rib * tension - 0.028 * tab - 1.21 * wrinkle);
    const scallop = smooth(lower, 0.68, 1);
    const previous = profile[Math.max(0, row - 1)]![1];
    const bend =
      smooth((previous + lower) * 0.5, 0.681 - 0.114 * smooth(s, 0.746, 1), 0.864) *
      (1 + 0.058 * rib);
    const dChord = (lower - previous) * chord;
    const folded = Math.sin(31 * x + lower * 9.1) + Math.sin(55 * x - lower * 4.3) * 0.48;
    return {
      top,
      bottom,
      patch: 1 - 0.27 * tab,
      topZ: (upper - 0.495) * chord + 0.126 * x * x,
      bottomZ: (lower - 0.495) * chord + 0.126 * x * x,
      topY: 0.214 * chord * upper,
      bottomY: 0.214 * chord * lower,
      stow: folded * 0.096 - 1.47 * lower,
      scallop,
      bend,
      dChord,
      v: row < 7 ? (row * 0.15) / 7 : upper,
    };
  });
  const leverage = (0.13 + 0.81 * smooth(s, 0.03, 0.33) + 0.09 * smooth(s, 0.57, 0.93)) / taper;
  return { u, x, s, side, up, topShade, lowerShade, samples, leverage };
}

const sections = Array.from({ length: tracks }, (_, i) => column(i));

function lowerAt(rib: number, row: number) {
  const track = rib === bays ? tracks - 1 : rib * (divisions + 1);
  return track * stride + row * 2 + 1;
}

function cutPanels() {
  const triangles: number[] = [];
  const color: number[] = [];
  const uv: number[] = [];
  const binding: number[] = [];
  const skirt: number[] = [];
  function tint(value: number, u: number, v: number) {
    color.push(value, value, value);
    uv.push(u, v);
  }
  function join(a: number, b: number, c: number, d: number) {
    triangles.push(a, b, c, c, b, d);
  }
  for (let i = 0; i < tracks; i++) {
    const { topShade, lowerShade, samples, u } = sections[i]!;
    for (let j = 0; j < profile.length; j++) {
      const k = i * stride + j * 2;
      tint(topShade, u, samples[j]!.v);
      tint(lowerShade * samples[j]!.patch, u, samples[j]!.v);
      if (j === profile.length - 1 || i % (divisions + 1) === divisions) continue;
      join(k, k + 2, k + stride, k + stride + 2);
      join(k + 1, k + stride + 1, k + 3, k + stride + 3);
    }
  }

  function wall(source: number, value: number, initial: boolean, tail = false) {
    const index = uv.length / 2;
    for (let i = source - 1; i <= (tail ? source - 1 : source); i++) {
      binding.push(i);
      tint(value, uv[2 * i]!, uv[2 * i + 1]!);
    }
    if (tail) triangles.push(index - 2, index - 1, index);
    else if (!initial) join(index - 2, index - 1, index, index + 1);
  }
  for (let i = 0; i < tracks; i++) wall(i * stride + 15, 0.013, i % (divisions + 1) === 0);
  for (let i = 0; i <= bays; i++) {
    const outside = i === 0 || i === bays;
    for (let row = 0; row < (outside ? profile.length : 8); row++) {
      const value = outside ? 0.925 : 0.47 * (1 - row / 8) ** 2 + 0.044;
      wall(lowerAt(i, row), value, row === 0, row === profile.length - 1);
    }
  }
  for (const rib of [0, bays]) {
    for (let row = 1; row < profile.length - 1; row++) {
      const source = lowerAt(rib, row);
      const index = uv.length / 2;
      const v = uv[2 * source + 1]!;
      const height =
        (0.179 + 0.031 * Math.cos((v - 0.13) * Math.PI * 9)) *
        smooth(v, 0, 0.13) *
        (1 - smooth(v, 0.77, 0.992));
      skirt.push(height);
      tint(0.97, rib / bays, v);
      if (row === 1) triangles.push(source - 2, source, index);
      else join(source - 2, source, index - 1, index);
      if (row === profile.length - 2) triangles.push(source, source + 2, index);
    }
  }
  return { triangles, color, uv, binding, skirt };
}

export function ramAirWing(ctx: ShipContext, dye: Dye) {
  const { triangles, color, uv, binding, skirt } = cutPanels();
  const geometry = ctx.bag.track(new BufferGeometry());
  const points = new Float32Array(color.length);
  const vectors = new Float32Array(color.length);
  const position = new BufferAttribute(points, 3).setUsage(DynamicDrawUsage);
  const normal = new BufferAttribute(vectors, 3).setUsage(DynamicDrawUsage);
  const offsets = Uint16Array.from(triangles, (i) => i * 3);
  geometry.setIndex(triangles);
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', normal);
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(color), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  geometry.boundingSphere = new Sphere(new Vector3(0, 2, 1), 6);
  const mesh = new Mesh(geometry, ripstop(ctx, dye));
  mesh.name = 'Nine-cell ram-air wing';
  mesh.castShadow = true;

  const firstWall = tracks * stride;
  const firstSkirt = firstWall + binding.length;
  function anchor(target: Vector3, rib: number, line: number) {
    const row = loadPoints[line]!;
    const k =
      (rib === 0 || rib === 9) && row < profile.length - 1
        ? firstSkirt + (rib === 0 ? 0 : profile.length - 2) + row - 1
        : lowerAt(2 * rib, row);
    return target.fromBufferAttribute(position, k);
  }

  function normals() {
    vectors.fill(0);
    for (let i = 0; i < offsets.length; i += 3) {
      const a = offsets[i]!,
        b = offsets[i + 1]!,
        c = offsets[i + 2]!;
      const ax = points[a]!,
        ay = points[a + 1]!,
        az = points[a + 2]!;
      const ux = points[b]! - ax,
        uy = points[b + 1]! - ay,
        uz = points[b + 2]! - az;
      const vx = points[c]! - ax,
        vy = points[c + 1]! - ay,
        vz = points[c + 2]! - az;
      const nx = uy * vz - uz * vy,
        ny = uz * vx - ux * vz,
        nz = ux * vy - uy * vx;
      for (let k = i; k < i + 3; k++) {
        const j = offsets[k]!;
        vectors[j]! += nx;
        vectors[j + 1]! += ny;
        vectors[j + 2]! += nz;
      }
    }
    for (let i = 0; i < vectors.length; i += 3) {
      const x = vectors[i]!,
        y = vectors[i + 1]!,
        z = vectors[i + 2]!;
      const scale = 1 / Math.sqrt(x * x + y * y + z * z + 1e-28);
      vectors[i] = x * scale;
      vectors[i + 1] = y * scale;
      vectors[i + 2] = z * scale;
    }
    normal.needsUpdate = true;
  }

  function apex(target: Vector3) {
    return target.fromBufferAttribute(position, lowerAt(9, 9) - 1);
  }
  const delta = new Vector3();
  function inflate(state: JumpPose, origin: Vector3, stretch: number, pouch?: Vector3) {
    const { deployment: d, time, turn, brake } = state;
    const unfurl = smooth(d, 0.26, 0.82);
    const hands = smooth(d, 0.68, 0.94);
    const tips = smooth(d, 0.45, 0.94);
    const chordScale = 0.056 + 0.944 * smooth(d, 0.215, 0.735);
    const snivel = smooth(d, 0.214, 0.41) * (1 - smooth(d, 0.4, 0.84));
    const swing =
      (state.wingsuit ? 0.853 : 0.56) * (1 - smooth(d, 0.12, 0.78)) -
      0.064 * Math.sin(Math.PI * smooth(d, 0.68, 1)) +
      0.026 * brake * unfurl +
      0.004 * Math.sin(time * 1.83);
    const lift = Math.cos(swing);
    const drift = Math.sin(swing);
    let index = 0;
    for (const section of sections) {
      const { x, s, side, up, samples } = section;
      const spread = 0.043 + 0.957 * (unfurl + 0.24 * s * (tips - unfurl));
      const pressure = 0.067 + 0.933 * smooth(d, 0.214 + 0.158 * s, 0.67 + 0.202 * s);
      const steering = Math.max(0, Math.sign(x) * turn) * smooth(s, 0, 0.33);
      const load = Math.min(1, brake + 0.76 * steering) * hands * section.leverage;
      const ripple = Math.sin(4.7 * x - time * 2.58) + 0.51 * Math.sin(9.31 * x + time * 3.9);
      const bank = turn * x * unfurl;
      const flutter = Math.sin(time * 6.5 - 13.81 * x) * (0.008 + 0.013 * s * s);
      const across = origin.x + 4.18 * side * spread;
      const rise =
        0.32 +
        4.197 * stretch +
        4.18 * (up - 1) * spread -
        0.087 * bank +
        (0.013 + 0.016 * s * s) * ripple * spread -
        0.39 * snivel * x * x;
      const depth = 0.081 * (1 - stretch) + 0.136 * bank + 0.017 * ripple * spread;
      let drop = 0;
      let draw = 0;
      for (const sample of samples) {
        if (sample.bend && load) {
          const angle = sample.bend * load;
          const sine = Math.sin(angle);
          const c = 1 - Math.cos(angle);
          drop += sample.dChord * (sine + 0.214 * c);
          draw += sample.dChord * (c - 0.214 * sine);
        }
        const y = rise + snivel * sample.stow + sample.scallop * flutter - drop;
        const z = depth - draw;
        const ty = y + sample.topY * chordScale + sample.top * pressure * up;
        const tz = z + sample.topZ * chordScale;
        const by = y + sample.bottomY * chordScale + sample.bottom * pressure * up;
        const bz = z + sample.bottomZ * chordScale;
        position.setXYZ(
          index++,
          across + sample.top * side * pressure,
          origin.y + ty * lift - tz * drift,
          origin.z + ty * drift + tz * lift,
        );
        position.setXYZ(
          index++,
          across + sample.bottom * side * pressure,
          origin.y + by * lift - bz * drift,
          origin.z + by * drift + bz * lift,
        );
      }
    }
    for (const source of binding) position.copyAt(index++, position, source);
    for (let i = 0; i < skirt.length; i++) {
      const left = i < profile.length - 2;
      const k = lowerAt(left ? 0 : bays, 1 + (i % (profile.length - 2)));
      const offset = skirt[i]! * chordScale;
      const x = position.getX(k) + (left ? 1 : -1) * 0.51 * offset;
      const z = position.getZ(k) - 0.86 * drift * offset;
      const y = position.getY(k) - 0.86 * lift * offset;
      position.setXYZ(index++, x, y, z);
    }
    if (pouch) {
      apex(delta)
        .sub(pouch)
        .multiplyScalar(smooth(d, 0.214, 0.27) - 1);
      for (let k = 0; k < points.length; k += 3) {
        points[k]! += delta.x;
        points[k + 1]! += delta.y;
        points[k + 2]! += delta.z;
      }
    }
    position.needsUpdate = true;
    normals();
  }
  return { mesh, anchor, inflate, apex };
}
