import { TorusGeometry } from 'three/webgpu';
import { Joinery, iron, brass, charcoal, ebony, pearl, leather, tint, type Stock } from './joinery';
import { plant } from './garden';
import { pendant } from './gallery-light';

const shade: Stock = [0xb89b78, 0.332, 0.77];
const milk: Stock = [0xffdfac, 0.37, 0, 0, 1.95];
const opaline: Stock = [0xf7ebcb, 0.37, 0, 0, 1.31];
const downlight: Stock = [0xffe1ab, 0.33, 0.02, 0, 2.98];

export function coves(k: Joinery, trim: Stock) {
  for (const s of [-1, 1]) {
    const z = s > 0 ? 12.79 : 7.73;
    const spans: [number, number][] =
      s > 0
        ? [[0, 19.78]]
        : [
            [s * 5.88, 8.021],
            [-s * 5.88, 8.021],
          ];
    for (const [x, span] of spans) {
      k.block(iron, [x, 3.908, z], [span, 0.123, 0.234], 0.014);
      k.block(trim, [x, 3.86, z - 0.113 * s], [span, 0.029, 0.032], 0.005);
      k.block(milk, [x, 3.842, z - 0.043 * s], [span, 0.014, 0.043]);
    }
    for (const [x, pz] of [
      [4.64 * s, 8.221],
      [7.92 * s, 10.89],
    ] as const) {
      k.disc(iron, [x, 4.272, pz], 0.192, 0.039);
      k.disc(shade, [x, 4.24, pz], 0.165, 0.037, true, 0.186);
      k.disc(charcoal, [x, 4.221, pz], 0.142, 0.008);
      k.disc(downlight, [x, 4.213, pz], 0.119, 0.012);
    }
  }
  for (let j = 0; j < 8; j++) {
    const a = (Math.PI * j) / 4,
      x = Math.sin(a),
      z = Math.cos(a);
    k.disc(iron, [x * 1.807, 4.276, pendant.z + z * 1.807], 0.086, 0.039);
    k.disc(trim, [x * 1.807, 4.247, pendant.z + z * 1.807], 0.065, 0.031);
    k.pin(
      trim,
      [x * 1.556, 3.418, pendant.z + z * 1.556],
      [x * 1.599, 3.595, pendant.z + z * 1.599],
      0.029,
      10,
    );
  }
  k.hoop(iron, [0, 4.277, pendant.z], 1.807, 0.032, true);
  k.hoop(shade, [0, 4.249, pendant.z], 1.835, 0.009, true);
  k.block(iron, [5.5, 3.031, 15], [2.381, 0.082, 1.312], 0.036);
  k.block(trim, [5.5, 2.996, 15], [2.254, 0.035, 1.179], 0.016);
  k.block(opaline, [5.5, 2.976, 15], [2.165, 0.028, 1.113], 0.013);
  for (const x of [-0.709, 0, 0.709])
    k.block(iron, [5.5 + x, 2.965, 15], [0.017, 0.017, 1.154], 0.004);
}

export const compass = { x: -0.988, y: 1.966, r: 0.602 };

function compassDial(k: Joinery, trim: Stock) {
  const { x, y, r } = compass;
  k.disc(iron, [x, y, 12.635], r + 0.036, 0.018, false);
  k.hoop(trim, [x, y, 12.627], r + 0.021, 0.016);
  k.hoop(brass, [x, y, 12.614], r, 0.008);
  k.hoop(shade, [x, y, 12.611], r - 0.089, 0.006);
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI * i) / 4;
    const u = x + Math.sin(a) * (r + 0.018),
      v = y + Math.cos(a) * (r + 0.018);
    k.pin(iron, [u, v, 12.622], [u, v, 12.608], 0.012, 10, 0.009);
  }
  for (const [radius, z, angle] of [
    [0.406, 12.565, 0.142],
    [0.374, 12.53, 0.238],
  ] as const) {
    k.add(
      trim,
      new TorusGeometry(radius, 0.009, 8, 74).rotateX(angle).rotateZ(-0.41).translate(x, y, z),
    );
  }
  k.pin(shade, [x, y, 12.641], [x, y, 12.52], 0.041);
  k.disc(trim, [x, y, 12.524], 0.091, 0.011, false);
  k.pin(iron, [x, y, 12.52], [x, y, 12.498], 0.052, 20, 0.031);
  k.disc(brass, [x, y, 12.501], 0.021, 0.013, false);
  for (const side of [-1, 1]) {
    const p = x + Math.cos(0.41) * 0.404 * side,
      q = y - Math.sin(0.41) * 0.404 * side;
    k.pin(shade, [p, q, 12.646], [p, q, 12.541], 0.012);
    k.pin(brass, [x, y, 12.52], [p, q, 12.553], 0.021, 10, 0.003);
  }
}

