import { type Shell, type Stock } from './shell-parts';
import { cushion } from './orbit-gallery-cushion';
import {
  amber,
  glassBack,
  gold,
  gun,
  panel,
  pearl,
  shadow,
  shell,
  surround,
  viewport,
  weave,
} from './orbit-gallery-profile';

const hide: Stock = ['metal', 0xb87153, 0.514, 0.009];
const flax: Stock = ['metal', 0xe3d3b8, 0.727, 0.01];
const piping: Stock = ['stone', 0x6e463d, 0.65, 0.02];
const warm: Stock = ['metal', 0xc38c5e, 0.51, 0.12];

export function passage(b: Shell, z: number, deck: number, open = false) {
  const y = deck + 1.272;
  const x = open ? 6.57 : 6.872;
  const width = deck ? 1.86 : 2.19;
  const ring = (dx: number, t: number) =>
    [x + dx, y, z, width - 2 * t, 2.532 - 2 * t, 0.337 - t] as const;
  if (open) {
    const outer = [x, y, z, width + 0.56, 2.544, 0.02] as const;
    surround(b, shell, outer, ring(0, 0));
    for (const side of [-1, 1])
      b.block(shell, [6.827, y, z + side * (width / 2 + 0.24)], [0.512, 2.544, 0.08], 0.008);
    b.block(shell, [6.827, deck + 2.75, z], [0.512, 0.434, width + 0.56]);
  } else
    b.block(shell, [(x + 7.121) / 2, deck + 1.492, z], [7.121 - x, 2.984, width + 0.64], 0.048);
  surround(b, shadow, ring(-0.002, 0), ring(-0.009, 0.036));
  surround(b, pearl, ring(-0.009, 0.036), ring(-0.052, 0.123));
  surround(b, gun, ring(-0.052, 0.123), ring(-0.049, 0.179));
  surround(b, gold, ring(-0.049, 0.179), ring(-0.042, 0.19));
  surround(b, shadow, ring(-0.042, 0.19), ring(-0.012, 0.207));
  b.block(gun, [x - 0.105, deck + 0.046, z], [0.224, 0.092, width - 0.48], 0.012);
  b.block(gold, [x - 0.174, deck + 0.093, z], [0.043, 0.004, width - 0.62]);
  if (open) {
    surround(b, gun, ring(-0.012, 0.207), ring(0.494, 0.214));
    panel(b, shadow, ring(0.496, 0.21));
    b.block(weave, [7.043, deck + 1.254, z - 0.389], [0.036, 2.03, 0.391]);
    b.block(amber, [7.022, deck + 1.94, z - 0.41], [0.012, 0.036, 0.192]);
  } else {
    panel(b, gun, ring(-0.011, 0.206));
    const offset = 0.073;
    for (const s of [-1, 1]) {
      const clear = width * 0.5 - 0.235;
      const centre = z + offset * 0.5 + s * clear * 0.5;
      const leaf = clear - s * offset - 0.015;
      panel(b, pearl, [x - 0.018, y, centre, leaf, 2.06, 0.117]);
      panel(b, shell, [x - 0.021, deck + 0.404, centre, leaf - 0.04, 0.3, 0.066]);
      b.block(gun, [x - 0.032, deck + 0.912, centre], [0.025, 0.098, leaf - 0.023], 0.006);
      const grip = z + offset + s * 0.097;
      b.block(shadow, [x - 0.043, y, grip], [0.051, 0.385, 0.094], 0.018);
      for (const side of [-1, 1]) {
        const level = y + side * 0.146;
        b.rod(gun, [x - 0.065, level, grip], [x - 0.147, level, grip], 0.021, 12);
      }
      b.rod(gold, [x - 0.142, y - 0.154, grip], [x - 0.142, y + 0.154, grip], 0.016, 14);
      viewport(b, x - 0.05, deck + 1.85, centre, leaf - 0.105, 0.524, 0.146);
    }
  }
  b.block(gun, [x - 0.043, deck + 2.508, z], [0.135, 0.128, width * 0.63], 0.02);
  b.block(amber, [x - 0.115, deck + 2.48, z], [0.015, 0.022, width * 0.42], 0.003);
  if (!deck) {
    const latch = z + width * 0.5 + 0.154;
    b.block(gun, [x - 0.025, 1.305, latch], [0.078, 0.32, 0.152], 0.019);
    b.block(shadow, [x - 0.07, 1.305, latch], [0.019, 0.295, 0.127], 0.006);
    b.block(amber, [x - 0.081, 1.395, latch], [0.004, 0.008, 0.069]);
    b.rod(gold, [x - 0.087, 1.252, latch], [x - 0.073, 1.252, latch], 0.031, 18);
  }
}

