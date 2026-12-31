import { attachment } from './swing-motion';
import { Group, PlaneGeometry } from 'three/webgpu';
import { entrance } from './deck';
import { airlock, doorHardware } from './deck-hardware';
import { entranceSign } from './deck-surfaces';
import { touchPoints } from './deck-touch';
import { addDeckReturn } from './deck-return';
import { deckFrame, type DeckFrame } from './deck-frame';
import type { Point, ShipContext } from './spec';
import { assemble, colors } from './swing-metal';

const { ivory, carbon, blue, zinc, shadow, silver, honey } = colors;
export const lip = 1.08;
export const depth = 8.8;
export const liftReach = 22;
export const liftDoor = depth - 0.12;
export const liftThreshold = liftDoor + 1.6;
export const width = 4.4;
const slot = 1.26;
const stop = 3.58;

function rail(f: DeckFrame, x0: number, z0: number, x1: number, z1: number) {
  const length = Math.hypot(x1 - x0, z1 - z0);
  const spans = Math.ceil(length / 1.72);
  const at = (t: number, h: number): Point => [x0 + t * (x1 - x0), h, z0 + t * (z1 - z0)];
  f.steel.rod(silver, at(0, 1.08), at(1, 1.08), 0.032, 24);
  f.graphite.beam(carbon, at(0, 1.026), at(1, 1.026), 0.042, 0.055, 0.008);
  f.graphite.beam(blue, at(0, 0.074), at(1, 0.074), 0.106, 0.148, 0.012);
  f.steel.beam(zinc, at(0, 0.146), at(1, 0.146), 0.085, 0.026, 0.006);
  f.graphite.beam(carbon, at(0, 0.164), at(1, 0.164), 0.047, 0.023, 0.006);
  for (let i = 0; i <= spans; i++) {
    const t = i / spans;
    if (z0 !== z1 || (i > 0 && i < spans)) {
      f.steel.rod(zinc, at(t, 0), at(t, 1.068), 0.032);
      f.steel.rod(silver, at(t, 0.06), at(t, 0.195), 0.036);
      f.graphite.box(carbon, at(t, 0.082), 0.143, 0.15, 0.142, 0.014);
      f.steel.rod(zinc, at(t, 0.99), at(t, 1.063), 0.042);
      f.steel.rod(silver, at(t, 0.17), at(t, 0.199), 0.048);
      f.graphite.rod(shadow, at(t, 0.198), at(t, 0.212), 0.041);
      f.steel.rod(silver, at(t, 0.983), at(t, 0.999), 0.045);
    }
    for (const h of [0.298, 0.874]) {
      const pin = (d: number): Point => [
        x0 + (x1 - x0) * t + ((z1 - z0) / length) * d,
        h,
        z0 + (z1 - z0) * t - ((x1 - x0) / length) * d,
      ];
      f.graphite.beam(
        carbon,
        at(t - 0.069 / length, h),
        at(t + 0.069 / length, h),
        0.058,
        0.059,
        0.009,
      );
      f.steel.rod(zinc, pin(-0.034), pin(0.034), 0.029);
      f.steel.rod(silver, pin(-0.039), pin(0.039), 0.019);
      f.graphite.rod(carbon, pin(-0.04), pin(0.04), 0.009, 6);
    }
    if (i === spans) continue;
    const glass = new PlaneGeometry(length / spans - 0.066, 0.839);
    f.glass.add(
      0xffffff,
      glass.rotateY(Math.atan2(z0 - z1, x1 - x0)).translate(...at((i + 0.5) / spans, 0.587)),
    );
  }
}

