import { type Works, ivory, porcelain, trim, slate, span, lerp, waistedX } from './sky-gate-works';
import { hullShift } from './sky-gate-span';
import { cabins, bayWidth, storey } from './sky-gate-cabins';
import type { Point } from './spec';

type Section = readonly [height: number, inner: number, outer: number, reach: number];

const body: Section[] = [
  [-1048, 2710, 2710, 0],
  [-1045, 2480, 2950, 225],
  [-1030, 2280, 3160, 443],
  [-1000, 2130, 3280, 624],
  [-956, 2048, 3360, 776],
  [-914, 1990, 3415, 890],
  [-846, 1938, 3480, 1010],
  [-772, 1910, 3528, 1114],
  [-702, 1900, 3556, 1183],
  [-610, 1900, 3581, 1250],
  [-522, 1900, 3595, 1301],
  [-435, 1900, 3600, 1337],
  [-344, 1900, 3599, 1356],
  [-250, 1900, 3592, 1360],
  [-244, 1900, 3591, 1359.6],
  [-237, 1900, 3590, 1359],
  [-221, 1900, 3588, 1358],
  [-215, 1900, 3587, 1357],
  [-169, 1900, 3579, 1350],
  [-164, 1900, 3578, 1349],
  [-80, 1900, 3558, 1321],
  [0, 1900, 3532, 1277],
  [74, 1900, 3502, 1222],
  [151, 1900, 3462, 1147],
  [222, 1900, 3414, 1053],
  [286, 1900, 3357, 943],
  [343, 1900, 3292, 820],
  [386, 1900, 3231, 708],
  [439, 1931, 3134, 550],
  [484, 1991, 3019, 422],
  [522, 2078, 2882, 281],
  [550, 2204, 2714, 147],
  [561, 2410, 2410, 0],
];
export const shellHeights = body.map(([y]) => y);
export const fore = -4040;
export const aft = 4110;

export function section(y: number): Section {
  const index = body.findIndex((s) => s[0] >= y);
  if (index <= 0) return body[index === 0 ? 0 : body.length - 1]!;
  const a = body[index - 1]!;
  const b = body[index]!;
  const t = (y - a[0]) / (b[0] - a[0]);
  return [y, lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t)];
}
export const flank = [
  ...span(fore, -2120, 20),
  -2116,
  -1990,
  -1986,
  -1910,
  ...span(-1906, 1906, 38),
  1910,
  1986,
  1990,
  2116,
  ...span(2120, aft, 20),
];

function shellMapping(edge: 1 | 2) {
  const course = new Map<number, number>();
  let length = 0;
  for (const [i, station] of body.entries()) {
    const previous = body[i - 1];
    if (previous) length += Math.hypot(station[0] - previous[0], station[edge] - previous[edge]);
    course.set(station[0], length);
  }
  const origin = course.get(-344)!;
  return (z: number, y: number): readonly [number, number] => {
    let distance = course.get(y);
    if (distance === undefined) {
      const next = body.findIndex((station) => station[0] > y);
      const a = body[next - 1]![0],
        b = body[next]![0];
      distance = lerp(course.get(a)!, course.get(b)!, (y - a) / (b - a));
    }
    return [z, distance - origin - 344];
  };
}

export const outerSkin = shellMapping(2);
export const innerSkin = shellMapping(1);
type Surround = (z: number, y: number) => number;

