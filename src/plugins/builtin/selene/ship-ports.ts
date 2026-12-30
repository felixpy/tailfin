import { Quaternion } from 'three/webgpu';
import { type Yard, type V, pt, polar, tau, ivory, iron, white } from './ship-fabrication';

export const dockingPad = {
  axis: 1536,
  height: 102,
  station: -9410,
  scale: 0.55,
  lampRadius: 284,
  lampDepth: 363,
  side: 508,
  level: 321,
  depth: 245,
} as const;

const carbon = 0x172129,
  slate = 0x56606a,
  titanium = 0xa6a9aa,
  red = 0xbc5129;

function fixture(y: Yard, origin: V, axis: V, scale: number, make: () => void) {
  const q = new Quaternion().setFromUnitVectors(pt(0, 0, 1), axis.normalize());
  if (axis.y) q.multiply(new Quaternion().setFromAxisAngle(pt(0, 0, 1), Math.PI / 2));
  const surfaces = [y.oxide, y.enamel, y.alloy, y.lit, y.blanket];
  const offsets = surfaces.map((surface) => surface.p.length);
  make();
  const v = pt(0, 0, 0);
  for (const [i, s] of surfaces.entries()) {
    for (let k = offsets[i]!; k < s.p.length; k += 3) {
      v.fromArray(s.p, k).multiplyScalar(scale).applyQuaternion(q).add(origin).toArray(s.p, k);
      v.fromArray(s.n, k).applyQuaternion(q).toArray(s.n, k);
    }
  }
}

function guide({ alloy, oxide }: Yard, a: number) {
  const at = (r: number, u: number, z: number) => polar(a, r, z, u);
  function corners(r: number, w: number, z: number, d: number) {
    return [at(r + d, -w, z), at(r + d, w, z), at(r - d, w, z), at(r - d, -w, z)];
  }
  const profiles = [
    corners(212, 44, 322, 24),
    corners(205, 41, 354, 19),
    corners(177, 19, 408, 10),
    corners(174, 13, 413, 6),
  ];
  for (let j = 1; j < profiles.length; j++) {
    const base = profiles[j - 1]!,
      tip = profiles[j]!;
    for (let side = 0; side < 4; side++) {
      const next = (side + 1) % 4;
      const tone = side % 2 ? slate : j === 1 ? iron : titanium;
      alloy.face(tone, base[side]!, base[next]!, tip[next]!, tip[side]!);
    }
  }
  const top = profiles[3]!;
  alloy.face(titanium, top[0]!, top[1]!, top[2]!, top[3]!);
  for (const s of [-1, 1]) {
    oxide.bar(carbon, at(236, s * 34, 288), at(222, s * 34, 358), 7, 8);
    alloy.bar(titanium, at(232, s * 34, 302), at(228, s * 34, 324), 9, 8);
  }
}

function dockingRace(y: Yard) {
  const { alloy, oxide, enamel } = y;
  const count = 72;
  alloy.revolve(
    0x838887,
    [
      [278, 312],
      [292, 310],
      [299, 303],
      [299, 266],
      [293, 260],
      [279, 260],
    ],
    count,
  );
  oxide.revolve(
    carbon,
    [
      [342, 206],
      [347, 203],
      [347, 190],
      [342, 188],
    ],
    count,
  );
  alloy.revolve(
    0xe3ce9c,
    [
      [346, 201],
      [349, 199],
      [349, 196],
      [346, 195],
    ],
    count,
  );
  alloy.revolve(
    slate,
    [
      [264, 121],
      [270, 117],
      [270, 110],
      [264, 108],
    ],
    48,
  );
  oxide.revolve(
    0x30363a,
    [
      [249, 66],
      [257, 62],
      [257, 54],
      [255, 0],
    ],
    36,
  );
  alloy.band(slate, 293, 309, 6, 9, count);
  for (let k = 0; k < 12; k++) {
    const a = ((k + 0.5) * tau) / 12;
    const slot = { angle: a - 0.087, span: 0.174 };
    oxide.revolve(
      carbon,
      [
        [296, 298],
        [301, 295],
        [301, 273],
        [296, 269],
      ],
      3,
      slot,
    );
    alloy.revolve(
      titanium,
      [
        [297, 292],
        [306, 285],
        [306, 277],
        [298, 275],
      ],
      2,
      { angle: a - 0.054, span: 0.108 },
    );
    if (k % 4 === 0)
      enamel.revolve(
        red,
        [
          [298, 307],
          [301, 306],
          [301, 299],
          [298, 298],
        ],
        2,
        { angle: a - 0.024, span: 0.048 },
      );
    if (k % 2 === 0)
      alloy.revolve(
        iron,
        [
          [265, 0],
          [265, 8],
          [271, 8],
          [274, 6],
          [274, 0],
        ],
        8,
        { origin: polar(a, 132, 0) },
      );
  }
}

