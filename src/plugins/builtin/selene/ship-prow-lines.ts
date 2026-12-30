import { pt, type V } from './ship-fabrication';

type Station = readonly [
  z: number,
  beam: number,
  crown: number,
  waist: number,
  cut: number,
  keel: number,
  foot: number,
  soffit: number,
  slot: number,
];

const build: Station[] = [
  [-14866, 82, 547, 503, 11, 450, 0, 450, 0],
  [-14848, 206, 565, 510, 13, 456, 0, 456, 0],
  [-14782, 368, 589, 519, 14, 466, 0, 466, 0],
  [-14640, 567, 618, 533, 16, 483, 0, 483, 0],
  [-14480, 746, 651, 546, 18, 501, 0, 501, 0],
  [-14340, 922, 678, 555, 21, 503, 869, 533, 0],
  [-14150, 1069, 709, 313, 31, -172, 999, 568, 0],
  [-13970, 1143, 749, 145, 45, -594, 973, 598, 175],
  [-13610, 1255, 820, 91, 45, -787, 934, 649, 221],
  [-13320, 1337, 876, 67, 47, -862, 912, 699, 231],
  [-13050, 1407, 921, 60, 43, -918, 914, 743, 238],
  [-12830, 1450, 951, 50, 39, -948, 918, 788, 244],
  [-12700, 1472, 968, 46, 42, -964, 921, 805, 247],
  [-12350, 1520, 1018, 50, 53, -1012, 929, 839, 251],
  [-11900, 1569, 1072, 60, 115, -1057, 931, 864, 257],
  [-11520, 1616, 1124, 71, 177, -1081, 917, 939, 278],
  [-11150, 1646, 1170, 80, 201, -1094, 901, 970, 291],
  [-10870, 1668, 1188, 85, 198, -1104, 896, 992, 298],
  [-10450, 1687, 1188, 90, 179, -1110, 895, 992, 306],
  [-10080, 1697, 1188, 94, 190, -1103, 895, 992, 328],
  [-9760, 1700, 1188, 97, 224, -1088, 898, 993, 422],
  [-9500, 1700, 1188, 100, 245, -1070, 905, 997, 768],
  [-9230, 1700, 1188, 102, 242, -1040, 906, 1000, 800],
  [-8860, 1700, 1188, 104, 221, -960, 861, 1010, 771],
  [-8650, 1700, 1188, 105, 208, -900, 0, 0, 0],
  [-8200, 1700, 1188, 108, 222, -900, 0, 0, 0],
  [-7940, 1700, 1188, 108, 251, -900, 0, 0, 0],
  [-7500, 1700, 1188, 108, 251, -900, 0, 0, 0],
  [-7050, 1700, 1188, 108, 251, -900, 0, 0, 0],
  [-6620, 1700, 1188, 108, 251, -900, 0, 0, 0],
  [-6180, 1700, 1188, 108, 251, -900, 0, 0, 0],
  [-5980, 1700, 1188, 108, 241, -900, 0, 0, 0],
  [-5700, 1695, 1180, 108, 227, -900, 0, 0, 0],
  [-5260, 1671, 1161, 105, 216, -900, 0, 0, 0],
  [-4830, 1616, 1135, 101, 207, -900, 0, 0, 0],
  [-4430, 1548, 1094, 95, 189, -900, 0, 0, 0],
  [-3950, 1453, 1040, 83, 169, -900, 0, 0, 0],
  [-3520, 1357, 982, 72, 139, -854, 0, 0, 0],
  [-3060, 1244, 922, 62, 110, -795, 0, 0, 0],
  [-2630, 1111, 861, 52, 99, -750, 0, 0, 0],
  [-2270, 977, 797, 42, 76, -699, 0, 0, 0],
  [-2120, 901, 759, 35, 57, -659, 0, 0, 0],
  [-2020, 816, 692, 28, 31, -611, 0, 0, 0],
  [-1970, 688, 591, 23, 21, -542, 0, 0, 0],
  [-1928, 416, 385, 7, 12, -361, 0, 0, 0],
];

export type Frame = ReturnType<typeof section>;

function section([z, w, crown, waist, cut, keel, foot, soffit, slot]: Station, side: number) {
  const at = (x: number, h: number) => pt(x * side, h, z);
  const rail = waist + cut,
    chine = waist - cut;
  const deck = crown - rail,
    depth = chine - keel;
  const ridge = Math.min(slot, 0.17 * w);
  const rim = w - ridge;
  const roof = (x: number, drop: number) =>
    at(
      ridge + rim * x + Math.max(0, slot - ridge) * Math.max(0, 1 - x / 0.717),
      crown - deck * drop,
    );
  const skirt = (x: number, rise: number) => at(foot + (w - foot) * x, keel + depth * rise);
  const bay = Math.min(cut * 0.88, (w - foot) * 0.286, 224);
  const lip = Math.min(0.048 * w, cut * 0.23, (w - foot) * 0.092);
  const hood = Math.min(cut * 0.26, (w - foot) * 0.072, 25);
  const gap = Math.min(deck * 0.053, 49);
  const ledge = (k: number, dh: number, inboard = 0) =>
    at(ridge + rim * (0.801 + 0.055 * k) - inboard, crown - deck * 0.455 + gap * dh);

  const flat = z >= -11150 && z <= -9230;
  const contour = [
    roof(0, 0),
    roof(0.19, 0),
    roof(0.42, flat ? 0 : 0.032),
    roof(0.588, flat ? 0 : 0.108),
    roof(0.717, 0.219),
    roof(0.78, 0.331),
    ledge(0, 1.24),
    ledge(0.085, 1),
    ledge(0.085, 1, gap * 0.61),
    ledge(0.915, -1, gap * 0.61),
    ledge(0.915, -1),
    ledge(1, -1.24),
    roof(0.909, 0.688),
    roof(0.977, 0.87),
    at(w, rail + hood),
    at(w - lip * 0.32, rail),
    at(w - bay, rail - hood * 0.35),
    at(w - bay, chine + hood * 0.35),
    at(w - lip * 0.32, chine),
    at(w, chine - hood),
    skirt(0.976, 0.747),
    skirt(0.906, 0.493),
    skirt(0.774, 0.218),
    skirt(0.608, 0.065),
    skirt(0.465, 0),
    skirt(0, 0),
  ];
  const liner: V[] = [];
  if (soffit) {
    const edge = Math.min(foot, z < -13800 ? 991 : 886);
    const rise = soffit - keel;
    const flare = z === -14150 ? 236 : z === -13970 ? 203 : Math.min(105, rise * 0.071);
    liner.push(
      at(foot, keel),
      at(edge, keel + rise * 0.068),
      at(edge, soffit - flare),
      at(edge - flare, soffit),
      at(slot, soffit),
      at(slot, crown),
    );
  }
  return { z, w, slot, crown, waist, cut, keel, foot, soffit, contour, liner };
}

export function frames(side: number) {
  return build.map((s) => section(s, side));
}