export function belt(
  w: Works,
  floor: number,
  roof: number,
  openings: readonly (readonly [number, number])[],
  build: (run: number[], sill: number, head: number) => Surround,
  sill: number,
  head: number,
  setback: number,
) {
  let from = 0;
  const plain = (to: number) => {
    w.skin(
      'plate',
      (z) => (floor < -250 && Math.abs(z) > 2120 ? 0xe0e3e1 : ivory),
      flank.slice(from, to + 1),
      [floor, roof],
      (z, y) => [section(y)[2], y, z],
      outerSkin,
      true,
    );
  };
  for (const [start, end] of openings) {
    plain(start);
    from = end;
    const rows = flank.slice(start, end + 1);
    const a = rows[0]!,
      b = rows.at(-1)!;
    const run = rows.map((z) => lerp(a + setback, b - setback, (z - a) / (b - a)));
    const face = build(run, sill, head);
    const route = [
      ...run.map((z, i) => [z, sill, rows[i]!, floor] as const),
      ...run.map((z, i) => [z, head, rows[i]!, roof] as const).toReversed(),
      [run[0]!, sill, a, floor] as const,
    ];
    const edge = [
      [0, -4.2, 0, slate],
      [0, 0.13, 0, slate],
      [0.018, 0.45, 0, trim],
      [0.07, 0.66, 0, 0x94a1a5],
      [0.102, 0.66, 0, slate],
      [0.145, 0.94, 0, porcelain],
      [0.227, 0.95, 0, ivory],
      [0.414, 0.62, 0.18, ivory],
      [0.803, 0, 0.926, porcelain],
      [0.925, 0, 0.991, ivory],
      [1, 0, 1, ivory],
    ] as const;
    const at = (i: number, k: number): Point => {
      const [z, h, d, y] = route[i]!;
      const [u, offset, v] = edge[k]!;
      const level = lerp(h, y, u);
      return [lerp(face(z, h) + offset, section(level)[2], v), level, lerp(z, d, u)];
    };
    w.skin(
      'plate',
      (_, i) => edge[i]![3],
      route.map((_, i) => i),
      edge.map((_, i) => i),
      at,
      (i, k) => {
        const [, h, d] = at(i, k);
        return outerSkin(d, h);
      },
    );
  }
  plain(flank.length - 1);
}

function pressureDeck(w: Works, run: number[], sill: number, head: number, skin: number) {
  const l = run[0]!,
    r = run.at(-1)!;
  const height = head - sill;
  const line = w.course(run, (z) => [waistedX(skin, z), sill, z]);
  const bays = Math.round(line(r) / bayWidth);
  const floors = Math.round(height / storey);
  const face = (z: number, h: number, d: number): Point => [skin + d, sill + h, z];
  w.cantilever(hullShift, (rig) =>
    cabins(rig, run, (z, h, d) => [waistedX(skin, z) + d, sill + h, z], {
      height,
      lobby: false,
      pressurised: true,
      offset: Math.round(l / bayWidth),
      flip: true,
    }),
  );
  const screen = (z: number, h: number) => {
    const depth = 3.42 - (h / height) * 0.94;
    const origin = waistedX(skin, z);
    let d = depth;
    for (let i = 0; i < 2; i++) d *= depth / (waistedX(skin + d, z) - origin);
    return d;
  };
  w.skin(
    'canopy',
    0xffffff,
    run,
    [0, height],
    (z, h) => face(z, h, screen(z, h)),
    (z, h) => [(1248 * 2 * bays * line(z)) / line(r), (912 * floors * h) / height],
    true,
  );
  return { face, screen };
}

export function outerGallery(w: Works) {
  belt(
    w,
    286,
    343,
    [
      [2, 10],
      [11, 27],
      [35, 43],
      [44, 52],
      [53, 62],
      [63, 74],
    ],
    (run, sill, head) => {
      const skin = section(head)[2] - 2.6;
      const { screen } = pressureDeck(w, run, sill, head, skin);
      return (z, y) => skin + screen(z, y - sill);
    },
    296,
    328,
    12,
  );

  for (const [l, r] of [
    [-3950, -3020],
    [2820, 3090],
  ] as const) {
    const sill = 157;
    const height = 20;
    const skin = section(sill)[2] + 1.3;
    const run = span(l, r, Math.ceil((r - l) / 52));
    const { face, screen } = pressureDeck(w, run, sill, sill + height, skin);
    for (const side of [-1, 1]) {
      const h = side > 0 ? height : 0;
      const profile = [
        [0, -0.22, trim],
        [0, 0, slate],
        [0.26, 0.41, trim],
        [0.91, 0.52, porcelain],
        [1.21, 0.49, ivory],
        [1.63, 0.19, ivory],
        [4.62, section(sill + h + side * 4.62)[2] - skin - 0.65, porcelain],
      ] as const;
      const steps = profile.map((_, i) => i);
      const edgeAt = (z: number, i: number) => {
        const [level, d] = profile[i]!;
        const lip = i > 0 && i < profile.length - 1;
        return face(z, h + side * level, lip ? screen(z, h) + d : d);
      };
      const course = w.course(steps, (i) => edgeAt(l, i));
      w.skin(
        'plate',
        (_, i) => profile[i]![2],
        run,
        steps,
        edgeAt,
        (z, i) => [z, course(i)],
        side > 0,
      );
      for (const z of [l, r]) {
        w.skin('plate', porcelain, [0, 1], steps.slice(1), (u, i) => {
          const [, level] = edgeAt(z, i);
          return u ? edgeAt(z, i) : [section(level)[2] - 0.65, level, z];
        });
      }
    }
    for (const z of [l, r]) {
      w.skin('plate', porcelain, [0, 1], [0, height], (u, h) =>
        face(z, h, u ? screen(z, h) : section(sill + h)[2] - skin - 0.65),
      );
    }
  }
}

