import type { Frame, Station } from './nadir-frame';

type Span = { angle: number; arc: number; steps: number };

export function parapet(frame: Frame, span: Span, r: number, floor: number) {
  const p = frame.paint;
  frame.skin(
    p.glazing,
    [
      [r, floor - 0.02],
      [r, floor + 1.115],
    ],
    span,
  );
  frame.skin(
    p.silver,
    [
      [r - 0.064, floor + 1.065, 0.42],
      [r + 0.073, floor + 1.07, 0.72],
      [r + 0.074, floor + 1.147],
      [r - 0.064, floor + 1.16, 0.82],
    ],
    span,
  );
}

export function partition(
  frame: Frame,
  a: number,
  rear: number,
  front: number,
  floor: number,
  top: number,
  width: number,
  offset = 0,
  finish = frame.paint.ivory,
) {
  const w = width / 2;
  const side = (x: number): Station[] => [
    [front, floor, x + offset],
    [rear, floor, x + offset],
    [rear, top, x + offset],
    [front, top, x + offset],
  ];
  frame.face(finish, a, side(-w), [0.73, 0.38, 0.31, 0.66]);
  frame.face(finish, a, side(w).toReversed(), [0.66, 0.31, 0.38, 0.73]);
  frame.face(
    finish,
    a,
    [
      [front, floor, offset - w],
      [front, top, offset - w],
      [front, top, offset + w],
      [front, floor, offset + w],
    ],
    [0.76, 0.94, 0.94, 0.76],
  );
}

type Tint = readonly [number, number, number];
type Finish = Parameters<Frame['face']>[0];
const cloth: readonly Tint[] = [
  [0.414, 0.552, 0.535],
  [0.702, 0.584, 0.461],
  [0.298, 0.439, 0.464],
  [0.566, 0.367, 0.245],
  [0.708, 0.685, 0.566],
];

export function seat(
  frame: Frame,
  a: number,
  [r, y, x = 0]: Station,
  w: number,
  deck: Finish = frame.paint.slate,
) {
  const p = frame.paint;
  const fabric = cloth[Math.floor(Math.abs(a * 14.1 + y * 0.617)) % cloth.length]!;
  const indoor = deck === p.iron;
  const apron = (u: number, v: number, t: number): Station => [r + u, y + v, x + t];
  function shell(
    finish: Finish,
    width: number,
    front: number,
    rear: number,
    b: number,
    h: number,
    lean: number,
    tint: Tint,
  ) {
    const left = -width / 2,
      right = width / 2;
    const side = (s: number) => [
      apron(front, b, s),
      apron(front + lean, h, s),
      apron(rear + lean, h, s),
      apron(rear, b, s),
    ];
    const l = side(left),
      q = side(right);
    const facing = indoor && finish !== p.dark ? p.warm : finish;
    frame.face(
      facing,
      a,
      [l[0]!, l[1]!, q[1]!, q[0]!],
      facing === p.warm ? [0.076, 0.394, 0.343, 0.057] : [0.463, 1.149, 1.132, 0.46],
      facing === p.warm ? fabric : tint,
    );
    frame.face(finish, a, [l[1]!, l[2]!, q[2]!, q[1]!], [1.11, 0.72, 0.72, 1.11], tint);
    frame.face(finish, a, l.toReversed(), [0.229, 0.547, 0.935, 0.454], tint);
    frame.face(finish, a, q, [0.454, 0.935, 0.547, 0.229], tint);
  }
  const support: Tint = [0.421, 0.327, 0.261];
  const backing: Tint = [0.422, 0.473, 0.476];
  const d = w / 2;
  const gap = w > 1 ? 0.095 : 0.072;
  shell(p.dark, w - 2 * gap, 0.196, -0.192, 0, 0.32, 0, support);
  shell(p.ivory, w, 0.35, -0.27, 0.32, 0.47, 0, fabric);
  shell(p.iron, w, -0.173, -0.302, 0.398, 0.951, -0.092, backing);
  frame.face(
    p.iron,
    a,
    [
      apron(-0.302, 0.398, d),
      apron(-0.394, 0.951, d),
      apron(-0.394, 0.951, -d),
      apron(-0.302, 0.398, -d),
    ],
    0.54,
  );
  frame.face(
    deck,
    a,
    [
      apron(0.191, 0.006, -d + gap),
      apron(0.191, 0.006, d - gap),
      apron(0.625, 0.009, d + 0.107),
      apron(0.625, 0.009, -d - 0.107),
    ],
    [0.025, 0.025, 0.672, 0.672],
  );
}

export function table(frame: Frame, a: number, [r, y, x = 0]: Station) {
  const p = frame.paint;
  const foot: Station[] = [
    [r + 0.0435, y, x - 0.0435],
    [r + 0.0435, y, x + 0.0435],
    [r - 0.0435, y, x + 0.0435],
    [r - 0.0435, y, x - 0.0435],
  ];
  for (let i = 0; i < 4; i++) {
    const q = foot[i]!,
      t = foot[(i + 1) % 4]!;
    frame.face(
      p.silver,
      a,
      [q, [q[0], y + 0.584, q[2]!], [t[0], y + 0.584, t[2]!], t],
      [0.318, 0.711, 0.711, 0.318],
    );
  }
  frame.box(p.ivory, a, [r, y + 0.614, x], 0.52, 0.06, 0.52);
}
