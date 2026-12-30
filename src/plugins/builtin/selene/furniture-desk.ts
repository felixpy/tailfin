import * as THREE from 'three/webgpu';
import { aqua, brass, gunmetal, half, ink, orange, rubber, zinc, type Kit } from './furniture-kit';
import { journalBand, spoolLock } from './furniture-fasteners';
import { serviceDriver } from './furniture-tools';
import { mug } from './furniture-cup';
import { drawer } from './furniture-berth';
import type { Mark } from './furniture-graphics';

const height = 0.814;

function radio(k: Kit, mark: Mark) {
  k.box(ink, [0.77, 1.002, 0.088], [0.157, 0.133, 0.027], 0.009, 'matte');
  k.box(0x596262, [0.77, 1.002, 0.099], [0.144, 0.123, 0.014], 0.006, 'alloy');
  for (const x of [0.735, 0.804]) {
    k.round(rubber, [x, 1.004, 0.113], 0.026, 0.021, 'matte', 'z');
    k.round(zinc, [x, 1.004, 0.124], 0.016, 0.012, 'alloy', 'z', 0.016, 8);
    k.round(ink, [x, 1.004, 0.13], 0.01, 0.005, 'matte', 'z');
  }
  k.round(ink, [0.735, 1.004, 0.153], 0.016, 0.059, 'matte', 'z');
  k.led(aqua, [0.804, 1.047, 0.107], [0.019, 0.005, 0.004], 1.33);
  k.wire(
    0x332b26,
    [
      [0.298, 0.975, 0.169],
      [0.302, 0.965, 0.126],
      [0.38, 0.887, 0.112],
      [0.505, 0.82, 0.226],
      [0.566, 0.82, 0.256],
      [0.656, 0.82, 0.287],
      [0.69, 0.829, 0.29],
      [0.734, 0.863, 0.28],
      [0.737, 0.98, 0.218],
      [0.735, 1.004, 0.172],
    ],
    0.006,
    'matte',
    46,
  );
  k.at([0.116, height, 0.349], [0, 0.105, 0], () => {
    for (const s of [-1, 1]) {
      k.box(rubber, [s * 0.217, 0.021, 0], [0.053, 0.042, 0.344], 0.007, 'matte');
      k.box(gunmetal, [s * 0.217, 0.034, 0.007], [0.059, 0.014, 0.351], 0.004, 'alloy');
    }
    k.box(0x545f62, [0, 0.166, 0], [0.564, 0.262, 0.376], 0.025);
    k.box(ink, [0, 0.169, 0.185], [0.538, 0.24, 0.029], 0.012);
    k.box(0x343c3f, [0, 0.17, 0.201], [0.518, 0.217, 0.009], 0.003);
    for (const s of [-1, 1]) {
      k.box(ink, [s * 0.281, 0.174, -0.018], [0.004, 0.162, 0.227], 0, 'matte');
      for (let j = 0; j < 9; j++)
        k.box(
          gunmetal,
          [s * 0.283, 0.174, -0.119 + j * 0.025],
          [0.009, 0.152, 0.009],
          0.002,
          'alloy',
        );
      for (const y of [0.083, 0.255])
        k.round(gunmetal, [s * 0.258, y, 0.209], 0.014, 0.013, 'alloy', 'z');
    }
    k.box(rubber, [-0.111, 0.245, 0.209], [0.249, 0.059, 0.014], 0.005, 'matte');
    mark('radio', [-0.111, 0.245, 0.217], 0.228);
    k.part(
      new THREE.PlaneGeometry(0.231, 0.048).translate(-0.111, 0.245, 0.218),
      0xffffff,
      'glass',
    );
    mark('service', [-0.147, 0.2973, 0.063], 0.129, 0.014, true);
    for (const x of [-0.247, 0.247])
      for (const z of [-0.135, 0.132]) {
        k.round(ink, [x, 0.297, z], 0.008, 0.0018, 'matte');
        k.round(zinc, [x, 0.298, z], 0.005, 0.0018, 'alloy', 'y', 0.005, 8);
        k.box(rubber, [x, 0.299, z], [0.007, 0.0006, 0.001]);
      }
    for (let i = 0; i < 12; i++) {
      k.box(ink, [-0.137 + i * 0.025, 0.2972, -0.084], [0.009, 0.001, 0.067], 0, 'matte');
    }
    mark('controls', [-0.111, 0.107, 0.206], 0.238);
    mark('dial', [0.14, 0.074, 0.206], 0.116);
    k.box(ink, [-0.107, 0.181, 0.21], [0.252, 0.059, 0.016], 0.004);
    for (let i = 0; i < 21; i++)
      k.led(
        i < 16 ? aqua : orange,
        [-0.22 + i * 0.011, 0.18, 0.219],
        [0.005, 0.031, 0.002],
        i < 14 ? 1.17 : 0.15,
      );
    for (let j = 0; j < 7; j++) {
      const x = -0.213 + j * 0.034;
      const z = j === 1 || j === 4 ? 0.222 : 0.226;
      k.round(ink, [x, 0.109, 0.209], 0.0138, 0.009, 'rubber', 'z', 0.0131, 18);
      k.round(0x606969, [x, 0.109, 0.214], 0.0114, 0.008, 'anodised', 'z', 0.0108, 18);
      k.round(
        j === 0 ? orange : 0xa3aa9e,
        [x, 0.109, z - 0.004],
        0.0107,
        0.008,
        j === 0 ? 'rubber' : 'alloy',
        'z',
        0.0092,
        20,
      );
    }
    k.round(ink, [0.14, 0.172, 0.219], 0.084, 0.035, 'matte', 'z');
    k.round(0x8d918d, [0.14, 0.172, 0.246], 0.071, 0.048, 'alloy', 'z', 0.071, 80);
    k.round(0xbcbeb0, [0.14, 0.172, 0.268], 0.072, 0.006, 'alloy', 'z', 0.069, 80);
    k.round(ink, [0.14, 0.172, 0.272], 0.066, 0.004, 'matte', 'z', 0.066, 80);
    k.round(0x626562, [0.14, 0.172, 0.274], 0.062, 0.004, 'anodised', 'z', 0.061, 80);
    k.round(rubber, [0.115, 0.145, 0.2758], 0.011, 0.002, 'matte', 'z', 0.011, 28);
    k.round(gunmetal, [0.115, 0.145, 0.277], 0.008, 0.002, 'alloy', 'z', 0.008, 28);
    for (let i = 0; i < 56; i++) {
      const angle = (i * Math.PI) / 28;
      k.round(
        0x383f3f,
        [0.14 + 0.071 * Math.cos(angle), 0.172 + 0.071 * Math.sin(angle), 0.247],
        0.0016,
        0.036,
        'alloy',
        'z',
        0.0016,
        6,
      );
    }
    k.box(0xf9cc78, [0.14, 0.214, 0.277], [0.003, 0.033, 0.002], 0.0004, 'matte');
    for (let j = 0; j < 37; j++) {
      const a = (j - 18) * 0.133;
      const tick = j % 6 === 0 ? 0.012 : 0.005;
      k.at([0.14 + Math.sin(a) * 0.095, 0.172 + Math.cos(a) * 0.095, 0.209], [0, 0, -a], () => {
        k.box(j % 6 === 0 ? 0xc5cbbd : 0x7c827b, [0, 0, 0], [0.0017, tick, 0.0009], 0, 'matte');
      });
    }
    for (const s of [-1, 1]) {
      k.wire(
        zinc,
        [
          [s * 0.258, 0.256, 0.209],
          [s * 0.258, 0.25, 0.266],
          [s * 0.258, 0.214, 0.28],
          [s * 0.258, 0.121, 0.28],
          [s * 0.258, 0.084, 0.258],
          [s * 0.258, 0.083, 0.206],
        ],
        0.008,
        'alloy',
      );
    }
  });
}