function gatePost(f: DeckFrame, sign: number, accent: number) {
  const { graphite: g, painted: p, steel: s, lights: l } = f;
  const x = sign * 1.34,
    z = lip + 0.125;
  const at = (h: number, d: number): Point => [x, h, z + d];
  g.box(carbon, at(0.588, 0), 0.165, 1.166, 0.204, 0.031);
  g.box(shadow, at(0.059, 0), 0.227, 0.118, 0.242, 0.021);
  s.box(zinc, at(0.121, 0), 0.219, 0.045, 0.229, 0.014);
  p.box(accent, at(1.04, 0), 0.171, 0.149, 0.212, 0.028);
  s.box(zinc, at(1.105, 0), 0.18, 0.027, 0.217, 0.013);
  s.box(silver, at(1.168, 0), 0.167, 0.04, 0.203, 0.016);
  g.box(shadow, at(0.879, 0.103), 0.139, 0.101, 0.024, 0.012);
  s.box(zinc, at(0.876, 0.113), 0.121, 0.071, 0.014, 0.006);
  g.box(carbon, at(0.876, 0.119), 0.111, 0.047, 0.006);
  l.box(honey, at(0.876, 0.123), 0.102, 0.019, 0.004);
  for (const h of [0.292, 0.757]) {
    s.rod(zinc, at(h, 0.092), at(h, 0.126), 0.037);
    g.rod(shadow, at(h, 0.119), at(h, 0.132), 0.033);
    s.rod(silver, at(h, 0.131), at(h, 0.192), 0.021);
    s.rod(silver, at(h - 0.017, 0.188), at(h + 0.017, 0.188), 0.024);
  }
  s.rod(silver, at(0.296, 0.188), at(0.753, 0.188), 0.021);
  g.rod(blue, at(0.338, 0.188), at(0.711, 0.188), 0.026);
  for (const h of [0.33, 0.706]) {
    g.rod(shadow, at(h, 0.188), at(h + 0.014, 0.188), 0.028);
    p.rod(accent, at(h + 0.003, 0.188), at(h + 0.01, 0.188), 0.029);
  }
}

function flooring(f: DeckFrame, accent: number) {
  const { painted: p, steel: s, graphite: g, lights: l } = f;
  const middle = (lip + depth) / 2;
  const span = depth - lip;
  g.box(shadow, [0, -0.225, (stop + depth) / 2], 2 * width, 0.27, depth - stop, 0.034);
  for (const sign of [-1, 1]) {
    g.box(
      shadow,
      [(sign * (slot + width)) / 2, -0.225, (lip + stop) / 2],
      width - slot,
      0.27,
      stop - lip,
      0.024,
    );
    s.box(zinc, [sign * (slot - 0.008), -0.238, (lip + stop) / 2], 0.022, 0.115, stop - lip, 0.009);
    g.box(
      carbon,
      [sign * (slot - 0.027), -0.238, (lip + stop) / 2],
      0.014,
      0.092,
      stop - lip,
      0.005,
    );
  }
  g.box(blue, [0, -0.743, middle + 0.1], 2 * width - 0.41, 0.78, span - 0.2, 0.075);
  const face = lip + 0.2;
  g.box(carbon, [0, -0.586, face - 0.018], 2.608, 0.448, 0.069, 0.031);
  s.box(zinc, [0, -0.421, face - 0.047], 2.474, 0.076, 0.062, 0.014);
  g.box(shadow, [0, -0.56, face - 0.066], 2.451, 0.177, 0.044, 0.019);
  for (const x of [-1.139, 1.139]) {
    g.box(blue, [x, -0.555, face - 0.091], 0.159, 0.154, 0.053, 0.016);
    s.rod(silver, [x, -0.555, face - 0.093], [x, -0.555, face - 0.128], 0.051, 20);
    g.rod(shadow, [x, -0.555, face - 0.126], [x, -0.555, face - 0.132], 0.026, 6);
  }
  for (let i = 0; i < 4; i++) {
    const x = 0.437 + i * 0.159;
    for (const sign of [-1, 1])
      g.beam(
        blue,
        [sign * x, -0.627, face - 0.089],
        [sign * (x + 0.05), -0.509, face - 0.089],
        0.036,
        0.026,
        0.004,
      );
  }
  for (let i = -3; i < 3; i++)
    for (let j = 0; j < 6; j++) {
      const x = (width * (i + 0.5)) / 3,
        z = lip + (span * (j + 0.5)) / 6;
      g.box(
        (i + j) % 3 ? 0x495960 : 0x475760,
        [x, -0.047, z],
        width / 3 - 0.009,
        0.094,
        span / 6 - 0.01,
        0.006,
      );
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          const a = x + sx * (width / 6 - 0.069),
            b = z + sz * (span / 12 - 0.064);
          g.rod(shadow, [a, -0.001, b], [a, 0.001, b], 0.019);
          s.rod(zinc, [a, 0.0005, b], [a, 0.002, b], 0.015);
          g.rod(carbon, [a, 0.001, b], [a, 0.003, b], 0.006, 6);
        }
    }
  for (const sign of [-1, 1]) {
    const x = sign * (width - 0.14);
    rail(f, x, lip + 0.12, x, depth - 0.12);
    rail(f, 1.34 * sign, lip + 0.12, x, lip + 0.12);
    p.box(ivory, [sign * (width - 0.06), -0.453, middle], 0.14, 0.759, span, 0.034);
    p.box(accent, [x, -0.864, middle], 0.22, 0.131, span);
    p.box(accent, [sign * 2.883, -0.242, lip + 0.043], 2.967, 0.114, 0.124, 0.015);
    g.box(shadow, [sign * 1.264, 0.002, middle - 0.38], 0.065, 0.006, span - 1.29);
    s.box(zinc, [sign * 1.264, 0.006, middle - 0.38], 0.039, 0.005, span - 1.29);
    for (let j = 0; j < 7; j++) {
      const z = lip + 0.461 + j * 0.928;
      g.box(carbon, [sign * 1.466, 0.006, z], 0.062, 0.01, 0.26);
      l.box(honey, [sign * 1.467, 0.012, z], 0.015, 0.005, 0.185);
    }
    gatePost(f, sign, accent);
  }
  for (const side of [-1, 1]) rail(f, side * (width - 0.14), liftDoor, side * 2.765, liftDoor);
  for (const z of [1.32, 1.408]) p.box(accent, [0, 0.004, z], 2.298, 0.006, 0.048);
  for (let i = -3; i <= 3; i++) g.box(shadow, [i * 0.276, 0.002, lip + 0.077], 0.216, 0.007, 0.041);
}

