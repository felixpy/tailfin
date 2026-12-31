import * as THREE from 'three/webgpu';
import { aqua, bone, gunmetal, half, ink, orange, rubber, zinc, type Kit } from './furniture-kit';
import { driverCradle } from './furniture-fasteners';
import { reserve } from './furniture-reserve';
import type { Mark } from './furniture-graphics';

function hardcase(k: Kit, mark: Mark, col: number) {
  for (const s of [-1, 1]) {
    k.box(rubber, [s * 0.305, 0.02, 0], [0.088, 0.04, 0.426], 0.009, 'matte');
  }
  k.box(col, [0, 0.212, 0], [0.806, 0.377, 0.538], 0.044);
  k.box(ink, [0, 0.389, 0], [0.819, 0.021, 0.549], 0.009, 'matte');
  k.box(col, [0, 0.466, 0], [0.813, 0.137, 0.548], 0.032);
  for (const s of [-1, 1]) {
    const x = s * 0.261;
    for (const i of [-1, 1]) {
      k.box(col, [x + i * 0.062, 0.218, 0.017], [0.041, 0.345, 0.534], 0.016);
      k.box(col, [x + i * 0.062, 0.487, 0.008], [0.043, 0.116, 0.55], 0.009);
    }
    k.box(rubber, [x, 0.374, 0.273], [0.092, 0.137, 0.031], 0.009);
    k.box(zinc, [x, 0.374, 0.297], [0.076, 0.118, 0.02], 0.006, 'alloy');
    k.box(ink, [x, 0.355, 0.311], [0.066, 0.073, 0.013], 0.005, 'rubber');
    k.round(zinc, [x, 0.384, 0.321], 0.0088, 0.082, 'chrome', 'x', 0.0088, 18);
    for (const j of [-1, 1]) {
      k.box(0x545959, [x + j * 0.031, 0.365, 0.316], [0.009, 0.057, 0.019], 0.003, 'anodised');
      k.round(gunmetal, [x + j * 0.029, 0.42, 0.308], 0.0045, 0.0025, 'alloy', 'z', 0.0041, 12);
      k.round(ink, [x + j * 0.029, 0.42, 0.3096], 0.0023, 0.001, 'matte', 'z', 0.002, 6);
    }
    k.at([x, 0.351, 0.326], [0.078, 0, 0], () => {
      k.box(gunmetal, [0, 0, 0], [0.052, 0.058, 0.013], 0.006, 'anodised');
      k.box(ink, [0, -0.006, 0.006], [0.042, 0.022, 0.006], 0.002, 'rubber');
      for (const y of [-0.013, -0.006, 0.001])
        k.box(0x48504d, [0, y, 0.009], [0.036, 0.002, 0.0016], 0, 'matte');
      k.box(0xb67534, [0, 0.017, 0.007], [0.013, 0.003, 0.0015], 0, 'paint');
    });
    k.box(ink, [s * 0.373, 0.187, 0.259], [0.052, 0.262, 0.046], 0.009);
  }
  k.box(ink, [0, 0.301, 0.269], [0.29, 0.107, 0.018], 0.009);
  for (const s of [-1, 1]) {
    const x = s * 0.115;
    k.round(gunmetal, [x, 0.329, 0.277], 0.023, 0.014, 'alloy', 'z');
    k.wire(
      zinc,
      [
        [x, 0.329, 0.277],
        [x, 0.327, 0.311],
        [s * 0.109, 0.311, 0.33],
        [s * 0.094, 0.304, 0.333],
        [s * 0.065, 0.304, 0.333],
      ],
      0.011,
      'alloy',
      20,
    );
    k.round(gunmetal, [s * 0.088, 0.304, 0.333], 0.017, 0.012, 'alloy', 'x');
    k.round(rubber, [s * 0.261, 0.41, 0.307], 0.011, 0.006, 'matte', 'z');
    k.round(zinc, [s * 0.261, 0.41, 0.311], 0.006, 0.004, 'alloy', 'z', 0.006, 6);
  }
  k.box(rubber, [0, 0.304, 0.333], [0.17, 0.036, 0.034], 0.011, 'rubber');
  for (const end of [-1, 1]) {
    k.round(0x191f20, [end * 0.079, 0.304, 0.333], 0.021, 0.01, 'rubber', 'x');
    for (let i = 0; i < 3; i++) {
      k.box(
        0x4c4b42,
        [end * (0.045 + i * 0.009), 0.304, 0.35],
        [0.003, 0.022, 0.0015],
        0.00072,
        'rubber',
      );
    }
  }
  mark('tools', [0, 0.169, 0.271], 0.306);
}

