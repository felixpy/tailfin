import { partition } from './nadir-fittings';
import { polar, type Frame, type Station } from './nadir-frame';

export function cradle(frame: Frame, bay: number, lo: number, hi: number) {
  const p = frame.paint;
  const span = { angle: 0, arc: bay * 4, steps: 8 };
  frame.skin(
    p.slate,
    [
      [882, lo, 0.246],
      [898.51, lo, 0.412],
      [899.16, lo + 0.399, 0.742],
      [899.16, lo + 0.864, 0.936],
      [897.32, 828.91, 0.764],
      [897.32, 837.45, 0.613],
      [899.16, hi - 1.07, 0.71],
      [899.16, hi - 0.31, 0.91],
      [898.42, hi, 0.737],
      [882, hi, 0.235],
    ],
    span,
  );
  for (const side of [-1, 1]) {
    const right = side > 0;
    const margin = side * (bay * 2 - 0.36 / 898);
    partition(frame, margin, 881.97, 898.92, lo + 0.08, hi - 0.03, 0.638, 0, p.iron);
    const edge = (y: number, x: number, r: number): Station => [r, y, x * side];
    const face = (material: typeof p.iron | typeof p.slate, vertices: Station[], tint = 1) =>
      frame.face(material, 0, right ? vertices : vertices.toReversed(), tint);
    const pier = (y: number, r: number, x: number) =>
      [
        edge(y, x - 0.91, r - 2.66),
        edge(y, x - 0.91, r - 0.211),
        edge(y, x - 0.767, r),
        edge(y, x + 0.273, r),
        edge(y, x + 0.398, r - 0.186),
        edge(y, x + 0.398, r - 2.66),
      ].map((v) => polar(0, v));
    const courses = [
      pier(lo, 898.53, 29.58),
      pier(lo + 0.54, 899.26, 29.59),
      pier(829.3, 898.64, 29.58),
      pier(837.41, 898.64, 29.58),
      pier(hi - 0.48, 899.26, 29.59),
      pier(hi, 898.46, 29.58),
    ];
    frame.ribbon(
      p.ivory,
      right ? courses : courses.map((row) => row.toReversed()),
      [0.56, 0.926, 0.91, 0.865, 0.801, 0.424],
    );
    const seam = (
      material: typeof p.iron | typeof p.slate,
      points: [number, number][],
      r: number,
    ) => {
      face(
        material,
        points.map(([x, y]) => edge(y, x, r)),
      );
    };
    seam(
      p.iron,
      [
        [19.76, 827.91],
        [17.978, 829.748],
        [17.978, 837.53],
        [19.81, 839.27],
        [28.19, 839.27],
        [28.19, 827.91],
      ],
      897.88,
    );
    seam(
      p.dark,
      [
        [20.148, 828.34],
        [18.35, 830.061],
        [18.35, 837.224],
        [20.218, 838.848],
        [27.67, 838.848],
        [27.67, 828.34],
      ],
      898.018,
    );
    for (let i = 0; i < 12; i++) {
      const y = 828.61 + i * 0.834;
      const inner = 18.594 + Math.max(0, 830.167 - y, y - 836.743) * 0.941;
      const blade = (
        [
          [897.997, y + 0.494],
          [898.578, y],
          [898.592, y - 0.091],
          [897.978, y + 0.241],
        ] as const
      ).map(([r, rise]) => {
        const row = [polar(0, edge(rise, inner, r)), polar(0, edge(rise, 27.45, r))];
        return right ? row.toReversed() : row;
      });
      frame.ribbon(p.slate, blade, [0.612, 0.807, 0.556, 0.292]);
    }
    for (const x of [21.04, 25.276])
      frame.box(p.iron, 0, [898.266, 833.53, x * side], 0.123, 10.44, 0.723);
  }
}
