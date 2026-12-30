import * as T from 'three/webgpu';

const { PI, sin, cos, abs, exp } = Math;
const turn = 2 * PI;
const cream = 2;
type Point = readonly [number, number, number];

export class Skin {
  readonly position: number[] = [];
  readonly uv: number[] = [];
  readonly coat: number[] = [];
  readonly index: number[] = [];

  add([x, y, z]: Point, u: number, v: number, color: number, ao = 1, rough = 0.205) {
    const value = Math.round(255 * ao);
    this.position.push(x, y, z);
    this.uv.push(u, v);
    this.coat.push(
      color === 0 ? value : 0,
      color === 1 ? value : 0,
      color === cream ? value : 0,
      Math.round(255 * rough),
    );
    return this.position.length / 3 - 1;
  }

  grid(columns: number, rows: number, at: (u: number, v: number) => void, cap = false) {
    for (let j = 0; j <= rows; j++) {
      if (cap && j === rows) {
        const centre = this.position.length / 3;
        at(0.5, 1);
        for (let i = centre - columns - 1; i < centre - 1; i++) this.index.push(i, i + 1, centre);
        return;
      }
      for (let i = 0; i <= columns; i++) {
        at(i / columns, j / rows);
        if (i && j) {
          const c = this.position.length / 3 - 1,
            a = c - columns - 2;
          this.index.push(a, a + 1, c, a, c, c - 1);
        }
      }
    }
  }

  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.position, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('coat', new T.Uint8BufferAttribute(this.coat, 4, true));
    g.setIndex(this.index);
    g.computeVertexNormals();
    return g;
  }
}

function valve(skin: Skin, x: number, y: number, z: number) {
  const profile = [
    [0.018, -0.0027, 0.57],
    [0.0179, 0, 0.7],
    [0.0173, 0.0005, 0.94],
    [0.0154, 0.00055, 0.87],
    [0.0146, 0.00036, 0.58],
    [0.0138, 0.0006, 0.89],
    [0.012, 0.00068, 0.73],
    [0.0095, 0.001, 0.45],
    [0.0084, 0.0044, 0.64],
    [0.0088, 0.0048, 0.36],
    [0.0098, 0.0054, 0.62],
    [0.0098, 0.0065, 0.86],
    [0.009, 0.007, 0.99],
    [0.006, 0.0071, 0.85],
    [0.0052, 0.0067, 0.59],
    [0, 0.0068, 0.91],
  ] as const;
  skin.grid(
    32,
    profile.length - 1,
    (u, v) => {
      const [r, h, ao] = profile[Math.round(v * (profile.length - 1))]!;
      const dx = r * sin(turn * u),
        dz = r * cos(turn * u);
      const bend = x === 0 ? 0 : 2.92 * (dx * sin(PI / 12) + dz * cos(PI / 12)) ** 2;
      skin.add([x + dx, y + h - bend, z + dz], dx, dz, cream, ao, 0.238);
    },
    true,
  );
  const fold = [
    [-0.013, 0.0002],
    [-0.015, 0.0012],
    [-0.0155, 0.0042],
    [-0.0142, 0.0065],
    [-0.012, 0.0067],
    [-0.008, 0.006],
  ] as const;
  for (const tab of [false, true]) {
    const rows = tab ? 5 : fold.length - 1;
    skin.grid(10, rows, (u, v) => {
      const [run, h] = tab
        ? [0.007 + v * 0.013, 0.006 + 0.0021 * v * v]
        : fold[Math.round(v * rows)]!;
      const w = tab ? 0.005 * Math.sqrt(1 - Math.max(0, v * 2.48 - 1.48) ** 2) : 0.003;
      skin.add(
        [x + run, y + h + 0.0008 * cos(turn * u), z + w * sin(turn * u)],
        0.02 * u,
        0.017 * v,
        cream,
        0.73 + 0.205 * cos(turn * u),
        0.295,
      );
    });
  }
}

const seamSamples = [0, 0.012, 0.027, 0.066, 0.128, 0.214, 0.306, 0.402, 0.5];
const columns = 2 * (seamSamples.length - 1);

function seam(column: number) {
  const edge = Math.min(column, 1 - column);
  const d = seamSamples[Math.round(edge * columns)]!;
  const u = column > 0.5 ? 1 - d : d;
  const joint = exp(-31 * d);
  const bead = exp(-(((d - 0.012) * 109) ** 2));
  const gather = 0.00185 * sin(u * PI) - 0.00262 * joint + 0.00065 * bead;
  return { u, gather, joint, shade: 1 - 0.24 * joint + 0.05 * bead };
}

