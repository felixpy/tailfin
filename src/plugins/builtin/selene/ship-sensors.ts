import { Group, Matrix4 } from 'three/webgpu';
import type { VehicleContext } from '@/plugins/sdk';
import { Yard, ink, iron, ivory, ochre, polar, pt, steel, tau, white } from './ship-fabrication';
import type { Finishes } from './ship-surfaces';

const stations = [
  { x: -925, z: -10594, scale: 0.39, mastX: 29, mastZ: -9588, mastScale: 0.39, primary: true },
  { x: 925, z: -10376, scale: 0.29, mastX: -36, mastZ: -9656, mastScale: 0.3, primary: false },
] as const;
const deck = 1188,
  axle = 475;
const graphite = 0x293138,
  gold = 0xeaa649,
  glass = 0x254e72;

function fixture(y: Yard, matrix: Matrix4, build: () => void) {
  const shells = [y.alloy, y.oxide, y.foil, y.enamel, y.blanket, y.lit];
  const starts = shells.map((s) => s.p.length);
  build();
  const v = pt(0, 0, 0);
  for (const [k, s] of shells.entries()) {
    for (let i = starts[k]!; i < s.p.length; i += 3) {
      v.fromArray(s.p, i).applyMatrix4(matrix).toArray(s.p, i);
      v.fromArray(s.n, i).transformDirection(matrix).toArray(s.n, i);
    }
  }
}

function footing(y: Yard) {
  const { alloy, oxide, blanket, enamel, lit } = y;
  fixture(y, new Matrix4().makeRotationX(-Math.PI / 2), () => {
    oxide.revolve(
      ink,
      [
        [0, 352],
        [22, 352],
        [31, 327],
        [31, 0],
      ],
      16,
    );
    blanket.revolve(
      ivory,
      [
        [17, 335],
        [30, 344],
        [61, 307],
        [66, 281],
      ],
      16,
    );
    alloy.revolve(
      iron,
      [
        [57, 293],
        [72, 296],
        [75, 255],
        [96, 255],
        [97, 0],
      ],
      36,
    );
    alloy.band(ochre, 82, 267, 9, 17, 36);
    for (let i = 0; i < 16; i++) {
      const a = ((i + 0.5) * tau) / 16;
      alloy.block(iron, polar(a, 321, 41), 71, 44, 55, a);
      enamel.block(i % 4 === 1 ? ochre : white, polar(a, 330, 63), 50, 31, 17, a);
      if (i % 4 === 1) lit.block(0xffad56, polar(a, 358, 42), 8, 31, 12, a);
    }
  });
}

function mount(y: Yard) {
  const { alloy, oxide, enamel } = y;
  fixture(y, new Matrix4().makeRotationX(-Math.PI / 2), () => {
    alloy.revolve(
      steel,
      [
        [92, 251],
        [94, 292],
        [108, 305],
        [122, 305],
        [135, 286],
        [135, 0],
      ],
      32,
    );
    oxide.band(graphite, 114, 308, 9, 9, 32);
    oxide.revolve(
      iron,
      [
        [131, 169],
        [148, 148],
        [148, 0],
      ],
      24,
    );
  });
  for (const side of [-1, 1]) {
    const x = side * 278;
    const hub = pt(x, axle, 0);
    alloy.block(iron, pt(x, 141, 0), 83, 51, 319);
    enamel.block(ivory, pt(x, 169, 0), 69, 26, 284);
    for (const dir of [-1, 1]) {
      const foot = pt(x, 160, dir * 119);
      alloy.bar(steel, foot, hub, 35, 8);
      enamel.bar(white, pt(x + side * 18, 176, dir * 119), pt(x + side * 18, 428, dir * 18), 24, 8);
      oxide.bar(graphite, pt(x - side * 19, 176, dir * 58), pt(x - side * 19, 433, dir * 17), 12);
      alloy.block(ochre, pt(x + side * 29, 190, dir * 114), 35, 28, 43);
      alloy.bar(iron, pt(x, 171, dir * 107), pt(x, 308, -dir * 60), 10);
    }
    alloy.block(steel, pt(x, 311, 0), 54, 26, 140);
    fixture(y, new Matrix4().makeRotationY((side * Math.PI) / 2).setPosition(hub), () => {
      oxide.revolve(
        graphite,
        [
          [-34, 36],
          [-28, 36],
          [-28, 66],
          [42, 66],
          [50, 59],
          [50, 0],
        ],
        24,
      );
      enamel.band(white, 17, 73, 38, 12, 24);
      alloy.revolve(
        steel,
        [
          [46, 54],
          [55, 59],
          [65, 53],
          [65, 0],
        ],
        24,
      );
      alloy.band(gold, 62, 42, 15, 10, 24);
      oxide.revolve(
        ink,
        [
          [61, 26],
          [73, 26],
          [73, 0],
        ],
        16,
      );
      for (let j = 0; j < 8; j++) {
        const a = (tau * j) / 8;
        alloy.block(ivory, polar(a, 49, 65), 9, 10, 9, a);
      }
    });
  }
}

