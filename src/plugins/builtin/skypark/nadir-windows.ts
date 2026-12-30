import { joinery, privacyScreen, salonWall } from './nadir-salon';
import { polar, turn, type Frame } from './nadir-frame';
import { partition, seat } from './nadir-fittings';

function salon(
  frame: Frame,
  r: number,
  angle: number,
  halfArc: number,
  floor: number,
  ceiling: number,
  id: number,
  lobby: boolean,
) {
  const p = frame.paint;
  const rear = (r - 2.94) * Math.cos(halfArc);
  const half = rear * Math.tan(halfArc);
  const height = ceiling - floor;
  const side = id % 3 === 0 ? -1 : 1;
  const intensity = 0.72 + 0.27 * Math.cos(id * 4.187);
  const occupied = (id % 7 !== 3 && id % 11 !== 5) || lobby;
  const source = id % 9 === 0 ? p.cool : p.warm;
  const strip = (
    m: Parameters<Frame['face']>[0],
    d: number,
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    lower: number,
    upper = lower,
  ) =>
    frame.face(
      m,
      angle,
      [
        [d, y0, x0],
        [d, y1, x0],
        [d, y1, x1],
        [d, y0, x1],
      ],
      [lower, upper, upper, lower],
    );
  strip(p.iron, rear, -half, half, floor, ceiling, occupied ? 0.58 : 0.26);
  if (occupied) {
    const sill = floor + 0.34;
    const end = ceiling - 0.083;
    for (const sign of [-1, 1]) {
      const center = sign * half * 0.51;
      const width = half * (sign === side ? 0.43 : 0.35);
      const block = sign === side && id % 4 === 1;
      if (!block) {
        const lining = (h: number) =>
          [-1, 1].map((q) => polar(angle, [rear + 0.025, h, center + q * width]));
        salonWall(frame, lining(sill), lining(end - 1.06), id * 3 + sign + 1, intensity * 0.528);
        strip(
          source,
          rear + 0.025,
          center - width,
          center + width,
          end - 1.06,
          end,
          0.108 * intensity,
          0.36 * intensity,
        );
        strip(
          source,
          r - 1.29,
          center - 0.77 * width,
          center + 0.77 * width,
          end,
          end + 0.084,
          0.91 * intensity,
        );
      }
      if (block || (id % 5 === 2 && sign === side)) {
        const lo = center - width * (block ? 1.049 : 0.694);
        const hi = center + width * (block ? 1.049 : 0.694);
        const blind = (h: number) => [lo, hi].map((x) => polar(angle, [r - 0.961, h, x]));
        privacyScreen(
          frame,
          blind(floor + 0.06),
          blind(ceiling - 0.115),
          id,
          block ? 0.285 : 0.461,
        );
      }
      if (lobby && !block) {
        if (sign !== side && id % 4 !== 1) {
          const artHeight = Math.min(3.21, end - floor - 1.08, width * 1.517);
          joinery(
            frame,
            (depth, rise, artHalf) =>
              [-1, 1].map((q) =>
                polar(angle, [rear + 0.063 + depth, floor + rise, center + q * artHalf]),
              ),
            id * 5 + 1,
            artHeight,
            intensity * 0.843,
            0.913,
            2,
          );
        }
        const place = center + sign * 0.49;
        const benchWidth = id % 5 === 1 ? 2.103 : 2.81;
        seat(frame, angle, [r - 1.75, floor, place], benchWidth, p.iron);
        frame.box(
          p.iron,
          angle,
          [r - 1.72, floor + 0.254, center - sign * 1.45],
          0.54,
          0.508,
          0.55,
        );
        strip(
          p.warm,
          r - 1.438,
          center - sign * 1.45 - 0.18,
          center - sign * 1.45 + 0.18,
          floor + 0.03,
          floor + 0.18,
          0.641 * intensity,
        );
      }
    }
  }
  const x = side * half * 0.124;
  partition(frame, angle, rear, rear + 0.45, floor, ceiling, 1.06, x, p.iron);
  frame.box(p.dark, angle, [rear + 0.52, floor + height / 2, x], 0.62, height - 0.48, 0.18);
  if (lobby) {
    strip(p.warm, rear + 0.618, x - 0.061, x + 0.061, floor + 0.8, ceiling - 0.7, 0.34 * intensity);
    for (const sign of [-1, 1])
      partition(
        frame,
        angle,
        rear + 0.45,
        rear + 0.59,
        floor,
        ceiling,
        0.07,
        x + sign * 0.44,
        p.silver,
      );
  } else {
    const console = side * half * 0.48;
    frame.box(p.iron, angle, [r - 1.66, floor + 0.48, console], 3.64, 0.96, 0.62);
    frame.box(p.ivory, angle, [r - 1.66, floor + 0.984, console], 3.78, 0.061, 0.65);
  }
}

function storey(
  frame: Frame,
  r: number,
  bottom: number,
  top: number,
  bays: number,
  index: number,
  lobby: boolean,
) {
  const p = frame.paint;
  const glass = r - 0.47,
    back = r - 3.92;
  const floor = bottom + 0.51;
  const ceiling = top - 0.59;
  const steps = bays * 3;
  frame.skin(
    p.iron,
    [
      [r + 0.1, bottom, 0.54],
      [r + 0.1, floor - 0.15, 0.86],
      [glass, floor, 0.65],
      [back, floor, 0.23],
    ],
    { steps },
  );
  frame.skin(
    p.ivory,
    [
      [back, ceiling, 0.39],
      [glass, ceiling, 0.76],
      [r + 0.39, ceiling + 0.18, 0.82],
      [r + 0.41, ceiling + 0.48],
      [r + 0.1, top, 0.81],
    ],
    { steps },
  );
  frame.skin(
    p.glazing,
    [
      [glass, floor - 0.04],
      [glass, ceiling + 0.03],
    ],
    { steps, tiles: bays * 4 },
  );
  if (lobby) {
    const y = floor + (ceiling - floor) * 0.61;
    frame.skin(
      p.iron,
      [
        [glass - 0.16, y - 0.17],
        [r + 0.05, y - 0.072],
        [r + 0.05, y + 0.09],
        [glass - 0.12, y + 0.16],
      ],
      { steps },
    );
  }
  const arc = turn / bays;
  const shift = 11 * index;
  for (let i = 0; i < bays; i++) {
    const room = index * bays + ((i + shift) % bays);
    salon(frame, r, i * arc, arc * 0.5, floor, ceiling, room, lobby);
  }
}

export function galleryWindows(
  frame: Frame,
  r: number,
  low: number,
  high: number,
  bays: number,
  levels: number,
) {
  const p = frame.paint;
  const arc = turn / bays;
  const h = high - low;
  const pitch = h / levels;
  for (let i = 0; i < levels; i++) {
    const y = low + i * pitch;
    storey(frame, r, y, y + pitch * 0.61, bays, 2 * i, true);
    storey(frame, r, y + pitch * 0.61, y + pitch, bays, 2 * i + 1, false);
  }
  for (let i = 0; i < bays; i++) {
    const a = i * arc;
    partition(frame, a + arc / 2, r - 3.715, r - 0.225, low, high, 0.43, 0, p.dark);
    for (let j = -2; j <= 2; j++) {
      const d = j === 0 ? 0.19 : 0.105;
      partition(
        frame,
        a + (arc * j) / 6,
        r - 0.439 - d,
        r - 0.439 + d,
        low,
        high,
        j === 0 ? 0.203 : 0.087,
        0,
        p.iron,
      );
    }
  }
}
