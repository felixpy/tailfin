import * as THREE from 'three/webgpu';
import { brass, gunmetal, half, ink, orange, rubber, white, zinc, type Kit } from './furniture-kit';
import type { Mark } from './furniture-graphics';
import { sleepKit } from './furniture-sleep-kit';
import { berthDepthScale } from './furniture-restraints';

function rim(
  k: Kit,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  lip: number,
  r: number,
  color: number,
) {
  const shape = new THREE.Shape();
  function round(p: THREE.Path, a: number, b: number, c: number) {
    p.moveTo(-a + c, -b);
    p.lineTo(a - c, -b);
    p.quadraticCurveTo(a, -b, a, -b + c);
    p.lineTo(a, b - c);
    p.quadraticCurveTo(a, b, a - c, b);
    p.lineTo(-a + c, b);
    p.quadraticCurveTo(-a, b, -a, b - c);
    p.lineTo(-a, -b + c);
    p.quadraticCurveTo(-a, -b, -a + c, -b);
  }
  round(shape, w / 2, h / 2, r);
  const hole = new THREE.Path();
  round(hole, w / 2 - lip, h / 2 - lip, r - lip * 0.38);
  shape.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: 0.029,
    curveSegments: 6,
    bevelSize: 0.004,
    bevelThickness: 0.004,
    bevelSegments: 2,
  });
  k.part(g.translate(x, y, z), color);
}

export function drawer(k: Kit, x: number, y: number, z: number, w: number, h: number, col: number) {
  k.box(col, [x, y, z], [w, h, 0.058], 0.012);
  k.box(ink, [x, y + h * 0.17, z + 0.029], [0.226, 0.074, 0.016], 0.007);
  k.box(zinc, [x, y + h * 0.17 + 0.014, z + 0.044], [0.193, 0.019, 0.027], 0.005, 'alloy');
  for (const s of [-1, 1])
    k.round(
      gunmetal,
      [x + s * (w / 2 - 0.026), y - h * 0.34, z + 0.03],
      0.007,
      0.006,
      'alloy',
      'z',
      0.007,
      8,
    );
}

function readingLight(k: Kit) {
  k.box(ink, [0.833, 1.395, 0.161], [0.25, 0.316, 0.047], 0.015);
  k.box(gunmetal, [0.833, 1.395, 0.193], [0.22, 0.299, 0.024], 0.009);
  k.round(rubber, [0.85, 1.43, 0.218], 0.061, 0.05, 'matte', 'z');
  k.wire(
    brass,
    [
      [0.85, 1.43, 0.24],
      [0.85, 1.43, 0.32],
      [0.816, 1.427, 0.392],
      [0.775, 1.382, 0.445],
    ],
    0.014,
    'alloy',
  );
  k.at([0.775, 1.347, 0.445], [0, 0, -0.29], () => {
    k.round(rubber, [0, 0, 0], 0.066, 0.123, 'paint', 'y', 0.043);
    k.round(gunmetal, [0, 0.039, 0], 0.055, 0.029, 'alloy', 'y', 0.048);
    k.round(brass, [0, 0.056, 0], 0.047, 0.006, 'alloy');
    k.round(brass, [0, -0.054, 0], 0.069, 0.015, 'alloy');
    k.round(ink, [0, -0.061, 0], 0.062, 0.005, 'rubber');
    k.round(0xc1af8b, [0, -0.062, 0], 0.056, 0.006, 'chrome');
    k.round(white, [0, -0.0635, 0], 0.05, 0.005, 'lit');
    k.round(0xffefbd, [0, -0.066, 0], 0.047, 0.003, 'lit');
    for (const a of [-0.66, 0.66, 2.49, 3.8]) {
      k.at([0, 0, 0], [0, a, 0], () => {
        k.round(gunmetal, [0, -0.0619, 0.065], 0.0021, 0.001, 'anodised', 'y', 0.0023, 8);
      });
    }
    for (const h of [-0.043, -0.036, -0.029]) {
      k.round(0x2a3034, [0, h, 0], 0.0676 - (h + 0.043) * 0.211, 0.003, 'anodised');
    }
  });
  k.round(ink, [0.86, 1.303, 0.206], 0.022, 0.018, 'rubber', 'z');
  k.round(zinc, [0.86, 1.303, 0.216], 0.016, 0.005, 'chrome', 'z', 0.015);
  k.round(0x3b3734, [0.86, 1.303, 0.22], 0.012, 0.004, 'rubber', 'z');
  k.box(0xdecaa3, [0.858, 1.308, 0.222], [0.0018, 0.008, 0.001], 0, 'matte');
  for (const x of [0.746, 0.92])
    for (const y of [1.272, 1.518]) {
      k.round(0x6a6864, [x, y, 0.205], 0.006, 0.003, 'alloy', 'z', 0.005, 10);
      k.round(ink, [x, y, 0.2065], 0.0025, 0.001, 'matte', 'z', 0.0025, 6);
    }
  k.led(orange, [0.797, 1.304, 0.209], [0.031, 0.008, 0.006]);
}

