import {
  champagne,
  graphite,
  node,
  porcelain,
  rubber,
  titanium,
  white,
  type Envelope,
  type Finish,
} from './promenade-envelope';

const center = 90.52;
const radius = 1.4;
type Rim = readonly [arc: number, x: number, z: number];

function cap(sign: number) {
  return Array.from({ length: 11 }, (_, i): Rim => {
    const t = (Math.PI * i) / 10;
    return [sign === 1 ? 10 : 5, sign * Math.sin(t), sign * Math.cos(t)];
  });
}

function ring([arc, x, z]: Rim, span: number, height: number, shade = 1, light = 0) {
  return node(arc + (x * 0.93 * span) / radius, center + span * z, height, shade, light);
}

function surrounds(b: Envelope) {
  const inside = 5.1,
    top = 5.98;
  const lo = center - radius,
    hi = center + radius;
  for (const [a, c] of [
    [0, 4],
    [11, 15],
  ] as const) {
    b.sweep(
      porcelain,
      [
        [hi, inside, 0.94],
        [lo, inside],
      ],
      a,
      c,
    );
    b.sweep(
      white,
      [
        [lo, top, 0.9, -1],
        [hi, top, 0.91, -1],
      ],
      a,
      c,
    );
  }
  const left = cap(-1),
    right = cap(1);
  for (const arc of [left, right]) {
    const d = arc === left ? 4 : 11;
    for (const up of [true, false]) {
      const h = up ? top : inside;
      const light = up ? -1 : 0;
      const end = (p: Rim) => node(d, center + p[2] * radius, h, up ? 0.93 : 1, light);
      b.shell.flat(
        up ? white : porcelain,
        [
          end(arc[0]!),
          ...arc.map((p) => ring(p, radius, h, up ? 0.86 : 0.96, light)),
          end(arc.at(-1)!),
        ],
        up,
      );
    }
  }

  const line = (side: number) =>
    Array.from({ length: 4 }, (_, i): Rim => [side === 1 ? 6 + i : 9 - i, 0, side]);
  const path = [...left, ...line(1), ...right, ...line(-1), left[0]!];
  type Fold = readonly [radius: number, height: number, shade: number, light?: number];
  const lip = (stock: Finish, ...section: Fold[]) => {
    for (let j = 1; j < section.length; j++) {
      b.shell.run(
        stock,
        path.map((p) => [ring(p, ...section[j - 1]!), ring(p, ...section[j]!)]),
      );
    }
  };
  lip(
    porcelain,
    [radius, inside, 0.96],
    [1.334, 5.119, 1],
    [1.281, 5.178, 0.93],
    [1.216, 5.324, 0.71],
  );
  lip(champagne, [1.216, 5.324, 0.78], [1.184, 5.347, 1], [1.183, 5.393, 0.86]);
  lip(graphite, [1.183, 5.393, 0.76], [1.195, 5.418, 0.42], [1.195, 5.481, 0.65]);
  lip(rubber, [1.195, 5.481, 0.64], [1.163, 5.507, 0.74], [1.163, 5.572, 0.62, -1]);
  lip(graphite, [1.163, 5.572, 0.51, -1], [1.232, 5.601, 0.7, -1], [1.232, 5.806, 0.92, -1]);
  lip(titanium, [1.232, 5.806, 0.93, -1], [1.31, 5.952, 0.88, -1], [radius, top, 0.86, -1]);
}

function tie(b: Envelope, d: number) {
  const stations = [
    [-0.052, 5.55],
    [-0.052, 5.432],
    [-0.036, 5.413],
    [0.036, 5.413],
    [0.052, 5.432],
    [0.052, 5.55],
    [-0.052, 5.55],
  ] as const;
  for (let i = 1; i < stations.length; i++) {
    const p = stations[i - 1]!,
      q = stations[i]!;
    b.shell.run(
      i === 3 ? champagne : graphite,
      [-1.213, -0.808, -0.405, 0, 0.405, 0.808, 1.213].map((r) => {
        const dip = 0.078 * (1 - (r / 1.213) ** 2);
        return [node(d + p[0], center + r, p[1] - dip), node(d + q[0], center + r, q[1] - dip)];
      }),
    );
  }
}

export function clerestory(b: Envelope) {
  surrounds(b);
  for (const d of [6, 9]) tie(b, d);
  for (const sign of [-1, 1]) {
    const position = (d: number, r: number) => node(d, center + sign * r, 5.534).p;
    b.glass.pane(
      [4, 5, 6, 7, 8, 9, 10, 11].map((d) => {
        const u = Math.min(d - 4, 11 - d) - 0.22;
        const a = [position(d, 0), u, 1.163] as const;
        const c = [position(d, 1.215), u, -0.052] as const;
        return sign === 1 ? [a, c] : [c, a];
      }),
    );
  }
}
