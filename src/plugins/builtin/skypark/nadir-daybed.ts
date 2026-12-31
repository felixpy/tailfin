import { polar, turn, type Frame, type Station } from './nadir-frame';
import { softbox, verandaUV } from './nadir-salon';

const out = -turn / 4;
type Course = readonly [depth: number, rise: number, sample: number, value: number];
const seat: Course[] = [
  [-6.01, 0.318, 5.581, 0.307],
  [-5.964, 0.342, 5.673, 0.603],
  [-5.947, 0.412, 5.781, 0.892],
  [-5.985, 0.458, 5.98, 1.174],
  [-6.092, 0.471, 5.891, 1.09],
  [-6.309, 0.465, 5.666, 0.692],
  [-6.565, 0.466, 5.564, 0.178],
];
const back: Course[] = [
  [-6.575, 0.425, 0.503, 0.13],
  [-6.508, 0.519, 0.547, 0.581],
  [-6.489, 0.673, 0.708, 0.971],
  [-6.574, 0.909, 0.913, 1.017],
  [-6.612, 0.987, 1.03, 1.047],
  [-6.693, 1.014, 1.089, 1.09],
  [-6.818, 0.978, 1.061, 0.342],
];
const tints = [
  [0.439, 0.217, 0.099],
  [0.264, 0.11, 0.051],
] as const;

function pad(frame: Frame, x: number, width: number, i: number, profile: Course[], tone: number) {
  const isSeat = profile === seat;
  const across = [-1, -0.922, -0.642, -0.053, 0.579, 0.927, 1];
  const source = ((i % 4) - 1.5) * 1.076;
  const squeeze = 0.011 + 0.021 * (0.5 + 0.5 * Math.cos(i * 4.87));
  const lean = Math.sin(i * 2.421);
  const surface = profile.map(([r, y], j) =>
    across.map((u) => {
      const taper = Math.abs(u) ** 12;
      const hollow = Math.max(0, 1 - (u + lean * 0.132) ** 2) * squeeze;
      const rolled = 1 - 0.046 * Math.max(0, Math.abs(j - 3) - 2) ** 2;
      const heel = taper * 0.034;
      const dr = isSeat ? -heel : (y - 0.5) * lean * 0.061 - hollow - heel;
      const dy = isSeat ? -hollow * (j < 3 ? 0.13 : 1) : lean * (y - 0.5) * 0.047;
      return polar(out, [
        r + dr,
        y + dy - taper * (j > 2 ? 0.03 : -0.012),
        x + u * width * 0.5 * rolled,
      ]);
    }),
  );
  frame.ribbon(
    frame.paint.salon,
    surface,
    profile.map((row) => row[3] * tone),
    (_p, _n, c, r) => {
      const u = across[c]!;
      const [a, b] = verandaUV(source + 0.526 * u, profile[r]![2]);
      return [a, b, 1 - 0.462 * Math.abs(u) ** 13];
    },
  );
}

function support(frame: Frame, start: number, end: number, tint: (typeof tints)[number]) {
  const p = frame.paint;
  const timber = (r: number, h: number, inset = 0) =>
    [
      [r, h, start + inset],
      [r, h, end - inset],
    ] as const;
  const profile = [
    timber(-6.141, 0.004, 0.12),
    timber(-6.141, 0.142, 0.12),
    timber(-6.013, 0.177),
    timber(-6.013, 0.277),
    timber(-5.972, 0.302),
    timber(-5.972, 0.334),
    timber(-6.821, 0.334),
  ];
  const shade = [0.031, 0.12, 0.512, 0.976, 1.15, 1.39, 0.26];
  for (let j = 1; j < profile.length; j++) {
    const a = profile[j - 1]!,
      b = profile[j]!;
    const lo = shade[j - 1]!,
      hi = shade[j]!;
    const lamp = j === 3;
    frame.face(
      p.salon,
      out,
      [a[0], b[0], b[1], a[1]],
      lamp ? [0.127, 1.082, 1.09, 0.126] : [lo, hi, hi, lo],
      lamp ? [0.784, 0.572, 0.348] : tint,
      softbox,
    );
  }
  for (const side of [start, end]) {
    const hand = side === start ? 1 : -1;
    const post = (x: number): Station[] => [
      [-6.822, 0.117, x],
      [-6.822, 1.023, x],
      [-6.683, 1.018, x],
      [-6.421, 0.664, x],
      [-5.979, 0.628, x],
      [-5.93, 0.603, x],
      [-5.91, 0.546, x],
      [-5.91, 0.173, x],
      [-5.95, 0.135, x],
    ];
    const highlights = [0.186, 0.453, 0.683, 0.795, 0.927, 0.989, 0.744, 0.338, 0.224];
    const inward = side + hand * 0.092;
    const outer = post(side),
      inside = post(inward);
    frame.face(
      p.salon,
      out,
      hand > 0 ? outer : outer.toReversed(),
      hand > 0 ? highlights : highlights.toReversed(),
      tint,
      softbox,
    );
    frame.face(p.salon, out, hand > 0 ? inside.toReversed() : inside, 0.277, tint, softbox);
    const edge = (x: number) =>
      post(x)
        .slice(1)
        .map((v) => polar(out, v));
    frame.ribbon(
      p.salon,
      [edge(Math.min(side, inward)), edge(Math.max(side, inward))],
      [0.768, 0.811],
      (_point, _normal, c, j) => [
        ...verandaUV(0.083 + 0.12 * c, 3.625 + j * 0.197),
        [0.279, 0.513, 0.864, 1.165, 0.972, 0.626, 0.514, 0.184][j]!,
      ],
    );
  }
}

