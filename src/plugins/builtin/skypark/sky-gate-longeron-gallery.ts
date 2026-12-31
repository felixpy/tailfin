import { type Works, ivory, porcelain, ink, slate, trim, lerp, span } from './sky-gate-works';
import { bays, cap, length, point, run, spring } from './sky-gate-longeron-frame';
import { downlight, hatchPlate } from './sky-gate-longeron-field';
import type { Point } from './spec';

type Section = readonly (readonly [number, number, number])[];
type Finish = Parameters<Works['skin']>[0];
type At = (t: number, x: number, h: number) => Point;

const hatches = span(1.5, bays - 1.5, bays - 3).map((n) => n / bays);

function flanges(w: Works, side: number, at: At) {
  function extrude(
    finish: Finish,
    profile: Section,
    stations: readonly number[] = run,
    zone: number = hatchPlate.wall,
  ) {
    const edge = profile.map((_, i) => i);
    const sample = (t: number, j: number) => at(t, profile[j]![0], profile[j]![1]);
    const v = w.course(edge, (i) => sample(0.5, i));
    w.skin(
      finish,
      (_, j) => profile[j]![2],
      stations,
      edge,
      sample,
      (t, i) => (finish === 'hatch' ? [zone, profile[i]![1]] : [length * t, v(i)]),
      side > 0,
    );
  }
  extrude('plate', [
    [0, -24, slate],
    [57, -24, slate],
    [69.1, -16, trim],
    [68.2, -3, trim],
    [66.15, -0.3, slate],
    [65.75, 0.7, trim],
    [65.5, 0.82, porcelain],
  ]);
  extrude('plate', [
    [65.5, 0.82, trim],
    [65, 0.82, trim],
    [64.7, 0.82, slate],
    [64.62, 0.82, ink],
    [64.52, 0.82, ink],
    [64.45, 0.82, slate],
    [60, 0.82, slate],
    [59.92, 0.82, ink],
    [59.81, 0.82, ink],
  ]);
  extrude(
    'hatch',
    [
      [59.81, 0.82, 0x7d756a],
      [59.73, 0.82, 0xd5b97c],
      [59.67, 0.82, 0xd5b97c],
      [59.62, 0.82, 0x908878],
      [57.69, 0.82, 0xb7a386],
      [56.27, 0.82, 0x938474],
      [56, 0.82, ink],
    ],
    run,
    hatchPlate.pavement,
  );
  const cut = 0.76 / length;
  let start = 0;
  for (const stop of [...hatches.map((t) => t - cut), 1]) {
    const stations = [start, ...run.filter((t) => t > start && t < stop), stop];
    extrude(
      'hatch',
      [
        [56, 0.82, slate],
        [56.05, 0.87, trim],
        [56.05, 1.025, trim],
        [56, 1.055, ink],
      ],
      stations,
      hatchPlate.frame,
    );
    extrude(
      'hatch',
      [
        [56, 1.055, 0x625746],
        [56, 2.15, 0x8d8173],
        [56, 3.27, 0xad9a83],
      ],
      stations,
    );
    start = stop + 2 * cut;
  }
  extrude('hatch', [
    [56, 3.27, 0xad9a83],
    [56, 3.64, 0xc1a87c],
    [56, 4.5, 0xa28f70],
    [56, 5.3, ink],
  ]);
  extrude('alloy', [
    [56, 5.3, ink],
    [58, 5.3, trim],
    [58.2, 5.5, ivory],
    [58.2, 6.2, porcelain],
    [58, 6.34, trim],
    [53, 6.34, trim],
    [52.7, 6.64, ink],
    [52, 6.64, ink],
  ]);
  extrude('light', [
    [57.72, 5.3, 0xffc675],
    [57.97, 5.25, 0xffd595],
    [58.1, 5.4, 0xffd590],
  ]);
  extrude('rooms', [
    [52, 6.64, porcelain],
    [52, 14.44, porcelain],
  ]);
  extrude('alloy', [
    [52, 14.44, ink],
    [52.6, 14.44, slate],
    [53, 14.73, trim],
    [55.7, 14.73, trim],
    [55.8, 15.02, porcelain],
    [55.7, 15.38, porcelain],
    [53, 15.9, slate],
    [53, 19.5, slate],
    [55, 19.64, trim],
    [55, 20.28, slate],
    [53, 20.51, ink],
    [53, 23.6, slate],
  ]);
  extrude('light', [
    [56.7, 24.0625, 0xb7814a],
    [56.94, 24.025, 0xd1a26c],
    [57, 24.1, 0xd69d5b],
  ]);
  extrude('plate', [
    [53, 23.6, ink],
    [57, 24.1, slate],
    [58, 24.8, trim],
    [58, 27.2, porcelain],
    [57, 28.2, ivory],
    [0, 28.2, trim],
  ]);
  extrude('alloy', [
    [65.5, 0.82, trim],
    [65.5, 1, ink],
    [65.23, 1, trim],
    [65.23, 0.82, slate],
  ]);
  extrude('crystal', [
    [65.35, 0.99, 0xb5d9d9],
    [65.35, 1.94, 0xb5d9d9],
  ]);
  extrude('alloy', [
    [65.4, 1.91, slate],
    [65.4, 1.96, trim],
    [65.375, 1.986, ivory],
    [65.33, 1.986, ivory],
    [65.3, 1.96, trim],
    [65.3, 1.91, slate],
  ]);
  for (const [h, r] of [
    [4.06, 0.125],
    [4.42, 0.16],
    [4.85, 0.17],
    [16.92, 0.63],
    [18.54, 0.66],
  ] as const) {
    const x = h > 10 ? 54.2 : 56.4;
    extrude(
      'alloy',
      span(0, Math.PI * 2, 8).map(
        (a) => [x + Math.cos(a) * r, h + Math.sin(a) * r, h > 10 ? 0x827c70 : 0xbeb2a1] as const,
      ),
    );
  }
}