export function berth(k: Kit, mark: Mark) {
  k.at(
    [-3.34, 0, -0.739],
    [0, half, 0],
    () => {
      k.pool([0, 0.006, 0.741], 3.42, 1.98);
      k.box(ink, [0, 0.108, 0.561], [2.406, 0.216, 1.11], 0.016);
      k.box(gunmetal, [0, 0.339, 0.59], [2.493, 0.36, 1.17], 0.022);
      k.box(ink, [0, 0.322, 1.18], [2.365, 0.315, 0.038], 0.012);
      for (const i of [-1, 0, 1]) {
        drawer(k, i * 0.779, 0.324, 1.202, 0.764, 0.291, i === 0 ? 0x56616a : 0x49525a);
      }
      mark('code', [-1.035, 0.306, 1.233], 0.107);
      k.box(0x433931, [0, 1.223, 0.074], [2.482, 1.566, 0.148], 0.012, 'matte');
      k.box(0x574536, [0, 0.709, 0.162], [2.206, 0.092, 0.036], 0.011, 'fabric');
      for (let i = 0; i < 7; i++) {
        const x = (i - 3) * 0.32;
        k.box(
          i % 3 === 2 ? 0x705d4e : 0x725f50,
          [x, 1.262, 0.137],
          [0.316, 1.151, 0.062],
          0.025,
          'fabric',
        );
        for (const side of [-1, 1]) {
          k.box(0x5b493e, [x + side * 0.135, 1.265, 0.168], [0.002, 1.09, 0.0015], 0, 'fabric');
        }
        k.box(0x3b3430, [x, 1.856, 0.125], [0.307, 0.099, 0.08], 0.018, 'fabric');
      }
      k.box(0x292929, [0, 1.971, 0.596], [2.48, 0.128, 1.156], 0.023);
      for (const s of [-1, 1]) {
        const x = s * 1.184;
        k.box(0x514540, [x, 1.244, 0.605], [0.132, 1.521, 1.201], 0.027);
        k.box(0x75665e, [x - s * 0.068, 1.213, 0.653], [0.052, 1.186, 0.944], 0.025, 'fabric');
        k.box(0x323538, [x, 1.204, 1.192], [0.115, 1.303, 0.073], 0.026);
        k.box(ink, [x, 1.131, 1.248], [0.053, 0.458, 0.025], 0.009);
        k.wire(
          zinc,
          [
            [x, 1.32, 1.248],
            [x, 1.308, 1.31],
            [x, 1.258, 1.319],
            [x, 0.989, 1.319],
            [x, 0.935, 1.302],
            [x, 0.931, 1.248],
          ],
          0.015,
          'alloy',
        );
        for (const y of [0.806, 1.506, 1.759])
          k.round(zinc, [x, y, 1.249], 0.009, 0.008, 'alloy', 'z', 0.009, 8);
      }
      rim(k, 0, 1.221, 1.166, 2.493, 1.555, 0.128, 0.246, ink);
      rim(k, 0, 1.221, 1.203, 2.489, 1.552, 0.095, 0.228, 0x998e7c);
      k.box(0x353432, [0, 2.24, 0.587], [2.495, 0.546, 1.163], 0.047);
      for (const s of [-1, 1]) {
        k.box(0x6e665b, [s * 0.607, 2.258, 1.165], [1.201, 0.463, 0.069], 0.022);
        k.box(0x403d3b, [s * 0.607, 2.097, 1.2], [1.057, 0.043, 0.017], 0.008);
        k.box(gunmetal, [s * 0.607, 2.104, 1.219], [0.42, 0.028, 0.035], 0.008, 'alloy');
      }
      mark('bunk', [-0.841, 2.327, 1.201], 0.562);
      mark('code', [0.973, 2.384, 1.201], 0.177);
      k.at(
        [0, 0, 0],
        [0, 0, 0],
        () => {
          k.box(ink, [0.213, 2.529, 1.015], [1.416, 0.048, 0.116], 0.012);
          k.led(0xffc489, [0.213, 2.556, 1.017], [1.348, 0.009, 0.048], 1.35);
          k.box(gunmetal, [0.213, 2.546, 1.071], [1.419, 0.083, 0.012], 0.004, 'alloy');
          k.box(gunmetal, [-0.312, 1.891, 0.292], [0.933, 0.047, 0.164], 0.013);
          k.led(0xffc08f, [-0.312, 1.866, 0.24], [0.877, 0.007, 0.04], 0.91);
          k.box(ink, [-0.312, 1.853, 0.355], [0.939, 0.06, 0.022], 0.007);
          readingLight(k);
        },
        0.865 / berthDepthScale,
      );
      sleepKit(k);
      k.at([1.088, 1.345, 0.628], [0, -half, 0], () => {
        mark('coast', [-0.071, 0.022, 0], 0.148, 0.109);
        mark('tower', [0.087, -0.025, 0.002], 0.143, -0.134);
        mark('tape', [-0.094, 0.098, 0.004], 0.068, -0.19);
        mark('tape', [0.095, 0.052, 0.005], 0.059, 0.115);
      });
      k.at([-0.691, 1.034, 0.163], [0, 0, 0], () => {
        k.box(0x353833, [0, 0.074, 0.006], [0.369, 0.143, 0.016], 0.006, 'fabric');
        k.box(0x424849, [0, 0.008, 0.034], [0.361, 0.022, 0.059], 0.009, 'fabric');
        k.at([-0.021, 0.124, 0.034], [-0.026, 0, 0.061], () => {
          k.box(0xbfb195, [0, 0, 0], [0.262, 0.203, 0.022], 0.003, 'matte');
          for (const z of [-0.012, 0.012]) {
            k.box(0x274354, [0, 0, z], [0.269, 0.212, 0.003], 0.001, 'fabric');
          }
          k.box(0x344d52, [-0.132, 0, 0], [0.012, 0.215, 0.026], 0.003, 'fabric');
          mark('optics', [-0.046, 0.073, 0.014], 0.121);
        });
        k.box(0x57615a, [0, 0.069, 0.06], [0.355, 0.129, 0.018], 0.008, 'fabric');
        k.box(0x3c403a, [0, 0.135, 0.062], [0.359, 0.029, 0.021], 0.005, 'fabric');
        k.box(0xbe7845, [0, 0.135, 0.073], [0.35, 0.004, 0.001], 0, 'fabric');
        for (const s of [-1, 1]) {
          k.box(0x39423d, [s * 0.178, 0.074, 0.033], [0.022, 0.149, 0.072], 0.009, 'fabric');
          k.round(brass, [s * 0.178, 0.133, 0.068], 0.008, 0.006, 'alloy', 'z');
        }
        mark('badge', [0.103, 0.058, 0.07], 0.081, -0.065);
      });
    },
    berthDepthScale,
  );
}
