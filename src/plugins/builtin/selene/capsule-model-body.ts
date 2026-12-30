import { bridle } from './capsule-bridle';
import { sealHeight } from './capsule-berth';
import {
  Parts,
  type V,
  bone,
  slate,
  zinc,
  gun,
  dark,
  rubber,
  shadow,
  orange,
  ochre,
  aqua,
} from '@/plugins/sdk/orbital/room-parts';
import {
  tau,
  turn,
  char,
  ceramic,
  nickel,
  radial,
  at,
  fixture,
  disk,
  collar,
} from '@/plugins/sdk/orbital/capsule-model-skin';

function recoveryDeck(p: Parts) {
  for (let i = 0; i < bridle.count; i++) {
    const a = (i * tau) / bridle.count;
    const pin = fixture(p, radial(a, bridle.height, bridle.radius), 0, -a);
    pin.box(gun, [0, -0.069, 0], [0.173, 0.035, 0.115], 0.009, [-0.79, 0, 0]);
    for (const side of [-1, 1]) {
      pin.box(slate, [side * 0.052, -0.026, 0], [0.023, 0.094, 0.063], 0.009);
    }
    pin.rod(nickel, [-0.069, 0, 0], [0.069, 0, 0], 0.014, 16);
    pin.rod(ochre, [-0.04, 0, 0], [0.04, 0, 0], 0.022, 18);
  }
  turn(p, rubber, [
    [1.48, 1.004],
    [1.505, 0.99],
    [1.517, 0.96],
    [1.517, 0],
  ]);
  turn(p, nickel, [
    [1.499, 0.998],
    [1.523, 0.988],
    [1.529, 0.964],
    [1.529, 0.921],
    [1.518, 0.911],
  ]);
  turn(p, gun, [
    [1.517, 0.894],
    [1.607, 0.846],
    [1.618, 0.823],
    [1.647, 0.811],
    [1.647, 0.68],
  ]);
  for (let j = 0; j < 12; j++) {
    const a = (tau * j) / 12;
    turn(
      p,
      j % 3 === 0 ? bone : ceramic,
      [
        [1.518, 0.953],
        [1.537, 0.947],
        [1.63, 0.857],
        [1.647, 0.814],
        [1.649, 0.785],
        [1.641, 0.78],
      ],
      12,
      a + 0.005,
      tau / 12 - 0.01,
    );
    turn(
      p,
      j % 3 === 0 ? orange : slate,
      [
        [1.647, 0.773],
        [1.654, 0.768],
        [1.654, 0.748],
        [1.647, 0.744],
      ],
      12,
      a + 0.024,
      tau / 12 - 0.048,
    );
    const pos = radial(a, 1.646, 0.726);
    p.rod(nickel, pos, radial(a, 1.66, 0.726), 0.019, 6);
  }
  turn(p, dark, [
    [1.645, 0.697],
    [1.7, 0.697],
    [1.724, 0.677],
    [1.726, 0.606],
    [1.706, 0.592],
    [1.706, 0],
  ]);
  turn(p, nickel, [
    [1.705, 0.697],
    [1.729, 0.691],
    [1.732, 0.669],
    [1.726, 0.663],
  ]);
  turn(p, rubber, [
    [1.707, 0.557],
    [1.772, 0.542],
    [1.784, 0.514],
    [1.784, 0],
  ]);
  for (let i = 0; i < 6; i++) {
    const a = (tau * i) / 6;
    turn(
      p,
      ceramic,
      [
        [1.777, 0.506],
        [1.801, 0.5],
        [1.838, 0.407],
        [1.867, 0.227],
        [1.875, 0.121],
        [1.875, 0],
      ],
      20,
      a + 0.004,
      tau / 6 - 0.008,
    );
    turn(
      p,
      ochre,
      [
        [1.791, 0.517],
        [1.808, 0.508],
        [1.812, 0.502],
      ],
      14,
      a + 0.135,
      0.53,
    );
    const pad = fixture(p, radial(a, 1.72, 0.636), 0, -a);
    pad.box(slate, [0, 0.023, 0], [0.083, 0.084, 0.072], 0.015);
    pad.box(zinc, [0, 0.07, 0], [0.062, 0.027, 0.058], 0.008);
  }
  turn(p, nickel, [
    [1.792, 0.669],
    [1.828, 0.669],
    [sealHeight, 0.659],
    [sealHeight, 0.624],
    [1.826, 0.612],
    [1.794, 0.612],
    [1.783, 0.625],
    [1.783, 0.654],
    [1.792, 0.669],
  ]);
}