function headset(k: Kit) {
  k.round(gunmetal, [0, 0, 0], 0.02, 0.19, 'alloy', 'z');
  k.round(orange, [0, 0, 0.092], 0.028, 0.009, 'paint', 'z', 0.026);
  k.round(gunmetal, [0, 0, 0.097], 0.014, 0.004, 'anodised', 'z', 0.012);
  k.round(ink, [0, 0, 0.099], 0.007, 0.003, 'matte', 'z', 0.007, 6);
  for (const z of [0.011, 0.051]) {
    k.wire(
      zinc,
      [
        [-0.135, -0.155, z],
        [-0.124, -0.045, z],
        [-0.084, 0.021, z],
        [0, 0.041, z],
        [0.084, 0.021, z],
        [0.124, -0.045, z],
        [0.135, -0.155, z],
      ],
      0.005,
      'alloy',
      25,
    );
  }
  k.wire(
    rubber,
    [
      [-0.092, 0.008, 0.031],
      [-0.05, 0.033, 0.031],
      [0, 0.039, 0.031],
      [0.05, 0.033, 0.031],
      [0.092, 0.008, 0.031],
    ],
    0.019,
    'matte',
  );
  for (const s of [-1, 1]) {
    k.at([s * 0.12, -0.166, 0.031], [0, s * 0.247, -s * 0.161], () => {
      k.round(0x1b1e1e, [-s * 0.027, 0, 0], 0.059, 0.048, 'matte', 'x', 0.059, 28);
      k.round(0x936647, [s * 0.006, 0, 0], 0.061, 0.031, 'paint', 'x', 0.061, 28);
      k.round(zinc, [s * 0.028, 0, 0], 0.049, 0.018, 'alloy', 'x', 0.049, 28);
      k.round(rubber, [s * 0.042, 0, 0], 0.04, 0.017, 'rubber', 'x', 0.04, 36);
      k.round(0x5b6669, [s * 0.051, 0, 0], 0.031, 0.003, 'anodised', 'x', 0.031, 36);
      k.round(ink, [s * 0.052, 0, 0], 0.026, 0.003, 'rubber', 'x', 0.026, 36);
      k.round(gunmetal, [s * 0.054, 0, 0], 0.012, 0.003, 'chrome', 'x', 0.012);
      k.round(orange, [s * 0.056, 0, 0], 0.006, 0.002, 'rubber', 'x', 0.006);
      k.part(
        new THREE.TorusGeometry(0.046, 0.012, 10, 42).rotateY(half).translate(-s * 0.05, 0, 0),
        0x323234,
        'rubber',
      );

      k.box(gunmetal, [s * 0.029, 0.048, 0], [0.016, 0.079, 0.023], 0.005);
    });
  }
  k.wire(
    ink,
    [
      [-0.144, -0.195, 0.029],
      [-0.163, -0.246, 0.057],
      [-0.155, -0.408, 0.081],
      [-0.059, -0.494, 0.082],
      [0.027, -0.416, 0.064],
      [0.015, -0.157, 0.02],
      [0, 0, 0.024],
    ],
    0.003,
    'matte',
    58,
  );
}

