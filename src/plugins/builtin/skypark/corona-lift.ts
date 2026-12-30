import { Matrix4, Vector3 } from 'three/webgpu';
import type { Surfaces } from './corona-finishes';
import { type Skin, radial, sweep, tau, tone } from './corona-geometry';
import { type Frame, type Profile, type Station, loft, rail, slab } from './corona-loft';

const segments = 80;
const radius = 1350;
const rotor = 82;
const step = tau / segments;
const throat = 84;
const vaneOffsets = [-66.5, -47.5, -28.5, -9.5, 9.5, 28.5, 47.5, 66.5];
const liftAngle = (7 * tau) / 128;
const centers = [liftAngle, Math.PI - liftAngle, Math.PI + liftAngle, tau - liftAngle];

type Hoop = readonly [halfBeam: number, length: number, height: number, light?: number];
const crown: Hoop[] = [
  [166, 227, -18, 0.48],
  [164, 232, -23, 0.78],
  [161, 235, -25],
  [158, 236, -27],
];
const race: Hoop[] = [
  [158, 236, -27],
  [155, 233, -34],
  [150, 225, -40],
];
const fairing: Hoop[] = [
  [150, 225, -40, 0.62],
  [147, 221, -42],
  [142, 214, -43.4],
  [131, 173, -46.6, 0.92],
  [122, 145, -48.2],
  [112, 121, -49.8],
  [108, 112, -51, 0.73],
];
const foreBed: Hoop[] = [
  [212, 136, -18, 0.38],
  [204, 130, -38, 0.68],
  [194, 126, -45.2],
  [175, 119, -48.3],
  [135, 115, -50.1],
  [116, 113.5, -51.7],
  [108, 112, -51, 0.73],
];
const recess: Hoop[] = [
  [108, 112, -51, 0.62],
  [104, 108, -51, 0.8],
  [102, 104, -49.4, 0.25],
  [99, 100, -49.4, 0.23],
  [96, 96, -50.9, 0.57],
];
const bearing: Hoop[] = [
  [96, 96, -50.9],
  [95, 95, -54],
  [93, 93, -56],
  [91, 91, -57],
  [87, 87, -57],
  [85.6, 85.6, -56.2],
];
const drum: Hoop[] = [
  [85.6, 85.6, -56.2],
  [throat, throat, -53, 0.8],
  [throat, throat, -44, 0.66],
  [87, 87, -40, 0.48],
  [97, 97, -38, 0.27],
  [100, 100, -37, 0.16],
];

function annulus(
  skin: Skin,
  tint: number,
  at: Frame,
  section: Hoop[],
  first = 0,
  count = segments,
) {
  let run = 0;
  const length = section.map(([w, l, h], i) => {
    const prev = section[i - 1];
    if (prev) run += Math.hypot((w - prev[0]) * 0.707, (l - prev[1]) * 0.707, h - prev[2]);
    return run / 36;
  });
  const position = (k: number, a: number) => {
    const [w, l, y] = section[k]!;
    const x = Math.sin(a);
    const z = -Math.cos(a);
    const rect = section === foreBed ? Math.min(1, (w - 108) / 42) : 0;
    const f = rect ? 1 + rect * ((x ** 6 + z ** 6) ** (-1 / 6) - 1) : 1;
    return at(x * w * f, y, z * l * f);
  };
  for (let j = 0; j < section.length - 1; j++) {
    for (let i = first; i <= first + count; i++) {
      const a = i * step;
      for (let k = j; k <= j + 1; k++) {
        const along = position(k, a + 0.001).sub(position(k, a - 0.001));
        const up = position(Math.min(section.length - 1, k + 1), a).sub(
          position(Math.max(0, k - 1), a),
        );
        const normal = along.cross(up).normalize();
        const id = skin.vertex(
          position(k, a),
          normal,
          tone(tint, section[k]![3]),
          i * 0.2,
          length[k]!,
        );
        if (i > first && k === j + 1) skin.strip(id - 3);
      }
    }
  }
}

