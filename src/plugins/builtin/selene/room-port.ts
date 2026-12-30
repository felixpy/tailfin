import * as THREE from 'three/webgpu';
import { float, positionLocal } from 'three/tsl';
import type { VehicleContext } from '@/plugins/sdk';
import { pressureGlass, type GlassRoom } from '@/plugins/sdk/pressure-glass';
import { linkBerthProbe } from '@/plugins/sdk/orbital/room-irradiance';
import { bakePressureProbe } from '@/plugins/sdk/pressure-glass-probe';
import {
  Parts,
  amber,
  bone,
  dark,
  gun,
  ochre,
  orange,
  rubber,
  shadow,
  slate,
  zinc,
  type Paint,
  type V,
} from '@/plugins/sdk/orbital/room-parts';

type Lip = readonly [x: number, y: number, cut: number, z: number, coat: Paint];

function corners([w, h, c, z]: Lip): V[] {
  const bottom = 1.55 - h;
  const top = 1.55 + h;
  return [
    [c - w, bottom, z],
    [w - c, bottom, z],
    [w, bottom + c, z],
    [w, top - c, z],
    [w - c, top, z],
    [c - w, top, z],
    [-w, top - c, z],
    [-w, bottom + c, z],
  ];
}

export function observationGlass(ctx: VehicleContext, sources: THREE.Object3D[]) {
  const seat: Lip = [3.02, 1.42, 0.445, -3.49, rubber];
  const g = ctx.bag.track(new THREE.BufferGeometry());
  g.setAttribute('position', new THREE.Float32BufferAttribute(corners(seat).flat(), 3));
  g.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 7]);
  g.computeVertexNormals();
  const x = float(seat[0]).sub(positionLocal.x.abs());
  const y = float(seat[1]).sub(positionLocal.y.sub(1.55).abs());
  const edge = x.min(y).min(x.add(y).sub(seat[2]).mul(Math.SQRT1_2));
  const room: GlassRoom = { min: [-3.39, 0, -3.49], max: [3.39, 3.075, 3.28] };
  room.probe = bakePressureProbe(ctx, room, sources);
  linkBerthProbe(ctx, room);
  const glass = pressureGlass(ctx, {
    name: 'Selene · berth pressure window',
    edge,
    thickness: 0.098,
    room,
    exterior: false,
  });
  const pane = new THREE.Mesh(g, glass);
  pane.name = glass.name;
  return pane;
}