function driver(k: Kit, i: number) {
  const col = [orange, 0x476473, 0x365468][i]!;
  const len = [0.166, 0.139, 0.094][i]!;
  const radius = [0.0047, 0.0041, 0.0037][i]!;
  k.round(zinc, [0, -len * 0.5 - 0.009, 0], radius, len + 0.003, 'chrome', 'y', radius, 16);
  k.round(
    0x35393b,
    [0, -len - 0.013, 0],
    radius * 0.91,
    0.011,
    'anodised',
    'y',
    radius,
    i === 2 ? 6 : 14,
  );
  if (!i) k.box(0xc1bfb2, [0, -len - 0.021, 0], [0.0085, 0.006, 0.0018], 0.00052, 'chrome');
  if (i === 1)
    for (let j = 0; j < 2; j++) {
      k.at([0, -len - 0.021, 0], [0, j * half, 0], () => {
        k.box(0x636764, [0, 0, 0], [0.006, 0.007, 0.0018], 0.00052, 'alloy');
      });
    }
  const profile = [
    [radius - 0.0001, -0.014],
    [0.006, -0.014],
    [0.011, -0.011],
    [0.013, -0.008],
    [0.013, 0.007],
    [0.019, 0.009],
    [0.021, 0.012],
    [0.021, 0.016],
    [0.0183, 0.022],
    [0.0179, 0.031],
    [0.02, 0.047],
    [0.0223, 0.068],
    [0.0219, 0.086],
    [0.0202, 0.099],
    [0.019, 0.106],
    [0.018, 0.1079],
    [0.0179, 0.1081],
    [0.016, 0.1119],
    [0.0149, 0.1121],
    [0.0145, 0.114],
    [0.0136, 0.115],
    [0.0001, 0.115],
  ] as const;
  const grip = new THREE.LatheGeometry(
    profile.map(([r, h]) => new THREE.Vector2(r, h)),
    36,
  );
  const p = grip.getAttribute('position');
  const colors = new THREE.BufferAttribute(new Float32Array(p.count * 3), 3);
  const pigment = new THREE.Color();
  for (let j = 0; j < p.count; j++) {
    const h = profile[j % profile.length]![1];
    const section = Math.floor(j / profile.length) % 6;
    const inset = h >= 0.022 && h <= 0.106 && section >= 2 && section < 5;
    const pressure = inset ? (section === 3 ? 0.89 : 0.963) : 1;
    p.setXYZ(j, p.getX(j) * pressure, p.getY(j), p.getZ(j) * pressure);
    const finish = h >= 0.108 && h < 0.112 ? gunmetal : col;
    pigment
      .set(inset || h <= 0.007 || h >= 0.112 ? rubber : finish)
      .multiplyScalar(h === 0.047 || h === 0.068 ? 1.22 : 1);
    colors.setXYZ(j, pigment.r, pigment.g, pigment.b);
  }
  grip.computeVertexNormals();
  grip.setAttribute('color', colors);
  k.part(grip, 0xffffff, 'rubber');
  k.round(zinc, [0, 0.012, 0], 0.0215, 0.004, 'chrome', 'y', 0.0213, 30);
}

export function serviceDriver(k: Kit, height: number) {
  k.at([1.064, height, 0.751], [0, -0.096, 0], () => {
    driverCradle(k);
    k.at([0, 0.0267, 0], [0, 0, -half], () => driver(k, 1));
  });
}

function driverSlot(k: Kit, x: number, y: number, i: number) {
  if (i !== 1) k.at([x, y, 0.233], [0, i ? 0.059 : 0.133, 0], () => driver(k, i));
  else {
    const print = new THREE.Shape();
    print.moveTo(-0.004, -0.161);
    print.lineTo(-0.004, -0.017);
    print.lineTo(-0.02, 0.015);
    print.bezierCurveTo(-0.014, 0.037, -0.027, 0.07, -0.019, 0.106);
    print.quadraticCurveTo(-0.015, 0.122, 0.015, 0.111);
    print.bezierCurveTo(0.028, 0.087, 0.014, 0.04, 0.02, 0.015);
    print.lineTo(0.004, -0.017);
    print.lineTo(0.004, -0.161);
    print.closePath();
    k.part(new THREE.ShapeGeometry(print).translate(x, y, 0.1423), 0x424c50, 'matte');
    k.round(gunmetal, [x, y, 0.22], 0.006, 0.003, 'anodised', 'z', 0.0056, 12);
    k.round(ink, [x, y, 0.2217], 0.0028, 0.00065, 'matte', 'z', 0.0028, 6);
  }
  k.box(rubber, [x, y, 0.201], [0.046, 0.021, 0.038], 0.005, 'rubber');
  for (const side of [-1, 1]) {
    k.box(gunmetal, [x + side * 0.016, y, 0.23], [0.007, 0.018, 0.027], 0.003, 'anodised');
    k.box(zinc, [x + side * 0.013, y, 0.2435], [0.0095, 0.018, 0.005], 0.002, 'alloy');
    k.box(
      i === 1 ? 0x997350 : 0x4f6062,
      [x + side * 0.016, y + 0.009, 0.232],
      [0.005, 0.0012, 0.013],
      0.0005,
      'anodised',
    );
  }
}