function ports(s: Surfaces, at: Frame, offset: number) {
  const opening = 9;
  annulus(s.ceramic, 0xc3c6c3, at, race, offset + opening, segments / 2 - 2 * opening);
  const aperture: Hoop[] = [
    [158, 236, -27],
    [155, 230, -27.8],
    [140, 201, -28, 0.25],
    [121, 155, -28, 0.11],
  ];
  const sill: Hoop[] = [
    [121, 155, -37, 0.11],
    [139, 199, -38, 0.39],
    [149, 221, -39],
    [150, 225, -40],
  ];
  annulus(s.alloy, 0x999891, at, aperture, offset - opening, opening * 2);
  annulus(s.alloy, 0x86898b, at, sill, offset - opening, opening * 2);
  for (let i = -opening; i <= opening; i += 2) {
    const a = (i + offset) * step;
    const x = Math.sin(a),
      z = -Math.cos(a);
    const splitter: Frame = (u, h, v) =>
      at(153 * x - u * Math.cos(a) + v * x, h, z * 229 - u * x - v * Math.cos(a));
    const w = i === opening || i === -opening ? 3.2 : 1.1;
    loft(
      s.alloy,
      0x7a7c7e,
      [
        [-63, 0, w * 1.34, -25.8, -39.3],
        [-9, 0, w, -25.5, -40.9],
        [0, 0, w * 0.43, -27.1, -39.2],
      ],
      splitter,
      slab,
    );
  }
}

function tie(s: Surfaces, at: Frame, sideSign: number) {
  const side: Frame = (x, y, z) => at(sideSign * x * 0.928, y, z * sideSign);
  loft(
    s.ceramic,
    0xe0e0d8,
    [
      [-217, 135, 18, -18, -27],
      [-185, 153, 23, -18, -42],
      [-119, 169, 24, -17, -51],
      [-49, 172, 26, -17, -54],
      [86, 154, 25, -17, -50],
      [163, 130, 23, -18, -39],
      [194, 122, 14, -18, -25],
    ],
    side,
  );
  loft(
    s.alloy,
    0x8c8980,
    [
      [-189, 151, 8, -33, -43],
      [-117, 169, 9, -41, -51.8],
      [-49, 172, 9, -44, -55],
      [84, 154, 9, -41, -50.8],
      [165, 130, 7, -34, -38],
    ],
    side,
    slab,
  );
  for (const sign of [-1, 1]) {
    const knee: Frame = (x, y, z) => side(sign * x, y, z * sign);
    loft(
      s.paint,
      0xb5b4ac,
      [
        [-4, sign * 91, 6, -41, -51],
        [9, sign * 99, 11, -36, -53],
        [44, sign * 119, 14, -32, -54],
        [90, sign * 147, 9, -31, -49],
        [112, sign * 161, 8, -28, -44],
      ],
      knee,
      slab,
    );
  }
}

const pivotHeight = -60.55;
const journalX = (z: number) => Math.sqrt(85 ** 2 - z ** 2);
const endClearance = 4.25;
const barrel: Profile = Array.from({ length: 14 }, (_, i) => {
  const a = (tau * i) / 14;
  return [Math.sin(a), (1 + Math.cos(a)) / 2];
});

