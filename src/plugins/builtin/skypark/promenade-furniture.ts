import * as T from 'three/webgpu';
import { dispenser, caddy } from './promenade-furniture-service';
import { plant } from '@/plugins/sdk/deck/garden';
import {
  Kit,
  lathed,
  brass,
  walnut,
  oak,
  ink,
  steel,
  carbon,
  pearl,
  sand,
  teal,
  leather,
  shell,
  light,
  ivory,
  tint,
  type Stock,
} from './promenade-furniture-kit';
import { sconce } from './promenade-fixtures';
import { brewCup, coffeeCup, coffeePlace, ledge } from './promenade-tea';
import { pouredCoffee } from './promenade-espresso';
import { fieldGuide } from './promenade-field-guide';
import { guidePage } from './promenade-doors-art';
import { cushion, lumbar } from './promenade-tailoring';

const opal: Stock = [0xffe7c2, 0.34, 0.031, 0, 2.16];

function turned(
  b: Kit,
  stock: Stock,
  x: number,
  h: number,
  z: number,
  profile: readonly [number, number][],
  steps = 24,
) {
  b.add(stock, lathed(profile, steps).translate(x, h, z));
}

function lamp(b: Kit, x: number) {
  const { z } = sconce;
  b.block(brass, [x, 1.95, 0.204], [0.145, 0.74, 0.032], 0.014);
  b.pin(carbon, [x, 1.82, 0.207], [x, 1.82, z], 0.034);
  turned(b, brass, x, 0, z, [
    [0, 1.761],
    [0.056, 1.761],
    [0.076, 1.774],
    [0.078, 1.802],
    [0.078, 1.854],
    [0.091, 1.874],
    [0.096, 1.889],
    [0.096, 1.899],
    [0.083, 1.904],
  ]);
  turned(
    b,
    opal,
    x,
    0,
    z,
    [
      [0.085, 1.891],
      [0.089, 1.913],
      [0.098, 2.237],
      [0.101, 2.3],
    ],
    32,
  );
  turned(b, brass, x, 0, z, [
    [0.097, 2.295],
    [0.106, 2.298],
    [0.106, 2.315],
    [0.102, 2.324],
    [0.087, 2.326],
    [0.084, 2.31],
  ]);
  b.pin(opal, [x, 2.309, z], [x, 2.314, z], 0.085, 24);
}

function table(b: Kit, x: number, z: number) {
  turned(
    b,
    carbon,
    x,
    0,
    z,
    [
      [0.249, 0],
      [0.251, 0.007],
      [0.242, 0.016],
      [0.19, 0.032],
      [0.131, 0.04],
      [0.061, 0.042],
    ],
    56,
  );
  turned(b, brass, x, 0, z, [
    [0.091, 0.04],
    [0.087, 0.051],
    [0.064, 0.06],
    [0.051, 0.085],
    [0.042, 0.149],
    [0.034, 0.489],
    [0.052, 0.533],
    [0.11, 0.55],
  ]);
  b.pin(walnut, [x, 0.541, z], [x, 0.592, z], 0.276, 80, 0.316);
  turned(
    b,
    brass,
    x,
    0,
    z,
    [
      [0.292, 0.564],
      [0.319, 0.574],
      [0.319, 0.6],
      [0.315, 0.606],
      [0.307, 0.607],
      [0.305, 0.604],
      [0.305, 0.587],
    ],
    80,
  );
  const insert = lathed(
    [
      [0.306, -0.006],
      [0.306, 0],
      [0.303, 0],
      [0.284, 0],
      [0, 0],
    ],
    72,
  );
  const p = insert.getAttribute('position');
  const surface = insert.getAttribute('uv');
  for (let i = 0; i < p.count; i++) surface.setXY(i, p.getX(i) / 0.43, p.getZ(i) / 0.43);
  b.add(pearl, insert.translate(x, ledge.top, z));
}

