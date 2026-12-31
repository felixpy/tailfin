import { alcove, interiorDeck, joinery, privacyScreen, salonWall, verandaUV } from './nadir-salon';
import { polar, type Frame } from './nadir-frame';
import { parapet, partition, seat, table } from './nadir-fittings';
import { cabinLamp, pairedLamps } from './nadir-suite-light';

export const storey = 3.8;

export function residence(
  frame: Frame,
  angle: number,
  radius: number,
  arc: number,
  base: number,
  levels: number,
  suite: number,
) {
  const p = frame.paint;
  const span = { angle, arc, steps: Math.ceil(arc / 0.05) };
  const rear = radius - 7.54;
  const glass = radius - 1.68;
  const front = radius + 0.18;
  const roof = base + storey * levels;
  frame.skin(
    p.iron,
    [
      [rear, base, 0.21],
      [rear, roof, 0.48],
    ],
    span,
  );
  const interior = radius > 800;
  if (!interior)
    frame.skin(
      p.glazing,
      [
        [glass, base],
        [glass, roof],
      ],
      span,
    );
  const aperture = (h: number) =>
    [-1, 1].map((side) => polar(angle + (arc * side) / 2, [glass, h]));
  const halfPane = glass * Math.sin(arc * 0.5);
  partition(frame, angle - arc / 2, rear, front, base, roof, 0.23);
  for (let i = -1; i <= 1; i++) {
    const b = angle + (arc * i) / 4;
    frame.skin(
      i === 0 ? p.ivory : p.silver,
      [
        [glass + 0.035, base],
        [glass + 0.035, roof],
      ],
      { angle: b, arc: (i === 0 ? 0.145 : 0.082) / glass, steps: 1 },
    );
  }
  function floor(y: number, main: boolean) {
    frame.skin(
      main ? p.ivory : p.slate,
      [
        [rear, y - 0.31, 0.23],
        [front, y - 0.31, 0.61],
        [front + 0.1, y - 0.23, 0.95],
        [front + 0.1, y, 0.82],
        [rear, y, 0.31],
      ],
      span,
    );
  }
  for (let level = 0; level < levels;) {
    const id = suite * 7 + level * 5;
    const lounge = level + 1 < levels && (id % 4 === 0 || (levels > 2 && id % 3 === 2));
    const left = cabinLamp(id + 5, lounge);
    const right = cabinLamp(id + 13, lounge);
    const y = base + level * storey;
    level += lounge ? 2 : 1;
    const t = base + level * storey;
    const ceiling = t - 0.31;
    if (interior) {
      const lamps = pairedLamps(left, right, lounge);
      const window = (lo: number, hi: number) =>
        frame.ribbon(p.glazing, [aperture(lo), aperture(hi)], [1, 1], (at, _n, i) => [
          i ? halfPane : -halfPane,
          -8 - (at.y - y),
          lamps,
        ]);
      window(y, lounge ? y + storey - 0.381 : t);
      if (lounge) window(y + storey, t);
    }
    floor(t, lounge || level === levels);
    if (lounge) {
      frame.skin(
        p.iron,
        [
          [glass - 0.22, y + storey - 0.381],
          [glass + 0.088, y + storey - 0.375],
          [glass + 0.088, y + storey - 0.266],
          [glass - 0.07, y + storey - 0.249],
        ],
        span,
      );
    } else {
      partition(frame, angle, rear, front - 0.11, y, ceiling, 0.127);
    }
    parapet(frame, span, front - 0.14, y);
    const side = id % 2 === 0 ? 1 : -1;
    const glassWidth = glass * arc;
    const seatX = glassWidth * 0.24 * side;
    if (interior) {
      const across = (r: number) =>
        [-1, 1].map((q) => polar(angle + q * arc * 0.5, [r, y + 0.004]));
      interiorDeck(frame, across(glass + 0.01), across(rear), glassWidth, 0, 1.165);
      if (lounge) {
        const lift = y + storey;
        const brow = glass - 0.064;
        frame.skin(
          p.ivory,
          [
            [rear, lift - 0.381, 0.34],
            [brow, lift - 0.381, 0.729],
            [brow + 0.064, lift - 0.263, 0.86],
            [brow + 0.064, lift, 0.93],
            [rear, lift, 0.22],
          ],
          span,
        );
        const shade = (r: number) =>
          [-1, 1].map((q) => polar(angle + q * arc * 0.5, [r, lift + 0.005]));
        interiorDeck(frame, shade(glass), shade(rear), glassWidth, 0, 1.17);
        partition(frame, angle, rear, front - 0.106, y, ceiling, 0.163, 0, p.iron);
      }
    }
    for (const sign of [-1, 1]) {
      const { light, sleeping, power, cool } = sign < 0 ? left : right;
      if (interior) {
        const inner = glass - 0.047;
        const x = sign * (lounge ? 0.094 : 0.079);
        const cheek = (h: number) =>
          (sign < 0 ? [rear + 0.296, inner] : [inner, rear + 0.296]).map((r) =>
            polar(angle, [r, h, x]),
          );
        salonWall(
          frame,
          cheek(y + 0.005),
          cheek(lounge ? y + storey - 0.381 : ceiling),
          suite + level + (sign < 0 ? 3 : 7),
          sleeping ? 0.369 : 0.683,
        );
      }
      const room = {
        angle: angle + sign * arc * 0.251,
        arc: arc * (interior ? 0.482 : 0.387),
        steps: 1,
      };
      const lining = (h: number) =>
        [-1, 1].map((q) => polar(room.angle + q * room.arc * 0.5, [rear + 0.3, h]));
      salonWall(frame, lining(y + 0.012), lining(ceiling - 0.72), light, power * 1.218);
      const layer = light * 13 + level * 9 + sign * 7;
      if (sleeping || layer % 5 === 0 || (lounge && (layer % 3 === 0 || sign !== side))) {
        const near = angle + sign * (arc * 0.487);
        const width = arc * (sleeping ? 0.341 + 0.036 * (layer % 4) : 0.05 + 0.021 * (layer % 5));
        const far = near - sign * width;
        const hem = (height: number) =>
          [Math.min(near, far), Math.max(near, far)].map((a) => polar(a, [glass - 0.376, height]));
        const split = interior && lounge;
        privacyScreen(
          frame,
          hem(y + 0.074),
          hem((split ? y + storey - 0.381 : ceiling) - 0.061),
          layer,
          sleeping ? 0.266 : 0.526,
        );
        if (split)
          privacyScreen(frame, hem(y + storey + 0.074), hem(ceiling - 0.061), layer + 2, 0.477);
      }
      const a = angle + sign * arc * 0.5;
      const x = sign < 0 ? 0.124 : -0.124;
      const edge = (h: number) =>
        (sign < 0 ? [glass - 0.47, rear + 0.34] : [rear + 0.34, glass - 0.47]).map((r) =>
          polar(a, [r, h, x]),
        );
      if (lounge || (!sleeping && layer % 3 !== 2))
        salonWall(frame, edge(y + 0.01), edge(ceiling - 0.43), layer + 2, power * 0.895);
      if (interior && (sleeping || sign === side)) {
        const study = (reach: number, rise: number, half: number) =>
          [-1, 1].map((q) => polar(room.angle, [rear + 0.47 + reach, y + rise, q * half]));
        const slot = [0, 1, 3, 5][(suite + layer + level) % 4]!;
        joinery(frame, study, slot, 2.982, power * 0.883, 1.724, 2);
        if (lounge) {
          const upper = (d: number, h: number, w: number) => study(d, h + storey, w);
          joinery(frame, upper, slot === 5 ? 3 : 5, 3.21, power * 0.792, 1.809, 2);
        }
      }
      if (sleeping) continue;
      if (sign !== side && interior) {
        const origin = rear + 0.43;
        const cut = (reach: number, rise: number, half: number) =>
          [-1, 1].map((q) => polar(room.angle, [origin + reach, y + rise, half * q]));
        const design = layer + suite * 3 + (suite % 2 === 0 ? 1 : 0) + Math.floor(suite / 12);
        alcove(frame, cut, design, ceiling - y, power * 1.014 + 0.516, true);
        const fullHeight = lounge ? storey - 0.378 : ceiling - y;
        const wardrobe = (h: number) => {
          const cheek = (w: number, d: number) => cut(d, h, w)[sign === -1 ? 0 : 1]!;
          const casing = [cheek(2.003, 0), cheek(2.003, 1.06), cheek(3.633, 1.06)];
          return sign < 0 ? casing.toReversed() : casing;
        };
        frame.ribbon(
          p.salon,
          [wardrobe(0), wardrobe(fullHeight)],
          [0.429 * power, 1.247 * power],
          (_p, _n, i, j) => verandaUV(i === 1 ? -0.799 : 0.791, j ? 5.258 : 2.781),
        );
        if (design % 6 === 4 || design % 6 === 2) {
          const service = (h: number) => {
            const cheek = (w: number, d: number) => cut(d, h, w)[sign === -1 ? 1 : 0]!;
            const casing = [cheek(2.004, 0.016), cheek(2.004, 2.773), cheek(3.532, 2.773)];
            return sign > 0 ? casing.toReversed() : casing;
          };
          frame.ribbon(
            p.salon,
            [service(0), service(fullHeight)],
            [0.394 * power, power],
            (_p, _n, i, j) => verandaUV(i === 1 ? -0.799 : 0.791, j ? 5.29 : 2.81),
          );
        }
        if (lounge) {
          const high = (d: number, h: number, w: number) => cut(d, h + storey, w);
          joinery(frame, high, design % 3 === 0 ? 0 : 1, 3.29, power * 1.118, 1.906, 2);
        }
      }
      frame.skin(
        cool ? p.cool : p.warm,
        [
          [rear + 0.3, ceiling - 0.72, power * 0.43],
          [rear + 0.56, ceiling - 0.17, power],
          [rear + 2.06, ceiling - 0.12, 0.067],
        ],
        room,
      );
      frame.skin(
        p.warm,
        [
          [glass - 0.97, ceiling - 0.115, 1.26],
          [glass - 1.11, ceiling - 0.115, 0.92],
        ],
        room,
      );
    }
    const post = seatX - side * 1.89;
    const jamb = rear + 0.77;
    partition(frame, angle, rear, rear + 0.76, y, ceiling, 1.68, post, p.iron);
    frame.face(
      p.dark,
      angle,
      [
        [jamb, y, post - 0.61],
        [jamb, y + 2.31, post - 0.61],
        [jamb, y + 2.31, post + 0.61],
        [jamb, y, post + 0.61],
      ],
      0.91,
    );
    frame.face(
      p.warm,
      angle,
      [
        [jamb, y + 2.39, post - 0.29],
        [jamb, y + 2.46, post - 0.29],
        [jamb, y + 2.46, post + 0.29],
        [jamb, y + 2.39, post + 0.29],
      ],
      0.66,
    );
    if (id % 3 === 1) {
      seat(frame, angle, [glass - 1.67, y, seatX], 2.61);
      table(frame, angle, [glass - 0.87, y, seatX + side * 0.79]);
    }
    if (id % 4 === 0 && y > base && id % 3 !== 0) {
      seat(frame, angle, [glass + 0.657, y, -seatX], 2.216);
    } else if (id % 4 === 0) {
      for (const s of [-1, 1]) seat(frame, angle, [glass + 0.62, y, -seatX + s * 0.77], 0.59);
      table(frame, angle, [glass + 0.87, y, -seatX]);
    }
  }
}
