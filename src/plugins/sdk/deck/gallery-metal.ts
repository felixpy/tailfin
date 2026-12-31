import { CylinderGeometry, LatheGeometry, Vector2 } from 'three/webgpu';
import { Joinery, brass, charcoal, ebony, iron, steel, tint, walnut, type Stock } from './joinery';
import { loungeLamp, sconce } from './gallery-light';
import { archStations } from './plan';

const burnished: Stock = [0x9f815a, 0.315, 0.78];
const reed: Stock = [0xa47850, 0.39, 0.035, 1];
const inset: Stock = [0x453b34, 0.79, 0, 2];
const diffuser: Stock = [0xffdaa4, 0.48, 0, 0, 2.04];

export function handrail(k: Joinery, x: number, start: number, end: number, trim: Stock) {
  const car = Math.abs(x) > 3 && Math.abs(x) < 4;
  const inward = Math.sign(x) * (car ? 1 : -1);
  const radius = car ? 0.021 : 0.0255;
  const center = x + inward * ((car ? 0.2155 : 0.2745) - radius);
  const first = start + 0.1065,
    last = end - 0.1065;
  const grip = new CylinderGeometry(radius, radius, last - first, 32);
  const uv = grip.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * ((last - first) / 1.46), uv.getX(i));
  const varnish: Stock = [walnut[0], 0.241, 0.032, 1];
  k.add(varnish, grip.rotateX(Math.PI / 2).translate(center, 0.746, (first + last) / 2));
  for (const at of archStations) {
    if (at < first || at > last) continue;
    for (const d of [-1, 1]) {
      const z = at + d * 0.08;
      const bush = new LatheGeometry(
        [
          [0.023, 0],
          [0.06, 0],
          [0.062, 0.003],
          [0.06, 0.008],
          [0.055, 0.01],
          [0.053, 0.014],
          [0.052, 0.016],
          [0.043, 0.019],
          [0.04, 0.024],
          [0.036, 0.041],
          [0.033, 0.046],
          [0.029, 0.048],
          [0.023, 0.048],
        ].map(([r, h]) => new Vector2(r, h)),
        32,
      );
      k.add(burnished, bush.rotateX((d * Math.PI) / 2).translate(center, 0.746, z + d * 0.004));
      k.pin(iron, [center, 0.746, z - d * 0.008], [center, 0.746, z + d * 0.005], 0.063, 32, 0.064);
      k.pin(trim, [center, 0.746, z + d * 0.014], [center, 0.746, z + d * 0.018], 0.055, 32, 0.054);
      k.pin(iron, [center, 0.746, z + d * 0.044], [center, 0.746, z + d * 0.046], 0.037, 32, 0.036);
    }
  }
  for (const d of [-1, 1]) {
    const endZ = d < 0 ? first : last;
    k.pin(
      trim,
      [center, 0.746, endZ - d * 0.007],
      [center, 0.746, endZ + d * 0.003],
      radius + 0.0009,
      16,
    );
    k.pin(
      burnished,
      [center, 0.746, endZ + d * 0.003],
      [center, 0.746, endZ + d * 0.008],
      radius + 0.0009,
      16,
      radius - 0.005,
    );
    k.pin(
      iron,
      [center, 0.746, endZ + d * 0.007],
      [center, 0.746, endZ + d * 0.009],
      radius * 0.66,
      12,
    );
  }
  const count = Math.ceil((last - first) / 1.24);
  for (let j = 0; j <= count; j++) {
    const z = first + 0.045 + (last - first - 0.09) * (j / count);
    const wall = x + inward * 0.14;
    k.pin(iron, [wall, 0.678, z], [wall + inward * 0.016, 0.678, z], 0.039, 24);
    k.pin(trim, [wall, 0.678, z], [center, 0.678, z], 0.015);
    k.pin(
      burnished,
      [wall + inward * 0.015, 0.678, z],
      [wall + inward * 0.027, 0.678, z],
      0.0315,
      10,
      0.0175,
    );
    k.pin(trim, [center, 0.665, z], [center, 0.74, z], 0.015);
    k.pin(trim, [center, 0.746, z - 0.014], [center, 0.746, z + 0.014], radius + 0.003, 26);
    k.pin(iron, [center, 0.686, z], [center + inward * 0.017, 0.686, z], 0.0075, 8);
    k.pin(
      steel,
      [center + inward * 0.016, 0.686, z],
      [center + inward * 0.019, 0.686, z],
      0.0058,
      8,
    );
  }
}

