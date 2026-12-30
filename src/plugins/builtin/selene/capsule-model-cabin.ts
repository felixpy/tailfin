import { atan, float, positionLocal, select, texture, vec2, vec3 } from 'three/tsl';
import {
  BufferGeometry,
  Float32BufferAttribute,
  type CanvasTexture,
  type Group,
} from 'three/webgpu';
import type { VehicleContext } from '@/plugins/sdk';
import { pressureGlass, type GlassLight, type GlassRoom } from '@/plugins/sdk/pressure-glass';
import { bakePressureProbe } from '@/plugins/sdk/pressure-glass-probe';
import { restraint } from '@/plugins/sdk/orbital/capsule-model-restraint';
import {
  Parts,
  type Paint,
  type V,
  zinc,
  slate,
  bone,
  rubber,
  shadow,
  gun,
  dark,
  orange,
  ochre,
  pearl,
  aqua,
  amber,
} from '@/plugins/sdk/orbital/room-parts';
import {
  at,
  collar,
  disk,
  fixture,
  nickel,
  rounded,
  tau,
  turn,
  web,
} from '@/plugins/sdk/orbital/capsule-model-skin';

export const consoleAnchor: V = [0, -0.167, -1.435];
export const consolePitch = -0.47;
const bolster: Paint = [0x35434b, 0.675, 0.056];
const switchCap: Paint = [0x29363c, 0.631, 0.062];

export function portClearance() {
  const p = positionLocal;
  const bearing = atan(p.x, p.z.negate()).abs();
  const front = bearing.lessThan(0.6);
  const across = bearing
    .sub(select(front, 0, 0.98))
    .abs()
    .mul(1.68);
  const rise = p.y.sub(0.16).abs();
  const bounds = select(front, vec2(0.808, 0.412), vec2(0.388, 0.327));
  const q = vec2(across, rise).sub(bounds).add(0.154);
  return float(0.154).sub(q.max(0).length()).sub(q.x.max(q.y).min(0));
}

export const canopyLamps = [-0.26, 0.26].map((a) => ({
  center: at(a, 0.704, -0.218),
  axis: [Math.cos(a), 0, Math.sin(a)] as const,
  color: [1.92, 2.43, 2.51] as const,
}));

export function capsuleGlass(ctx: VehicleContext, cabin: Group, display: CanvasTexture) {
  const p = positionLocal;
  const edge = portClearance();
  const radius = p.xz.length().max(0.1);
  const normal = vec3(p.x.div(radius), 0.4, p.z.div(radius));
  const cos = Math.cos(consolePitch),
    sin = Math.sin(consolePitch);
  const lights: GlassLight[] = [
    {
      center: [consoleAnchor[0], consoleAnchor[1] - sin * 0.0164, consoleAnchor[2] + cos * 0.0164],
      u: [0.338, 0, 0],
      v: [0, 0.086 * cos, 0.086 * sin],
      color: [0.61, 0.68, 0.71],
      emission: (uv) => texture(display, uv.clamp()).level(float(2.8)).rgb,
    },
  ];
  for (const {
    axis: [c, , s],
    center,
    color,
  } of canopyLamps) {
    lights.push({
      center,
      u: [0.165 * c, 0, 0.165 * s],
      v: [-0.004 * s, 0.01, 0.004 * c],
      color,
    });
  }
  const room: GlassRoom = { min: [-1.69, -1.18, -1.81], max: [1.69, 1.25, 1.72] };
  room.probe = bakePressureProbe(ctx, room, [cabin]);
  return pressureGlass(ctx, {
    name: 'Selene · fused silica',
    thickness: 0.043,
    normal,
    edge,
    room,
    lights,
  });
}