function aperture(y: Yard, x: number, v: number, z: number, r: number) {
  const { alloy, oxide, enamel, lit } = y;
  const opt = { origin: pt(x, v, z) };
  const n = r > 68 ? 24 : 14;
  oxide.revolve(
    ink,
    [
      [-r * 0.32, r * 0.66],
      [-r * 0.54, r * 0.72],
      [-r * 0.54, r * 0.93],
      [0, r * 0.97],
      [0, 0],
    ],
    n,
    opt,
  );
  enamel.band(ivory, -r * 0.21, r, r * 0.21, r * 0.12, n, opt);
  alloy.band(gold, -r * 0.48, r * 0.97, r * 0.17, r * 0.09, n, opt);
  alloy.revolve(
    glass,
    [
      [-r * 0.44, 0, 0.16],
      [-r * 0.42, r * 0.41, 0.39],
      [-r * 0.34, r * 0.66, 1.3],
      [-r * 0.31, r * 0.68, 0.18],
    ],
    n,
    opt,
  );
  lit.revolve(
    0x629db4,
    [
      [-r * 0.37, r * 0.61],
      [-r * 0.36, r * 0.65],
    ],
    7,
    { ...opt, angle: 0.77, span: 0.92 },
  );
}

function instrument(y: Yard, primary: boolean) {
  const { alloy, oxide, blanket, enamel, foil, lit } = y;
  if (primary) {
    const oct = { angle: Math.PI / 8, tiles: 8 };
    oxide.revolve(
      graphite,
      [
        [-145, 0],
        [-145, 232],
        [142, 232],
        [142, 0],
      ],
      8,
      oct,
    );
    blanket.revolve(
      white,
      [
        [-173, 213],
        [-173, 228],
        [-151, 239],
        [-66, 239],
        [-62, 225],
      ],
      8,
      oct,
    );
    oxide.revolve(
      ink,
      [
        [-144, 211],
        [-173, 213],
      ],
      8,
      oct,
    );
    alloy.band(steel, -103, 242, 11, 7, 8, oct);
    foil.revolve(
      gold,
      [
        [-44, 230],
        [-36, 235],
        [84, 235],
        [95, 230],
      ],
      8,
      oct,
    );
    aperture(y, 0, 0, -145, 85);
    for (let i = 0; i < 6; i++) {
      const a = (tau * i) / 6;
      aperture(y, 144 * Math.cos(a), 144 * Math.sin(a), -145, 54);
    }
    for (let i = 0; i < 8; i++) {
      const a = (tau * i) / 8;
      alloy.block(iron, polar(a, 218, 30), 26, 35, 183, a);
      enamel.block(ivory, polar(a, 231, 30), 13, 28, 155, a);
      if (i % 2 === 1) lit.block(0xfcda92, polar(a, 204, -176), 10, 36, 9, a);
    }
  } else {
    oxide.block(graphite, pt(0, 0, -7), 425, 346, 274);
    foil.block(gold, pt(0, 0, 10), 431, 351, 174);
    blanket.block(ivory, pt(0, 0, -118), 436, 361, 72);
    oxide.block(ink, pt(0, 0, -157), 408, 331, 21);
    aperture(y, -98, 0, -167, 90);
    aperture(y, 98, 0, -167, 90);
    for (const sign of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        alloy.block(i === 3 ? ochre : steel, pt(0, sign * (102 + i * 17), -178), 372, 8, 23);
      }
      enamel.block(white, pt(sign * 206, 0, -150), 27, 360, 63);
      lit.block(0xa4d2e6, pt(sign * 209, 0, -184), 12, 134, 12);
    }
  }
  for (const side of [-1, 1]) {
    fixture(y, new Matrix4().makeRotationY((side * Math.PI) / 2), () => {
      alloy.revolve(
        iron,
        [
          [202, 46],
          [230, 46],
          [235, 49],
          [244, 49],
          [244, 36],
        ],
        20,
      );
      alloy.band(ochre, 240, 51, 5, 4, 20);
    });
    enamel.block(ivory, pt(side * 133, 0, 141), 45, 328, 55);
    alloy.bar(steel, pt(side * 127, -134, 163), pt(side * 32, -102, 204), 12);
    alloy.bar(steel, pt(side * 127, 134, 163), pt(side * 32, 102, 204), 12);
  }
  oxide.block(ink, pt(0, 0, 155), 227, 295, 61);
  for (let i = -7; i <= 7; i++)
    alloy.block(i % 4 === 0 ? ivory : steel, pt(0, 19 * i, 181), 210, 9, 42);
  alloy.block(iron, pt(0, 0, 199), 38, 275, 14);
  enamel.block(ochre, pt(0, 0, 210), 25, 88, 14);
}