function cabinet(frame: Frame, x: number, width: number) {
  const p = frame.paint;
  const side = width / 2;
  function sill(r: number, h: number, w: number): Station[] {
    return [
      [-6.82, h, x - w],
      [r, h, x - w],
      [r, h, x + w],
      [-6.82, h, x + w],
    ];
  }
  const contour = [
    sill(-6.14, 0, side - 0.066),
    sill(-6.14, 0.109, side - 0.066),
    sill(-6.05, 0.142, side),
    sill(-6.05, 0.544, side),
    sill(-6.019, 0.559, side + 0.012),
    sill(-6.019, 0.601, side + 0.012),
  ];
  frame.ribbon(
    p.salon,
    contour.map((row) => row.map((v) => polar(out, v))),
    [0.112, 0.264, 0.33, 0.918, 0.428, 0.972],
    (_p, _n, c, j) => verandaUV(c === 0 || c === 2 ? -0.791 : -2.202, 2.941 + 0.121 * j),
  );
  frame.face(
    p.salon,
    out,
    contour[5]!.toReversed(),
    [0.247, 0.896, 0.912, 0.26],
    [0.731, 0.62, 0.497],
    softbox,
  );
  frame.face(
    p.salon,
    out,
    [
      [-6.031, 0.453, x - 0.124],
      [-6.031, 0.472, x - 0.124],
      [-6.031, 0.472, x + 0.124],
      [-6.031, 0.453, x + 0.124],
    ],
    0.137,
    tints[1],
    softbox,
  );
}

export function daybed(frame: Frame, index: number, left: number, right: number) {
  const count = [3, 2, 3, 2][index]!;
  const tone = [0.713, 1.07, 0.947, 0.78][index]!;
  const seatWidth = [0.841, 1.038, 0.92, 1.054][index]!;
  const length = count * seatWidth + 0.201;
  const cabinetWidth = [0.727, 0.904, 0.741, 0.862][index]!;
  const offset = [0.113, 0.305, -0.278, -0.167][index]!;
  const hand = index % 2 ? 1 : -1;
  const start = (left + right - length) / 2 + offset - hand * 0.5 * cabinetWidth;
  const end = start + length;
  support(frame, start, end, tints[index % 2]!);
  for (let i = 0; i < count; i++) {
    const x = start + 0.103 + (i + 0.5) * seatWidth;
    for (const profile of [seat, back])
      pad(frame, x, seatWidth - 0.008, i + 3 * index, profile, tone);
  }
  const middle = (hand > 0 ? end : start) + hand * (cabinetWidth * 0.5 + 0.042);
  cabinet(frame, middle, cabinetWidth);
  const lo = Math.min(start, middle - cabinetWidth / 2),
    hi = Math.max(end, middle + cabinetWidth / 2);
  const endX = [-4.834, 0, 4.834, 9.952][index]!;
  const beginX = [-9.952, -4.834, 0, 4.834][index]!;
  const ends = [beginX, lo - 0.126, lo + 0.057, hi - 0.057, hi + 0.126, endX];
  const rows = [-5.349, -5.774, -5.973, -6.114, -6.831];
  frame.ribbon(
    frame.paint.salon,
    rows.map((r) => ends.map((x) => polar(out, [r, 0.008, x]))),
    [0.589, 0.687, 0.706, 0.691, 0.191],
    (_p, _n, c, j) => {
      const shadow = c >= 2 && c <= 3 ? [1, 0.814, 0.464, 0.131, 0.071][j]! : 1;
      return [
        ...verandaUV(-2.214 + ((ends[c]! - beginX) * 4.428) / (endX - beginX), 3.386 + 0.41 * j),
        shadow,
      ];
    },
  );
}
