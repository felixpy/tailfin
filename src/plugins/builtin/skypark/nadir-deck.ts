import { Vector3 } from 'three/webgpu';
import { turn, type Frame } from './nadir-frame';
import { aerial } from './nadir-aerial';
import { observation } from './nadir-observation';
import { conservatory, roofLights } from './nadir-skylight';

type Finish = Parameters<Frame['skin']>[0];

const crown = [
  [801, 970],
  [797, 975],
  [784, 981],
  [760, 987],
  [709, 994],
  [620, 1002],
  [521, 1009],
  [417, 1014],
  [284, 1018],
  [132, 1020],
  [0, 1021],
] as const;

function claddingY(x: number, z: number) {
  const r = Math.hypot(x, z);
  for (let i = 1; i < crown.length; i++) {
    const [a, y0] = crown[i - 1]!;
    const [b, y1] = crown[i]!;
    if (r >= b) return y1 + ((r - b) * (y0 - y1)) / (a - b);
  }
  return 1021;
}

function shutters(frame: Frame) {
  const p = frame.paint;
  for (const side of [-1, 1]) {
    function at(t: number, u: number, h: number) {
      const z = t * 472 - 23;
      const centre = 454 - 96 * t * t - 16 * t;
      const span = 59 - 18 * t * t;
      const x = side * centre + u * span;
      return new Vector3(x, claddingY(x, z) + h, z);
    }
    const seam = (m: Finish, section: readonly (readonly [number, number])[], length = 1) => {
      frame.ribbon(
        m,
        Array.from({ length: 101 }, (_, i) => {
          const t = (i / 50 - 1) * length;
          return section.map(([w, h]) => at(t, w, h));
        }),
      );
    };
    seam(p.vermilion, [
      [-1.226, -0.46],
      [-1.162, 2.32],
      [-1.072, 4.21],
      [-0.968, 4.34],
      [-0.94, 1.155],
      [0.94, 1.155],
      [0.968, 4.34],
      [1.072, 4.21],
      [1.162, 2.32],
      [1.226, -0.46],
    ]);
    seam(p.dark, [
      [-0.977, 2.03],
      [-0.5, 2.03],
      [0, 2.03],
      [0.5, 2.03],
      [0.977, 2.03],
    ]);
    for (const d of [-1, 1]) {
      seam(p.silver, [
        [d - 0.019, 4.51],
        [d + 0.019, 4.51],
      ]);
      const cap = [0.941, 0.966, 1, 1.044].map((v, i) =>
        [-1.126, -0.58, 0, 0.58, 1.126].map((u) => at(v * d, u, [2.12, 5.28, 4.46, -0.8][i]!)),
      );
      frame.ribbon(p.red, d < 0 ? cap.toReversed() : cap);
      frame.ribbon(
        p.ivory,
        [d * 0.978 - 0.004, d * 0.978 + 0.004].map((v) =>
          [-1, -0.5, 0, 0.5, 1].map((u) => at(v, u, 5.38)),
        ),
      );
    }
    const count = 64;
    for (let i = 0; i < count; i++) {
      const t = (i * 1.904) / count - 0.952;
      const group = i % 8 === 0;
      const row = (dt: number, h: number) =>
        [-0.96, -0.48, 0, 0.48, 0.96].map((u) => at(t + dt / count, u, h));
      frame.ribbon(
        group ? p.silver : p.iron,
        [
          row(0, 2.34),
          row(0.273, group ? 5.95 : 4.54),
          row(group ? 1.754 : 1.014, group ? 5.23 : 3.775),
        ],
        [0.45, 1, 0.84],
      );
    }
  }
}

function envelope(frame: Frame) {
  const p = frame.paint;
  const options = { steps: 320, tiles: 96, courses: 14 };
  frame.skin(
    p.slate,
    [
      [0, 968, 0.41],
      [670, 968, 0.55],
      [783, 967, 0.81],
      [798, 966],
      [801, 968],
    ],
    options,
  );
  frame.band(p.silver, 802, 969, 4.6, 11, 320);
  frame.skin(p.red, crown, options);
}

function liner(
  frame: Frame,
  z: number,
  w: number,
  l: number,
  y: number,
  h: number,
  finish: Finish,
) {
  const p = frame.paint;
  const at = (u: number, expand: number, height: number) => {
    const a = u * turn;
    const c = Math.cos(a);
    return new Vector3(
      (w + expand) * Math.sin(a) * (1 + 0.16 * c),
      y + height,
      z - (l + expand) * c,
    );
  };
  const wrap = (m: Finish, courses: readonly (readonly [number, number])[]) => {
    frame.ribbon(
      m,
      courses.map(([expand, height]) =>
        Array.from({ length: 193 }, (_, i) => at(i / 192, expand, height)),
      ),
      [],
      (point, _normal, column) => [column * (l > 300 ? 0.3125 : 0.125), (point.y - y) / 32],
    );
  };
  wrap(finish, [
    [35, -39],
    [16, -13],
    [12, -7],
    [11, -3],
    [8, 0],
    [-4, 0],
  ]);
  wrap(p.iron, [
    [9, -3],
    [11, -1],
    [10, 1],
    [0, 1],
  ]);
  const bays = l > 300 ? 192 : 96;
  observation(frame, at, h, bays, l > 300 ? 5 : 3);
  wrap(p.iron, [
    [-8.7, h - 1],
    [0, h - 1],
    [9, h - 1],
    [11, h + 2],
    [10, h + 4],
  ]);
  wrap(finish, [
    [10, h],
    [14, h + 3],
    [13, h + 6],
    [7, h + 10],
    [-5, h + 12],
  ]);
  const top = h + 12;
  wrap(p.slate, [
    [-8, top - 0.16],
    [-8, top + 1.36],
    [-15, top + 1.36],
    [-15, top - 0.1],
  ]);
  wrap(p.silver, [
    [-10, top + 1.398],
    [-11.42, top + 1.398],
  ]);
  for (let i = 0; i < bays; i += 4) {
    const interval = [(i - 0.62) / bays, (i + 0.62) / bays];
    frame.ribbon(
      p.warm,
      [-8.58, -9.27].map((e) => interval.map((a) => at(a, e, top + 1.423))),
    );
  }
  const rows = Array.from({ length: 121 }, (_, i) => {
    const u = i / 240;
    return [at(1 - u, -5, h + 12), at(u, -5, h + 12)];
  });
  frame.ribbon(finish, rows, [], (v, n) => {
    n.set(0, 1, 0);
    return [v.x / 48, v.z / 48];
  });
}

export function deck(frame: Frame) {
  const p = frame.paint;
  envelope(frame);
  shutters(frame);
  liner(frame, 0, 276, 640, 1029, 26, p.white);
  liner(frame, 335, 159, 195, 1080, 16, p.white);
  conservatory(frame);
  roofLights(frame);
  aerial(frame);
}