function access(w: Works, side: number, at: At, t: number) {
  const local = (x: number, h: number, z: number) => at(t + z / length, x, h);
  const part = (
    finish: Finish,
    color: number,
    x: number,
    h: number,
    z: number,
    width: number,
    height: number,
    depth: number,
  ) => {
    w.block(finish, color, ...local(x, h, z), width, height, depth);
  };
  const surround = [
    [55.915, 0.893, ink],
    [56.066, 0.881, trim],
    [56.085, 0.83, ivory],
    [56.065, 0.755, porcelain],
    [55.822, 0.684, trim],
    [55.79, 0.643, ink],
  ] as const;
  const contour = (u: number, x: number, b: number, a: number, h: number, bevel: number) => {
    const z = [bevel - b, b - bevel, b, b, b - bevel, bevel - b, -b, -b][u % 8]!;
    const y = [-a, -a, bevel - a, a - bevel, a, a, a - bevel, bevel - a][u % 8]!;
    return local(x, y + h, z);
  };
  const station = local(0, 0, 0)[2];
  const receive = (
    zone: number,
    tint: Parameters<Works['skin']>[1],
    us: readonly number[],
    vs: readonly number[],
    sample: (u: number, v: number) => Point,
    flip = side > 0,
  ) =>
    w.skin(
      'hatch',
      tint,
      us,
      vs,
      sample,
      (u, v) => {
        const [, y, z] = sample(u, v);
        return [zone, y - spring(t + (z - station) / length)];
      },
      flip,
    );
  const path = span(0, 8, 8);
  receive(
    hatchPlate.frame,
    (_, i) => surround[i]![2],
    path,
    surround.map((_, i) => i),
    (u, v) => {
      const [x, b] = surround[v]!;
      return contour(u, x, b, b + 0.465, 2.04, 0.102);
    },
  );

  const leaf = [
    [55.79, 0.643, ink],
    [55.79, 0.627, ink],
    [55.824, 0.62, trim],
    [55.824, 0.609, 0x7c898c],
  ] as const;
  const bezel = [
    [55.824, 0.356, slate],
    [55.851, 0.35, ink],
    [55.882, 0.335, 0xb4bab6],
    [55.882, 0.31, trim],
    [55.856, 0.289, slate],
    [55.846, 0.278, ink],
  ] as const;
  const aperture = (u: number, i: number) => {
    const [x, b] = bezel[i]!;
    return contour(u, x, b, b - 0.072, 2.39, b * 0.23);
  };
  const seam = (u: number, i: number) => {
    const [x, b] = leaf[i]!;
    return contour(u, x, b, b + 0.465, 2.04, 0.102);
  };
  receive(hatchPlate.leaf, (_, i) => leaf[i]![2], path, [0, 1, 2, 3], seam);
  receive(
    hatchPlate.leaf,
    (_, i) => (i ? 0x85969b : 0x75848a),
    path,
    [0, 1],
    (u, i) => (i ? aperture(u, 0) : seam(u, 3)),
  );
  for (const band of [
    [0, 1],
    [1, 2, 3],
    [3, 4, 5],
  ])
    receive(hatchPlate.frame, (_, i) => bezel[i]![2], path, band, aperture);
  receive(
    hatchPlate.pane,
    (u, i) => (i ? 0x233d48 : u >= 3 && u <= 6 ? 0x385563 : 0x142632),
    path,
    [0, 1],
    (u, i) => (i ? local(55.846, 2.39, 0) : aperture(u, 5)),
  );
  const cover = (x: number, h: number, z: number, a: number, b: number, tint: number) => {
    const corner = (u: number, i: number) => {
      const dx = i === 0 ? 55.822 : x;
      const bevel = i === 1 ? 0.005 : 0;
      return local(
        dx,
        h + (u === 2 || u === 3 ? a - bevel : bevel - a),
        z + (u === 1 || u === 2 ? b - bevel : bevel - b),
      );
    };
    receive(hatchPlate.frame, (_, i) => (i === 0 ? ink : trim), [0, 1, 2, 3, 4], [0, 1], corner);
    receive(hatchPlate.leaf, tint, [-1, 1], [-1, 1], (u, v) =>
      local(x, h + v * (a - 0.005), z + u * (b - 0.005)),
    );
  };
  cover(55.836, 1.1095, 0, 0.0775, 0.56, 0x4d5961);
  cover(55.857, 1.859, 0.467, 0.2205, 0.052, 0x24303b);
  w.quad(
    'light',
    0x76c4a8,
    local(55.858, 2.028, 0.434),
    local(55.858, 2.039, 0.434),
    local(55.858, 2.039, 0.5),
    local(55.858, 2.028, 0.5),
  );
  const elbow = 0.041;
  const fillet = elbow * (1 - Math.SQRT1_2);
  const grip = [
    [55.846, 1.701, 0],
    [55.977 - elbow, 1.701, 0],
    [55.977 - fillet, 1.701 + fillet, Math.PI / 4],
    [55.977, 1.701 + elbow, Math.PI / 2],
    [55.977, 1.965 - elbow, Math.PI / 2],
    [55.977 - fillet, 1.965 - fillet, (3 * Math.PI) / 4],
    [55.977 - elbow, 1.965, Math.PI],
    [55.846, 1.965, Math.PI],
  ] as const;
  const seamAngle = Math.PI * (0.5 + 1 / 7);
  receive(
    hatchPlate.grip,
    (_, i) => (i === 0 || i === grip.length - 1 ? slate : porcelain),
    span(seamAngle, seamAngle + 2 * Math.PI, 7),
    grip.map((_, i) => i),
    (a, i) => {
      const [x, h, angle] = grip[i]!;
      const r = 0.018 * Math.sin(a);
      return local(x - r * Math.sin(angle), h + r * Math.cos(angle), 0.467 + 0.018 * Math.cos(a));
    },
  );
  for (const h of [1.41, 2.69])
    receive(
      hatchPlate.frame,
      (_, i) => (i === 0 || i === 3 ? slate : trim),
      span(0, 2 * Math.PI, 6),
      [0, 1, 2, 3],
      (a, i) => {
        const r = i === 0 || i === 3 ? 0 : 0.033;
        return local(
          55.825 + Math.cos(a) * r,
          h + (i < 2 ? -0.07 : 0.07),
          -0.627 + Math.sin(a) * r,
        );
      },
    );
  part('alloy', slate, 56.171, 3.446, 0, 0.38, 0.126, 1.795);
  part(
    'light',
    0xffdc97,
    56 + downlight.x,
    downlight.y + 0.017,
    0,
    0.108,
    0.034,
    2 * downlight.half,
  );
  const ledge = [
    [55.77, 0.936, slate],
    [56.048, 0.936, trim],
    [56.052, 0.936, ink],
    [56.101, 0.936, ink],
    [56.106, 0.936, trim],
    [56.127, 0.936, trim],
    [56.204, 0.8955, trim],
    [56.209, 0.891, slate],
    [56.232, 0.879, slate],
    [56.237, 0.878, trim],
    [56.334, 0.827, trim],
    [56.334, 0.787, slate],
  ] as const;
  for (const band of [
    [0, 1, 2, 3, 4, 5],
    [5, 6, 7, 8, 9, 10],
    [10, 11],
  ])
    receive(
      hatchPlate.sill,
      (_, i) => ledge[i]![2],
      [-0.765, 0.765],
      band,
      (z, i) => local(ledge[i]![0], ledge[i]![1], z),
      side < 0,
    );
  for (const edge of [-0.765, 0.765])
    w.quad(
      'trim',
      slate,
      local(56.05, 0.816, edge),
      local(56.05, 0.936, edge),
      local(56.127, 0.936, edge),
      local(56.334, 0.816, edge),
    );
}