function pedestal(p: Parts) {
  let last = rounded(0.467, 0.185, 0.07, (x, y) => [x, y - 0.065, -0.175]);
  p.add(
    gun,
    web(
      last,
      rounded(0.005, 0.005, 0.004, (x, y) => [x, y - 0.065, -0.175]),
      true,
    ),
  );
  const edge = (paint: Paint, w: number, h: number, r: number, z: number, center = 0) => {
    const next = rounded(w, h, r, (x, y) => [x, y + center, z]);
    p.add(paint, web(last, next));
    last = next;
  };
  edge(slate, 0.537, 0.163, 0.063, -0.134, -0.039);
  edge(gun, 0.547, 0.162, 0.052, -0.069, -0.032);
  edge(rubber, 0.547, 0.159, 0.048, -0.03, -0.03);
  edge(dark, 0.539, 0.149, 0.044, -0.012, -0.022);
  edge(slate, 0.533, 0.141, 0.041, -0.009, -0.022);
  edge(dark, 0.532, 0.14, 0.041, 0, -0.022);
  edge(dark, 0.374, 0.113, 0.026, 0);
  edge(rubber, 0.369, 0.107, 0.023, 0.008);
  edge(gun, 0.362, 0.104, 0.02, 0.012);
  edge(slate, 0.359, 0.102, 0.019, 0.014);
  edge(shadow, 0.357, 0.099, 0.017, 0.015);
  edge(shadow, 0.326, 0.083, 0.004, 0.016);
  p.box(shadow, [0, 0.015, -0.082], [1.01, 0.171, 0.146], 0.024);

  for (const s of [-1, 1]) {
    for (const u of [-1, 1]) {
      disk(p, shadow, 0.002, 0.007, 0.004, 12, 0.51 * s, u * 0.114 - 0.016);
      disk(p, zinc, 0.006, 0.0046, 0.003, 6, 0.51 * s, u * 0.114 - 0.016);
    }
    for (let j = 0; j < 6; j++) {
      const x = (j + 0.5) * s * 0.055;
      p.box(gun, [x, -0.131, 0.006], [0.044, 0.028, 0.014], 0.004);
      p.box(j === 5 ? orange : switchCap, [x, -0.131, 0.015], [0.04, 0.024, 0.009], 0.003);
      p.box(j === 5 ? amber : aqua, [x, -0.132, 0.02], [0.011, 0.0025, 0.001], 0.0004);
    }
    for (let j = 0; j < 5; j++) {
      const x = s * (0.396 + j * 0.026);
      p.box(shadow, [x, 0.068, 0.001], [0.02, 0.024, 0.005], 0.002);
      p.box(j === 4 ? amber : aqua, [x, 0.068, 0.004], [0.013, 0.009, 0.002], 0.001);
    }
    for (const u of [-1, 1]) {
      const x = s * (0.444 + u * 0.038);
      disk(p, rubber, 0.001, 0.034, 0.007, 28, x, -0.009);
      collar(p, zinc, 0.009, 0.03, 0.002, x, -0.009, 32);
      disk(p, gun, 0.008, 0.022, 0.03, 24, x, -0.009);
      disk(p, dark, 0.037, 0.02, 0.006, 24, x, -0.009);
      const knob = fixture(p, [x, -0.009, 0.044], 0, 0, u * 0.62);
      knob.box(ochre, [0, 0.012, 0], [0.003, 0.014, 0.001]);
      for (let i = 0; i < 12; i++) {
        const a = (i - 5.5) * 0.416;
        const tick = fixture(
          p,
          [x + 0.038 * Math.sin(a), -0.009 + 0.038 * Math.cos(a), 0.002],
          0,
          0,
          -a,
        );
        tick.box(i === 7 ? orange : bone, [0, 0, 0], [0.0017, 0.006, 0.002]);
      }
    }
    for (let i = 0; i < 3; i++) {
      const x = s * (0.403 + i * 0.043);
      p.box(rubber, [x, -0.1, 0.005], [0.037, 0.06, 0.014], 0.006);
      p.rod(gun, [x, -0.1, 0.011], [x, -0.078, 0.044], 0.008);
      p.rod(i === 2 ? orange : bone, [x, -0.08, 0.041], [x, -0.075, 0.05], 0.01);
    }
    for (let i = 0; i < 4; i++) {
      const x = s * (0.382 + i * 0.043);
      p.wire(
        zinc,
        [
          [x, -0.133, 0],
          [x, -0.136, 0.051],
          [x, -0.128, 0.062],
          [x, -0.075, 0.062],
          [x, -0.066, 0.051],
          [x, -0.066, 0],
        ],
        0.0029,
      );
    }
  }
}

