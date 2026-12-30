import { hallEnd } from './gallery-plan';
import { stoneOrigin } from './paving';
import { frames, roofAt, roofPanes } from './vault-plan';
import {
  bronze,
  gasket,
  heart,
  reveal,
  satin,
  type Point,
  type Shell,
  type Stock,
} from './shell-parts';

export const gunmetal: Stock = ['metal', 0x53514c, 0.325, 0.683];
export const spar: Stock = ['metal', 0xa68a61, 0.285, 0.763];
export const rib: Stock = ['wood', 0x613a24, 0.363, 0];
export const span = 10 - hallEnd;
const pitch = span / frames;

export function miters(profile: readonly { x: number; y: number }[]) {
  const chords = profile.slice(1).map((end, i) => {
    const start = profile[i]!;
    const dx = end.x - start.x,
      dy = end.y - start.y;
    const len = Math.hypot(dx, dy);
    return { nx: -dy / len, ny: dx / len, len };
  });
  let distance = 0;
  return profile.map(({ x, y }, i) => {
    const l = chords[Math.max(0, i - 1)]!,
      r = chords[Math.min(i, chords.length - 1)]!;
    const scale = 1 / (1 + l.nx * r.nx + l.ny * r.ny);
    const dx = (l.nx + r.nx) * scale,
      dy = (l.ny + r.ny) * scale;
    if (i) distance += l.len;
    return {
      at: (h: number, z: number): Point => [x + dx * h, y + dy * h, z],
      angle: Math.atan2(-dx, dy),
      distance,
      next: r,
    };
  });
}

const stations = miters(
  [roofPanes[0]!.start, ...roofPanes.map((p) => p.end)].map((x) => ({ x, y: roofAt(x) })),
);

export function ribCut(offset: number) {
  return stations.map(({ at }) => {
    const [x, y] = at(offset, 0);
    return { x, y };
  });
}

type Flank = readonly [h: number, half: number, material: Stock];
const clearSection: Flank[] = [
  [0.035, 0.053, gunmetal],
  [0.029, 0.061, gunmetal],
  [-0.014, 0.061, gasket],
  [-0.022, 0.051, gasket],
  [-0.112, 0.051, gunmetal],
  [-0.123, 0.059, bronze],
  [-0.151, 0.059, reveal],
  [-0.165, 0.049, gunmetal],
  [-0.165, 0.037, bronze],
  [-0.169, 0.033, satin],
];
const timberSection: Flank[] = [
  [0.03, 0.102, rib],
  [-0.114, 0.102, rib],
  [-0.13, 0.112, heart],
  [-0.154, 0.112, rib],
  [-0.168, 0.098, heart],
  [-0.168, 0.082, spar],
  [-0.175, 0.076, bronze],
];

function buildSection(flank: Flank[], core: Stock) {
  const across: Flank[] = [
    ...flank.map(([h, w, m]): Flank => [h, -w, m]),
    [flank.at(-1)![0], flank.at(-1)![1], core],
  ];
  for (let i = flank.length - 1; i > 0; i--)
    across.push([flank[i - 1]![0], flank[i - 1]![1], flank[i]![2]]);
  let u = 0;
  return across.map(([h, w, m], i) => {
    const [v, a] = across.at(i - 1)!;
    u += Math.hypot(h - v, w - a);
    return { h, w, m, v, a, u };
  });
}

const bronzeSection = buildSection(clearSection, reveal);
const oakSection = buildSection(timberSection, rib);

export function archRib(b: Shell, index: number) {
  const a = stations[index]!,
    c = stations[index + 1]!;
  const section = roofPanes[index]!.clear ? bronzeSection : oakSection;
  for (let j = 0; j <= frames; j++) {
    const z = hallEnd + j * pitch;
    for (const { h, w, m, v, a: prev, u } of section) {
      b.face(
        m,
        [a.at(h, z + w), a.at(v, z + prev), c.at(v, z + prev), c.at(h, z + w)],
        1,
        -u,
        a.distance + 0.723 * j,
      );
    }
  }
}

export function roofBar(b: Shell, index: number) {
  const { at, angle } = stations[index]!;
  const glass = roofPanes[index]!.clear;
  const shoulder = !glass && roofPanes[index - 1]!.clear;
  const centre = hallEnd + span / 2;
  if (glass) {
    b.block(gasket, at(0, centre), [0.084, 0.047, span], 0, 1, angle);
    b.block(gunmetal, at(-0.037, centre), [0.075, 0.044, span], 0.006, 1, angle);
    b.block(spar, at(-0.059, centre), [0.044, 0.011, span], 0.003, 1, angle);
  } else {
    b.block(rib, at(-0.04, centre), [0.117, 0.11, span], 0.005, 1, angle);
    b.block(spar, at(-0.098, centre), [0.031, 0.012, span], 0.003, 1, angle);
  }
  for (let j = 0; j <= frames; j++) {
    const z = hallEnd + j * pitch;
    if (shoulder) {
      b.block(gunmetal, at(-0.068, z), [0.14, 0.23, 0.24], 0.008, 1, angle);
      b.block(spar, at(-0.179, z), [0.117, 0.017, 0.209], 0.004, 1, angle);
    } else if (glass) {
      b.block(reveal, at(-0.053, z), [0.101, 0.05, 0.194], 0.005, 1, angle);
      b.block(bronze, at(-0.076, z), [0.062, 0.014, 0.171], 0, 1, angle);
    }
  }
}

export function soffitBoards(b: Shell, m: Stock, index: number) {
  const { start: x, end } = roofPanes[index]!;
  const { nx, ny, len } = stations[index]!.next;
  const y = roofAt(x),
    angle = Math.atan2(-nx, ny);
  const point = (d: number, h: number, z: number): Point => [
    x + d * ny + h * nx,
    y - d * nx + h * ny,
    z,
  ];
  const length = span + 0.05;
  b.block(
    gasket,
    point(len / 2, 0.066, hallEnd + span / 2),
    [len + 0.001, 0.12, length],
    0,
    1,
    angle,
  );
  const shift = (((index * 41) % 9) - 4) * 0.279;
  let start = hallEnd;
  for (const stop of [-6.12 + shift, 1.51 + shift, 6.113 + shift, 10]) {
    const cut = (gap: number, h: number) =>
      [
        point(gap, h, start + gap),
        point(len - gap, h, start + gap),
        point(len - gap, h, stop - gap),
        point(gap, h, stop - gap),
      ] as const;
    const face = cut(0.0021, 0),
      edge = cut(0.001, 0.0062);
    const origin = stoneOrigin(x, end, start);
    const tone = 0.984 + 0.119 * Math.sin(index * 142.56 + 31 * stop);
    b.face(m, face, tone, origin, -origin);
    for (let j = 0; j < 4; j++) {
      const k = (j + 1) % 4;
      b.face(m, [face[k]!, face[j]!, edge[j]!, edge[k]!], tone * 0.78, origin, -origin);
    }
    start = stop;
  }
}