function cushion(k: Kit) {
  const profile: [radius: number, height: number, dye: number][] = [
    [0.074, 0.413, 0x422c26],
    [0.202, 0.413, 0x553930],
    [0.219, 0.42, 0x704333],
    [0.226, 0.435, 0x854431],
    [0.227, 0.445, 0x653629],
    [0.23, 0.447, 0xd4875e],
    [0.23, 0.45, 0xe59568],
    [0.226, 0.452, 0x75412f],
    [0.225, 0.469, 0xad5b40],
    [0.219, 0.486, 0xb76745],
    [0.205, 0.498, 0xbf6745],
    [0.19, 0.504, 0xbb6444],
    [0.177, 0.505, 0xb45d3b],
    [0.139, 0.509, 0xad573c],
    [0.082, 0.508, 0xb76041],
    [0.034, 0.506, 0xb46040],
    [0, 0.506, 0xb46040],
  ];
  const seat = new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    40,
  );
  const p = seat.getAttribute('position'),
    uv = seat.getAttribute('uv');
  const colors = new Float32Array(p.count * 3);
  const tone = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i);
    const [r, y, dye] = profile[i % profile.length]!;
    const compressed = Math.exp(-(((x - 0.023) / 0.112) ** 2 + ((z - 0.041) / 0.156) ** 2));
    const arc = Math.atan2(x, z);
    const gathers = Math.sin(13 * arc + 26 * y) + 0.58 * Math.cos(17 * arc);
    const edge = Math.exp(-(((r - 0.214) / 0.032) ** 2 + ((y - 0.475) / 0.025) ** 2));
    const pinch = 1 + 0.008 * gathers * edge;
    const wear = compressed * THREE.MathUtils.smoothstep(y, 0.46, 0.51);
    p.setXYZ(i, x * pinch, y - 0.017 * wear + 0.0014 * gathers * edge, z * pinch);
    const wrap = r > 0.15 ? 1 + Math.max(0, 0.49 - y) / r : 1;
    uv.setXY(i, x * wrap * 5.2, z * wrap * 5.2);
    tone
      .setHex(dye)
      .multiplyScalar(1 - 0.13 * wear + 0.048 * gathers * edge)
      .toArray(colors, 3 * i);
  }
  seat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  seat.computeVertexNormals();
  const normal = seat.getAttribute('normal');
  const stitch = new THREE.Vector3();
  for (let i = 0; i < profile.length; i++) {
    const end = i + p.count - profile.length;
    stitch
      .fromBufferAttribute(normal, i)
      .add(new THREE.Vector3().fromBufferAttribute(normal, end))
      .normalize();
    normal.setXYZ(i, stitch.x, stitch.y, stitch.z);
    normal.setXYZ(end, stitch.x, stitch.y, stitch.z);
  }
  for (let i = profile.length - 1; i < p.count; i += profile.length) normal.setXYZ(i, 0, 1, 0);
  k.part(seat, 0xffffff, k.linen);
}