type Slice = readonly [y: number, w: number, r: number, center: number];
function cushion(p: Parts, paint: Paint, profile: Slice[]) {
  const sides = 48;
  const vertices: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  const edge = (q: number) => Math.sign(q) * Math.abs(q) ** 0.56;
  let length = 0;
  for (const [i, [y, w, r, center]] of profile.entries()) {
    if (i) {
      const [prevY, , prevR, prevCenter] = profile[i - 1]!;
      length += Math.hypot(y - prevY, center + r - prevCenter - prevR);
    }
    for (let j = 0; j < sides; j++) {
      const a = (tau * j) / sides,
        c = Math.cos(a);
      const x = w * edge(c),
        z = center + r * edge(Math.sin(a)) - w * 0.27 * c * c;
      vertices.push(x, y, z);
      const lip = i === 0 ? -1 : i === profile.length - 1 ? 1 : 0;
      uv.push(1.3 * x, 1.3 * (length + lip * r * (1 - edge(Math.sin(a)))));
      if (!i) continue;
      const here = i * sides + j,
        next = i * sides + ((j + 1) % sides);
      indices.push(here - sides, here, next, here - sides, next, next - sides);
    }
  }
  for (const top of [false, true]) {
    const base = top ? (profile.length - 1) * sides : 0;
    const cap = (a: number, b: number, c: number) =>
      top ? indices.push(c, b, a) : indices.push(a, b, c);
    for (let j = 0; j < sides / 2; j++) {
      const near = base + j,
        far = base + sides - j - 1;
      if (j + 1 < sides / 2) cap(near, near + 1, far);
      if (j) cap(near, far, far + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  p.add(paint, g);
}

function flightSeat(p: Parts) {
  const pads: Paint = [0x323d46, 0.79, 0.06];
  p.box(gun, [0, -0.111, -0.372], [0.614, 0.881, 0.065], 0.023, [0.259, 0, 0]);
  p.box(gun, [0, -0.695, -0.879], [0.627, 0.092, 0.673], 0.033);
  p.box(pads, [0, -0.662, -0.953], [0.586, 0.081, 0.514], 0.037, [0.07, 0, 0]);
  p.box(gun, [0, 0.336, -0.39], [0.323, 0.094, 0.34], 0.023);
  p.box(rubber, [0, 0.356, -0.587], [0.325, 0.126, 0.129], 0.032, [-0.29, 0, 0]);
  for (const s of [-1, 1]) {
    const x = s * 0.179;
    p.box(rubber, [x, -0.088, -0.411], [0.073, 0.64, 0.046], 0.011, [0.277, 0, 0]);
    p.rod(gun, [x, -0.421, -0.451], [x, -0.694, -0.674], 0.044, 16);
    p.rod(gun, [x, -1.162, -0.686], [x, -0.706, -0.686], 0.041, 16);
    p.rod(slate, [x, -1.155, -1.109], [x, -0.706, -0.839], 0.035, 16);
    const arm = fixture(p, [s * 0.34, -0.389, -0.951], 0.067);
    arm.box(slate, [0, -0.184, 0.073], [0.081, 0.33, 0.212], 0.025);
    arm.box(bolster, [0, 0, 0], [0.107, 0.074, 0.473], 0.028);
    arm.box(gun, [0, -0.016, -0.232], [0.106, 0.087, 0.117], 0.018);
    arm.box(orange, [0, 0.03, -0.241], [0.043, 0.013, 0.064], 0.006);
    const foot = s * 0.183;
    p.box(gun, [foot, -0.99, -1.575], [0.215, 0.035, 0.345], 0.012);
    p.box(rubber, [foot, -0.969, -1.575], [0.204, 0.01, 0.336], 0.004);
    for (const z of [-1.69, -1.46]) {
      p.box(slate, [foot, -1.075, z], [0.124, 0.159, 0.035], 0.008);
    }
  }
}

function chair(p: Parts) {
  const pad: Paint = [0x323d46, 0.79, 0.06];
  cushion(p, gun, [
    [-0.84, 0.01, 0.01, 0.17],
    [-0.801, 0.29, 0.136, 0.177],
    [-0.505, 0.344, 0.151, 0.157],
    [-0.074, 0.322, 0.123, 0.069],
    [0.085, 0.292, 0.118, 0.012],
    [0.316, 0.173, 0.092, -0.06],
    [0.364, 0.145, 0.05, -0.06],
    [0.379, 0.01, 0.004, -0.06],
  ]);
  cushion(p, pad, [
    [-0.682, 0.211, 0.01, 0.266],
    [-0.581, 0.275, 0.095, 0.278],
    [-0.364, 0.253, 0.083, 0.211],
    [-0.118, 0.252, 0.099, 0.156],
    [0.006, 0.227, 0.061, 0.112],
    [0.045, 0.141, 0.009, 0.104],
  ]);
  cushion(p, bolster, [
    [0.019, 0.126, 0.015, 0.094],
    [0.076, 0.176, 0.066, 0.078],
    [0.214, 0.162, 0.079, 0.041],
    [0.322, 0.151, 0.072, -0.012],
    [0.351, 0.12, 0.016, -0.028],
    [0.357, 0.003, 0.002, -0.031],
  ]);
  cushion(p, pad, [
    [-0.679, 0.032, 0.031, 0.465],
    [-0.63, 0.291, 0.296, 0.454],
    [-0.546, 0.294, 0.306, 0.461],
    [-0.489, 0.246, 0.277, 0.464],
    [-0.484, 0.04, 0.02, 0.464],
  ]);
  for (const s of [-1, 1]) {
    p.rod(gun, [s * 0.211, -1.169, 0.192], [s * 0.211, -0.722, 0.191], 0.041, 16);
    p.rod(slate, [s * 0.211, -1.155, 0.649], [s * 0.211, -0.738, 0.241], 0.035, 16);
    const support = fixture(p, [s * 0.309, -0.363, 0.439], -0.085);
    support.box(slate, [0, -0.041, -0.084], [0.096, 0.233, 0.293], 0.038);
    support.box(bolster, [0, 0.068, 0], [0.114, 0.082, 0.476], 0.034);
    support.box(gun, [0, 0.036, 0.233], [0.111, 0.131, 0.136], 0.028);
    support.box(orange, [0, 0.101, 0.222], [0.045, 0.016, 0.059], 0.007);
    restraint(p, s);
  }
}

export function interior(p: Parts) {
  pedestal(fixture(p, consoleAnchor, consolePitch));
  flightSeat(p);
  for (const s of [-1, 1]) {
    chair(fixture(p, [s * 0.639, 0, 0.914], 0, Math.PI - s * 0.304));
    const post = s * 0.347;
    p.rod(gun, [post, -0.776, -1.862], [post, -0.36, -1.457], 0.054, 20);
    p.rod(nickel, [post, -0.629, -1.719], [post, -0.597, -1.688], 0.059, 20);
    p.rod(dark, [post, -0.453, -1.769], [post, -0.383, -1.479], 0.042, 16);
    const a = 0.59 * s;
    const end = (y: number, d: number) => at(a, y, d);
    for (const side of [-1, 1]) {
      const reach = 0.152 + side * 0.304;
      const stop = side === 1 ? 0.332 : -0.033;
      p.wire(
        gun,
        [
          end(reach, -0.175),
          end(reach, -0.295),
          end(reach - side * 0.044, -0.337),
          end(stop, -0.337),
        ],
        0.018,
        12,
      );
      p.rod(nickel, end(stop - side * 0.001, -0.337), end(stop + side * 0.011, -0.337), 0.024, 16);
    }
    p.rod(orange, end(-0.033, -0.337), end(0.332, -0.337), 0.023, 16);
    for (const y of [-0.152, 0.456]) {
      p.rod(slate, end(y, -0.145), end(y, -0.19), 0.044, 18);
      p.rod(zinc, end(y, -0.19), end(y, -0.194), 0.034, 18);
    }
    const lamp = fixture(p, at(s * 0.26, 0.717, -0.185), 0.38, -s * 0.26);
    lamp.box(gun, [0, 0, 0], [0.417, 0.077, 0.061], 0.016);
    lamp.box(shadow, [0, 0, 0.027], [0.389, 0.056, 0.017], 0.007);
    lamp.box(pearl, [0, 0, 0.036], [0.331, 0.022, 0.004], 0.002);
    for (let i = 0; i < 4; i++) {
      const x = s * (0.792 + i * 0.021);
      p.wire(
        i === 1 ? ochre : dark,
        [
          [x, -0.621, -1.474],
          [x, -0.359, -1.369],
          [x * 0.93, -0.29, -1.339],
          [s * 0.445, -0.269 + i * 0.019, -1.527],
        ],
        0.008,
      );
    }
    for (let i = 0; i < 7; i++) {
      const t = s * (1.465 + i * 0.226);
      p.rod(slate, at(t, -0.498, -0.164), at(t, 0.808, -0.164), 0.028, 12);
    }
    const overhead = fixture(p, at(s * 1.612, 0.087, -0.181), 0.38, -s * 1.612);
    overhead.box(gun, [0, 0, 0], [0.43, 0.544, 0.135], 0.05);
    for (let i = 0; i < 12; i++)
      overhead.box(rubber, [0, 0.187 - i * 0.034, 0.068], [0.31, 0.019, 0.008], 0.004);
  }
  turn(p, gun, [
    [1.24, 0.957],
    [1.16, 0.94],
    [1.16, 0.892],
    [1.234, 0.889],
  ]);
  turn(p, pearl, [
    [1.248, 0.768],
    [1.248, 0.752],
  ]);
  const exit = fixture(p, at(Math.PI, 0.089, -0.174), 0.38, Math.PI);
  disk(exit, dark, -0.023, 0.463, 0.036, 68);
  disk(exit, bone, 0.013, 0.414, 0.032, 68);
  collar(exit, zinc, 0.022, 0.438, 0.009);
  disk(exit, gun, 0.045, 0.084, 0.036);
  collar(exit, orange, 0.078, 0.139, 0.018);
  for (let j = 0; j < 3; j++) {
    const a = (tau * j) / 3;
    exit.rod(gun, [0, 0, 0.069], [0.14 * Math.cos(a), 0.14 * Math.sin(a), 0.078], 0.013);
  }
}