export function wallLight(k: Joinery, side: number, z: number, trim: Stock) {
  const x = side * sconce.x;
  k.block(iron, [side * 1.58, sconce.y, z], [0.124, 0.407, 0.122], 0.016);
  k.disc(diffuser, [x, sconce.y, z], sconce.radius, 0.247);
  for (const d of [-1, 1]) {
    k.disc(ebony, [x, sconce.y + d * 0.123, z], 0.062, 0.008);
    k.disc(trim, [x, sconce.y + d * 0.141, z], 0.072, 0.028);
    k.disc(iron, [x, sconce.y + d * 0.166, z], 0.061, 0.022);
    const cap = sconce.y + d * 0.176;
    k.pin(burnished, [x, cap, z], [x, cap + d * 0.005, z], 0.046, 16, 0.042);
    k.pin(iron, [x, cap + d * 0.005, z], [x, cap + d * 0.013, z], 0.016, 12, 0.013);
    k.pin(trim, [x, cap + d * 0.012, z], [x, cap + d * 0.016, z], 0.008, 10);
    k.block(iron, [x, cap + d * 0.016, z], [0.013, 0.0015, 0.0023], 0, 0, 0.47);
    k.pin(trim, [x, sconce.y + d * 0.16, z], [side * 1.62, sconce.y + d * 0.16, z], 0.015);
    k.pin(
      burnished,
      [x, sconce.y - 0.134, z + d * 0.059],
      [x, sconce.y + 0.134, z + d * 0.059],
      0.004,
      8,
    );
  }
}

export function readingBay(k: Joinery, side: number, trim: Stock) {
  const { z, x, y, pitch } = loungeLamp;
  k.block(iron, [side * 9.88, y, z], [0.181, 1.774, 4.379], 0.038);
  k.block(reed, [side * 9.796, y, z], [0.102, 1.724, 4.286], 0.026);
  k.block(inset, [side * 9.757, y, z], [0.063, 1.533, 4.181], 0.018);
  for (const d of [-1, 1]) {
    k.block(trim, [side * 9.741, y + 0.789 * d, z], [0.021, 0.014, 4.195], 0.004);
    k.block(ebony, [side * 9.754, y, z + pitch * 0.5 * d], [0.058, 1.532, 0.03], 0.005);
    k.block(trim, [side * 9.724, y, z + pitch * 0.5 * d], [0.005, 1.49, 0.009], 0.001);
  }
  for (const j of [-1, 0, 1]) {
    const at = z + j * pitch;
    k.block(iron, [side * 9.737, y, at], [0.086, 0.782, 0.218], 0.028);
    k.block(burnished, [side * 9.702, y, at], [0.026, 0.757, 0.186], 0.012);
    k.disc(diffuser, [side * x, y, at], 0.061, 0.588);
    for (const d of [-1, 1]) {
      k.disc(iron, [side * x, y + 0.301 * d, at], 0.069, 0.019);
      k.disc(trim, [side * x, y + 0.329 * d, at], 0.076, 0.04);
    }
  }
}

export function cabinLeaf(
  k: Joinery,
  side: number,
  width: number,
  height: number,
  trim: Stock,
  stock: Stock,
  line: Stock,
) {
  const seal = -side * (width / 2 - 0.036);
  const handle = side * 0.04;
  for (const d of [-1, 1]) {
    k.block(stock, [0, height / 2, d * 0.048], [width - 0.033, height - 0.058, 0.036], 0.009);
    k.block(steel, [seal, height / 2, 0.066 * d], [0.041, height - 0.067, 0.019], 0.006);
    k.block(
      charcoal,
      [seal + side * 0.033, height / 2, 0.069 * d],
      [0.015, height - 0.072, 0.007],
      0.002,
    );
    k.block(
      trim,
      [seal + side * 0.052, height / 2, d * 0.069],
      [0.008, height - 0.08, 0.007],
      0.002,
    );
    const center = side * 0.034;
    const span = width - 0.135;
    k.block(iron, [center, 0.154, 0.067 * d], [span, 0.213, 0.012], 0.005);
    k.block(tint(steel, 0.45), [center, 0.154, 0.073 * d], [span - 0.015, 0.194, 0.005], 0.002);
    for (const level of [0.294, height - 0.216]) {
      k.block(charcoal, [center, level, 0.066 * d], [span, 0.018, 0.004], 0.001);
      k.block(trim, [center, level + 0.013, 0.067 * d], [span, 0.005, 0.005], 0.001);
    }
    k.block(iron, [handle, 1.188, 0.07 * d], [0.134, 0.326, 0.022], 0.01);
    k.block(trim, [handle, 1.188, 0.081 * d], [0.122, 0.307, 0.008], 0.003);
    k.block(charcoal, [handle, 1.188, 0.085 * d], [0.111, 0.294, 0.006], 0.002);
    for (const sideY of [-1, 1]) {
      const y = 1.188 + sideY * 0.133;
      k.pin(steel, [handle, y, 0.087 * d], [handle, y, 0.09 * d], 0.004, 8);
      k.block(iron, [handle, y, 0.09 * d], [0.001, 0.006, 0.001]);
    }
    k.disc(brass, [handle, 1.21, 0.091 * d], 0.047, 0.009, false);
    k.disc(iron, [handle, 1.21, 0.096 * d], 0.039, 0.006, false);
    k.disc(line, [handle, 1.21, 0.1 * d], 0.028, 0.004, false);
    for (const level of [1.084, 1.105, 1.126])
      k.block(steel, [handle, level, 0.089 * d], [0.056, 0.004, 0.003]);
  }
}