function antenna(y: Yard, primary: boolean) {
  const { alloy, oxide, enamel, blanket, lit } = y;
  oxide.block(graphite, pt(0, 25, 0), 329, 50, 329);
  blanket.block(ivory, pt(0, 53, 0), 305, 37, 305);
  const truss = (k: number, i: number) => {
    const a = (tau * (i + 0.5)) / 4;
    return pt(Math.cos(a) * (167 - 28 * k), 65 + k * 96, Math.sin(a) * (167 - 28 * k));
  };
  for (let i = 0; i < 4; i++) {
    enamel.block(white, truss(0, i), 75, 59, 75);
    alloy.bar(ivory, truss(0, i), truss(5, i), 12, 8);
    for (let k = 0; k < 5; k++) {
      const flip = (k + i) % 2;
      alloy.bar(k === 3 ? ochre : steel, truss(k, i), truss(k, i + 1), 8);
      alloy.bar(ivory, truss(k + flip, i), truss(k + 1 - flip, i + 1), 7);
    }
  }
  alloy.bar(iron, pt(0, 66, 0), pt(0, 554, 0), 20, 8);
  oxide.block(ink, pt(0, 527, 0), 105, 59, 105);
  enamel.block(white, pt(0, 562, 0), 98, 49, 94);
  fixture(y, new Matrix4().makeRotationX(-Math.PI / 2), () => {
    alloy.revolve(
      ivory,
      [
        [580, 27],
        [665, 25],
        [680, 16],
        [790, 16],
        [816, 10],
        [924, 5],
        [924, 0],
      ],
      10,
    );
    alloy.band(ochre, 654, 29, 31, 12, 10);
    alloy.band(iron, 792, 24, 42, 11, 10);
  });
  lit.block(0xff9d55, pt(0, 926, 0), 14, 18, 14);
  const width = primary ? 199 : 124;
  fixture(y, new Matrix4().makeRotationY(primary ? -0.41 : 0.53).setPosition(0, 655, 0), () => {
    for (const dir of [-1, 1]) {
      alloy.block(steel, pt(dir * width * 0.5, 0, 0), width + 8, 21, 20);
      alloy.bar(iron, pt(0, -81, 0), pt(dir * width * 0.87, 0, 0), 6);
      for (let i = 0; i < 5; i++) {
        const x = dir * (width * (0.21 + 0.18 * i));
        const length = primary ? 138 - i * 13 : 87 + i * 14;
        enamel.block(i === 4 ? ochre : white, pt(x, 0, 0), 11, length, 13);
      }
    }
  });
  if (!primary) {
    for (const sign of [-1, 1]) {
      alloy.bar(steel, pt(sign * 27, 470, 0), pt(sign * 128, 519, 0), 9);
      alloy.bar(ivory, pt(sign * 128, 519, 0), pt(sign * 128, 831, 0), 6);
      oxide.block(iron, pt(sign * 128, 525, 0), 28, 59, 27);
      lit.block(0xffbe6c, pt(sign * 128, 831, 0), 13, 17, 13);
    }
  }
}

