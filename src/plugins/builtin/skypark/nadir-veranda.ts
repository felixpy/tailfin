import { apertures, sill, windowTop } from '@/plugins/sdk/pool/shell-dimensions';
import { daybed } from './nadir-daybed';
import { privacyScreen, softbox, verandaUV } from './nadir-salon';
import { polar, turn, type Frame, type Station } from './nadir-frame';

const out = -turn / 4;
const brass = [0.73, 0.477, 0.213] as const;
const timber = [0.55, 0.253, 0.134] as const;
const rubber = [0.051, 0.049, 0.047] as const;
type Tone = readonly [number, number, number];

function wall(
  frame: Frame,
  r: number,
  bottom: number,
  top: number,
  start: number,
  end: number,
  tint: Tone,
  shade: number | readonly number[] = 1,
  lit = false,
) {
  const p = frame.paint;
  frame.face(
    lit ? p.salon : p.ivory,
    out,
    [
      [r, bottom, start],
      [r, top, start],
      [r, top, end],
      [r, bottom, end],
    ],
    shade,
    tint,
    lit ? softbox : undefined,
  );
}

type Course = readonly [depth: number, rise: number, value: number, sample?: number];

function lining(frame: Frame, first: number, last: number, rows: Course[], u0 = -2.35, u1 = 2.35) {
  frame.ribbon(
    frame.paint.salon,
    rows.map(([r, y]) => [polar(out, [r, y, first]), polar(out, [r, y, last])]),
    rows.map(([, , v]) => v),
    (_p, _n, i, j) => {
      const y = rows[j]!;
      return verandaUV(i === 0 ? u0 : u1, y[3] ?? y[1]);
    },
  );
}

function salon(frame: Frame, height: number) {
  let module = 0;
  for (const [a, b] of apertures) {
    const center = (b + a) / 2;
    const wide = b - a > 6;
    const modules = wide
      ? ([
          [a, center],
          [center, b],
        ] as const)
      : ([[a, b]] as const);
    for (const [start, end] of modules) {
      const stain = wide ? 0.72 : 0.58;
      lining(frame, start, end, [
        [-5.179, 2.783, stain, 2.799],
        [-5.176, 3.06, 1.09],
        [-5.169, 3.1, 1.08],
        [-5.183, height - 0.056, 0.472, height - 0.096],
      ]);
      daybed(frame, module++, start, end);
    }
    lining(
      frame,
      a,
      b,
      [
        [-6.831, 0, 0.116, 3.39],
        [-6.831, 1.18, 0.34, 4.374],
      ],
      -2.22,
      2.22,
    );
    wall(frame, -6.762, 1.162, 1.212, a, b, timber, [0.594, 1.122, 1.124, 0.527], true);
    wall(frame, -6.758, 1.201, 1.213, a, b, brass, 0.962, true);
    const reveal = (left: number, right: number, from: number, to: number) => {
      lining(
        frame,
        left,
        right,
        [
          [-6.831, 1.18, 0.437, 1.23],
          [-6.831, 1.316, 0.665],
          [-6.831, 2.576, 0.823],
          [-6.831, 2.78, 0.248, 2.71],
        ],
        from,
        to,
      );
    };
    if (wide) {
      reveal(-2.35, 2.35, -2.35, 2.35);
      for (let i = 0; i < 7; i++) {
        const x = 2.35 + (i * 2.35) / 7;
        reveal(-x - 2.35 / 7, -x, -2.318, -2.109);
        reveal(x, x + 2.35 / 7, 2.109, 2.318);
      }
    } else {
      reveal(a, b, -2.35, 2.35);
      const half = (b - a) * 0.366;
      const rail = (y: number) => [
        polar(out, [-6.745, y, center - half]),
        polar(out, [-6.745, y, center + half]),
      ];
      privacyScreen(frame, rail(1.078), rail(2.605), a < 0 ? 0 : 1, 0.646);
    }
  }
  for (const side of [-1, 1]) {
    for (const x of [side * 4.83, side * 9.614]) {
      const width = Math.abs(x) > 9 ? 0.412 : 0.136;
      wall(frame, -6.803, 0, 2.782, x - width, x + width, timber, [0.12, 0.473, 0.387, 0.11]);
      wall(frame, -6.785, 0.058, 2.78, x - 0.021, x + 0.021, brass);
      wall(
        frame,
        -5.151,
        2.779,
        height,
        x - width,
        x + width,
        timber,
        [0.729, 0.285, 0.416, 0.981],
      );
    }
  }
}