function cup(b: Kit, x: number, h: number, z: number, filled = false, radial = 36) {
  turned(
    b,
    pearl,
    x,
    h,
    z,
    [
      [0.036, 0],
      [0.041, 0],
      [0.045, 0.002],
      [0.076, 0.01],
      [0.0806, 0.0126],
      [0.0827, 0.0149],
      [0.0829, 0.0162],
      [0.0823, 0.0174],
      [0.081, 0.018],
      [0.077, 0.018],
      [0.049, 0.009],
      [0.031, 0.007],
      [0, 0.007],
    ],
    radial,
  );
  const cx = x + (filled ? -0.005 : 0.003);
  turned(
    b,
    pearl,
    cx,
    h,
    z,
    [
      [0.026, 0.007],
      [0.029, 0.007],
      [0.03, 0.011],
      [0.036, 0.014],
      [0.041, 0.025],
      [0.045, 0.051],
      [0.048, 0.095],
      [0.0478, 0.097],
      [0.047, 0.0984],
      [0.0457, 0.099],
      [0.0443, 0.0988],
      [0.0434, 0.0976],
      [0.043, 0.096],
      [0.04, 0.052],
      [0.036, 0.029],
      [0.029, 0.021],
      [0, 0.02],
    ],
    radial,
  );
  const glaze: Stock = [0x315e58, 0.266, 0.05];
  turned(
    b,
    glaze,
    cx,
    h,
    z,
    [
      [0.04804, 0.089],
      [0.04827, 0.093],
    ],
    Math.max(radial, 36),
  );
  turned(
    b,
    glaze,
    x,
    h,
    z,
    [
      [0.077, 0.0183],
      [0.074, 0.01735],
    ],
    Math.max(radial, 36),
  );
  const path = new T.CubicBezierCurve3(
    new T.Vector3(0.045, 0.081, 0),
    new T.Vector3(0.097, 0.094, 0),
    new T.Vector3(0.076, 0.033, 0),
    new T.Vector3(0.04, 0.033, 0),
  );
  const turn = filled ? (h === ledge.top ? -2.61 : -0.61) : x > 0 ? -1.044 : -2.53;
  b.add(
    pearl,
    new T.TubeGeometry(path, Math.max(22, radial / 2), 0.0057, radial > 48 ? 12 : 9, false)
      .rotateY(turn)
      .translate(cx, h, z),
  );
  if (filled) pouredCoffee(b, cx, h, z, radial);
}

function seat(b: Kit, x: number, stock: Stock) {
  b.block(stock, [x, 0.411, 0.736], [0.872, 0.179, 0.732], 0.069);
  b.block(stock, [x, 0.846, 0.392], [0.863, 0.837, 0.228], 0.088, -0.18);
  lumbar(b, x, tint(stock, 0.91));
  const binding = tint(stock, 0.72);
  const path = new T.CatmullRomCurve3(
    [
      [-0.419, 0.93],
      [-0.4338, 0.98],
      [-0.4338, 1.033],
      [-0.415, 1.081],
      [-0.367, 1.101],
      [-0.292, 1.101],
      [0.292, 1.101],
      [0.367, 1.101],
      [0.415, 1.081],
      [0.4338, 1.033],
      [0.4338, 0.98],
      [0.419, 0.93],
    ].map(([u, z]) => new T.Vector3(x + u!, 0.423, z)),
    false,
    'catmullrom',
    0.16,
  );
  b.add(binding, new T.TubeGeometry(path, 22, 0.0034, 6));
  b.block(walnut, [x, 0.304, 1.084], [0.872, 0.038, 0.054], 0.011);
}

