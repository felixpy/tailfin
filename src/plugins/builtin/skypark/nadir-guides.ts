import { polar, type Frame } from './nadir-frame';

type Course = readonly (readonly [radius: number, height: number])[];

export function guides(frame: Frame, a: number, contour: Course) {
  const p = frame.paint;
  const bay = { angle: a, arc: 0.184, steps: 6, courses: 28 };
  frame.skin(
    p.pressureGlass,
    contour.map(([r, y]) => [r + 0.48, y]),
    bay,
  );
  frame.skin(
    p.dark,
    contour.map(([r, y]) => [r - 1.36, y, 0.24]),
    { ...bay, steps: 3 },
  );
  for (const side of [-1, 1]) {
    for (const offset of [0.021, 0.057]) {
      const angle = a + side * offset;
      frame.ribbon(
        p.iron,
        contour.map(([r, y]) => [
          polar(angle, [r - 0.89, y, -0.11]),
          polar(angle, [r - 0.164, y, -0.083]),
          polar(angle, [r - 0.164, y, 0.083]),
          polar(angle, [r - 0.89, y, 0.11]),
        ]),
        [],
        (point, _, i) => [i / 10, point.y / 38, i === 0 || i === 3 ? 0.17 : 0.68],
      );
    }
  }
  for (let j = 1; j < contour.length; j++) {
    const [r, y] = contour[j]!;
    const [r0, y0] = contour[j - 1]!;
    const n = Math.ceil((y - y0) / 11);
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const x = r0 + (r - r0) * t;
      const h = y0 + (y - y0) * t;
      if (Math.abs(h + 367) < 23 || Math.abs(h + 91) < 10 || Math.abs(h + 695) < 7 || h < -955)
        continue;
      const half = x * 0.087;
      const lip = (d: number, dy: number) => [-half, half].map((u) => polar(a, [x + d, h + dy, u]));
      frame.ribbon(
        p.iron,
        [lip(0.34, -0.103), lip(0.76, -0.086), lip(0.76, 0.086), lip(0.34, 0.103)],
        [0.39, 0.83, 1, 0.65],
      );
      frame.face(
        p.iron,
        a,
        [
          [x - 0.78, h - 0.62, -half],
          [x - 0.78, h + 0.2, -half],
          [x - 0.78, h + 0.2, half],
          [x - 0.78, h - 0.62, half],
        ],
        [0.19, 0.51, 0.51, 0.19],
      );
      if ((k + 2 * j) % 4 !== 1) continue;
      const lamp = (k + j) % 3 === 0 ? p.cool : p.warm;
      const left = (k + j) % 2 === 0 ? -0.87 : -0.46;
      frame.face(
        lamp,
        a,
        [
          [x - 0.69, h - 0.53, left],
          [x - 0.69, h - 0.265, left],
          [x - 0.69, h - 0.265, left + 1.31],
          [x - 0.69, h - 0.53, left + 1.31],
        ],
        0.51,
      );
    }
  }
}

export function clamps(frame: Frame, r: number, y: number, span: number) {
  const p = frame.paint;
  const lip = r + 6.24;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    for (const side of [-1, 1]) {
      const b = a + side * 0.107;
      frame.loft(
        p.iron,
        b,
        [
          [r + 1.45, y - span - 2, 1.12, 0.98],
          [r + 2.24, y - span - 0.79, 1.49, 1.25],
          [r + 3.14, y - span + 1.16, 1.99, 1.89],
          [r + 5.31, y - 3.06, 2.17, 1.62],
          [r + 5.78, y - 1.93, 2.29, 1.61],
          [r + 5.78, y + 1.72, 2.29, 1.61],
          [r + 5.12, y + 3.89, 2.27, 1.63],
          [r + 2.78, y + span - 0.26, 1.93, 2.19],
          [r + 0.45, y + span + 2, 1.04, 0.95],
        ],
        0,
        0,
        false,
      );
      frame.box(p.silver, b, [lip + 0.336, y - 0.16], 1.15, 3.11, 0.27);
      frame.box(p.iron, b, [lip + 0.466, y - 0.16], 0.84, 2.76, 0.096);
    }
    frame.skin(
      p.iron,
      [
        [lip - 0.71, y - 2.73, 0.61],
        [lip + 0.28, y - 1.62],
        [lip + 0.28, y + 1.46],
        [lip - 0.67, y + 2.41, 0.64],
      ],
      { angle: a, arc: 0.213, steps: 5 },
    );
    const width = lip * 0.107;
    frame.box(p.dark, a, [lip + 0.192, y - 0.11], width, 1.24, 0.33);
    frame.box(p.silver, a, [lip + 0.36, y + 0.506], width + 0.24, 0.102, 0.45);
    frame.box(p.warm, a, [lip + 0.382, y + 0.323], width * 0.39, 0.152, 0.109);
  }
}
