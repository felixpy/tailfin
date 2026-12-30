import { pull, cornerDoors } from './suite-hardware';
import { cabinPanel } from '@/plugins/sdk/orbital/room-parts';
import { library } from './suite-library';
import { surveyCabinet } from './suite-survey';
import { readingLamps, type Suite } from './suite-plan';
import {
  type Pt,
  type Stock,
  Joinery,
  charcoal,
  brass,
  warm,
  chalk,
  ebony,
  iron,
  pearl,
  flax,
  opal,
  tint,
} from './suite-kit';

function headboard(k: Joinery, s: Suite) {
  const { wood, trim, upholstery } = s;
  k.block(wood, [-2.496, 1.105, 1.561], [1.665, 2.209, 0.146], 0.045);
  for (let i = 0; i < 8; i++) {
    k.block(upholstery, [-3.166 + i * 0.192, 1.048, 1.472], [0.19, 1.034, 0.107], 0.028);
  }
  k.block(trim, [-2.495, 1.614, 1.471], [1.537, 0.027, 0.069], 0.01);
  k.block(wood, [-2.495, 2.097, 1.397], [1.653, 0.092, 0.47], 0.021);
  k.block(warm, [-2.495, 2.043, 1.199], [1.424, 0.02, 0.031], 0.006);
  k.block(wood, [-3.15, 2.017, 0.17], [0.426, 0.096, 2.218], 0.019);
  k.block(trim, [-2.928, 2.027, 0.17], [0.021, 0.048, 2.171], 0.007);
  k.block(warm, [-3.01, 1.961, 0.17], [0.048, 0.023, 2.029], 0.003);
  for (const [x, y, z] of readingLamps) {
    const mount: Pt = [x, y + 0.134, z + 0.188];
    const joint: Pt = [x, y + 0.068, z + 0.044];
    k.disc(iron, [x, mount[1], 1.417], 0.062, 0.016, false);
    k.disc(trim, [x, mount[1], 1.403], 0.056, 0.024, false);
    k.hoop(trim, [x, mount[1], 1.393], 0.054, 0.0027);
    k.disc(iron, [x, mount[1], 1.391], 0.025, 0.007, false);
    k.disc(trim, mount, 0.022, 0.027, false);
    k.pin(iron, mount, joint, 0.011);
    k.pin(trim, [x - 0.026, joint[1], joint[2]], [x + 0.026, joint[1], joint[2]], 0.019, 16);
    k.pin(trim, joint, [x, y, z], 0.025, 24, 0.043);
    k.pin(iron, [x, y + 0.036, z + 0.0233], [x, y + 0.03, z + 0.0194], 0.0348, 28, 0.0366);
    k.pin(trim, [x, y + 0.009, z + 0.0058], [x, y + 0.002, z + 0.0013], 0.0418, 28, 0.0438);
    k.pin(iron, [x, y, z], [x, y - 0.004, z - 0.0026], 0.04, 24);
    k.pin(opal, [x, y - 0.004, z - 0.0026], [x, y - 0.005, z - 0.0032], 0.034, 24);
    k.disc(iron, [x, mount[1] - 0.036, 1.39], 0.01, 0.006, false);
    k.disc(trim, [x, mount[1] - 0.036, 1.386], 0.007, 0.004, false);
  }
}

