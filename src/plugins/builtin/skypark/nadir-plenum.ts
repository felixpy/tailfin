import { Vector3 } from 'three/webgpu';
import { polar, type Frame } from './nadir-frame';
import { orbit, sector } from './nadir-lift';

function exhaust(frame: Frame, a: number) {
  const p = frame.paint;
  const center = polar(a, [orbit, 0]);
  const rim = { center, steps: 144 };
  frame.skin(
    p.iron,
    [
      [155, 724, 0.55],
      [155, 714],
      [158, 711],
      [161, 712],
      [164, 724],
    ],
    rim,
  );
  frame.skin(
    p.silver,
    [
      [156.3, 712.48],
      [157.94, 710.81],
      [159.92, 711.07],
      [161.44, 712.57],
    ],
    rim,
  );
  frame.skin(
    p.slate,
    [
      [24.4, 727],
      [24, 714],
      [23.95, 711],
      [25, 709.4],
      [26.9, 709.87],
      [27.38, 713],
      [27.38, 725],
    ],
    { center, steps: 48, tiles: 5, courses: 0.52 },
  );
  frame.skin(
    p.vermilion,
    [
      [24.2, 710.39],
      [25, 709.26],
      [26.5, 709.56],
      [27, 710.11],
    ],
    { center, steps: 48 },
  );
  frame.skin(
    p.iron,
    [
      [9.9, 709.58],
      [10.27, 709.47],
      [12.24, 710.27],
      [13.03, 713.32],
    ],
    { center, steps: 48 },
  );

  for (let vane = -12; vane < 12; vane++) {
    const depth = (vane + 0.5) * 13;
    const span = Math.abs(depth) < 26 ? [-1, 1] : [0];
    for (const side of span) {
      function row(dz: number, rise: number) {
        const z = depth + dz;
        const outer = Math.sqrt(157.6 ** 2 - z * z);
        const hub = side ? Math.sqrt(26.16 ** 2 - z * z) : 0;
        const edges = [side === 1 ? hub : -outer, side === -1 ? -hub : outer];
        return edges.map((x) => new Vector3(center.x + x, 717 + rise, center.z + z));
      }
      const floor = [row(5.84, 3.44), row(4.97, 2.39), row(-3.6, -2.86), row(-5.13, -3.38)];
      const rear = [row(-5.41, -2.12), row(3.93, 3.96), row(5.14, 4.19)];
      frame.ribbon(p.iron, floor, [0.54, 0.98, 1, 0.89]);
      frame.ribbon(
        p.silver,
        [floor[3]!, row(-5.84, -3.27), row(-5.92, -2.84), rear[0]!],
        [0.83, 1, 0.89, 0.55],
      );
      frame.ribbon(p.slate, [...rear, floor[0]!], [0.52, 0.54, 0.67, 0.58]);
    }
  }
}

export function plenum(frame: Frame, a: number) {
  const p = frame.paint;
  exhaust(frame, a);
  const options = { angle: a, arc: sector, steps: 112 };
  frame.skin(
    p.dark,
    [
      [103, 890],
      [104, 906],
      [98, 944],
      [98, 967],
    ],
    { ...options, steps: 48 },
  );
  for (const y of [945.9, 949.75, 956.66, 960.33]) {
    frame.skin(
      p.iron,
      [
        [777, y - 1.67, 0.19],
        [793.03, y - 0.883, 0.431],
        [794.43, y - 0.34, 0.756],
        [794.41, y + 0.174, 0.948],
        [791.01, y + 0.381, 0.751],
        [776.97, y - 0.76, 0.238],
      ],
      { angle: a, arc: sector, steps: 64 },
    );
  }
  for (let i = 0; i < 40; i++) {
    const b = a + sector * ((i + 0.5) / 40 - 0.5);
    const primary = i % 5 === 0;
    const w = primary ? 6.8 : 3.1;
    frame.loft(p.iron, b, [
      [773, 890, 1.48 * w, 27],
      [780, 935, 1.31 * w, 24],
      [784, 946, w, 19],
      [782, 956, w, 21],
      [779, 968, 1.4 * w, 28],
    ]);
    if (primary) {
      frame.loft(p.slate, b, [
        [783, 949, w + 0.37, 21.4],
        [782, 954, w + 0.43, 22.25],
      ]);
      frame.box(p.warm, b, [793.57, 951.7], 3.2, 0.47, 0.55);
    }
  }
  frame.skin(
    p.iron,
    [
      [751, 959],
      [775, 962],
      [798, 966],
      [798, 971],
    ],
    options,
  );
  frame.skin(
    p.iron,
    [
      [773, 890],
      [778, 925],
      [794, 934],
      [805, 939],
      [789, 941],
      [773, 934],
      [758, 908],
      [745, 890],
    ],
    options,
  );
}