function crane(f: DeckFrame, accent: number) {
  const { painted: p, steel: s, graphite: g } = f;
  const y = attachment + 1.213;
  const pole: Point = [-1.355, y, 1.217];
  const head: Point = [0, y, 0];
  g.beam(carbon, [-1.355, 1.1, 1.217], pole, 0.142, 0.185, 0.021);
  s.rod(zinc, [-1.355, 1.105, 1.217], pole, 0.07);
  p.beam(ivory, pole, head, 0.198, 0.253, 0.044);
  s.beam(zinc, [-1.355, y - 0.648, 1.217], [-0.63, y - 0.093, 0.566], 0.096, 0.086, 0.015);
  g.box(blue, head, 0.392, 0.434, 0.447, 0.068);
  for (const side of [-1, 1]) {
    const x = side * 0.21;
    p.rod(accent, [x, y - 0.016, 0], [x * 1.15, y - 0.016, 0], 0.163, 24);
    s.rod(silver, [x * 1.14, y - 0.016, 0], [x * 1.19, y - 0.016, 0], 0.102, 22);
    g.rod(carbon, [x * 1.18, y - 0.016, 0], [x * 1.23, y - 0.016, 0], 0.062, 8);
  }
  g.box(shadow, [0, y - 0.262, 0], 0.195, 0.124, 0.211, 0.036);
  s.rod(zinc, [0, y + 0.186, 0], [0, y + 0.791, 0], 0.08, 20);
  p.rod(ivory, [0, y + 0.75, 0], [0, y + 0.814, 0], 0.082, 20);
}