export function lounge(b: Kit, prints: Kit, kind: number) {
  const upholstery = kind === 0 ? teal : kind === 1 ? leather : sand;
  b.block(ink, [0, 1.654, 0.062], [5.91, 3.308, 0.076]);
  b.block(walnut, [0, 1.661, 0.105], [5.85, 3.27, 0.062]);
  b.block(oak, [0, 1.746, 0.14], [4.469, 2.825, 0.015]);
  b.block(carbon, [0, 2.198, 0.161], [3.798, 1.918, 0.039]);
  b.block(brass, [0, 2.198, 0.182], [3.754, 1.887, 0.012]);
  for (const s of [-1, 1]) {
    for (let j = 0; j < 7; j++)
      b.block(oak, [s * (2.28 + j * 0.099), 1.7, 0.16], [0.068, 3.144, 0.057]);
    lamp(b, s * sconce.x);
    b.block(carbon, [s * 2.117, 0.476, 0.362], [0.435, 0.952, 0.44], 0.044);
    b.block(oak, [s * 2.117, 0.97, 0.367], [0.445, 0.062, 0.457], 0.019);
    b.block(brass, [s * 2.117, 0.927, 0.37], [0.422, 0.017, 0.431], 0.006);
    b.block(walnut, [s * 2.117, 0.504, 0.579], [0.331, 0.749, 0.024], 0.009);
    for (let j = -3; j <= 3; j++)
      b.block(ink, [s * 2.117 + j * 0.039, 0.503, 0.591], [0.012, 0.674, 0.009]);
    table(b, s * ledge.x, ledge.z);
  }
  cup(b, coffeeCup.x, ledge.top, coffeeCup.z, true, 64);
  coffeePlace(b);
  fieldGuide(b, prints, guidePage, ledge.top);
  plant(b, [2.117, 1.001, 0.391], 0.457, pearl);
  b.block(carbon, [0, 0.143, 0.632], [3.556, 0.286, 0.654]);
  b.block(carbon, [0, 0.043, 0.958], [3.552, 0.086, 0.014], 0.004);
  b.block(brass, [0, 0.084, 0.963], [3.546, 0.008, 0.006], 0.0025);
  b.block(oak, [0, 0.292, 0.646], [3.767, 0.097, 0.922], 0.034);
  b.block(walnut, [0, 0.731, 0.228], [3.782, 0.967, 0.154], 0.041);
  for (let i = 0; i < 4; i++) seat(b, (i - 1.5) * 0.875, upholstery);
  cushion(b);
  b.block(brass, [0, 0.235, 0.999], [3.412, 0.017, 0.038], 0.003);
  b.block(light, [0, 0.225, 0.998], [3.307, 0.005, 0.017], 0.001);
  for (const s of [-1, 1]) {
    b.block(walnut, [s * 1.817, 0.517, 0.694], [0.122, 0.406, 0.812], 0.041);
    b.block(amberLeather, [s * 1.817, 0.719, 0.691], [0.132, 0.07, 0.815], 0.027);
  }
  b.block(shell, [0, 3.356, 0.335], [6.016, 0.133, 0.615], 0.051);
  b.block(brass, [0, 3.297, 0.611], [5.83, 0.025, 0.044]);
  b.block(light, [0, 3.282, 0.542], [5.66, 0.019, 0.055]);
}
const amberLeather: Stock = [0xaf7852, 0.463, 0.04, 3];

const flask: Stock = [0x36625f, 0.229, 0.418];
function carafe(b: Kit) {
  const x = 0.06,
    z = 0.485;
  b.disc(ink, [x, 0.953, z], 0.095, 0.014);
  b.disc(steel, [x, 0.964, z], 0.098, 0.011, true, 0.101);
  turned(
    b,
    flask,
    x,
    0.965,
    z,
    [
      [0.092, 0],
      [0.102, 0.006],
      [0.104, 0.027],
      [0.1, 0.115],
      [0.093, 0.191],
      [0.085, 0.216],
      [0.064, 0.243],
      [0.06, 0.251],
      [0.06, 0.263],
    ],
    32,
  );
  b.disc(ink, [x, 1.226, z], 0.062, 0.011);
  b.disc(brass, [x, 1.237, z], 0.067, 0.019, true, 0.069);
  b.disc(walnut, [x, 1.251, z], 0.068, 0.015, true, 0.061);
  b.disc(ink, [x, 1.263, z], 0.013, 0.011);
  b.disc(brass, [x, 1.27, z], 0.016, 0.007);
  b.curve(
    walnut,
    [
      [0.112, 1.229, z],
      [0.191, 1.229, z],
      [0.216, 1.201, z],
      [0.217, 1.092, z],
      [0.202, 1.073, z],
      [0.151, 1.065, z],
    ],
    0.014,
  );
  b.pin(brass, [0.147, 1.065, z], [0.17, 1.068, z], 0.02, 14, 0.016);
  b.pin(brass, [0.112, 1.23, z], [0.139, 1.23, z], 0.019, 14, 0.017);
  b.pin(steel, [0.022, 1.204, z], [-0.055, 1.24, z], 0.029, 18, 0.021);
  b.pin(ink, [-0.05, 1.238, z], [-0.056, 1.241, z], 0.016, 16);
}

function handle(b: Kit, x: number, h: number, z: number, width: number) {
  const d = width * 0.5;
  for (const s of [-1, 1]) {
    const xx = x + s * (d - 0.022);
    b.pin(carbon, [xx, h, z - 0.002], [xx, h, z + 0.008], 0.021, 12);
    b.pin(brass, [xx, h, z + 0.007], [xx, h, z + 0.041], 0.012, 12);
  }
  b.pin(brass, [x - d, h, z + 0.042], [x + d, h, z + 0.042], 0.0128, 12);
}