function vaneMounts(s: Surfaces, at: Frame) {
  annulus(s.alloy, 0x807968, at, [
    [91, 91, -56.8],
    [90.55, 90.55, -60.81],
    [90.27, 90.27, -61.15],
  ]);
  annulus(s.paint, 0xd3cec1, at, [
    [90.27, 90.27, -61.15],
    [90, 90, -62.34],
    [89.5, 89.5, -62.65],
    [85.77, 85.77, -62.65],
    [85.34, 85.34, -62.42],
  ]);
  annulus(s.alloy, 0x77858a, at, [
    [85.34, 85.34, -62.42],
    [85, 85, -61.76],
    [85, 85, -56.2],
  ]);
  for (let i = 0; i < 20; i++) {
    const a = step * 4 * i;
    const point = (x: number, r: number) =>
      at(Math.sin(a) * r + Math.cos(a) * x, -62.68, -Math.cos(a) * r + Math.sin(a) * x);
    s.alloy.face(0x655c51, [
      point(-0.087, 89.47),
      point(0.087, 89.47),
      point(0.087, 85.79),
      point(-0.087, 85.79),
    ]);
    for (const sign of [-1, 1]) {
      s.alloy.face(
        0x5d605c,
        Array.from({ length: 8 }, (_, j) =>
          point(
            sign * 1.14 + 0.32 * Math.sin((j * tau) / 8),
            87.63 + 0.32 * Math.cos((j * tau) / 8),
          ),
        ),
      );
    }
  }
  const center = at(0, 0, 0);
  for (const sign of [-1, 1]) {
    const points: Frame = (x, y, z) =>
      center.clone().set(center.x + sign * x, y, center.z + sign * z);
    for (const z of vaneOffsets) {
      const x = journalX(z);
      const pivot: Frame = (u, y, d) => points(x + d, y, z - u);
      const seat = (d: number, r: number): Station => [d, 0, r, pivotHeight + r, pivotHeight - r];
      rail(s.paint, 0xa09f98, points, x + 2.25, -58.44, z, 5.86, 5.45, 5.38);
      loft(
        s.alloy,
        0xd7ccb4,
        [seat(-endClearance - 0.16, 0.84), seat(-3.88, 1.01), seat(-1, 1.01)],
        pivot,
        barrel,
      );
      loft(s.carbon, 0x293845, [seat(-3.52, 1.13), seat(-2.64, 1.13)], pivot, barrel);
      loft(
        s.alloy,
        0xb39368,
        [seat(-2.7, 1.41), seat(-2.36, 1.74), seat(-2.12, 1.74), seat(-1.79, 1.53)],
        pivot,
        barrel,
      );
      loft(
        s.paint,
        0x9da6ac,
        [seat(-1.82, 1.67), seat(-1.38, 2.1), seat(0.3, 2.2), seat(2.72, 1.56)],
        pivot,
        barrel,
      );
    }
  }
}

export function exitVanes() {
  const mounts: Matrix4[] = [];
  for (const angle of centers) {
    const centre = radial(angle, radius, pivotHeight);
    for (const z of vaneOffsets) {
      const span = (journalX(z) - endClearance) * 2;
      mounts.push(
        new Matrix4().makeScale(span, 1, 1).setPosition(centre.x, centre.y, centre.z + z),
      );
    }
  }
  return mounts;
}