function cornice(frame: Frame, top: number) {
  for (const [a, b] of apertures) {
    const right = b + 0.052,
      left = a - 0.052;
    wall(frame, 7.34, top + 0.042, top + 0.179, left, right, rubber);
    wall(
      frame,
      7.344,
      top + 0.081,
      top + 0.118,
      left + 0.03,
      right - 0.03,
      [1, 0.831, 0.61],
      1.542,
      true,
    );
    wall(frame, 7.337, sill - 0.088, sill - 0.055, left, right, brass);
  }
  for (const side of [-1, 1]) {
    const x = (side * (apertures[1][1] + apertures[2][0])) / 2;
    wall(frame, 7.31, 0.055, 4.031, x - 0.047, x + 0.047, rubber);
    wall(frame, 7.332, 0.136, 3.839, x - 0.013, x + 0.013, brass);
    const start = side > 0 ? 9.29 : -10.019;
    wall(frame, 7.29, -0.026, 3.915, start, start + 0.727, rubber);
    wall(
      frame,
      7.332,
      0.138,
      3.851,
      start + 0.115,
      start + 0.662,
      timber,
      [0.456, 0.817, 0.854, 0.471],
    );
    wall(frame, 7.334, 0.184, 3.825, start + 0.178, start + 0.208, brass);
    for (let k = 0; k < 9; k++)
      wall(frame, 7.336, 0.96 + k * 0.09, 0.986 + k * 0.09, start + 0.315, start + 0.592, rubber);
  }
}

function cap(frame: Frame, sign: number) {
  const line = (x: number, r: number, y: number): Station => [r, y, sign * x];
  const layer = (
    x: number,
    front: number,
    back: number,
    base: number,
    top: number,
    tint: Tone,
    shade: number | readonly number[] = 1,
  ) => {
    const corners = [
      line(x, front, base),
      line(x, front, top),
      line(x, back, top),
      line(x, back, base),
    ];
    frame.face(frame.paint.ivory, out, sign > 0 ? corners : corners.toReversed(), shade, tint);
  };
  layer(10.194, 7.114, -7.017, 4.122, 4.181, brass);
  for (const side of [-1, 1]) {
    const start = side < 0 ? -6.89 : 2.375;
    layer(10.182, start + 4.55, start, 0.171, 3.87, rubber);
    for (let i = 0; i < 3; i++) {
      const r = start + 0.049 + 1.495 * i;
      layer(
        10.199,
        r + 1.464,
        r,
        0.245,
        3.791,
        [0.798, 0.793, 0.759],
        [0.949, 0.696, 0.696, 0.949],
      );
    }
    if (side < 0) {
      layer(10.211, start + 2.886, start + 0.174, 1.43, 3.172, rubber);
      for (let i = 0; i < 10; i++) {
        const h = 1.48 + 0.172 * i;
        layer(
          10.232,
          start + 2.842,
          start + 0.205,
          h,
          h + 0.102,
          [0.499, 0.511, 0.515],
          [0.477, 1, 1, 0.477],
        );
      }
    }
  }
}