function spanner(k: Kit, mark: Mark, x: number, i: number) {
  const h = 0.286;
  const scale = [1, 0.883, 0.755][i]!;
  k.round(zinc, [x, 1.601, 0.211], 0.009, 0.081, 'alloy', 'z');
  k.round(ink, [x, 1.601, 0.25], 0.014, 0.009, 'rubber', 'z');
  k.round(0x747f80, [x, 1.601, 0.255], 0.011, 0.004, 'chrome', 'z', 0.009, 16);
  k.round(ink, [x, 1.601, 0.2575], 0.0048, 0.0018, 'matte', 'z', 0.0048, 6);
  const offset = [0.016, -0.032, 0.028][i]!;
  const clip = x + Math.sin(offset) * 0.147;
  k.box(rubber, [clip, 1.444, 0.204], [0.041, 0.024, 0.046], 0.004, 'rubber');
  for (const s of [-1, 1]) {
    k.box(
      gunmetal,
      [clip + s * (0.0138 * scale + 0.002), 1.444, 0.23],
      [0.0046, 0.019, 0.027],
      0.002,
      'anodised',
    );
    k.box(
      0x828884,
      [clip + s * 0.012 * scale, 1.444, 0.243],
      [0.009, 0.019, 0.005],
      0.0016,
      'alloy',
    );
  }
  const shape = new THREE.Shape();
  shape.absarc(0, 0, 0.032, -2.16, -0.98, true);
  shape.quadraticCurveTo(0.012, -0.033, 0.012, -0.048);
  shape.lineTo(0.012, -h + 0.006);
  shape.bezierCurveTo(0.012, -h - 0.013, 0.046, -h - 0.009, 0.046, -h - 0.052);
  shape.quadraticCurveTo(0.045, -h - 0.061, 0.036, -h - 0.072);
  shape.lineTo(0.019, -h - 0.034);
  shape.lineTo(-0.004, -h - 0.025);
  shape.lineTo(-0.022, -h - 0.049);
  shape.lineTo(-0.006, -h - 0.086);
  shape.bezierCurveTo(-0.036, -h - 0.082, -0.049, -h - 0.068, -0.046, -h - 0.045);
  shape.bezierCurveTo(-0.043, -h - 0.012, -0.012, -h - 0.011, -0.012, -h + 0.006);
  shape.lineTo(-0.012, -0.048);
  shape.quadraticCurveTo(-0.012, -0.034, -0.018, -0.027);
  shape.closePath();
  const socket = new THREE.Path();
  for (let tooth = 0; tooth < 24; tooth++) {
    const angle = (tooth * Math.PI) / 12;
    const r = tooth % 2 ? 0.022 : 0.019;
    if (tooth === 0) socket.moveTo(r, 0);
    else socket.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
  }
  socket.closePath();
  shape.holes.push(socket);
  const forging = new THREE.ExtrudeGeometry(shape, {
    curveSegments: 10,
    depth: 0.011,
    bevelThickness: 0.001,
    bevelSize: 0.0012,
    bevelSegments: 2,
  });
  const jaw = (['jaw36', 'jaw32', 'jaw27'] as const)[i]!;
  k.at([x, 1.601 - 0.019 * scale + 0.009, 0.227], [0, 0, offset], () => {
    k.part(forging.scale(scale, scale, 1), zinc, 'chrome');
    k.box(
      0x687275,
      [0, -0.17 * scale, 0.0122],
      [0.015 * scale, 0.221 * scale, 0.0015],
      0.0006,
      'anodised',
    );
    for (const side of [-1, 1]) {
      k.box(
        0x929792,
        [side * 0.008 * scale, -0.171 * scale, 0.012],
        [0.0013 * scale, 0.216 * scale, 0.0012],
        0.0005,
        'alloy',
      );
    }
    mark(jaw, [0, -0.077 * scale, 0.0134], 0.027 * scale, half);
    k.box(0x505761, [0, -0.102 * scale, 0.013], [0.011 * scale, 0.002 * scale, 0.0006], 0, 'matte');
  });
}