function stool(k: Kit) {
  const x = -0.491,
    z = 1.082;
  k.pool([x, 0.004, z], 0.77, 0.71);
  k.pool([x + 0.012, 0.006, z + 0.028], 0.62, 0.62);
  k.at([x, 0, z], [0, -0.26, 0], () => {
    k.round(ink, [0, 0.016, 0], 0.242, 0.032, 'matte');
    k.round(gunmetal, [0, 0.039, 0], 0.236, 0.026, 'alloy', 'y', 0.218, 42);
    k.round(0x878b8c, [0, 0.078, 0], 0.157, 0.056, 'alloy', 'y', 0.07);
    k.round(rubber, [0, 0.18, 0], 0.069, 0.18, 'matte');
    k.round(zinc, [0, 0.32, 0], 0.047, 0.149);
    for (let j = 0; j < 6; j++) {
      const a = (j * Math.PI) / 3;
      k.round(ink, [Math.sin(a) * 0.184, 0.052, Math.cos(a) * 0.184], 0.01, 0.002, 'matte');
      k.round(
        0x69787b,
        [Math.sin(a) * 0.184, 0.053, Math.cos(a) * 0.184],
        0.006,
        0.002,
        'alloy',
        'y',
        0.006,
        6,
      );
    }
    k.part(
      new THREE.TorusGeometry(0.188, 0.012, 8, 32).rotateX(half).translate(0, 0.172, 0),
      zinc,
      'alloy',
    );
    for (let i = 0; i < 4; i++) {
      k.at([0, 0.172, 0], [0, i * half, 0], () =>
        k.round(gunmetal, [0.112, 0, 0], 0.011, 0.155, 'alloy', 'x'),
      );
    }
    k.round(gunmetal, [0, 0.395, 0], 0.109, 0.053, 'paint', 'y', 0.211);
    cushion(k);
    k.wire(
      zinc,
      [
        [0.06, 0.376, 0],
        [0.116, 0.377, 0],
        [0.217, 0.366, 0],
      ],
      0.007,
      'alloy',
    );
    k.box(ink, [0.232, 0.366, 0], [0.097, 0.026, 0.039], 0.009, 'matte');
  });
}