function endLining(frame: Frame, sign: number, ceiling: number) {
  const p = frame.paint;
  function panel(
    depth: number,
    start: number,
    end: number,
    base: number,
    top: number,
    tint: Tone,
    foot: number,
    head: number,
    lit = false,
  ) {
    const t = depth * sign;
    const face: Station[] = [
      [start, base, t],
      [start, top, t],
      [end, top, t],
      [end, base, t],
    ];
    frame.face(
      lit ? p.salon : p.ivory,
      out,
      sign > 0 ? face : face.toReversed(),
      [foot, head, head, foot],
      tint,
      lit ? softbox : undefined,
    );
  }
  panel(9.959, -6.91, 6.99, 0, ceiling, rubber, 0.98, 0.42);
  panel(9.956, -6.91, 6.99, 3.804, ceiling, timber, 0.92, 0.07);
  panel(9.91, -5.18, 6.055, 3.789, 3.819, [1, 0.875, 0.6], 1.53, 1.24, true);
  for (const start of [-6.872, 1.436]) {
    const span = start < 0 ? 5.438 : 5.39;
    for (let i = 0; i < 4; i++) {
      const a = start + (i * span) / 4;
      const b = a + span / 4;
      panel(9.931, a + 0.014, b - 0.014, 0.13, 1.021, timber, 0.166, 1.07);
      panel(9.932, a + 0.014, b - 0.014, 1.07, 3.734, [0.743, 0.644, 0.493], 0.15, 0.422, true);
      panel(9.9, a, b, 1.022, 1.062, brass, 0.6, 0.91);
      if (i !== 1 && i !== 3) continue;
      panel(9.891, a - 0.116, a + 0.116, 0.135, 3.745, timber, 0.201, 0.685);
      panel(9.87, a - 0.084, a + 0.084, 1.846, 2.735, brass, 0.31, 1.08);
      panel(9.84, a - 0.051, a + 0.051, 1.879, 2.702, [1, 0.873, 0.65], 1.76, 1.79, true);
    }
  }
  if (sign < 0) {
    for (const side of [-1, 1]) {
      const mid = side * 0.644;
      panel(9.909, mid - 0.631, mid + 0.631, 0.039, 2.739, timber, 0.33, 0.945);
      panel(9.88, mid - 0.469, mid + 0.469, 0.805, 2.515, brass, 0.34, 0.721);
      panel(9.871, mid - 0.434, mid + 0.434, 0.84, 2.48, [0.044, 0.115, 0.146], 0.168, 1.16, true);
      panel(9.853, side * 1.338 - 0.034, side * 1.338 + 0.034, 0, 2.85, brass, 0.58, 1.049);
    }
    panel(9.857, -1.37, 1.37, 2.762, 2.853, brass, 0.81, 0.476);
    panel(9.954, -1.42, 1.42, 2.86, 3.738, timber, 1.01, 0.432);
    return;
  }
  panel(9.925, -1.395, 1.395, 0.153, 3.746, timber, 0.101, 0.846);
  panel(9.88, -1.227, 1.227, 1.158, 3.19, rubber, 1.1, 0.62);
  for (let i = 0; i < 4; i++) {
    const a = -1.197 + i * 0.598;
    panel(9.848, a, a + 0.559, 1.192, 3.144, [0.047, 0.164, 0.171], 0.205, 0.89, true);
    panel(9.821, a + 0.22, a + 0.362, 2.94, 2.962, brass, 1.1, 1.06);
  }
  for (let i = 0; i < 3; i++) {
    const start = -3.324 + 2.217 * i,
      end = start + 2.172;
    const seat = (t: number, y: number, level: number, sample = y) => ({ t, y, level, sample });
    const rail = (list: ReturnType<typeof seat>[]) =>
      frame.ribbon(
        p.salon,
        list.map(({ t, y }) => [polar(out, [start, y, t]), polar(out, [end, y, t])]),
        list.map(({ level }) => level),
        (_p, _n, q, row) => verandaUV(q ? 1.05 : -1.05, list[row]!.sample),
      );
    rail([
      seat(9.258, 0, 0.237),
      seat(9.229, 0.311, 0.699),
      seat(9.183, 0.442, 0.897),
      seat(9.199, 0.491, 0.743, 0.467),
    ]);
    rail([seat(9.199, 0.491, 0.785, 6.031), seat(9.696, 0.474, 0.245, 5.602)]);
    rail([
      seat(9.686, 0.47, 0.297, 0.521),
      seat(9.761, 0.989, 0.929),
      seat(9.809, 1.058, 0.786, 1.084),
      seat(9.93, 1.046, 0.388, 1.103),
    ]);
  }
}
function soffit(frame: Frame, height: number) {
  function strip(a: number, b: number, y: number, tint: Tone, shade: number, lit = false) {
    frame.face(
      lit ? frame.paint.salon : frame.paint.ivory,
      out,
      [
        [-5.21, y, a],
        [6.051, y, a],
        [6.051, y, b],
        [-5.21, y, b],
      ],
      shade,
      tint,
      lit ? softbox : undefined,
    );
  }
  strip(-9.956, 9.956, height - 0.03, timber, 0.196);
  for (const [a, b] of apertures) {
    const n = b - a > 6 ? 7 : 3;
    const step = (b - a) / n;
    for (let i = 0; i < n; i++) {
      const start = a + i * step + 0.018;
      strip(
        start,
        start + step - 0.036,
        height - 0.048,
        timber,
        0.355 - 0.047 * Math.cos(i * 2.63),
      );
    }
    for (const x of [a, b]) {
      strip(x - 0.103, x + 0.103, height - 0.088, rubber, 1.09);
      strip(x - 0.042, x + 0.042, height - 0.106, [1, 0.87, 0.71], 1.104, true);
    }
  }
}

function alcove(frame: Frame, height: number) {
  for (const s of [-1, 1]) {
    endLining(frame, s, height);
    const r = s * 4.656;
    for (let j = 0; j < 8; j++) {
      const x = r + s * (j - 3.5) * 0.174;
      frame.face(
        frame.paint.ivory,
        out,
        [
          [x - 0.083, 0.007, -5.94],
          [x - 0.083, 0.007, 8.959],
          [x + 0.083, 0.007, 8.959],
          [x + 0.083, 0.007, -5.94],
        ],
        [0.48, 0.91, 0.99, 0.56],
        timber,
      );
    }
  }
}

export function veranda(frame: Frame, height: number) {
  salon(frame, height);
  alcove(frame, height);
  soffit(frame, height);
  cornice(frame, windowTop(height));
  for (const side of [-1, 1]) cap(frame, side);
}
