import type { VehiclePose } from '@/plugins/sdk';
import { Frame } from './nadir-frame';
import type { ShipContext } from './spec';

export function sensor(ctx: ShipContext, body: Frame) {
  const p = body.paint;
  const head = new Frame(ctx, p);
  head.skin(
    p.slate,
    [
      [20, -52, 0.72],
      [22, -51, 0.85],
      [23, -48],
      [23.5, -34],
      [25, -28],
      [28, -22],
      [31, -16],
      [33, -8],
      [34, 0],
      [32, 9],
      [28, 17],
      [21, 23],
      [13, 27],
      [0, 28.8],
    ],
    { steps: 64, tiles: 6, courses: 5 },
  );
  head.skin(
    p.iron,
    [
      [17, -36, 0.06],
      [17, -46, 0.17],
      [17.33, -53, 0.42],
      [18, -55, 0.7],
      [19, -55, 1],
      [21, -54],
      [22, -52],
      [22, -49],
    ],
    { steps: 64 },
  );
  for (const y of [-49, -46, -43, -40])
    head.skin(
      p.iron,
      [
        [17.4, y + 0.4, 0.08],
        [16.11, y, 0.24],
        [17.35, y - 0.56, 0.39],
      ],
      { steps: 48 },
    );
  head.skin(
    p.glass,
    [
      [0, -39],
      [3, -38.95],
      [7, -38.6],
      [12, -37.9],
      [17.32, -36.8],
    ],
    { steps: 64 },
  );
  head.band(p.iron, 24.1, -34, 3, 4, 64);
  head.band(p.iron, 34.3, 0, 5, 4, 64);
  head.skin(
    p.slate,
    [
      [21.88, -52.58, 0.33],
      [22.31, -52.19],
      [22.612, -51.62],
      [22.65, -50.07],
      [22.09, -49.99, 0.61],
    ],
    { steps: 64, tiles: 4, courses: 0.14 },
  );
  head.skin(
    p.iron,
    [
      [25.15, -27.81],
      [25.74, -27.63],
      [26.22, -26.44],
      [25.42, -26.07],
    ],
    { steps: 64 },
  );
  for (const s of [-1, 1]) {
    const a = (s * Math.PI) / 2;
    body.strut(p.slate, a, [35.16, -1139], [39.23, -1139], 8.734);
    body.strut(p.silver, a, [35.09, -1139], [35.93, -1139], 8.965);
  }
  for (let j = 0; j < 16; j++) {
    const a = (j * Math.PI) / 8;
    head.box(p.iron, a, [22.59, -51.22], 0.674, 1.27, 0.531);
  }
  const root = head.assemble();
  root.name = 'Stabilised nadir telescope';
  root.position.y = -1139;
  for (const s of [-1, 1])
    body.strut(p.iron, (s * Math.PI) / 2, [32, root.position.y], [43, root.position.y], 7.3);
  return {
    root,
    aim({ pitchRad, bankRightRad }: VehiclePose) {
      root.rotation.set(-pitchRad, 0, bankRightRad, 'ZXY');
    },
  };
}
