import * as THREE from 'three/webgpu';
import { handholds } from './room-contact';
import {
  Parts,
  amber,
  aqua,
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
} from '@/plugins/sdk/orbital/room-parts';

function hatch(p: Parts) {
  for (const s of [-1, 1]) {
    p.box(rubber, [s * 0.917, 1.247, 3.487], [0.346, 2.495, 0.274], 0.043);
    p.box(gun, [s * 0.845, 1.247, 3.33], [0.196, 2.495, 0.087], 0.016);
    p.box(zinc, [s * 0.783, 1.237, 3.271], [0.042, 2.476, 0.043], 0.012);
    for (let i = 0; i < 5; i++)
      p.box(ochre, [s * 0.865, 0.2 + i * 0.085, 3.28], [0.099, 0.032, 0.012], 0, [0, 0, -s * 0.46]);
  }
  p.box(gun, [0, 2.56, 3.42], [2.113, 0.26, 0.42], 0.041);
  p.box(dark, [0, 2.57, 3.21], [1.122, 0.189, 0.111], 0.036);
  for (const s of [-1, 1]) {
    p.rod(zinc, [s * 0.504, 2.57, 3.161], [s * 0.504, 2.57, 3.151], 0.013, 8);
    p.box(shadow, [s * 0.504, 2.57, 3.15], [0.016, 0.003, 0.002], 0, [0, 0, s * 0.62]);
    for (const y of [0.747, 1.695, 2.304]) {
      p.rod(rubber, [s * 0.89, y, 3.305], [s * 0.89, y, 3.282], 0.026);
      p.rod(zinc, [s * 0.89, y, 3.286], [s * 0.89, y, 3.28], 0.019, 6);
    }
  }
  p.box(amber, [0, 2.434, 3.214], [1.43, 0.035, 0.052], 0.014);
}

function circulation(p: Parts, x: number, y: number) {
  const ring = (ink: Paint, r: number, z: number, d: number) => {
    p.rod(ink, [x, y, z + d], [x, y, z], r, 48);
  };
  p.box(rubber, [x, y, 3.386], [1.394, 1.428, 0.203], 0.076);
  p.box(gun, [x, y, 3.303], [1.311, 1.376, 0.128], 0.061);
  p.box(dark, [x, y, 3.239], [1.203, 1.243, 0.082], 0.035);
  ring(shadow, 0.558, 3.189, 0.031);
  ring(slate, 0.531, 3.171, 0.028);
  ring(zinc, 0.505, 3.154, 0.028);
  ring(gun, 0.49, 3.147, 0.018);
  ring(shadow, 0.45, 3.143, 0.026);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI * 0.5 * i + 0.785;
    const dx = Math.cos(a),
      dy = Math.sin(a);
    p.rod(
      zinc,
      [x + 0.72 * dx, y + 0.72 * dy, 3.209],
      [x + 0.72 * dx, y + 0.72 * dy, 3.182],
      0.032,
      6,
    );
    p.box(gun, [x + 0.278 * dx, y + 0.278 * dy, 3.066], [0.443, 0.039, 0.033], 0, [0, 0, a]);
    const u = x + 0.466 * dx,
      v = y + 0.466 * dy;
    p.rod(gun, [u, v, 3.158], [u, v, 3.05], 0.016);
    p.rod(zinc, [u, v, 3.053], [u, v, 3.043], 0.019, 6);
  }
  for (let i = 0; i < 7; i++) {
    p.add(gun, new THREE.TorusGeometry(0.117 + i * 0.057, 0.006, 5, 42).translate(x, y, 3.077));
  }
  ring(dark, 0.129, 3.043, 0.048);
  ring(gun, 0.109, 3.033, 0.023);
  ring(orange, 0.069, 3.021, 0.018);
  for (let i = 0; i < 3; i++) {
    const a = (i * 2 * Math.PI) / 3;
    p.box(gun, [x + 0.03 * Math.cos(a), y + 0.03 * Math.sin(a), 3.016], [0.031, 0.011, 0.013], 0, [
      0,
      0,
      a + 0.54,
    ]);
  }
}