function meter(k: Kit, mark: Mark) {
  k.at([-0.609, 1.048, 0.48], [0, 0.25, 0], () => {
    k.pool([0, 0.0015, 0.005], 0.244, 0.237);
    k.wire(
      rubber,
      [
        [-0.035, 0.097, -0.022],
        [-0.037, 0.005, -0.114],
        [0.037, 0.005, -0.114],
        [0.035, 0.097, -0.022],
      ],
      0.005,
    );
    k.at([0, 0.101, 0], [-0.227, 0, 0], () => {
      k.box(0xce9732, [0, 0, 0], [0.125, 0.198, 0.053], 0.012, 'rubber');
      for (const sign of [-1, 1]) {
        k.round(
          gunmetal,
          [sign * 0.046, -0.068, 0.034],
          0.0032,
          0.003,
          'anodised',
          'z',
          0.0031,
          10,
        );
        k.round(ink, [sign * 0.046, -0.068, 0.0355], 0.0015, 0.001, 'matte', 'z', 0.0015, 6);
      }
      k.box(ink, [0, 0.005, 0.026], [0.101, 0.167, 0.014], 0.006);
      k.box(0x353c3d, [0, 0.049, 0.0335], [0.094, 0.056, 0.006], 0.003);
      mark('meter', [0, 0.05, 0.0369], 0.088);
      k.part(new THREE.PlaneGeometry(0.091, 0.049).translate(0, 0.05, 0.0376), 0xffffff, 'glass');
      for (let i = -5; i <= 5; i++) {
        k.at([0, -0.011, 0.034], [0, 0, 0.409 * i], () => {
          k.box(i === 5 ? orange : bone, [0, 0.036, 0], [0.002, 0.006, 0.002], 0, 'matte');
        });
      }
      for (const x of [-0.057, 0.057]) {
        k.box(0x362e24, [x, -0.015, 0], [0.015, 0.12, 0.059], 0.004, 'matte');
      }
      k.round(ink, [0, -0.011, 0.041], 0.031, 0.022, 'rubber', 'z');
      k.round(0x6b7476, [0, -0.011, 0.051], 0.0268, 0.003, 'anodised', 'z');
      k.round(rubber, [0, -0.011, 0.053], 0.0246, 0.004, 'rubber', 'z');
      for (let j = 0; j < 22; j++) {
        k.at([0, -0.011, 0.045], [0, 0, (j * Math.PI) / 11], () => {
          k.box(gunmetal, [0, 0.0308, 0], [0.0023, 0.0021, 0.011], 0, 'rubber');
        });
      }
      k.at([0, -0.011, 0.056], [0, 0, -0.41], () =>
        k.box(0x96968a, [0, 0, 0], [0.009, 0.047, 0.015], 0.003, 'alloy'),
      );
      for (const s of [-1, 1]) {
        k.round(ink, [s * 0.026, -0.059, 0.034], 0.014, 0.007, 'rubber', 'z', 0.013);
        k.round(
          s < 0 ? rubber : orange,
          [s * 0.026, -0.059, 0.048],
          0.01,
          0.027,
          'rubber',
          'z',
          0.008,
        );
        k.round(
          s < 0 ? rubber : orange,
          [s * 0.026, -0.059, 0.065],
          0.007,
          0.012,
          'rubber',
          'z',
          0.005,
        );
      }
    });
    for (const s of [-1, 1]) {
      const tint = s < 0 ? ink : 0xc54a27;
      const z = 0.143 + s * 0.04;
      k.wire(
        tint,
        [
          [s * 0.026, 0.059, 0.078],
          [s * 0.026, 0.0615, 0.094],
          [s * 0.048, 0.037, 0.12],
          [s * 0.081, 0.008, z + 0.028],
          [0.176, 0.004, z],
          [0.226, 0.005, z],
        ],
        0.003,
        'matte',
        24,
      );
      k.round(tint, [0.295, 0.009, z], 0.008, 0.144, 'rubber', 'x');
      k.round(tint, [0.356, 0.009, z], 0.009, 0.004, 'rubber', 'x', 0.009);
      k.round(ink, [0.369, 0.009, z], 0.005, 0.011, 'rubber', 'x', 0.004);
      k.round(zinc, [0.383, 0.009, z], 0.003, 0.035, 'alloy', 'x', 0.001, 8);
    }
  });
}