function teaService(b: Kit) {
  b.block(walnut, [1.074, 0.958, 0.471], [0.418, 0.024, 0.401], 0.008);
  b.block([0x80573d, 0.565, 0.027, 3], [1.074, 0.972, 0.471], [0.394, 0.006, 0.374], 0.002);
  for (const s of [-1, 1])
    b.block(brass, [1.074 + s * 0.199, 0.971, 0.471], [0.012, 0.024, 0.394], 0.004);
  cup(b, 0.993, 0.975, 0.547, false, 64);
  for (const [x, h, tone] of [
    [0.991, 0.118, shell],
    [1.167, 0.196, flask],
  ] as const) {
    const z = 0.375;
    turned(
      b,
      tone,
      x,
      0.975,
      z,
      [
        [0.048, 0],
        [0.056, 0.003],
        [0.061, 0.042],
        [0.059, h - 0.028],
        [0.052, h - 0.011],
        [0.052, h],
      ],
      64,
    );
    b.pin(ink, [x, 0.973 + h, z], [x, 0.979 + h, z], 0.053, 72);
    turned(
      b,
      brass,
      x,
      0.978 + h,
      z,
      [
        [0.051, 0],
        [0.055, 0.0005],
        [0.0566, 0.001],
        [0.0576, 0.0024],
        [0.058, 0.004],
        [0.058, 0.01],
        [0.0577, 0.012],
        [0.0566, 0.0139],
        [0.055, 0.015],
        [0.053, 0.0158],
        [0.048, 0.017],
        [0.024, 0.017],
        [0.017, 0.015],
        [0, 0.015],
      ],
      80,
    );
    b.disc(walnut, [x, 1.001 + h, z], 0.015, 0.017, true, 0.02);
    b.disc(brass, [x, 1.01 + h, z], 0.013, 0.002);
  }
  caddy(b);
}

export function pantry(b: Kit) {
  b.block(ink, [0, 1.383, 0.063], [3.135, 2.766, 0.078]);
  b.block(oak, [0, 1.388, 0.137], [3.083, 2.738, 0.089]);
  b.block(carbon, [0, 0.074, 0.407], [2.679, 0.148, 0.576]);
  b.block(brass, [0, 0.121, 0.714], [2.506, 0.014, 0.02], 0.002);
  b.block(light, [0, 0.112, 0.715], [2.48, 0.005, 0.009], 0.001);
  b.block(walnut, [0, 0.516, 0.422], [2.831, 0.779, 0.647]);
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.693;
    b.block(walnut, [x, 0.496, 0.749], [0.682, 0.724, 0.029], 0.009);
    handle(b, x, 0.782, 0.7635, 0.277);
  }
  b.block(brass, [0, 0.869, 0.442], [2.87, 0.016, 0.631], 0.005);
  b.block(ivory, [0, 0.911, 0.428], [2.917, 0.07, 0.68], 0.025);
  b.block(ink, [0, 1.501, 0.188], [2.702, 1.075, 0.032]);
  for (let j = -3; j <= 3; j++)
    b.block([0x424d50, 0.42, 0.16, 4], [j * 0.381, 1.479, 0.21], [0.377, 1.058, 0.013]);
  b.block(brass, [0, 0.966, 0.215], [2.676, 0.032, 0.028], 0.006);
  b.block(oak, [0, 2.02, 0.346], [2.782, 0.079, 0.402], 0.019);
  b.block(light, [0, 1.978, 0.477], [2.655, 0.012, 0.055]);
  for (const x of [-0.59, 0.59]) dispenser(b, x);
  cup(b, brewCup.x, brewCup.top, brewCup.z, true, 48);
  for (const s of [-1, 1]) {
    b.pin(brass, [s * 1.329, 0.945, 0.505], [s * 1.329, 2.009, 0.505], 0.013, 22);
    for (const y of [0.961, 1.969])
      b.pin(steel, [s * 1.329, y - 0.015, 0.505], [s * 1.329, y + 0.015, 0.505], 0.027, 24, 0.024);
  }
  cup(b, -1.02, 0.946, 0.469);
  teaService(b);
  carafe(b);
  b.block(walnut, [0, 2.342, 0.281], [2.845, 0.531, 0.269], 0.026);
  for (const s of [-1, 1]) {
    const x = s * 0.707;
    b.block(shell, [x, 2.343, 0.437], [1.4, 0.518, 0.048], 0.017);
    handle(b, x, 2.152, 0.461, 0.452);
  }
}