export function sensors(yard: Yard) {
  const { alloy, oxide, blanket, foil } = yard;
  for (const s of stations) {
    const { x, z, mastX, mastZ, scale, mastScale, primary } = s;
    fixture(yard, new Matrix4().makeScale(scale, scale, scale).setPosition(x, deck, z), () =>
      footing(yard),
    );
    fixture(
      yard,
      new Matrix4().makeScale(mastScale, mastScale, mastScale).setPosition(x + mastX, deck, mastZ),
      () => antenna(yard, primary),
    );
    const end = mastZ - 100 * mastScale;
    const start = z + 268 * scale;
    const length = end - start;
    const mid = (start + end) / 2;
    const cableFrame = new Matrix4().makeScale(0.39, 0.39, 1).setPosition(0.61 * x, 0.61 * deck, 0);
    fixture(yard, cableFrame, () => {
      oxide.block(ink, pt(x, deck + 13, mid), 171, 26, length);
      for (const lane of [-1, 0, 1]) {
        const feed = x + lane * 41;
        alloy.bar(
          lane === 1 ? ochre : steel,
          pt(feed, deck + 29, start),
          pt(feed + mastX, deck + 29, end),
          14,
          8,
        );
      }
      for (const f of [0.16, 0.5, 0.84])
        alloy.block(iron, pt(x, deck + 30, start + length * f), 164, 35, 21);
      const cabinet = x - Math.sign(mastX) * 178;
      oxide.block(graphite, pt(cabinet, deck + 30, mid), 215, 60, 267);
      foil.block(gold, pt(cabinet, deck + 70, mid), 201, 65, 239);
      blanket.block(ivory, pt(cabinet, deck + 113, mid), 207, 40, 255);
      oxide.block(ink, pt(cabinet, deck + 133, mid), 160, 10, 204);
      for (let i = -4; i <= 4; i++)
        alloy.block(steel, pt(cabinet, deck + 143, mid + i * 22), 150, 14, 8);
    });
  }
}

export function attachTrackers(ctx: VehicleContext, exterior: Group, paint: Finishes) {
  const drives = stations.map((s) => {
    const yaw = new Group(),
      pitch = new Group();
    yaw.name = 'Selene · azimuth bearing';
    pitch.name = 'Selene · optical bench';
    yaw.position.set(s.x, deck, s.z);
    yaw.scale.setScalar(s.scale);
    pitch.position.y = axle;
    const turntable = new Yard(),
      receiver = new Yard();
    mount(turntable);
    instrument(receiver, s.primary);
    turntable.attach(ctx, yaw, paint);
    receiver.attach(ctx, pitch, paint);
    yaw.add(pitch);
    exterior.add(yaw);
    return (seconds: number) => {
      const phase = s.primary ? seconds * 0.062 : seconds * 0.083 + 1.8;
      yaw.rotation.y = (s.primary ? 1 : -1) * (0.39 + 0.29 * Math.sin(phase));
      pitch.rotation.x = (s.primary ? 0.41 : 0.74) + 0.23 * Math.cos(phase * 0.74);
    };
  });
  const track = (seconds: number) => {
    for (const drive of drives) drive(seconds);
  };
  track(0);
  return track;
}
