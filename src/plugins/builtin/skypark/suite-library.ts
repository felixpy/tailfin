import { cornerDoors } from './suite-hardware';
import { atlas } from './suite-atlas';
import { spectacles } from './suite-spectacles';
import type { Suite } from './suite-plan';
import {
  type Stock,
  Joinery,
  brass,
  ink,
  ebony,
  pearl,
  charcoal,
  warm,
  leather,
  flax as parchment,
  enamel,
  tint,
} from './suite-kit';

const red: Stock = [0x8f3925, 0.56, 0.03, 3];
const covers: Stock[] = [
  red,
  parchment,
  enamel,
  leather,
  [0x2c4250, 0.49, 0.01, 3],
  ink,
  ebony,
  [0x5b6e56, 0.83, 0.04, 2],
  pearl,
];

const mid = -1.831;
function splitAt(row: number) {
  return row === 1 ? mid - 0.533 : mid + 0.501;
}

export function* editions() {
  for (let row = 0; row < 5; row++) {
    const level = 0.7335 + row * 0.389;
    const start = row === 1 ? splitAt(row) + 0.189 : mid - 0.808;
    const end = row === 3 ? splitAt(row) - 0.189 : mid + 0.808;
    for (let i = 0, z = start; z + 0.04 < end; i++) {
      const seed = i + row * 13;
      const w = Math.min(0.034 + 0.051 * (0.5 + 0.5 * Math.sin(seed * 9.83)), end - z);
      const h = 0.216 + 0.116 * (0.5 + 0.5 * Math.cos(seed * 3.41));
      const depth = 0.183 + 0.06 * Math.sin(seed * 4.05) ** 2;
      const face = -2.898 - 0.022 * Math.cos(seed * 5.76) ** 2;
      const lean =
        (i + row * 5) % 11 === 3 && z + w + 0.132 < end ? 0.158 + 0.024 * Math.cos(seed) : 0;
      const base = level + w * 0.5 * Math.sin(lean);
      const y = (d: number) => base + d * Math.cos(lean);
      const centre = z + w / 2;
      const across = (d: number) => centre + d * Math.sin(lean);
      yield { y, across, lean, seed, w, h, depth, face };
      z += w + h * Math.sin(lean);
    }
  }
}

function stack(k: Joinery) {
  for (const { y, across, lean, seed, w, h, depth, face } of editions()) {
    const cover = tint(
      covers[(seed * 7 + Math.floor(seed / 3)) % covers.length]!,
      0.6 + 0.49 * Math.sin(5.3 * seed) ** 2,
    );
    k.block(cover, [face - depth / 2, y(h / 2), across(h / 2)], [depth, h, w - 0.001], 0.003, lean);
    k.block(
      parchment,
      [face - depth * 0.54, y(h - 0.002), across(h - 0.002)],
      [depth * 0.883, 0.004, w - 0.013],
      0.001,
      lean,
    );
    for (const f of [0.111, 0.163, 0.844]) {
      k.block(
        seed % 3 ? brass : parchment,
        [face + 0.0009, y(f * h), across(f * h)],
        [0.0019, 0.004, w * 0.86],
        0,
        lean,
      );
    }
    if (seed % 4)
      k.block(
        seed % 3 ? ebony : ink,
        [face + 0.001, y(h * 0.627), across(h * 0.627)],
        [0.002, 0.057, w * 0.84],
        0,
        lean,
      );
  }
}

export function library(k: Joinery, suite: Suite) {
  const { wood, trim } = suite;
  atlas(k);
  spectacles(k);
  stack(k);
  k.block(ebony, [-3.309, 1.348, mid], [0.105, 2.696, 1.729], 0.019);
  k.block(wood, [-3.134, 0.348, mid], [0.43, 0.696, 1.698], 0.025);
  cornerDoors(k, suite);
  for (const sign of [-1, 1]) {
    k.block(wood, [-3.11, 1.689, mid + sign * 0.848], [0.475, 2.009, 0.059], 0.021);
    k.block(brass, [-2.874, 1.69, mid + sign * 0.848], [0.012, 1.986, 0.018]);
  }
  for (let i = 0; i <= 5; i++) {
    const y = 0.712 + i * 0.389;
    k.block(wood, [-3.112, y, mid], [0.46, 0.043, 1.688], 0.009);
    k.block(brass, [-2.881, y, mid], [0.009, 0.016, 1.651], 0.003);
    if (i === 5) break;
    if (i === 1 || i === 3) {
      const split = splitAt(i);
      for (let j = 0; j < 4; j++) {
        const angle = 0.061 * Math.cos(j * 5.71);
        k.block(
          covers[2 * j]!,
          [-3.05, y + 0.044 + j * 0.045, split],
          [0.22, 0.045, 0.317],
          0.006,
          0,
          angle,
        );
        k.block(
          parchment,
          [-2.939, y + 0.044 + j * 0.045, split - 0.111 * Math.sin(angle)],
          [0.002, 0.031, 0.286],
          0,
          0,
          angle,
        );
      }
    }
  }
  k.block(trim, [-3.07, 2.697, mid], [0.571, 0.08, 1.796], 0.027);
  k.block(warm, [-2.81, 2.654, mid], [0.032, 0.018, 1.667], 0.003);
  k.block(charcoal, [-2.872, 2.672, mid], [0.016, 0.021, 1.653]);
}