function worktop(k: Kit) {
  for (const [y, h, d, col] of [
    [0.67, 0.096, 0.982, ink],
    [0.748, 0.066, 1.058, 0x5d6769],
  ] as const) {
    const section = new THREE.Shape();
    section.moveTo(-1.49, 0.024);
    section.lineTo(1.48, 0.024);
    section.quadraticCurveTo(1.502, 0.024, 1.502, 0.047);
    section.lineTo(1.502, d - 0.052);
    section.quadraticCurveTo(1.502, d - 0.008, 1.46, d - 0.008);
    section.lineTo(-1.035, d - 0.008);
    section.lineTo(-1.502, d - 0.287);
    section.lineTo(-1.502, 0.042);
    section.closePath();
    const g = new THREE.ExtrudeGeometry(section, {
      depth: h - 0.016,
      bevelSize: 0.008,
      bevelThickness: 0.008,
      bevelSegments: 2,
      curveSegments: 4,
    });
    k.part(g.rotateX(half).translate(0, y + h - 0.008, 0), col, y > 0.7 ? 'laminate' : 'matte');
  }
  k.box(0x222729, [0.21, 0.769, 1.047], [2.483, 0.028, 0.039], 0.011);
  k.box(zinc, [0.21, 0.778, 1.068], [2.457, 0.006, 0.003], 0, 'alloy');
  k.at([-1.271, 0.769, 0.917], [0, -0.538, 0], () => {
    k.box(0x222729, [0, 0, 0], [0.543, 0.028, 0.021], 0.007);
    k.box(zinc, [0, 0.009, 0.011], [0.52, 0.006, 0.002], 0, 'alloy');
  });
}

function workstation(k: Kit, mark: Mark) {
  k.box(0x30393c, [0, 1.424, 0.039], [3.004, 1.767, 0.078], 0.024);
  worktop(k);
  for (const [x, w] of [
    [-0.995, 0.391],
    [1.057, 0.71],
  ] as const) {
    k.pool([x, 0.005, 0.505], w + 0.6, 1.65);
    k.box(ink, [x, 0.114, 0.438], [w - 0.058, 0.228, 0.82], 0.018);
    k.box(0x3d474e, [x, 0.383, 0.468], [w, 0.585, 0.887], 0.018);
    k.box(ink, [x, 0.38, 0.913], [w - 0.045, 0.524, 0.029], 0.008);
    for (let i = 0; i < 3; i++) drawer(k, x, 0.212 + 0.167 * i, 0.938, w - 0.067, 0.154, 0x59666d);
    k.box(orange, [x < 0 ? -0.914 : x, 0.768, 1.069], [0.122, 0.022, 0.005]);
  }
  k.box(ink, [0, 2.154, 0.291], [3.023, 0.671, 0.562], 0.023);
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 0.988;
    k.box(i === 0 ? 0x617479 : 0x475358, [x, 2.157, 0.564], [0.974, 0.596, 0.063], 0.02);
    k.box(ink, [x, 1.985, 0.595], [0.618, 0.038, 0.016], 0.006);
    k.box(zinc, [x, 1.993, 0.613], [0.305, 0.032, 0.03], 0.006, 'alloy');
  }
  mark('code', [-1.298, 2.315, 0.597], 0.187);
  mark('badge', [0.216, 2.228, 0.597], 0.177, -0.14);
  mark('danger', [1.206, 2.125, 0.597], 0.305, 0.025);
  k.box(ink, [0.356, 1.805, 0.467], [1.064, 0.033, 0.146], 0.009);
  k.led(0xffedcc, [0.356, 1.784, 0.464], [0.98, 0.012, 0.061], 1.84);
  k.box(gunmetal, [0.356, 1.778, 0.534], [1.076, 0.042, 0.014], 0.004, 'alloy');
  for (const x of [-0.151, 0.863]) k.box(rubber, [x, 1.78, 0.469], [0.022, 0.039, 0.143], 0.004);
}