function service(p: Parts, x: number) {
  p.box(shadow, [x, 1.28, 3.367], [1.492, 1.945, 0.19], 0.048);
  p.box(slate, [x, 1.27, 3.302], [1.438, 1.893, 0.153], 0.041);
  p.box(gun, [x, 1.6, 3.237], [1.371, 1.181, 0.121], 0.027);
  p.box(0x7b796a, [x, 1.59, 3.195], [1.282, 1.077, 0.099], 0.036);
  p.box(dark, [x, 1.589, 3.138], [1.062, 0.882, 0.051], 0.017);
  for (let i = 0; i < 3; i++) {
    const tx = x - 0.344 + i * 0.344;
    p.box(0x282e32, [tx, 1.581, 3.103], [0.287, 0.772, 0.061], 0.013);
    p.rod(zinc, [tx, 1.792, 3.106], [tx, 1.792, 3.034], 0.105, 32);
    p.rod(rubber, [tx, 1.792, 3.04], [tx, 1.792, 3.028], 0.091, 32);
    p.rod(bone, [tx, 1.792, 3.034], [tx, 1.792, 3.026], 0.08, 32);
    p.add(zinc, new THREE.TorusGeometry(0.101, 0.004, 6, 40).translate(tx, 1.792, 3.034));
    p.add(gun, new THREE.TorusGeometry(0.087, 0.003, 6, 40).translate(tx, 1.792, 3.028));
    for (const side of [-1, 1]) {
      for (const y of [1.218, 1.94]) {
        p.rod(zinc, [tx + side * 0.111, y, 3.078], [tx + side * 0.111, y, 3.069], 0.009, 6);
      }
    }
    const angle = 1.16 + 0.47 * i;
    p.box(
      orange,
      [tx + Math.cos(angle) * 0.027, 1.792 + Math.sin(angle) * 0.027, 3.016],
      [0.065, 0.004, 0.004],
      0,
      [0, 0, angle],
    );
    p.rod(gun, [tx, 1.792, 3.026], [tx, 1.792, 3.01], 0.007);
    p.box(shadow, [tx, 1.455, 3.065], [0.197, 0.339, 0.069], 0.012);
    for (let k = 0; k < 4; k++) {
      p.box(gun, [tx, 1.343 + k * 0.073, 3.024], [0.153, 0.056, 0.027], 0.006);
      p.box(
        k === 3 && i === 2 ? amber : aqua,
        [tx + 0.05, 1.343 + k * 0.073, 3.008],
        [0.011, 0.018, 0.012],
      );
      p.box(
        k === 0 ? orange : bone,
        [tx - 0.03, 1.343 + k * 0.073, 2.997],
        [0.056, 0.026, 0.052],
        0.006,
        [k === 1 ? -0.39 : 0.39, 0, 0],
      );
    }
    p.rod(dark, [tx, 0.958, 3.224], [tx, 0.958, 3.084], 0.067, 12);
    p.wire(
      i === 1 ? 0xa14729 : rubber,
      [
        [tx, 0.958, 3.094],
        [tx, 0.951, 3.013],
        [tx, 0.872, 2.957],
        [tx - 0.033, 0.437, 2.894],
        [tx - 0.18, 0.367, 3.024],
        [tx - 0.19, 0.428, 3.192],
      ],
      0.026,
      10,
    );
    p.rod(zinc, [tx - 0.19, 0.428, 3.241], [tx - 0.19, 0.428, 3.139], 0.054, 10);
  }
}

export function aft(p: Parts) {
  for (const s of [-1, 1]) p.box(rubber, [s * 2.13, 1.567, 3.565], [2.68, 3.196, 0.158]);
  p.box(rubber, [0, 2.81, 3.565], [1.63, 0.71, 0.158]);
  for (const s of [-1, 1]) {
    p.box(0x4e5a60, [s * 2.23, 1.516, 3.484], [2.279, 2.988, 0.089], 0.016);
    p.box(0x566869, [s * 0.539, 2.83, 3.48], [1.067, 0.55, 0.084], 0.012);
    for (const x of [1.078, 3.165]) {
      p.box(gun, [s * x, 1.57, 3.453], [0.077, 3.094, 0.139], 0.011);
      p.box(zinc, [s * x, 1.62, 3.374], [0.017, 2.841, 0.032]);
    }
    p.box(rubber, [s * 2.155, 2.514, 3.428], [2.055, 0.293, 0.156], 0.022);
    for (const x of [1.086, 3.148]) {
      p.box(gun, [s * x, 2.511, 3.355], [0.12, 0.327, 0.218], 0.014);
      p.box(dark, [s * x, 2.511, 3.254], [0.082, 0.281, 0.026], 0.006);
      for (const y of [2.412, 2.603]) p.rod(zinc, [s * x, y, 3.243], [s * x, y, 3.238], 0.011, 6);
    }
    for (let j = 0; j < 3; j++) {
      const y = 2.418 + j * 0.087;
      p.rod(j === 1 ? 0x7e3925 : gun, [s * 1.133, y, 3.317], [s * 3.104, y, 3.317], 0.034, 16);
      for (const x of [1.318, 2.815]) {
        p.rod(zinc, [s * (x - 0.033), y, 3.317], [s * (x + 0.033), y, 3.317], 0.042, 12);
      }
    }
    p.box(gun, [s * 2.201, 0.119, 3.429], [2.226, 0.237, 0.183], 0.022);
  }
  hatch(p);
  handholds(p);
  circulation(p, 2.156, 1.447);
  service(p, -2.12);
  p.box(dark, [2.153, 0.521, 3.321], [1.386, 0.337, 0.231], 0.014);
  p.box(rubber, [2.153, 0.521, 3.199], [1.269, 0.279, 0.063]);
  for (let i = 0; i < 24; i++)
    p.box(slate, [1.565 + i * 0.051, 0.521, 3.149], [0.022, 0.246, 0.051], 0, [0, 0.43, 0]);
}