function seal(parts: Parts) {
  const section: Lip[] = [
    [3.07, 1.465, 0.47, -3.69, shadow],
    [3.04, 1.435, 0.45, -3.645, gun],
    [3.04, 1.435, 0.45, -3.61, rubber],
    [3.015, 1.41, 0.44, -3.59, zinc],
    [3, 1.4, 0.44, -3.55, dark],
    [3, 1.4, 0.44, -3.515, gun],
    [3.006, 1.406, 0.44, -3.506, zinc],
    [3.02, 1.42, 0.445, -3.503, rubber],
    [3.02, 1.42, 0.445, -3.477, shadow],
    [3.03, 1.43, 0.451, -3.465, gun],
    [3.047, 1.447, 0.46, -3.465, slate],
    [3.049, 1.449, 0.46, -3.475, shadow],
    [3.063, 1.463, 0.465, -3.475, rubber],
    [3.078, 1.478, 0.47, -3.444, gun],
    [3.088, 1.488, 0.475, -3.417, zinc],
    [3.113, 1.513, 0.49, -3.407, dark],
    [3.121, 1.521, 0.496, -3.399, zinc],
    [3.141, 1.541, 0.508, -3.392, slate],
    [3.152, 1.552, 0.51, -3.394, gun],
    [3.17, 1.571, 0.519, -3.441, shadow],
    [3.43, 1.612, 0.018, -3.495, dark],
  ];
  for (let row = 1; row < section.length; row++) {
    const a = corners(section[row - 1]!);
    const b = corners(section[row]!);
    const data: number[] = [];
    const uv: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      const v = new THREE.Vector3(...a[i]!);
      const len = v.distanceTo(new THREE.Vector3(...a[j]!));
      const depth = v.distanceTo(new THREE.Vector3(...b[i]!));
      data.push(...a[i]!, ...b[i]!, ...b[j]!, ...a[j]!);
      const offset = i * 4;
      indices.push(offset, offset + 1, offset + 2, offset, offset + 2, offset + 3);
      uv.push(0, 0, 0, depth, len, depth, len, 0);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(data, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    parts.add(section[row]![4], geometry);
  }
}

function dog(parts: Parts, x: number, y: number, a: number, tint: Paint) {
  const at = (dx: number, dy: number, z: number): V => [
    x + dx * Math.cos(a) - dy * Math.sin(a),
    y + dx * Math.sin(a) + dy * Math.cos(a),
    z,
  ];
  const bracket = (
    ink: Paint,
    w: number,
    h: number,
    z: number,
    d: number,
    r = 0,
    dx = 0,
    dy = 0,
  ) => {
    parts.box(ink, at(dx, dy, z), [w, h, d], r, [0, 0, a]);
  };
  bracket(shadow, 0.355, 0.159, -3.403, 0.068, 0.012);
  bracket(gun, 0.325, 0.148, -3.365, 0.06, 0.012);
  bracket(tint, 0.285, 0.13, -3.344, 0.065, 0.016);
  bracket(rubber, 0.202, 0.056, -3.309, 0.016, 0.006);
  bracket(zinc, 0.188, 0.017, -3.298, 0.014);
  for (const s of [-1, 1]) {
    parts.rod(shadow, at(s * 0.121, 0, -3.324), at(s * 0.121, 0, -3.305), 0.015, 10);
    parts.rod(zinc, at(s * 0.121, 0, -3.305), at(s * 0.121, 0, -3.298), 0.009, 6);
    bracket(dark, 0.032, 0.093, -3.292, 0.035, 0.006, 0.07 * s);
  }
}

export function observationPort(p: Parts) {
  seal(p);
  p.box(rubber, [0, 0.021, -3.469], [6.89, 0.067, 0.138], 0.011);
  p.box(gun, [0, 0.018, -3.395], [6.86, 0.038, 0.036], 0.006);
  for (const s of [-1, 1]) {
    const strip: Paint = [0xfde5c1, -0.53, 0];
    for (const u of [-1, 1]) {
      dog(p, s * 2.852, 1.55 + u * 1.252, (-s * u * Math.PI) / 4, bone);
      dog(p, s * 1.905, 1.55 + u * 1.479, 0, dark);
      dog(p, s * 0.61, 1.55 + u * 1.479, 0, dark);
      for (let i = 0; i < 12; i++) {
        const x = s * (0.105 + 0.213 * i);
        const y = 1.55 + u * 1.525;
        p.rod(shadow, [x, y, -3.402], [x, y, -3.388], 0.011, 8);
        p.rod(zinc, [x, y, -3.388], [x, y, -3.385], 0.006, 6);
      }
      p.box(orange, [s * 3.178, 1.55 + u * 1.252, -3.431], [0.108, 0.286, 0.107], 0.014, [
        0,
        0,
        -s * u * 0.645,
      ]);
      p.box(gun, [s * 3.285, 1.55 + u * 1.16, -3.416], [0.162, 0.446, 0.135], 0.019, [
        0,
        0,
        -s * u * 0.36,
      ]);
      for (let k = 0; k < 5; k++) {
        p.box(
          shadow,
          [s * (3.26 - k * 0.017), 1.55 + u * (1.085 + k * 0.043), -3.342],
          [0.099, 0.019, 0.018],
          0,
          [0, 0, -s * u * 0.36],
        );
      }
      p.box(rubber, [s * 3.226, 1.55 + u * 0.668, -3.392], [0.23, 0.537, 0.143], 0.022);
      p.box(slate, [s * 3.232, 1.55 + u * 0.668, -3.346], [0.206, 0.489, 0.105], 0.014);
      p.box(shadow, [s * 3.191, 1.55 + u * 0.668, -3.294], [0.065, 0.426, 0.023], 0.009);
      p.box(strip, [s * 3.19, 1.55 + u * 0.668, -3.28], [0.024, 0.371, 0.014], 0.004);
      for (let i = 0; i < 4; i++) {
        const y = 1.55 + u * (0.51 + 0.045 * i);
        p.box(dark, [s * 3.267, y, -3.287], [0.052, 0.018, 0.017]);
      }
      p.box(gun, [s * 3.078, 1.55 + u * 0.682, -3.392], [0.074, 0.157, 0.081], 0.011);
      p.rod(
        zinc,
        [s * 3.078, 1.55 + u * 0.682, -3.359],
        [s * 3.078, 1.55 + u * 0.682, -3.342],
        0.021,
        6,
      );
    }
    const x = s * 3.195;
    p.box(shadow, [x, 1.55, -3.41], [0.265, 0.771, 0.175], 0.032);
    p.box(dark, [x, 1.55, -3.327], [0.24, 0.7, 0.123], 0.022);
    p.box(gun, [x, 1.55, -3.276], [0.207, 0.624, 0.071], 0.017);
    p.box(shadow, [x, 1.55, -3.239], [0.14, 0.546, 0.023], 0.009);
    for (const u of [-1, 1]) {
      const y = 1.55 + u * 0.188;
      p.rod(gun, [x, y, -3.237], [x, y, -3.131], 0.032);
      p.rod(zinc, [x, y, -3.237], [x, y, -3.22], 0.047, 24);
      p.rod(gun, [x, y - 0.036, -3.133], [x, y + 0.036, -3.133], 0.035, 24);
      p.rod(zinc, [x, y, -3.104], [x, y, -3.095], 0.013, 6);
    }
    p.rod(ochre, [x, 1.355, -3.133], [x, 1.745, -3.133], 0.027, 28);
    p.rod(rubber, [x, 1.45, -3.133], [x, 1.65, -3.133], 0.0285, 32);
    for (let k = 0; k < 6; k++) {
      p.box(k === 0 ? amber : dark, [s * 3.078, 1.43 + k * 0.048, -3.416], [0.055, 0.022, 0.047]);
    }
  }
}