function atlas(
  k: Joinery,
  x: number,
  y: number,
  z: number,
  stock: Stock,
  turn: number,
  w: number,
  d: number,
) {
  const warm: Stock = [0xe1cfac, 0.74, 0.013];
  k.block(warm, [x, y + 0.021, z], [w - 0.016, 0.032, d - 0.012], 0.002, 0, turn);
  for (const h of [0.0025, 0.0395]) k.block(stock, [x, y + h, z], [w, 0.005, d], 0.002, 0, turn);
  const c = Math.cos(turn),
    s = Math.sin(turn);
  const nx = x - s * (d / 2 - 0.004),
    nz = z - c * (d / 2 - 0.004);
  k.block(stock, [nx, y + 0.021, nz], [w, 0.042, 0.014], 0.006, 0, turn);
  for (const u of [-0.382, -0.332, 0.332, 0.382]) {
    k.block(shade, [nx + c * w * u, y + 0.021, nz - s * w * u], [0.004, 0.044, 0.015], 0, 0, turn);
  }
}
export function cabinet(k: Joinery, trim: Stock) {
  k.block(iron, [0, 2.924, 12.572], [4.29, 0.136, 0.572], 0.027);
  k.block(shade, [0, 2.898, 12.301], [4.294, 0.032, 0.061], 0.008);
  k.block(milk, [0, 2.853, 12.38], [3.862, 0.012, 0.092]);
  k.block(ebony, [0, 1.02, 12.806], [4.598, 0.08, 0.162], 0.023);
  for (const s of [-1, 1]) {
    k.block(iron, [s * 2.329, 1.429, 12.784], [0.099, 2.597, 0.212], 0.021);
    k.block(trim, [s * 2.321, 1.435, 12.662], [0.017, 2.56, 0.043], 0.004);
    for (const y of [0.26, 2.623])
      k.block(trim, [s * 2.329, y, 12.766], [0.12, 0.037, 0.233], 0.008);
  }
  compassDial(k, trim);
  plant(k, [2.016, 0.9975, 12.332], 0.527, pearl);
  atlas(k, -1.673, 0.9975, 12.348, leather, 0.051, 0.487, 0.331);
  atlas(k, -1.632, 1.0395, 12.361, tint([0x185657, 0.557, 0.043, 3], 0.754), -0.107, 0.411, 0.267);
  const mat: Stock = [0x244345, 0.53, 0.034, 3];
  k.block(mat, [0.386, 1.002, 12.36], [0.939, 0.009, 0.541], 0.004);
  const seam: Stock = [0x856c49, 0.71, 0.076];
  for (const s of [-1, 1]) {
    k.block(seam, [0.386 + s * 0.451, 1.0066, 12.36], [0.0017, 0.0005, 0.509]);
    k.block(seam, [0.386, 1.0066, 12.36 + s * 0.254], [0.904, 0.0005, 0.0017]);
  }
  k.block([0xe2d8bd, 0.758, 0.013], [0.459, 1.008, 12.361], [0.307, 0.003, 0.226], 0, 0, -0.166);
  const pen = (t: number, lift = 0): [number, number, number] => [
    0.186 - t * 0.114,
    1.013 + lift,
    12.293 + t,
  ];
  k.pin(iron, pen(0), pen(0.129), 0.0061, 14);
  k.pin(trim, pen(0.127), pen(0.15), 0.0059, 12, 0.0017);
  k.pin(ebony, pen(0.077), pen(0.125), 0.0066, 16);
  k.pin(trim, pen(0.002), pen(0.047), 0.0069, 16);
  k.pin(iron, pen(0.006), pen(0.043), 0.0073, 16);
  k.pin(trim, pen(0.009, 0.006), pen(0.01, 0.009), 0.0017, 6);
  k.pin(trim, pen(0.01, 0.009), pen(0.063, 0.008), 0.0015, 6);
  k.pin(trim, pen(0.074), pen(0.077), 0.0073, 14);
}