export function serviceBanks(w: Works) {
  belt(
    w,
    -344,
    -250,
    [
      [12, 13],
      [21, 22],
      [30, 31],
      [57, 58],
      [66, 67],
      [78, 79],
    ],
    (run, sill, head) => {
      const a = run[0]!,
        b = run.at(-1)!;
      const cycling = Math.abs(a) > 1800 && Math.abs(a) < 2200;
      const bays = cycling ? 4 : 3;
      const pitch = (b - a) / bays;
      const outside = (_z: number, y: number) => section(y)[2] - 3.25;
      const face = (z: number, y: number, lift: number): Point => [outside(z, y) + lift, y, z];
      for (let i = 0; i < bays; i++) {
        const left = a + i * pitch,
          right = left + pitch;
        const brake = [left, left + 0.56, left + 1.33, right - 1.33, right - 0.56, right];
        const gap = cycling ? head - 8.4 : head - 3.5;
        const rows = [
          sill,
          sill + 0.54,
          sill + 1.26,
          sill + 3.48,
          sill + 4.23,
          gap - 0.5,
          gap,
          gap + 0.52,
          head - 1.27,
          head - 0.58,
          head,
        ];
        const cut = (z: number, y: number) =>
          Math.min(y - sill, head - y, z - left, right - z, Math.abs(y - gap));
        const lap = (440 / 1024 - 0.254) * 181;
        const centre = i % 2 ? 148 : 100;
        w.skin(
          'plate',
          (z, y) => {
            if (cut(z, y) < 0.3) return slate;
            if (cut(z, y) < 0.91) return 0xa9adae;
            if (y > gap) return porcelain;
            return i % 2 ? 0xe0e3e1 : 0xe5e4dd;
          },
          brake,
          rows,
          (z, y) => face(z, y, -Math.max(0, 1 - cut(z, y)) * 0.68),
          (z, y) => [
            centre + (z - left - pitch / 2) * 0.86,
            y < gap ? lerp(9.8, lap, (y - sill) / (gap - sill)) : lap + y - gap,
          ],
          true,
        );
        if (cycling) {
          for (let j = 0; j < 5; j++) {
            const line = gap + 1.48 + j * 1.19;
            const vane = [
              [0, -0.08, slate],
              [0.23, 0.97, trim],
              [0.41, 1.11, 0xb2b6b1],
              [0.55, 0.89, slate],
              [1.07, -0.09, slate],
            ] as const;
            w.skin(
              'alloy',
              (_, k) => vane[k]![2],
              [left + 1.48, left + 2.34, right - 2.34, right - 1.48],
              vane.map((_, k) => k),
              (z, k) =>
                face(z, line + vane[k]![0], z < left + 2 || z > right - 2 ? -0.1 : vane[k]![1]),
              (z, k) => [z, k * 0.34],
              true,
            );
          }
        }
        for (const d of [left + 1.5, right - 1.5]) {
          for (const h of [sill + 3.2, gap - 3.2]) {
            w.block('alloy', trim, ...face(d, h, 0.01), 0.56, 2.28, 1.14);
            w.block('alloy', slate, ...face(d, h, 0.25), 0.24, 1.17, 0.56);
          }
        }
      }
      return outside;
    },
    -315,
    -278,
    17,
  );
}