function aftHatch(p: Parts) {
  const panel = fixture(p, at(Math.PI, 0.089), -0.38);
  disk(panel, rubber, -0.095, 0.526, 0.106, 80);
  collar(panel, gun, 0.012, 0.506, 0.019, 0, 0, 84);
  disk(panel, ceramic, 0.009, 0.479, 0.029, 84);
  collar(panel, nickel, 0.032, 0.472, 0.009, 0, 0, 84);
  disk(panel, gun, 0.036, 0.169, 0.022, 60, 0, 0.176);
  collar(panel, zinc, 0.055, 0.14, 0.009, 0, 0.176);
  disk(panel, [0x152635, 0.137, 0.59], 0.056, 0.126, 0.006, 56, 0, 0.176);
  disk(panel, slate, 0.035, 0.075, 0.016, 32, 0, -0.157);
  disk(panel, nickel, 0.051, 0.049, 0.026, 18, 0, -0.157);
  panel.box(orange, [0, -0.157, 0.092], [0.287, 0.041, 0.044], 0.012);
  for (let i = 0; i < 20; i++) {
    const theta = (i * tau) / 20;
    disk(panel, gun, 0.037, 0.011, 0.007, 6, 0.432 * Math.cos(theta), 0.432 * Math.sin(theta));
  }
  for (const s of [-1, 1]) {
    panel.box(nickel, [s * 0.456, 0, 0.032], [0.082, 0.167, 0.045], 0.016);
    panel.rod(gun, [s * 0.456, -0.096, 0.056], [s * 0.456, 0.096, 0.056], 0.024, 18);
  }
}

function controlJets(p: Parts) {
  for (const side of [-1, 1]) {
    for (const a of [side * 0.795, side * 2.34]) {
      const pod = fixture(p, at(a, -0.762), -0.38, Math.PI - a);
      pod.box(gun, [0, 0, 0.007], [0.422, 0.265, 0.072], 0.034);
      pod.box(rubber, [0, 0, 0.041], [0.381, 0.227, 0.022], 0.009);
      for (const s of [-1, 1]) {
        const x = s * 0.093;
        disk(pod, nickel, 0.052, 0.084, 0.024, 32, x);
        disk(pod, char, 0.076, 0.074, 0.006, 32, x);
        collar(pod, slate, 0.082, 0.068, 0.006, x, 0, 32);
        disk(pod, shadow, 0.082, 0.049, 0.002, 22, x);
      }
    }
    const a = side * 1.71;
    const station = fixture(p, at(a, 0.369), -0.38, Math.PI - a);
    disk(station, gun, -0.02, 0.159, 0.033);
    collar(station, nickel, 0.02, 0.145, 0.013);
    for (const s of [-1, 1]) {
      disk(station, rubber, 0.013, 0.063, 0.008, 28, s * 0.066);
      disk(station, shadow, 0.021, 0.037, 0.004, 22, s * 0.066);
    }
    const nav = fixture(p, at(a, 0.645), -0.38, Math.PI - a);
    nav.box(gun, [0, 0, 0.011], [0.154, 0.066, 0.044], 0.014);
    nav.box(aqua, [0, 0, 0.032], [0.101, 0.022, 0.009], 0.004);
  }
}

export function exterior(p: Parts, shield: Parts, exhaust: Parts) {
  aftHatch(p);
  recoveryDeck(p);
  controlJets(p);
  turn(p, gun, [
    [-1.25, 2.218],
    [-1.167, 2.218],
    [-1.136, 2.2],
    [-1.129, 2.189],
  ]);
  turn(p, nickel, [
    [-1.191, 2.219],
    [-1.177, 2.223],
    [-1.164, 2.222],
    [-1.16, 2.215],
  ]);
  turn(p, rubber, [
    [-1.29, 2.222],
    [-1.223, 2.222],
    [-1.218, 2.215],
  ]);
  const dish: [number, number][] = [];
  for (let j = 0; j <= 20; j++) {
    const r = 0.103 * j;
    dish.push([-1.875 + 0.078 * r * r, r]);
  }
  turn(
    shield,
    char,
    [
      ...dish,
      [-1.51, 2.145],
      [-1.474, 2.203],
      [-1.431, 2.236],
      [-1.389, 2.249],
      [-1.34, 2.25],
      [-1.28, 2.24],
      [-1.25, 2.222],
      [-1.25, 2.2],
    ],
    144,
  );
  for (let i = 0; i < 40; i++) {
    const a = (i * tau) / 40;
    const cover = fixture(p, radial(a, -1.208, 2.218), 0, Math.PI - a);
    cover.box(i % 5 === 0 ? orange : slate, [0, 0, 0], [0.069, 0.058, 0.024], 0.009);
    disk(cover, gun, 0.012, 0.013, 0.006, 6);
  }
  for (let j = 0; j < 4; j++) {
    const a = ((j + 0.5) * tau) / 4;
    const origin: V = radial(a, -1.76, 1.63);
    turn(
      p,
      gun,
      [
        [0.006, 0.159],
        [0.009, 0.178],
        [0.029, 0.19],
        [0.173, 0.19],
      ],
      40,
      0,
      tau,
      origin,
    );
    turn(
      p,
      nickel,
      [
        [0, 0.131],
        [0.002, 0.155],
        [0.007, 0.162],
      ],
      40,
      0,
      tau,
      origin,
    );
    turn(
      p,
      rubber,
      [
        [0.027, 0],
        [0.027, 0.106],
        [0.005, 0.125],
        [0, 0.132],
      ],
      40,
      0,
      tau,
      origin,
    );
    turn(
      exhaust,
      0xffffff,
      [
        [-0.94, 0.235],
        [-0.304, 0.158],
        [0.015, 0.119],
        [0.015, 0],
      ],
      24,
      0,
      tau,
      origin,
    );
  }
}