function reader(b: Shell, z: number, deck: number) {
  const y = deck + 1.503;
  b.block(shadow, [6.947, y, z], [0.195, 0.265, 0.144], 0.02);
  b.rod(gold, [6.859, y, z], [6.65, y + 0.075, z], 0.016, 12);
  b.rod(gun, [6.651, y + 0.083, z], [6.591, y - 0.052, z], 0.068, 20);
  b.rod(amber, [6.591, y - 0.052, z], [6.587, y - 0.061, z], 0.055, 20);
}

function shelf(b: Shell, z: number, deck: number, width: number) {
  const y = deck + 0.577;
  b.block(gun, [6.665, deck + 0.307, z], [0.56, 0.614, width - 0.04], 0.028);
  b.block(pearl, [6.367, deck + 0.278, z], [0.039, 0.485, width - 0.068], 0.012);
  b.block(shadow, [6.342, y - 0.154, z], [0.014, 0.032, width * 0.57], 0.003);
  b.block(warm, [6.603, y, z], [0.773, 0.073, width], 0.022);
  b.block(shadow, [6.595, y + 0.038, z], [0.7, 0.004, width - 0.076]);
}

export function lounge(b: Shell, z: number, deck: number, count: number) {
  const lower = deck === 0;
  const step = lower ? 0.691 : 0.718;
  const pitch = 0.43;
  const width = count * step + pitch;
  const x = lower ? 6.103 : 6.32;
  const deep = 6.99 - x;
  const middle = x + deep / 2;
  const finish = lower ? hide : weave;
  b.block(shadow, [middle + 0.064, deck + 0.132, z], [deep - 0.128, 0.264, width - 0.12], 0.014);
  b.block(shell, [middle + 0.025, deck + 0.255, z], [deep - 0.059, 0.143, width - 0.04], 0.021);
  b.block(gun, [middle, deck + 0.319, z], [deep, 0.044, width], 0.014);
  b.block(gold, [x + 0.006, deck + 0.312, z], [0.014, 0.012, width - 0.07]);
  for (let i = 0; i < count; i++) {
    const side = i < count / 2 ? -1 : 1;
    const c = z + (i + 0.5 - count / 2) * step + (side * pitch) / 2;
    cushion(b, finish, [middle, deck + 0.385, c], [deep, 0.099, step - 0.009]);
    cushion(b, finish, [6.898, deck + 0.734, c], [0.665, 0.157, step - 0.012], Math.PI / 2 - 0.115);
    b.block(lower ? piping : gun, [6.948, deck + 1.041, c], [0.134, 0.097, step - 0.047], 0.034);
    if (lower)
      cushion(b, flax, [6.851, deck + 1.09, c], [0.178, 0.122, step - 0.163], Math.PI / 2 - 0.117);
  }
  for (const side of [-1, 1]) {
    const edge = z + (side * width) / 2;
    b.block(gun, [middle + 0.036, deck + 0.478, edge], [deep - 0.072, 0.337, 0.081], 0.034);
    b.block(finish, [middle + 0.02, deck + 0.647, edge], [deep - 0.051, 0.081, 0.091], 0.034);
  }
  shelf(b, z, deck, pitch);
  reader(b, z, deck);
}

function flask(b: Shell, z: number) {
  const x = 6.54,
    y = 0.617;
  b.rod(shadow, [x, y, z], [x, y + 0.011, z], 0.058, 20);
  b.rod(shell, [x, y + 0.008, z], [x, y + 0.206, z], 0.046, 20);
  b.rod(gun, [x, y + 0.206, z], [x, y + 0.232, z], 0.044, 20);
  b.rod(gold, [x, y + 0.227, z], [x, y + 0.233, z], 0.0445, 20);
}

export function club(b: Shell) {
  for (const side of [-1, 1]) {
    const z = side * 2.608;
    shelf(b, z, 0, 0.555);
    reader(b, z, 0);
    surround(b, gun, [7.036, 1.446, z, 0.59, 1.85, 0.1075], [6.991, 1.446, z, 0.575, 1.835, 0.1]);
    panel(b, weave, [6.991, 1.446, z, 0.575, 1.835, 0.1]);
  }
  lounge(b, 0, 0, 6);
  flask(b, -2.627);
  b.block(gun, [6.49, 0.625, 2.6], [0.298, 0.016, 0.217], 0.007);
  b.block(glassBack, [6.49, 0.634, 2.6], [0.28, 0.003, 0.2]);
}