function passage(f: DeckFrame, accent: number) {
  const { painted: p, graphite: g, steel: s } = f;
  const hatch = liftReach - liftThreshold;
  const start = 3.34,
    end = hatch - 0.28;
  const span = end - start;
  const center = (start + end) / 2;
  g.box(carbon, [0, 0.288, center], 3.68, 0.398, span, 0.071);
  g.box(shadow, [0, 1.61, center], 3.288, 2.403, span, 0.145);
  p.box(ivory, [0, 2.76, center], 3.401, 0.362, span, 0.12);
  p.box(0xc7cfd0, [0, 0.723, center], 3.38, 0.553, span, 0.067);
  for (const side of [-1, 1]) {
    const x = side * 1.65;
    s.box(zinc, [x, 1.053, center], 0.155, 0.102, span, 0.021);
    p.box(accent, [x, 2.494, center], 0.119, 0.09, span, 0.017);
    g.box(blue, [x, 2.363, center], 0.106, 0.173, span);
    for (let bay = 0; bay < 3; bay++) {
      const z = start + (span * (bay + 0.5)) / 3;
      f.doors.box(0x1c3746, [x, 1.689, z], 0.096, 1.133, span / 3 - 0.169, 0.042);
      s.box(silver, [x, 1.683, z], 0.129, 1.172, 0.052, 0.014);
    }
  }
  for (let bay = 0; bay <= 3; bay++) {
    const seal = bay === 0 || bay === 3;
    const z = start + (span * bay) / 3;
    if (seal)
      g.box(
        carbon,
        [0, 1.628, z + (bay === 3 ? 0.165 : 0)],
        3.82,
        2.77,
        bay === 3 ? 0.408 : 0.26,
        0.094,
      );
    s.box(
      seal ? zinc : silver,
      [0, 1.648, z],
      seal ? 3.901 : 3.519,
      seal ? 2.863 : 2.706,
      seal ? 0.212 : 0.118,
      0.046,
    );
    for (const side of [-1, 1]) {
      const x = side * (seal ? 1.931 : 1.737);
      g.box(blue, [x, 0.523, z], 0.211, 0.475, seal ? 0.325 : 0.218, 0.048);
      s.rod(silver, [x, 0.551, z], [x + side * 0.129, 0.551, z], 0.074, 12);
      g.rod(carbon, [x + side * 0.124, 0.551, z], [x + side * 0.134, 0.551, z], 0.036, 6);
    }
  }
}

function vestibule(ctx: ShipContext, accent: number) {
  const group = new Group();
  group.name = 'Swing · deck lift';
  group.position.z = liftThreshold;
  const f = deckFrame(ctx);
  const { graphite, steel, painted } = f;
  entrance(f, accent);
  passage(f, accent);
  for (const side of [-1, 1]) {
    airlock(f, side, accent);
    doorHardware(f, side);
  }
  graphite.box(blue, [0, -0.48, 0.9], 5.96, 0.95, 5, 0.13);
  steel.box(zinc, [0, -0.093, 0.8], 6.01, 0.124, 4.9, 0.037);
  graphite.box(shadow, [0, 1.478, 1.674], 5.65, 3.019, 3.228, 0.16);
  painted.box(ivory, [0, 3.008, 1.758], 5.841, 0.29, 3.316, 0.1);
  painted.box(ivory, [0, 1.415, 3.176], 5.85, 2.861, 0.409, 0.138);
  for (const sign of [-1, 1]) {
    const x = sign * 2.827;
    const at = (y: number, z: number): Point => [x, y, z];
    painted.box(ivory, at(0.53, 1.639), 0.162, 1.072, 2.933, 0.045);
    painted.box(ivory, at(2.673, 1.638), 0.162, 0.541, 2.929, 0.048);
    painted.box(accent, at(2.49, 1.659), 0.181, 0.104, 2.935, 0.021);
    for (const z of [0.999, 2.377]) {
      f.doors.box(0x142931, at(1.724, z), 0.091, 1.192, 1.314, 0.043);
      steel.box(silver, at(1.115, z), 0.115, 0.055, 1.353, 0.018);
    }
    for (const z of [0.315, 1.683, 3.04]) steel.box(zinc, at(1.728, z), 0.154, 1.411, 0.067, 0.014);
    graphite.box(carbon, [sign * 2.95, 0.556, -1.6], 0.103, 1.117, 0.202, 0.024);
    for (const h of [0.081, 1.081]) {
      steel.rod(zinc, [sign * 2.915, h, -1.6], [sign * 3.038, h, -1.6], 0.068, 20);
      graphite.rod(shadow, [sign * 3.032, h, -1.6], [sign * 3.048, h, -1.6], 0.049, 20);
    }
  }
  touchPoints(f.bake(group), 'door');
  const sign = entranceSign(ctx, 0, 'CANYON SWING');
  if (sign) group.add(sign);
  addDeckReturn(ctx, group);
  return group;
}