export function gear(k: Kit, mark: Mark) {
  k.at([3.34, 0, 1.78], [0, -half, 0], () => {
    k.box(0x313a41, [0, 1.294, 0.071], [2.337, 2.37, 0.142], 0.027);
    k.box(ink, [0, 0.068, 0.319], [2.332, 0.136, 0.602], 0.026);
    k.pool([0, 0.005, 0.406], 3.178, 1.419);
    k.box(0x4e5a5d, [0, 2.184, 0.286], [2.339, 0.591, 0.566], 0.023);
    for (const x of [-0.844, -0.277, 0.29, 0.857]) {
      k.box(0x58656a, [x, 2.176, 0.56], [0.548, 0.525, 0.078], 0.017);
      k.box(ink, [x, 2.021, 0.6], [0.242, 0.045, 0.014], 0.006);
      k.box(zinc, [x, 2.029, 0.612], [0.179, 0.016, 0.024], 0.004, 'alloy');
    }
    mark('code', [-0.983, 2.324, 0.601], 0.18);
    mark('pressure', [0.896, 2.245, 0.601], 0.073, -half);
    k.box(ink, [-0.46, 1.882, 0.413], [1.343, 0.029, 0.118], 0.006);
    k.box(zinc, [-0.46, 1.877, 0.473], [1.337, 0.031, 0.009], 0.003, 'alloy');
    k.led(aqua, [-0.46, 1.863, 0.413], [1.323, 0.027, 0.043], 1.61);
    for (const x of [-1.112, -0.294, 0.165]) {
      for (const y of [1.136, 1.776]) {
        k.round(zinc, [x, y, 0.141], 0.012, 0.007, 'alloy', 'z', 0.012, 6);
        k.box(ink, [x, y, 0.145], [0.011, 0.003, 0.002]);
      }
    }
    k.box(gunmetal, [0.235, 0.997, 0.366], [0.046, 1.81, 0.544], 0.015);
    k.box(gunmetal, [0.704, 0.133, 0.373], [0.905, 0.046, 0.521], 0.014);
    k.box(0x9c6b2d, [0.704, 0.133, 0.636], [0.829, 0.015, 0.008]);
    k.box(gunmetal, [0.692, 1.883, 0.35], [0.739, 0.019, 0.098], 0.005, 'alloy');
    k.led(0xffebc9, [0.692, 1.871, 0.35], [0.706, 0.008, 0.028], 1.15);
    reserve(k, mark, 0.493, 0xb46b38);
    reserve(k, mark, 0.936, 0x647c82);
    k.box(ink, [-0.466, 0.578, 0.388], [1.342, 0.893, 0.467], 0.018);
    for (const s of [-1, 1]) {
      k.box(0x4d595c, [-0.461 + s * 0.333, 0.576, 0.617], [0.649, 0.792, 0.045], 0.018);
      k.box(ink, [-0.461 + s * 0.103, 0.797, 0.638], [0.077, 0.193, 0.017], 0.008);
      k.box(zinc, [-0.461 + s * 0.09, 0.805, 0.655], [0.019, 0.156, 0.027], 0.007, 'alloy');
    }
    k.box(gunmetal, [-0.461, 1.016, 0.469], [1.414, 0.063, 0.691], 0.014);
    k.box(rubber, [-0.461, 1.008, 0.814], [1.365, 0.025, 0.012], 0.003);
    k.box(zinc, [-0.461, 1.026, 0.816], [1.367, 0.011, 0.013], 0.003, 'alloy');
    for (const y of [1.444, 1.609]) {
      k.box(gunmetal, [-0.706, y, 0.156], [0.868, 0.033, 0.058], 0.008);
    }
    for (let i = 0; i < 3; i++) {
      spanner(k, mark, -1.035 + i * 0.138, i);
      driverSlot(k, -0.589 + i * 0.103, 1.444, i);
    }
    k.at([-0.016, 1.691, 0.248], [0, 0.115, 0], () => headset(k));
    meter(k, mark);
    k.pool([-0.549, 0.005, 0.897], 1.34, 0.991);
    k.at([-0.538, 0, 0.962], [0, 0.131, 0], () => hardcase(k, mark, 0x866638));
  });
}