function journal(k: Kit, mark: Mark) {
  k.at([-0.386, height, 0.78], [0, 0.079, 0], () => {
    k.box(0x513c2f, [0, 0.0025, 0], [0.413, 0.005, 0.286], 0.002, 'matte');
    k.box(0xb6a181, [0.003, 0.0205, 0], [0.402, 0.031, 0.277], 0.003, 'matte');
    k.box(0x513c2f, [-0.197, 0.022, 0], [0.023, 0.044, 0.284], 0.008, 'matte');
    k.box(0x4e3932, [0, 0.0405, 0], [0.413, 0.009, 0.286], 0.004, 'rubber');
    mark('log', [-0.061, 0.0455, -0.024], 0.196, -0.035, true);
    for (let i = 0; i < 5; i++) {
      k.box(
        i === 3 ? 0x735339 : 0xa48a64,
        [0.004, 0.009 + i * 0.005, 0.1383],
        [0.391, 0.00048, 0.0012],
        0,
        'matte',
      );
    }
    k.box(0x8c4228, [0.106, 0.017, 0.146], [0.014, 0.001, 0.019], 0, 'fabric');
    journalBand(k);
    k.pool([0.035, 0.04526, 0.084], 0.244, 0.027);
    k.round(brass, [0.03, 0.051, 0.082], 0.005, 0.15, 'alloy', 'x');
    const tab = new THREE.Shape();
    tab.moveTo(-0.022, 0);
    tab.lineTo(-0.022, 0.0013);
    tab.bezierCurveTo(-0.009, 0.0013, -0.0056, 0.001, -0.0056, 0.006);
    tab.bezierCurveTo(-0.0056, 0.0138, 0.0056, 0.0138, 0.0056, 0.006);
    tab.bezierCurveTo(0.0056, 0.001, 0.009, 0.0013, 0.022, 0.0013);
    tab.lineTo(0.022, 0);
    tab.lineTo(0.0045, 0);
    tab.lineTo(0.0045, 0.006);
    tab.bezierCurveTo(0.0045, 0.0124, -0.0045, 0.0124, -0.0045, 0.006);
    tab.lineTo(-0.0045, 0);
    tab.closePath();
    const keeper = new THREE.ExtrudeGeometry(tab, {
      depth: 0.017,
      bevelEnabled: false,
      curveSegments: 7,
    });
    k.part(keeper.rotateY(-half).translate(0.081, 0.0449, 0.082), 0x976545, 'fabric');
    for (const side of [-1, 1]) {
      k.round(
        0x916743,
        [0.0725, 0.046, 0.082 + side * 0.017],
        0.0027,
        0.0016,
        'alloy',
        'y',
        0.0023,
        12,
      );
      k.round(
        0x3c3026,
        [0.0725, 0.0467, 0.082 + side * 0.017],
        0.001,
        0.0005,
        'matte',
        'y',
        0.001,
        8,
      );
    }
    k.round(ink, [-0.034, 0.051, 0.082], 0.006, 0.031, 'matte', 'x');
    k.round(ink, [0.1, 0.051, 0.082], 0.006, 0.005, 'matte', 'x');
    k.round(zinc, [0.111, 0.051, 0.082], 0.005, 0.016, 'alloy', 'x', 0.001);
    k.box(0xaca295, [-0.03, 0.057, 0.082], [0.032, 0.001, 0.003], 0, 'chrome');
    k.round(0x5e5649, [0.089, 0.051, 0.082], 0.0055, 0.013, 'anodised', 'x', 0.0056, 18);
    k.round(0x312e26, [0.119, 0.051, 0.082], 0.001, 0.0026, 'chrome', 'x', 0.0004, 8);
  });
  k.at([-0.932, 1.432, 0.078], [0, 0, 0.015], () => {
    k.box(0x7e6843, [0, 0, 0.001], [0.553, 0.182, 0.002], 0, 'matte');
    mark('pass', [0, 0, 0.0023], 0.553);
    for (const x of [-0.245, 0.245]) {
      k.round(gunmetal, [x, 0.075, 0.003], 0.012, 0.004, 'alloy', 'z');
      k.round(0xb4c4be, [x, 0.075, 0.006], 0.009, 0.004, 'alloy', 'z', 0.007);
    }
  });
  k.at([-0.44, 1.351, 0.078], [0, 0, -0.086], () => {
    mark('card', [0, 0, 0.0006], 0.221);
    mark('tape', [-0.105, -0.052, 0.001], 0.039, -0.846);
    k.round(orange, [0.098, 0.044, 0.005], 0.008, 0.01, 'paint', 'z');
  });
}

export function desk(k: Kit, mark: Mark) {
  k.at([3.34, 0, -0.965], [0, -half, 0], () => {
    workstation(k, mark);
    stool(k);
    radio(k, mark);
    mug(k, height);
    journal(k, mark);
    serviceDriver(k, height);
    k.at([0.668, height, 0.711], [0, 0, 0], () => {
      spoolLock(k);
      function spool(points: [number, number][], col: number) {
        k.part(
          new THREE.LatheGeometry(
            points.map(([r, y]) => new THREE.Vector2(r, y)),
            52,
          ),
          col,
          'matte',
        );
      }
      spool(
        [
          [0.032, 0],
          [0.051, 0],
          [0.052, 0.002],
          [0.052, 0.044],
          [0.051, 0.046],
          [0.032, 0.046],
          [0.032, 0],
        ],
        rubber,
      );
      spool(
        [
          [0.026, 0],
          [0.0321, 0],
          [0.0321, 0.046],
          [0.026, 0.046],
          [0.026, 0],
        ],
        0xb59369,
      );
      k.box(ink, [-0.009, 0.023, 0.052], [0.023, 0.045, 0.001], 0, 'rubber');
      k.at([-0.024, 0.023, 0.051], [0, -0.48, 0], () =>
        k.box(0x242829, [0, 0, 0], [0.012, 0.045, 0.001], 0, 'rubber'),
      );
    });
  });
}