function service(s: Surfaces, at: Frame, fore: boolean) {
  for (const sign of [-1, 1]) {
    const seat: Frame = (x, y, z) => at(sign * x, y, sign * z);
    if (!fore) {
      loft(
        s.alloy,
        0xaca99f,
        [
          [122, 0, 21, -45, -50.1],
          [139, 0, 30, -41, -52.8],
          [186, 0, 38, -38, -48.4],
          [202, 0, 33, -34, -43.7],
        ],
        seat,
        slab,
      );
      loft(
        s.carbon,
        0x222e37,
        [
          [134, 0, 21, -44, -52.8],
          [144, 0, 24, -42, -53.1],
          [185, 0, 31, -40, -49.1],
        ],
        seat,
        slab,
      );
      for (let j = 0; j < 9; j++) {
        const z = 139 + 5.2 * j,
          y = -53.63 + 0.49 * j;
        loft(
          s.alloy,
          j === 0 ? 0xcdb58d : 0x9da8ae,
          [
            [z - 1.25, 0, 23 + j * 0.77, y + 2.8, y + 1.8],
            [z + 0.27, 0, 23 + j * 0.77, y + 1.8, y - 0.18],
            [z + 1.09, 0, 23 + j * 0.77, y + 0.01, y - 0.47],
          ],
          seat,
          slab,
        );
      }
    }
    for (const x of [-1, 1]) {
      const shoulder: Frame = (u, y, v) => seat(x * u, y, x * v);
      const z = sign * 47;

      loft(
        s.ceramic,
        0xc6c3b8,
        [
          [-34, 104, 5, -43, -48.7],
          [-21, 107, 9, -40, -51.3],
          [-8, 111, 14, -39, -54.5],
          [0, 114, 15, -36, -55.4],
          [9, 119, 15, -35, -55],
          [23, 132, 13, -34, -52.9],
          [47, 149, 10, -29, -46.6],
          [62, 156, 4, -25, -38.6],
        ],
        (u, h, v) => shoulder(u, h, v + z),
      );
      const socket = { offset: shoulder(113, 0, z), smooth: true, u: 0.6, v: 0.15 };
      sweep(
        s.alloy,
        0xaba696,
        [
          [7, -53.4],
          [6.46, -55.6],
          [5.89, -56.29],
          [5.28, -56.46],
          [4.92, -56.46],
        ],
        0,
        tau,
        28,
        socket,
      );
      sweep(
        s.carbon,
        0x27333c,
        [
          [4.92, -56.46],
          [4.81, -56.69],
          [4.38, -56.72],
          [4.23, -56.51],
        ],
        0,
        tau,
        28,
        socket,
      );
      sweep(
        s.alloy,
        0xe0ceb2,
        [
          [4.23, -56.51],
          [4.05, -56.59],
          [3.81, -56.4],
        ],
        0,
        tau,
        28,
        socket,
      );
      s.lit.face(
        tone(0xffefda, 1.36),
        Array.from({ length: 28 }, (_, i) =>
          radial((i * tau) / 28, 3.81, -56.4).add(socket.offset),
        ),
      );
    }
  }
}

export function liftBanks(s: Surfaces) {
  return centers.map((angle) => {
    const at: Frame = (x, y, z) => radial(angle, radius - z, y, x);
    const lamps = [
      at(112, -60.1, 47),
      at(112, -60.1, -47),
      at(-112, -60.1, 47),
      at(-112, -60.1, -47),
    ];
    for (const surface of [s.alloy, s.paint, s.ceramic, s.carbon]) surface.lamps = lamps;
    const fore = Math.cos(angle) > 0;
    if (fore) annulus(s.ceramic, 0xc3c6c4, at, foreBed);
    else {
      annulus(s.carbon, 0x2d3a45, at, crown);
      for (const port of [0, segments / 2]) ports(s, at, port);
      annulus(s.ceramic, 0xd6d4ca, at, fairing);
    }
    annulus(s.paint, 0x777b7c, at, recess);
    annulus(s.alloy, 0xbab7aa, at, bearing);
    annulus(s.carbon, 0x3c454a, at, drum);
    annulus(s.carbon, 0x21303b, at, [
      [99, 99, -27, 0.33],
      [86, 86, -29, 0.52],
      [73, 73, -30, 0.75],
      [28, 28, -29, 0.35],
      [12, 12, -32, 0.26],
    ]);
    annulus(s.alloy, 0x525b64, at, [
      [12, 12, -22, 0.5],
      [13, 13, -36],
      [15, 15, -41],
    ]);
    annulus(s.alloy, 0x988d78, at, [
      [15, 15, -41],
      [14.4, 14.4, -41.45],
      [10.31, 10.31, -41.45],
      [10.31, 10.31, -40],
    ]);
    if (!fore) for (const side of [-1, 1]) tie(s, at, side);
    vaneMounts(s, at);
    service(s, at, fore);
    for (const surface of [s.alloy, s.paint, s.ceramic, s.carbon]) surface.lamps = [];
    return new Matrix4()
      .makeRotationX(-Math.PI / 2)
      .scale(new Vector3(rotor / 22.8, rotor / 22.8, 0.745))
      .setPosition(radial(angle, radius, -4));
  });
}