function servicePanel({ alloy, enamel, oxide }: Yard, x: number, y: number) {
  const at = (dx: number, dy: number, z: number) => pt(x + dx, y + dy, z);
  oxide.block(0x111517, at(0, 0, 226), 148, 109, 15);
  alloy.block(iron, at(0, 0, 235), 134, 83, 13);
  enamel.block(0xd5d4cb, at(0, 0, 242), 114, 62, 14);
  for (const s of [-1, 1]) {
    alloy.block(titanium, at(61 * s, 0, 244), 7, 86, 20);
    oxide.block(slate, at(45 * s, 0, 249), 11, 34, 6);
    alloy.block(0x9a9080, at(45 * s, 0, 253), 5, 24, 5);
    alloy.block(slate, at(0, 37 * s, 246), 66, 5, 12);
  }
}

function collar(y: Yard) {
  const { oxide, alloy, enamel, blanket, lit } = y;
  dockingRace(y);
  oxide.block(carbon, pt(0, 0, 21), 1448, 754, 292);
  blanket.block(ivory, pt(0, 0, 131), 1420, 711, 119);
  oxide.revolve(
    carbon,
    [
      [177, 0],
      [177, 382],
      [216, 382],
      [249, 344],
      [249, 0],
    ],
    48,
  );
  alloy.revolve(
    slate,
    [
      [218, 367],
      [272, 332],
      [288, 310],
      [288, 228],
      [240, 228],
    ],
    48,
  );
  enamel.band(white, 241, 371, 71, 91, 48);
  alloy.revolve(
    titanium,
    [
      [265, 229],
      [319, 232],
      [344, 216],
      [344, 172],
      [319, 153],
      [245, 153],
    ],
    48,
  );
  oxide.band(carbon, 312, 236, 19, 13, 48);
  enamel.band(red, 332, 229, 18, 13, 48);
  alloy.revolve(
    iron,
    [
      [248, 142],
      [267, 137],
      [267, 92],
      [242, 85],
    ],
    32,
  );
  oxide.revolve(
    carbon,
    [
      [249, 92],
      [250, 64],
      [250, 0],
    ],
    32,
  );
  for (let i = 0; i < 6; i++) {
    const a = (i * tau) / 6;
    alloy.block(iron, polar(a, 288, 285), 103, 99, 119, a);
    enamel.block(ivory, polar(a, 291, 343), 83, 81, 37, a);
    if (i % 2 === 0) {
      guide(y, a);
    } else
      lit.block(0xffbf85, polar(a, dockingPad.lampRadius, dockingPad.lampDepth), 22, 49, 11, a);
  }
  for (const d of [-1, 1]) {
    oxide.block(carbon, pt(d * 533, 0, 198), 212, 572, 38);
    alloy.block(slate, pt(d * 533, 0, 213), 167, 516, 27);
    for (let k = -1; k <= 1; k++) {
      servicePanel(y, d * 533, k * 151);
    }
    enamel.block(red, pt(d * 676, 0, 196), 39, 684, 32);
    for (const h of [-1, 1]) {
      alloy.block(iron, pt(d * 508, h * 321, 209), 178, 45, 67);
      lit.block(
        h === 1 ? 0xb7dcf3 : 0xffbf85,
        pt(d * dockingPad.side, h * dockingPad.level, dockingPad.depth),
        119,
        28,
        19,
      );
    }
  }
}

function jets({ oxide, alloy, enamel }: Yard) {
  for (const side of [-1, 1]) {
    const origin = pt(88 * side, 0, 0);
    const opt = { origin };
    alloy.revolve(
      titanium,
      [
        [0, 49],
        [29, 45],
        [76, 73],
        [84, 73],
        [84, 65],
      ],
      20,
      opt,
    );
    oxide.revolve(
      carbon,
      [
        [84, 65],
        [66, 58],
        [28, 27],
        [24, 0],
      ],
      20,
      opt,
    );
    alloy.band(iron, 13, 52, 22, 15, 20, opt);
    enamel.band(0x977b61, 72, 74, 9, 8, 20, opt);
  }
}

export function interfaces(y: Yard) {
  for (const s of [-1, 1]) {
    fixture(
      y,
      pt(dockingPad.axis * s, dockingPad.height, dockingPad.station),
      pt(s, 0, 0),
      dockingPad.scale,
      () => collar(y),
    );
    const pad = pt(1390 * s, 47, -12796);
    y.oxide.block(carbon, pad, 146, 124, 285);
    y.alloy.block(slate, pt(1460 * s, 47, -12796), 22, 98, 240);
    fixture(y, pt(1467 * s, 47, -12796), pt(s, 0, 0), 0.46, () => jets(y));
  }
  y.oxide.block(carbon, pt(0, -897, -7892), 424, 83, 416);
  y.enamel.block(ivory, pt(0, -927, -7982), 179, 93, 308);
  y.alloy.block(slate, pt(0, -935, -8117), 107, 69, 126);
}
