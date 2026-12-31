import {
  Joinery,
  type Pt,
  warm,
  opal,
  ebony,
  charcoal,
  iron,
  slate,
  ivory,
  marble,
  steel,
  tint,
  type Stock,
  copper,
} from './suite-kit';
import { rug } from './suite-rug';
import { type Suite, hull, downlights } from './suite-plan';
import { suiteWindow } from './suite-window';

function tiles(k: Joinery, s: Suite) {
  const well = s.id === 'nadir';
  const planks = s.id === 'sky-gate';
  const floor = well ? slate : s.id === 'corona' ? marble : s.wood;
  const finish = well ? iron : ebony;
  function run(x: number, z: number, width: number, length: number) {
    k.block(finish, [x, -0.084, z], [width, 0.092, length]);
    const columns = Math.max(1, Math.round(width / (planks ? 0.192 : 0.63)));
    const rows = Math.max(1, Math.round(length / (planks ? 2.04 : 0.88)));
    const w = width / columns,
      d = length / rows;
    for (let i = 0; i < columns; i++) {
      const offset = planks ? d * ((i % 3) / 3) : 0;
      for (let j = 0; j < rows + (offset > 0 ? 1 : 0); j++) {
        const start = Math.max(0, j * d - offset);
        const end = Math.min(length, (j + 1) * d - offset);
        const shade = 0.87 + (planks ? 0.104 : 0.056) * Math.sin(i * 41.147 + j * 14.3);
        k.block(
          tint(floor, shade),
          [x - width / 2 + w * (i + 0.5), -0.019, z + (start + end - length) / 2],
          [w - 0.0016, 0.038, end - start - 0.0016],
          0.0013,
        );
      }
    }
  }
  if (well) {
    run(0, 0.926, 6.8, 4.348);
    run(0, -2.987, 6.8, 0.226);
    for (const side of [-1, 1]) {
      run(side * 2.314, -2.061, 2.172, 1.626);
      k.block(iron, [side * 1.217, -0.062, -2.061], [0.103, 0.124, 1.65], 0.009);
      k.block(iron, [0, -0.062, -2.061 + side * 0.78], [2.34, 0.124, 0.105], 0.009);
      k.block(steel, [side * 1.201, 0.002, -2.061], [0.019, 0.006, 1.483], 0.002);
      for (let i = -4; i <= 4; i++) {
        k.disc(steel, [i * 0.243, 0.001, -2.061 + side * 0.785], 0.012, 0.005);
        k.disc(charcoal, [i * 0.243, 0.004, -2.061 + side * 0.785], 0.004, 0.003);
      }
      k.block(warm, [side * 1.167, -0.036, -2.061], [0.007, 0.008, 1.48], 0.003);
    }
  } else run(0, 0, 6.8, 6.2);
  rug(k, s);
}

function rear(k: Joinery, s: Suite) {
  const { trim, wood, walls } = s;
  k.block(walls, [0, 2.93, 3.186], [1.62, 0.89, 0.17]);
  k.block(iron, [0, 2.512, 3.121], [1.87, 0.204, 0.34], 0.036);
  k.block(trim, [0, 2.446, 2.943], [1.764, 0.064, 0.036], 0.009);
  for (const sign of [-1, 1]) {
    k.block(walls, [sign * 2.126, 1.68, 3.186], [2.658, 3.39, 0.17]);
    k.block(iron, [sign * 0.867, 1.21, 3.121], [0.24, 2.42, 0.34], 0.036);
    k.block(trim, [sign * 0.804, 1.21, 2.938], [0.069, 2.422, 0.058], 0.012);
    k.block(charcoal, [sign * 0.748, 1.2, 3.104], [0.024, 2.398, 0.322], 0.01);
  }
  k.block(iron, [-1.01, 1.24, 3.047], [0.17, 0.271, 0.116], 0.022);
  k.block(opal, [-1.01, 1.32, 2.985], [0.086, 0.014, 0.01]);
  for (const sign of [-1, 1]) {
    const x = sign * 1.313;
    k.block(wood, [x, 1.69, 3.04], [0.307, 3.34, 0.12], 0.021);
    k.disc(trim, [x, 1.82, 2.965], 0.111, 0.073, false);
    k.pin(trim, [x, 1.82, 2.989], [x, 1.82, 2.864], 0.036);
    k.disc(opal, [x, 1.82, 2.868], 0.061, 0.477);
    for (const d of [-1, 1]) k.disc(trim, [x, 1.82 + d * 0.235, 2.868], 0.077, 0.047);
    for (let i = 0; i < 8; i++)
      k.block(
        tint(wood, 0.86 + 0.09 * Math.sin(i * 2)),
        [sign * (1.592 + i * 0.241), 0.532, 3.05],
        [0.238, 1.066, 0.1],
        0.012,
      );
    k.block(trim, [sign * 2.408, 1.068, 3.012], [1.871, 0.022, 0.112], 0.007);
    k.block(wood, [sign * 2.14, 0.058, 3.017], [2.332, 0.116, 0.153], 0.008);
    k.block(trim, [sign * 2.14, 0.11, 2.942], [2.332, 0.009, 0.012], 0.003);
    k.block(ebony, [sign * 2.14, 0.011, 2.937], [2.332, 0.022, 0.022], 0.004);
  }
}