function cabinets(k: Joinery, s: Suite) {
  const { wood, trim } = s;
  k.block(wood, [-2.88, 1.55, 2.343], [0.91, 3.1, 1.365], 0.049);
  k.block(ebony, [-2.42, 1.524, 2.334], [0.031, 2.905, 1.267], 0.014);
  for (const sign of [-1, 1]) {
    const z = 2.335 + sign * 0.315;
    k.block(tint(wood, 1.18), [-2.383, 1.549, z], [0.067, 2.714, 0.613], 0.022);
    k.block(trim, [-2.345, 1.549, z], [0.011, 2.54, 0.515], 0.004);
    k.block(wood, [-2.34, 1.549, z], [0.019, 2.519, 0.494], 0.006);
    k.block(trim, [-2.321, 1.168, z - sign * 0.221], [0.046, 0.55, 0.031], 0.01);
    const grip = z - sign * 0.221;
    for (const y of [1.046, 1.367]) k.pin(trim, [-2.322, y, grip], [-2.251, y, grip], 0.016);
    k.pin(trim, [-2.251, 1.029, grip], [-2.251, 1.386, grip], 0.0168);
  }
  if (s.id === 'sky-gate') {
    library(k, s);
    return;
  }
  if (s.id === 'nadir') return surveyCabinet(k, s);
  k.block(wood, [-3.189, 0.977, -1.786], [0.311, 1.953, 1.741], 0.022);
  k.block(wood, [-3.026, 0.977, -1.786], [0.04, 1.706, 1.681], 0.014);
  cornerDoors(k, s);
}

export function* shelfVolumes() {
  let z = -0.714;
  for (let i = 0; i < 11; i++) {
    const h = 0.209 + 0.118 * Math.abs(Math.sin(i * 9.11));
    const w = 0.031 + 0.039 * Math.abs(Math.sin(i * 4.14 + 3));
    yield { i, h, w, z: z + w / 2, face: -2.976 + 0.009 * Math.sin(i * 6.95) };
    z += w;
  }
}

function libraryBooks(k: Joinery, s: Suite) {
  const covers: Stock[] = [s.upholstery, s.accent, flax, pearl, ebony, [0x7d3026, 0.62, 0.02, 3]];
  for (const { i, h, w, z, face } of shelfVolumes()) {
    const paint = covers[(i * 5 + Math.floor(i / 3)) % covers.length]!;
    k.block(paint, [face - 0.116, 2.065 + h / 2, z], [0.232, h, w - 0.001], 0.005);
    for (const y of [0.035, h - 0.052, h - 0.041])
      k.block(brass, [face + 0.0012, 2.065 + y, z], [0.003, 0.0035, w * 0.83], 0.001);
  }
  for (let i = 0; i < 4; i++) {
    const jacket = covers[(i * 5 + 2) % covers.length]!;
    const yaw = 0.09 * Math.sin(i);
    const y = 2.088 + 0.046 * i;
    const z = 0.533 + 0.011 * Math.sin(i * 4.14);
    k.block(tint(pearl, 0.763), [-3.088, y, z], [0.208, 0.038, 0.303], 0.003, 0, yaw);
    for (const side of [-1, 1])
      k.block(jacket, [-3.088, y + side * 0.021, z], [0.22, 0.004, 0.311], 0.001, 0, yaw);
    k.block(
      jacket,
      [-3.088 + 0.151 * Math.sin(yaw), y, z + 0.151 * Math.cos(yaw)],
      [0.218, 0.0455, 0.009],
      0.004,
      0,
      yaw,
    );
  }
}

export function berth(k: Joinery, s: Suite) {
  const { wood, trim } = s;
  k.block(charcoal, [-2.532, 0.063, 0.481], [1.394, 0.126, 2.192], 0.028);
  k.block(wood, [-2.536, 0.249, 0.481], [1.605, 0.314, 2.327], 0.054);
  const mattress = cabinPanel([-2.482, 0.4625, 0.37], [1.455, 0.213, 2.096], 0.08);
  k.add(chalk, mattress.g);
  for (const z of [-0.244, 0.477, 1.198]) {
    k.block(tint(wood, 1.27), [-1.729, 0.248, z], [0.063, 0.235, 0.68], 0.013);
    pull(k, s, [-1.6975, 0.267, z], 0.174, '+x');
  }
  k.block(warm, [-1.824, 0.089, 0.477], [0.019, 0.011, 2.096], 0.003);
  k.block(trim, [-1.716, 0.377, 0.477], [0.056, 0.042, 2.23], 0.016);
  headboard(k, s);
  cabinets(k, s);
  libraryBooks(k, s);
}