function grip(skin: Skin, sign: number) {
  const at = (s: number, h: number, x: number): Point => {
    const a = s / 0.338 + PI / 2;
    const r = 0.338 + x;
    return [sign * r * sin(a), h + 0.104 - 2.9 * x * x, sign * r * cos(a)];
  };
  for (const end of [-1, 1]) {
    const shoe = [
      [1, -0.004, 0.41],
      [0.99, 0.001, 0.7],
      [0.91, 0.002, 1],
      [0.8, 0.002, 0.64],
      [0.69, 0.0025, 0.91],
      [0, 0.003, 0.65],
    ] as const;
    skin.grid(
      22,
      shoe.length - 1,
      (u, v) => {
        const [r, h, ao] = shoe[Math.round(v * (shoe.length - 1))]!;
        const a = turn * u;
        skin.add(
          at(end * 0.066 + r * 0.025 * sin(a), h, r * 0.027 * cos(a)),
          r * 0.025 * sin(a),
          r * 0.027 * cos(a),
          cream,
          ao,
          0.269,
        );
      },
      true,
    );
  }
  const side: Point[] = [
    [0.074, 0, 0.018],
    [0.074, 0.009, 0.017],
    [0.071, 0.023, 0.014],
    [0.065, 0.033, 0.013],
    [0.057, 0.037, 0.012],
    [0.049, 0.038, 0.012],
    [0.048, 0.038, 0.012],
  ];
  const path = side.map(([s, h, w]): Point => [-s, h, w]);
  for (let i = -10; i <= 10; i++) path.push([i * 0.0045, 0.038, i % 2 ? 0.0116 : 0.0124]);
  path.push(...side.toReversed());
  skin.grid(12, path.length - 1, (u, v) => {
    const i = Math.round(v * (path.length - 1));
    const [s, h, w] = path[i]!;
    const prev = path[Math.max(0, i - 1)]!,
      next = path[Math.min(path.length - 1, i + 1)]!;
    const tilt = Math.atan2(next[1] - prev[1], next[0] - prev[0]);
    const d = 0.0063 * cos(turn * u);
    const high = h + d * cos(tilt);
    const light = 0.66 + 0.31 * T.MathUtils.smoothstep(high, 0, 0.034);
    skin.add(
      at(s - d * sin(tilt), high, w * sin(turn * u)),
      0.054 * u,
      v * 0.193,
      abs(s) < 0.049 ? 0 : cream,
      light,
      0.315,
    );
  });
}

export function ring(handles = false) {
  const skin = new Skin();
  const quarter = [0, 0.002, 0.006, 0.019, 0.044, 0.07, 0.1, 0.13, 0.16, 0.19, 0.22, 0.25];
  const top = quarter.concat(
    quarter
      .slice(0, -1)
      .toReversed()
      .map((t) => 0.5 - t),
  );
  const cross = top.concat(top.slice(1).map((t) => t + 0.5));
  if (handles) cross.push(0.045, 0.079, 0.08, 0.091, 0.092, 0.097, 0.098);
  cross.sort((a, b) => a - b);
  for (let i = 0; i < 12; i++) {
    skin.grid(columns, cross.length - 1, (column, row) => {
      const { u, gather, joint, shade } = seam(column);
      const v = cross[Math.round(row * (cross.length - 1))]!;
      const b = turn * v;
      const a = ((i + u) * turn) / 12 + (handles ? 0 : 0.067 * cos(b));
      const pinch = exp(-abs(sin(b)) * 7);
      const pucker = sin(51 * a + 2 * sin(11 * a + 3 * b)) + 0.54 * sin(76 * a - 3 * b);
      const fold = 0.00128 * pucker * pinch + 0.00081 * sin(13 * b + 3 * a) * joint;
      const flange = exp(-abs(sin(b)) * 83);
      const bulge = gather + fold;
      const r = 0.338 + (0.1285 + bulge + 0.0019 * flange) * cos(b);
      const h = (0.1033 + bulge) * sin(b);
      const ao = shade * (1 - 0.11 * pinch) * (1 - 0.24 * Math.max(0, -cos(b)));
      const stripe = v >= 0.045 && v <= 0.079 ? cream : v >= 0.092 && v <= 0.097 ? 1 : 0;
      skin.add(
        [sin(a) * r, h, cos(a) * r],
        (i + u) * 0.18,
        v * 0.72,
        handles ? stripe : i % 3 === 2 ? cream : 0,
        ao,
        0.202 + 0.05 * pinch,
      );
    });
  }
  const a = PI / 12;
  valve(skin, 0.338 * sin(a), 0.10524, 0.338 * cos(a));
  if (handles) for (const s of [-1, 1]) grip(skin, s);
  return skin.geometry();
}

export function ball() {
  const skin = new Skin();
  const polar = Math.asin(0.031 / 0.195);
  const height = 0.195 * cos(polar);
  for (let i = 0; i < 6; i++) {
    skin.grid(columns, 36, (column, v) => {
      const { u, gather, joint, shade } = seam(column);
      const a = ((i + u) * turn) / 6,
        b = (v - 0.5) * (PI - polar * 2);
      const crown = Math.min(v, 1 - v);
      const fold =
        sin(14 * b + 8 * a) * joint * 0.00069 +
        0.00136 * exp(-crown * 22) * sin(24 * a + cos(8 * b));
      const r =
        0.195 +
        T.MathUtils.smoothstep(crown, 0, 0.049) * (gather - 0.00185 + fold) * Math.sqrt(cos(b));
      skin.add(
        [r * cos(b) * sin(a), r * sin(b), r * cos(b) * cos(a)],
        (i + u) * 0.2,
        v * 0.56,
        i % 2 ? cream : i === 2 ? 1 : 0,
        shade,
      );
    });
  }
  const patch = [
    [0.031, 0, 0.69],
    [0.0305, 0.0006, 0.94],
    [0.029, 0.00077, 1],
    [0.027, 0.00069, 0.69],
    [0.026, 0.001, 0.95],
    [0.019, 0.00161, 0.99],
    [0, 0.0018, 1],
  ] as const;
  for (const sign of [1, -1]) {
    skin.grid(
      6 * columns,
      patch.length - 1,
      (column, v) => {
        const part = Math.min(5, Math.floor(column * 6));
        const u = (part + seam(column * 6 - part).u) / 6;
        const [r, h, ao] = patch[Math.round(v * (patch.length - 1))]!;
        skin.add(
          [r * sin(sign * turn * u), sign * (height + h), r * cos(turn * u)],
          r * sin(sign * turn * u),
          r * cos(turn * u),
          cream,
          ao,
          0.242,
        );
      },
      true,
    );
  }
  valve(skin, 0, height + 0.0019, 0);
  return skin.geometry();
}