function beams(k: Joinery, { trim, wood, walls, id }: Suite) {
  const rig = id === 'nadir',
    summer = id === 'corona';
  const ribs = rig ? iron : wood;
  const lining: Stock = rig ? [0x556875, 0.696, 0.093, 2] : ribs;
  const inset = rig ? slate : summer ? walls : tint(wood, 0.62);
  for (const d of [-1, 1]) {
    k.block(walls, [d * 3.48, 1.68, 0], [0.16, 3.36, 6.2]);
    k.block(ribs, [d * 3.343, 0.108, 0], [0.114, 0.216, 6.23], 0.01);
    k.block(trim, [d * 3.284, 0.212, 0], [0.014, 0.012, 6.23], 0.003);
    k.block(rig ? charcoal : ebony, [d * 3.282, 0.011, 0], [0.022, 0.022, 6.11], 0.004);
    for (let i = 0; i < 8; i++) {
      const z = -2.72 + i * 0.78;
      k.block(
        tint(lining, 1 + 0.12 * Math.sin(i * 14)),
        [d * 3.347, 0.614, z],
        [0.104, 0.808, 0.774],
        0.015,
      );
      k.block(ribs, [d * 3.336, 1.903, z - 0.388], [0.121, 2.779, 0.084], 0.008);
    }
    k.block(trim, [d * 3.292, 1.03, 0], [0.091, 0.029, 6.24], 0.006);
    k.block(ribs, [d * 3.219, 3.043, 0], [0.464, 0.437, 6.24], 0.048);
    k.block(trim, [d * 2.982, 2.973, 0], [0.046, 0.073, 6.21], 0.009);
    k.block(tint(ribs, 0.72), [d * 2.976, 3.144, 0], [0.047, 0.16, 6.108], 0.013);
    for (const y of [3.052, 3.212]) k.block(trim, [d * 2.951, y, 0], [0.024, 0.013, 6.1], 0.005);
    if (rig) {
      for (const z of [-2.089, -0.379, 1.266]) {
        k.block(ebony, [d * 3.113, 2.815, z], [0.126, 0.032, 1.252], 0.009);
        k.block(opal, [d * 3.113, 2.796, z], [0.038, 0.009, 1.112], 0.004);
        for (const side of [-1, 1])
          k.block(steel, [d * 3.113, 2.79, z + side * 0.55], [0.128, 0.023, 0.027], 0.006);
      }
    } else {
      for (let j = 0; j < 9; j++) {
        const x = 3.257 - j * 0.03;
        k.block(tint(wood, 1.07 - 0.39 * (j % 2)), [d * x, 2.816, 0], [0.028, 0.032, 6.12], 0.005);
      }
      for (let j = 0; j < 60; j++) {
        const z = (j - 29.5) * 0.102;
        k.block(
          tint(wood, 0.91 + 0.157 * Math.sin(j * 55.6)),
          [d * 3.372, 1.927, z],
          [0.079, 1.761, 0.1],
          0.006,
        );
      }
    }
  }
  k.block(inset, [0, hull.height + 0.066, 0], [6.84, 0.132, 6.25]);
  for (let i = -7; i <= 7; i++) {
    const x = i * 0.394;
    k.block(
      summer ? ivory : tint(inset, 1 + 0.038 * Math.sin(i * 2)),
      [x, 3.331, 0],
      [0.39, 0.065, 6.201],
      0.012,
    );
    k.block(
      summer ? ribs : rig ? iron : tint(wood, 0.49),
      [x + 0.197, 3.295, 0],
      [summer ? 0.037 : 0.016, 0.032, 6.167],
      0.006,
    );
  }
  for (const z of downlights) {
    k.block(ribs, [0, 3.24, z], [6.251, 0.118, 0.12], 0.018);
    k.block(trim, [0, 3.176, z], [5.86, 0.018, 0.056], 0.006);
    for (const d of [-1, 1]) {
      const a: Pt = [d * 3.068, 2.725, z],
        b: Pt = [d * 2.406, 3.244, z];
      if (rig) k.pin(steel, a, b, 0.059, 8);
      else k.curve(ribs, [a, [d * 2.921, 3.025, z], [d * 2.642, 3.178, z], b], 0.062);
      k.disc(rig ? copper : trim, [d * 1.458, 3.149, z], 0.092, 0.062);
      k.disc(opal, [d * 1.458, 3.114, z], 0.063, 0.01);
      k.hoop(trim, [d * 1.458, 3.111, z], 0.072, 0.008, true);
      if (!rig) {
        k.hoop(ebony, [d * 1.458, 3.16, z], 0.104, 0.014, true);
        k.disc(trim, [d * 1.458, 3.17, z], 0.148, 0.017);
      }
    }
  }
}

export function shell(k: Joinery, s: Suite) {
  tiles(k, s);
  beams(k, s);
  rear(k, s);
  suiteWindow(k, s);
}