export function gallery(w: Works, side: number) {
  const at: At = (t, x, h) => point(t, side * x, spring(t) + h);
  flanges(w, side, at);
  for (const t of hatches) access(w, side, at, t);
  for (const s of span(0, 1, bays * 8).slice(6, -5)) {
    for (const [x, d, h, b, half, tint] of [
      [56, 56.65, 3.79, 5.13, 0.09, slate],
      [53, 55.1, 15.85, 19.57, 0.29, slate],
      [52, 53.01, 6.34, 14.75, 0.21, trim],
    ] as const) {
      w.skin(
        'alloy',
        tint,
        [-1, 1],
        x === 52 ? [1, 2] : [0, 1, 2, 3],
        (u, v) => at(s + (u * half) / length, v === 0 || v === 3 ? x - 0.06 : d, v < 2 ? h : b),
        undefined,
        side > 0,
      );
      for (const dir of [-1, 1]) {
        const u = s + (dir * half) / length;
        w.quad('alloy', tint, at(u, x - 0.06, h), at(u, d, h), at(u, d, b), at(u, x - 0.06, b));
      }
    }
    for (let j = 0; j < 5; j++) {
      const p = s + j / (bays * 40);
      w.quad(
        'alloy',
        trim,
        at(p - 0.03 / length, 65.38, 0.95),
        at(p + 0.03 / length, 65.38, 0.95),
        at(p + 0.03 / length, 65.38, 1.95),
        at(p - 0.03 / length, 65.38, 1.95),
      );
    }
  }
  const level = (t: number) => lerp(spring(t) + 28.2, cap(t) - 52, 0.44);
  const sill = [
    [24, -5, ink],
    [36, -5, trim],
    [36, -3.85, porcelain],
    [33, -3.5, slate],
    [33, 3.5, slate],
    [36, 3.85, trim],
    [36, 5, ivory],
    [24, 5, trim],
    [24, -5, slate],
  ] as const;
  w.skin(
    'alloy',
    (_, i) => sill[i]![2],
    run,
    sill.map((_, i) => i),
    (t, i) => point(t, side * sill[i]![0], level(t) + sill[i]![1]),
    (t, i) => [length * t, i],
    side > 0,
  );
  for (let i = 1; i < bays; i++) {
    const t = i / bays;
    const floor = at(t, 29, 27.3);
    const ceiling = point(t, side * 29, cap(t) - 49);
    const stanchion = [
      [-7, 2.4, slate],
      [-5, 4.5, trim],
      [-3.9, 5, porcelain],
      [-2.8, 4.7, trim],
      [-2.5, 3.9, ink],
      [2.5, 3.9, ink],
      [2.8, 4.7, trim],
      [3.9, 5, porcelain],
      [5, 4.5, trim],
      [7, 2.4, slate],
      [7, -4, slate],
      [-7, -4, slate],
      [-7, 2.4, slate],
    ] as const;
    w.skin(
      'alloy',
      (u) => stanchion[u]![2],
      stanchion.map((_, j) => j),
      [0, 0.04, 0.13, 0.86, 0.96, 1],
      (u, v) => {
        const [dz, dx] = stanchion[u]!;
        const flare = v === 0 || v === 1 ? 1.62 : v === 0.04 || v === 0.96 ? 1.21 : 1;
        const p = t + (flare * dz) / length;
        return point(p, side * (29 + dx * flare), lerp(spring(p) + 27.3, cap(p) - 49, v));
      },
      undefined,
      side > 0,
    );
    for (const dir of [-1, 1]) {
      const end = t + (dir * 0.5) / bays;
      w.beam('alloy', slate, i % 2 ? ceiling : floor, point(end, side * 29, level(end)), 5.5, 6.5);
    }
    if (side > 0) w.beam('alloy', slate, point(t, -30, level(t)), point(t, 30, level(t)), 6, 7);
  }
}
