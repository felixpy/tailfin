import type { Point } from './spec';
import { bayWidth, storey } from './sky-gate-cabins';
import { type Works, slate, trim, span, turn, lerp } from './sky-gate-works';

export const brass = 0xbd9b62;
export const nacre = 0xe8e6db;
export const gunmetal = 0x576263;
const shadow = 0x263942;

type Section = readonly [height: number, radius: number, tint: number, finish?: Finish];
type Finish = Parameters<Works['skin']>[0];
type Course = (
  y: number,
  r: number,
  top: number,
  rim: number,
  finish: Finish,
  tint: number,
  cheek?: number,
) => void;

export function rotunda(w: Works, x: number, z: number, ratio: number, steps: number) {
  const at = (a: number, h: number, r: number): Point => [
    x + Math.sin(a) * r,
    h,
    z + Math.cos(a) * r * ratio,
  ];
  const run = span(-turn / 4, (3 * turn) / 4, steps);
  const arc = w.course(run, (t) => at(t, 0, 1));
  const circumference = arc(run[steps]!);
  const bayCount = (r: number) => 4 * Math.round((circumference * r) / (4 * bayWidth));

  const jamb = (i: number, r: number) => {
    const pitch = circumference / bayCount(r);
    const station = arc(run[i]!);
    const distance = pitch * Math.round(station / pitch);
    const j = Math.max(0, Math.min(steps - 1, distance < station ? i - 1 : i));
    const a = run[j]!,
      b = run[j + 1]!;
    const t = (distance - arc(a)) / (arc(b) - arc(a));
    const u = lerp(a, b, t);
    const tx = Math.cos(u),
      tz = -ratio * Math.sin(u);
    const norm = Math.hypot(tx, tz);
    const dx = lerp(Math.sin(a), Math.sin(b), t);
    const dz = ratio * lerp(Math.cos(a), Math.cos(b), t);
    return (h: number, radius: number, width: number, d: number): Point => [
      x + dx * radius + (tx * width - tz * d) / norm,
      h,
      z + dz * radius + (tz * width + tx * d) / norm,
    ];
  };
  const course: Course = (y, r, top, rim, finish, tint, cheek) => {
    const radius = (r + rim) / 2;
    const curtain = finish === 'rooms';
    const height = curtain ? Math.round((top - y) / storey) * storey : Math.hypot(top - y, rim - r);
    const offset = curtain && y >= 682 ? ((Math.round(y) + Math.sign(x) * 7) % 64) * bayWidth : 0;
    const panels = !cheek
      ? [run]
      : cheek > 0
        ? [run.slice(6, steps - 5)]
        : [run.slice(0, steps / 2 - 5), run.slice(steps / 2 + 6)];
    for (const panel of panels) {
      const start = arc(panel[0]!);
      const length = arc(panel.at(-1)!) - start;
      const bays = cheek ? Math.round((length * radius) / bayWidth) : bayCount(radius);
      const width = curtain ? (bays * bayWidth) / length : radius;
      w.skin(
        finish,
        tint,
        panel,
        [0, 1],
        (t, u) => at(t, lerp(y, top, u), lerp(r, rim, u)),
        (t, u) => [(arc(t) - start) * width + offset, (curtain ? 0 : y) + u * height],
      );
    }
  };
  const profile = (level: number, h: number, radius: number, section: readonly Section[]) => {
    for (const [end, r, tint, material] of section) {
      course(level + h, radius, level + end, r, material ?? 'plate', tint);
      h = end;
      radius = r;
    }
  };
  const screen = (
    h: number,
    r: number,
    top: number,
    outer: number,
    rows: number,
    frame = (r + outer) / 2,
  ) => {
    const bays = bayCount(frame);
    w.skin(
      'summitGlass',
      0xcbe0ef,
      run,
      [0, 1],
      (t, v) => at(t, lerp(h, top, v), lerp(r, outer, v)),
      (t, v) => [(arc(t) * bays * 1248) / circumference, v * rows * 912],
    );
  };
  return { course, at, run, jamb, profile, screen, x, z };
}

export type Drum = ReturnType<typeof rotunda>;

export function facade(
  w: Works,
  drum: Drum,
  h: number,
  base: number,
  top: number,
  head: number,
  accent: boolean,
) {
  drum.course(h, base, top, head, 'rooms', accent ? 0xa5d1e0 : 0x91bdd2);
  drum.screen(
    h,
    base + 1.21,
    top,
    head + 1.21,
    Math.round((top - h) / storey) * 0.5,
    (base + head) / 2,
  );
  for (let facet = 0; facet < drum.run.length - 1; facet++) {
    const primary = facet % 4 === 0;
    const breadth = primary ? (accent ? 1.95 : 3.9) : 1.06;
    const profile: readonly [number, number, number][] = primary
      ? [
          [-1, -1, slate],
          [-1, 5.4, trim],
          [-0.72, 6.9, nacre],
          [0.72, 6.9, nacre],
          [1, 5.4, trim],
          [1, -1, slate],
        ]
      : [
          [-1, -0.5, shadow],
          [-1, 2.3, trim],
          [1, 2.3, trim],
          [1, -0.5, shadow],
        ];
    const post = drum.jamb(facet, (base + head) / 2);
    w.skin(
      'alloy',
      (i) => profile[i]![2],
      profile.map((_, i) => i),
      [0, 1],
      (j, v) => {
        const [k, protrusion] = profile[j]!;
        const radius = lerp(base, head, v);
        const width = breadth * (primary ? 1 + (v - 0.5) * 0.52 : 1);
        return post(lerp(h - 0.24, top + 0.24, v), radius, width * k, protrusion);
      },
    );
  }
}