export function deck(ctx: ShipContext, accent: number) {
  const f = deckFrame(ctx);
  flooring(f, accent);
  crane(f, accent);
  const group = assemble(ctx, 'Swing landing', f, 'lights', 'glass');
  const step = deckFrame(ctx);
  step.graphite.box(blue, [0, -0.07, -0.046], 2.43, 0.123, 2.24, 0.027);
  step.steel.box(zinc, [0, -0.007, -0.046], 2.377, 0.014, 2.224, 0.005);
  step.graphite.box(0x263943, [0, -0.0005, -0.032], 2.134, 0.004, 2.057, 0.001);
  for (const sign of [-1, 1]) {
    for (let j = -9; j <= 9; j++) {
      step.graphite.beam(
        0x3a4e58,
        [0.035 * sign, 0.001, j * 0.104 - 0.062],
        [0.925 * sign, 0.001, j * 0.104 + 0.014],
        0.068,
        0.005,
        0.002,
      );
      if (j % 2 === 0) {
        const x = sign * 1.012,
          z = j * 0.104;
        step.graphite.rod(shadow, [x, 0.001, z], [x, 0.002, z], 0.018);
        step.steel.rod(zinc, [x, 0.0015, z], [x, 0.003, z], 0.014, 8);
      }
    }
    step.steel.box(zinc, [sign * 1.066, 0, -0.046], 0.021, 0.006, 2.114, 0.002);
    const x = sign * 1.112;
    step.painted.box(accent, [x, 0.002, -0.045], 0.057, 0.006, 2.17);
    step.steel.box(silver, [x, -0.137, -0.042], 0.079, 0.042, 2.22, 0.009);
  }
  step.painted.box(accent, [0, 0.001, -1.09], 2.27, 0.005, 0.051);
  const bridge = assemble(ctx, 'Swing boarding leaf', step);
  const grip = deckFrame(ctx);
  grip.steel.rod(zinc, [0, 0.071, 0], [0, 1.093, 0], 0.039, 16);
  grip.graphite.rod(blue, [0, 0.17, 0], [0, 0.72, 0], 0.06, 16);
  grip.steel.rod(silver, [-0.15, 0.131, 0], [0.15, 0.131, 0], 0.042, 24);
  const pins = [-1, 1].map((sign) => {
    grip.graphite.box(carbon, [sign * 0.147, 0.058, 0], 0.064, 0.217, 0.104, 0.017);
    grip.painted.box(accent, [sign * 0.147, 0.078, 0], 0.066, 0.051, 0.107, 0.009);
    const jaw = deckFrame(ctx);
    jaw.steel.rod(silver, [0, 0, 0], [sign * 0.079, 0, 0], 0.029, 24);
    jaw.graphite.rod(blue, [sign * 0.077, 0, 0], [sign * 0.09, 0, 0], 0.032, 20);
    jaw.painted.rod(accent, [sign * 0.09, 0, 0], [sign * 0.094, 0, 0], 0.018, 16);
    const pin = assemble(ctx, 'Swing · release pin', jaw);
    pin.position.x = sign * 0.095;
    return pin;
  });
  const latch = assemble(ctx, 'Swing receiver', grip);
  latch.add(...pins);
  group.add(bridge, latch, vestibule(ctx, accent));
  return { group, bridge, latch, pins };
}
