import type { DeckFrame } from './deck-frame';
import type { Point } from './spec';
import { center, deckHalf, far, half, rim, span, wall } from './bungee-bed';

const carbon = 0x283843,
  seal = 0x13232c;
const bright = 0xb6c1c1,
  slate = 0x576979;
const chalk = 0xe2e6df,
  amber = 0xdc9756;

function arm({ painted, steel, graphite }: DeckFrame, s: number) {
  const bracket: Point = [s * 3.13, -0.46, wall + 0.415];
  const boom: Point = [s * (half + 0.576), rim + 5.185, wall + 0.362];
  const foot: Point = [s * (half + 0.576), rim - 0.328, wall + 0.362];
  graphite.beam(0x405462, bracket, boom, 0.424, 0.424, 0.034);
  for (const h of [-0.211, 0.211]) {
    const offset = (p: Point): Point => [p[0] + s * h * 0.543, p[1] + 0.839 * h, p[2]];
    steel.beam(slate, offset(bracket), offset(boom), 0.504, 0.059, 0.014);
  }
  steel.box(0x798990, bracket, 0.572, 0.747, 0.593, 0.061);
  graphite.rod(
    seal,
    [bracket[0], bracket[1], wall + 0.072],
    [bracket[0], bracket[1], wall + 0.76],
    0.183,
    16,
  );
  steel.rod(
    bright,
    [bracket[0], bracket[1], wall + 0.049],
    [bracket[0], bracket[1], wall + 0.788],
    0.121,
    16,
  );
  painted.beam(
    chalk,
    [s * 3.17, -0.442, wall + 0.208],
    [s * (half + 0.576), rim + 5.185, wall + 0.141],
    0.169,
    0.233,
  );
  graphite.beam(carbon, [s * 3.17, rim - 0.32, wall + 0.32], boom, 0.334, 0.39, 0.032);
  graphite.beam(slate, [s * 3.17, -4.87, wall + 0.41], foot, 0.251, 0.24);
  painted.box(chalk, [boom[0], rim + 2.463, boom[2]], 0.455, 5.88, 0.58, 0.043);
  steel.box(slate, boom, 0.471, 0.727, 0.771, 0.057);
  for (const z of [center - 0.54, far - 0.28]) {
    const lug: Point = [s * (half + 0.602), rim - 0.219, z];
    steel.rod(slate, boom, lug, 0.049, 12);
    graphite.box(carbon, lug, 0.323, 0.432, 0.454, 0.054);
    steel.rod(bright, [lug[0] - 0.221, lug[1], z], [lug[0] + 0.221, lug[1], z], 0.095, 10);
    const socket: Point = [lug[0], lug[1] + (boom[1] - lug[1]) * 0.067, z + (boom[2] - z) * 0.067];
    steel.rod(bright, lug, socket, 0.076, 12);
  }
  steel.rod(
    bright,
    [boom[0] - 0.339, boom[1], boom[2]],
    [boom[0] + 0.339, boom[1], boom[2]],
    0.156,
    10,
  );
}

function edge(
  frame: DeckFrame,
  covers: DeckFrame['graphite'],
  accent: number,
  s: number,
  across: boolean,
) {
  const { painted, graphite, steel, lights } = frame;
  const width = across ? half * 2 : span;
  const at = (u: number, h: number, inset: number): Point =>
    across
      ? [u, rim + h, center + s * (span / 2 + inset)]
      : [s * (half + inset), rim + h, center + u];
  const beam = (
    material: typeof steel,
    color: number,
    u: number,
    end: number,
    h: number,
    d: number,
    w: number,
    t: number,
  ) => {
    material.beam(color, at(u, h, d), at(end, h, d), w, t);
  };
  const l = width / 2;
  beam(graphite, carbon, -l - 0.566, l + 0.566, -0.342, 0.486, 0.424, 0.473);
  beam(steel, slate, -l - 0.58, l + 0.58, -0.138, 0.293, 0.065, 0.14);
  beam(painted, chalk, -l - 0.54, l + 0.54, -0.238, 0.686, 0.059, 0.191);
  beam(graphite, carbon, -l - 0.483, l + 0.483, -1.32, 0.522, 0.224, 0.196);
  beam(graphite, seal, -l, l, -0.04, 0.014, 0.063, 0.088);
  const row = (start: number, end: number, n: number) => {
    const pitch = (end - start) / n;
    for (let j = 0; j < n; j++) {
      const a = start + j * pitch + 0.009,
        b = start + (j + 1) * pitch - 0.009;
      covers.beam(accent, at(a, 0.015, 0.369), at(b, 0.015, 0.369), 0.529, 0.117, 0.034);
      covers.rod(0x793e28, at(a, 0.054, 0.125), at(b, 0.054, 0.125), 0.014, 8);
      if (j === 0) continue;
      covers.beam(
        0x303f48,
        at(a - 0.009, 0.071, 0.123),
        at(a - 0.009, 0.071, 0.623),
        0.066,
        0.018,
        0.006,
      );
    }
    beam(graphite, 0x4c5e67, start, end, 0.001, 0.668, 0.065, 0.107);
    beam(steel, slate, start, end, -0.056, 0.704, 0.028, 0.117);
  };
  if (across && s > 0) {
    row(-l, -deckHalf, 3);
    row(deckHalf, l, 3);
  } else row(-l, l, across ? 8 : 10);
  const braces = Math.round(width / 1.5);
  for (let i = 0; i < braces; i++) {
    const a = (width * i) / braces - l;
    const b = (width * (i + 1)) / braces - l;
    const h = i % 2 === 0 ? -0.461 : -1.314;
    graphite.beam(slate, at(a, h, 0.523), at(b, -1.775 - h, 0.523), 0.123, 0.11);
    graphite.box(carbon, at(a, -1.32, 0.523), 0.324, 0.238, 0.31);
    if (i % 2 === 0 && !(across && s > 0)) {
      beam(graphite, seal, a + 0.34, b - 0.34, 0.056, 0.672, 0.085, 0.018);
      beam(lights, amber, a + 0.398, b - 0.398, 0.065, 0.672, 0.032, 0.008);
    }
  }
  const tabs = Math.round(width / 0.333);
  for (let i = 0; i < tabs; i++) {
    const u = ((i + 0.5) * width) / tabs - l;
    if (across && s > 0 && Math.abs(u) < 1.08) continue;
    const joint = at(u, -0.045, 0.284);
    steel.rod(slate, at(u, -0.012, 0.035), joint, 0.024, 6);
    steel.rod(bright, at(u, -0.016, 0.079), at(u, -0.041, 0.226), 0.037, 8);
    graphite.rod(carbon, at(u - 0.048, -0.04, 0.037), at(u + 0.048, -0.04, 0.037), 0.053, 8);
  }
}

export function suspend(frame: DeckFrame, covers: DeckFrame['graphite'], accent: number) {
  for (const s of [-1, 1]) {
    arm(frame, s);
    edge(frame, covers, accent, s, false);
    edge(frame, covers, accent, s, true);
    for (const end of [-1, 1]) {
      const x = s * (half + 0.476),
        z = center + end * (span / 2 + 0.476);
      frame.steel.box(slate, [x, rim - 0.767, z], 0.549, 1.67, 0.543, 0.057);
      frame.painted.box(chalk, [x, rim - 0.007, z], 0.596, 0.191, 0.61, 0.061);
      frame.graphite.rod(seal, [x, rim + 0.067, z], [x, rim + 0.128, z], 0.211, 16);
      frame.lights.rod(amber, [x, rim + 0.127, z], [x, rim + 0.145, z], 0.162, 16);
    }
  }
}
