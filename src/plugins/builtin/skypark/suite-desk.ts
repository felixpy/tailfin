import { pull } from './suite-hardware';
import { lampX, worktop } from './suite-tabletop';
import { chair } from './suite-chair';
import { type Suite, wrist } from './suite-plan';
import {
  Joinery,
  type Stock,
  marble,
  ivory,
  ink,
  ebony,
  iron,
  opal,
  warm,
  flax,
  tint,
} from './suite-kit';

function lamp(k: Joinery, s: Suite) {
  const [x, y, z] = wrist;
  const b = lampX;
  k.profile(
    iron,
    [b, 0.796, z],
    [
      [0, 0],
      [0.115, 0],
      [0.122, 0.005],
      [0.123, 0.017],
      [0.118, 0.025],
      [0.108, 0.029],
      [0, 0.029],
    ],
  );
  k.hoop(s.trim, [b, 0.819, z], 0.119, 0.0022, true);
  k.profile(
    s.trim,
    [b, 0.824, z],
    [
      [0.101, 0],
      [0.097, 0.005],
      [0.084, 0.009],
      [0.039, 0.013],
      [0.022, 0.031],
      [0.019, 0.047],
      [0.011, 0.052],
    ],
  );
  k.disc(iron, [b - 0.072, 0.837, z], 0.016, 0.011);
  k.disc(s.trim, [b - 0.072, 0.844, z], 0.011, 0.004);
  k.pin(s.trim, [b, 0.859, z], [b, 1.22, z], 0.012);
  k.disc(iron, [b, 1.216, z], 0.017, 0.036);
  k.curve(
    s.trim,
    [
      [b, 1.218, z],
      [b, 1.332, z],
      [3.002, 1.41, z],
      [x, 1.41, z],
      [x, 1.374, z],
    ],
    0.012,
  );
  k.disc(iron, [x, y + 0.087, z], 0.026, 0.058);
  k.hoop(s.trim, [x, y + 0.098, z], 0.026, 0.002, true);
  k.profile(
    s.trim,
    [x, y, z],
    [
      [0.094, 0.044],
      [0.088, 0.053],
      [0.056, 0.063],
      [0.036, 0.073],
      [0.028, 0.082],
      [0.024, 0.082],
    ],
  );
  k.profile(
    s.id === 'nadir' ? iron : opal,
    [x, y, z],
    [
      [0.12, -0.036],
      [0.13, -0.036],
      [0.132, -0.032],
      [0.13, -0.023],
      [0.111, 0.016],
      [0.102, 0.031],
      [0.093, 0.046],
    ],
  );
  k.disc(opal, [x, y - 0.036, z], 0.123, 0.009);
  k.hoop(s.trim, [x, y - 0.035, z], 0.131, 0.004, true);
}

function study(k: Joinery, s: Suite) {
  const { accent, upholstery, trim } = s;
  const colors: Stock[] = [accent, flax, upholstery, tint(s.wood, 1.32), iron];
  let edge = 0.161;
  for (let i = 0; i < 14; i++) {
    const series = i >= 5 && i < 9;
    const h = series ? 0.278 : 0.227 + 0.053 * Math.cos(i * 3.81);
    const w = series ? 0.044 : 0.046 + 0.018 * Math.sin(i * 5.59);
    const z = edge + w / 2;
    const face = 2.985 + 0.017 * Math.sin(i * 3.98);
    const cover = series ? upholstery : colors[(i * 3) % 5]!;
    k.block(flax, [face + 0.111, 2.04 + h / 2, z], [0.209, h - 0.006, w - 0.007]);
    for (const d of [-1, 1])
      k.block(cover, [face + 0.106, 2.041 + h / 2, z + d * (w / 2 - 0.002)], [0.212, h, 0.003]);
    k.block(cover, [face + 0.003, 2.041 + h / 2, z], [0.012, h, w - 0.001], 0.005);
    for (const y of series ? [0.031, 0.04, h - 0.051] : [0.021, h - 0.039])
      k.block(trim, [face - 0.0034, 2.041 + y, z], [0.001, 0.003, w * 0.74]);
    if (series) {
      k.block(ebony, [face - 0.0035, 2.206, z], [0.0012, 0.077, 0.033]);
      for (let n = 0; n < i - 4; n++)
        k.block(
          trim,
          [face - 0.0043, 2.207, z + (n - (i - 5) * 0.5) * 0.005],
          [0.0007, 0.016, 0.002],
        );
    }
    edge += w;
  }
  for (let i = 0; i < 4; i++) {
    const level = 2.064 + i * 0.046;
    const a = [0.021, -0.063, 0.044, -0.124][i]!;
    const x = 3.102 + 0.009 * Math.sin(i * 4.7),
      z = -0.556 + 0.023 * Math.sin(i * 8.93);
    const width = 0.255 + 0.023 * Math.sin(i * 2.33),
      d = 0.362 - 0.013 * i;
    k.block(tint(ivory, 0.75), [x, level, z], [width, 0.038, d], 0.001, 0, a);
    for (const sign of [-1, 1])
      k.block(
        colors[i]!,
        [x, level + sign * 0.021, z],
        [width + 0.01, 0.004, d + 0.008],
        0.0018,
        0,
        a,
      );
    k.block(
      colors[i]!,
      [x + 0.5 * width * Math.cos(a), level, z - 0.5 * width * Math.sin(a)],
      [0.013, 0.045, d + 0.008],
      0.006,
      0,
      a,
    );
  }
}

export function writingDesk(k: Joinery, s: Suite) {
  const { wood, trim } = s;
  const top = s.id === 'corona' ? marble : wood;
  k.block(wood, [3.301, 1.479, 0.238], [0.083, 2.807, 2.346], 0.027);
  worktop(k, s, top);
  k.block(trim, [2.452, 0.738, 0.23], [0.049, 0.025, 2.303], 0.009);
  k.block(ebony, [2.848, 0.663, 0.23], [0.774, 0.128, 2.255], 0.017);
  for (const d of [-1, 1]) {
    const z = 0.23 + d * 0.849;
    k.block(ink, [2.917, 0.2995, z], [0.698, 0.599, 0.489], 0.031);
    k.block(wood, [2.566, 0.344, z], [0.061, 0.524, 0.472], 0.019);
    pull(k, s, [2.5355, 0.469, z], 0.198);
    k.block(wood, [3.117, 2.366, 0.23 + d * 1.119], [0.425, 0.928, 0.067], 0.011);
  }
  k.block(wood, [3.11, 1.99, 0.23], [0.463, 0.102, 2.194], 0.019);
  k.block(trim, [2.877, 1.979, 0.23], [0.017, 0.042, 2.178], 0.007);
  k.block(warm, [2.942, 1.933, 0.23], [0.053, 0.013, 2.063], 0.005);
  k.block(wood, [3.125, 2.612, 0.23], [0.421, 0.528, 2.226], 0.01);
  for (let i = 0; i < 4; i++) {
    const z = 0.23 + (i - 1.5) * 0.536;
    k.block(tint(wood, 1.22), [2.892, 2.61, z], [0.05, 0.469, 0.527], 0.013);
    pull(k, s, [2.867, 2.481, z], 0.166);
  }
  for (let i = 0; i < 19; i++) {
    k.block(tint(wood, 0.76), [3.208, 1.351, 0.229 + (i - 9) * 0.116], [0.105, 1.142, 0.111], 0.01);
  }
  lamp(k, s);
  study(k, s);
  chair(k, s);
}
