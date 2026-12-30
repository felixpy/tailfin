import { BoxGeometry, BufferAttribute, LatheGeometry, RingGeometry, Vector2 } from 'three/webgpu';
import {
  aqua,
  brass,
  bone,
  gunmetal,
  half,
  ink,
  orange,
  prng,
  rubber,
  white,
  zinc,
  type Kit,
} from './furniture-kit';
import { flaskSocket, shelfBand } from './furniture-fasteners';
import { drawer } from './furniture-berth';
import type { Mark } from './furniture-graphics';

function door(k: Kit, mark: Mark, x: number, w: number, col: number, poster: boolean) {
  k.at([x, 0, 0.715], [0, 0, 0], () => {
    k.box(col, [0, 1.324, 0], [w, 2.24, 0.076], 0.021);
    k.box(0x2d3335, [0, 2.224, 0.039], [w * 0.74, 0.159, 0.006], 0.003);
    for (let i = 0; i < 6; i++) {
      k.box(ink, [0, 2.163 + i * 0.024, 0.044], [w * 0.72, 0.021, 0.016]);
      k.box(col, [0, 2.164 + i * 0.024, 0.051], [w * 0.71, 0.011, 0.018], 0.004);
    }
    const xh = w / 2 - 0.099;
    k.box(ink, [xh, 1.157, 0.039], [0.124, 0.372, 0.028], 0.01);
    k.box(0x39434a, [xh, 1.157, 0.062], [0.101, 0.339, 0.027], 0.008);
    k.round(ink, [xh, 1.278, 0.077], 0.037, 0.024, 'matte', 'z');
    k.round(zinc, [xh, 1.278, 0.096], 0.027, 0.023, 'alloy', 'z');
    k.at([xh, 1.278, 0.108], [0, 0, poster ? -0.138 : 0.063], () => {
      k.box(ink, [0, 0, 0], [0.006, 0.026, 0.004], 0.0008, 'matte');
    });
    const rub = new RingGeometry(0.0281, 0.0316, 22, 1, poster ? 1.62 : -1.773, 1.856);
    const v = rub.getAttribute('position');
    const tint = new Float32Array(3 * v.count);
    for (let i = 0; i < v.count; i++) {
      const amount = 0.64 + 0.29 * Math.sin(v.getX(i) * 1203) + 0.19 * Math.cos(v.getY(i) * 845);
      tint.fill(amount, 3 * i, 3 * i + 3);
    }
    rub.setAttribute('color', new BufferAttribute(tint, 3));
    k.part(rub.translate(xh, 1.278, 0.08935), 0x887763, 'anodised');
    k.wire(
      zinc,
      [
        [xh, 1.188, 0.071],
        [xh, 1.185, 0.136],
        [xh, 1.134, 0.148],
        [xh, 1.052, 0.148],
        [xh, 1.023, 0.126],
        [xh, 1.023, 0.071],
      ],
      0.014,
      'alloy',
      32,
    );
    k.led(poster ? orange : aqua, [xh, 1.374, 0.041], [0.06, 0.01, 0.008], 1.47);
    for (const y of [0.445, 1.342, 2.201]) {
      k.box(rubber, [-w / 2 + 0.025, y, 0.019], [0.052, 0.127, 0.058], 0.011);
      k.round(gunmetal, [-w / 2 + 0.011, y, 0.049], 0.019, 0.123, 'alloy');
    }
    mark('code', [-w * 0.218, 0.366, 0.039], 0.193);
    if (poster) {
      mark('travel', [-0.042, 1.617, 0.04], 0.529, -0.038);
      mark('tape', [-0.254, 1.991, 0.042], 0.133, 0.509);
      mark('tape', [0.149, 1.239, 0.042], 0.14, 0.278);
    }
  });
}

function pages(width: number, thickness: number, depth: number, edition: number) {
  const rows = Math.round(thickness / 0.00088);
  const block = new BoxGeometry(width, thickness, depth, 4, rows, 1);
  const position = block.getAttribute('position');
  const color = new Float32Array(position.count * 3);
  const random = prng(229 + edition * 511);
  const sections = Array.from({ length: rows + 1 }, (_, row) => ({
    offset: row === 0 || row === rows ? 0 : (random() - 0.5) * 0.62,
    curl: (random() - 0.5) * 0.00071,
    tint: 0.81 + 0.2 * random() - 0.17 * random() ** 6,
  }));
  for (let i = 0; i < position.count; i++) {
    const row = Math.round(rows * (position.getY(i) / thickness + 0.5));
    const { offset, curl, tint } = sections[row]!;
    const x = position.getX(i) / width + 0.5;
    const y = (row + offset) / rows;
    const belly = y * (1 - y) * 4;
    const ripple = Math.sin(x * 6.8 + edition + row * 0.063);
    const warp = 0.00068 * ripple + x * 0.00053;
    position.setY(i, (y - 0.5) * thickness + warp * belly);
    position.setZ(i, position.getZ(i) + curl + belly * (x * 0.00081 - 0.0004));
    const edge = Math.min(row, rows - row);
    const value = tint * (1 - 0.33 * Math.exp(-edge) - 0.18 * (1 - x) ** 7 + ripple * 0.023);
    color.set([value, value, value * 0.95], i * 3);
  }
  block.setAttribute('color', new BufferAttribute(color, 3));
  block.computeVertexNormals();
  return block;
}

function folios(k: Kit, mark: Mark) {
  const stock = [
    [0x4a6371, 0.041, 0.308, 'orbit'],
    [0x954321, 0.055, 0.328, 'radioBook'],
    [0xc4aa81, 0.032, 0.291, 'thermal'],
    [0x5c745e, 0.042, 0.302, 'radar'],
    [0x293f54, 0.078, 0.355, 'eva'],
    [0x8e422a, 0.047, 0.316, 'nav'],
  ] as const;
  let x = -0.231;
  for (const [i, [tint, w, h, topic]] of stock.entries()) {
    k.at([x + w / 2, 1.071, 0.425 + 0.012 * Math.sin(i * 7.7)], [0, 0, 0], () => {
      k.part(
        pages(h - 0.012, w - 0.007, 0.257, i)
          .rotateZ(half)
          .translate(0, h / 2, -0.003),
        bone,
        'matte',
      );
      for (const side of [-1, 1]) {
        k.box(tint, [side * (w / 2 - 0.002), h / 2, -0.002], [0.004, h, 0.271], 0.001, 'fabric');
      }
      k.box(tint, [0, h / 2, 0.131], [w, h, 0.016], 0.006, 'fabric');
      mark(topic, [0, h - 0.085, 0.1395], Math.min(0.109, (w - 0.008) * 2.94), -half);
      for (const y of [0.031, 0.041]) {
        k.box(i % 2 ? bone : brass, [0, y, 0.139], [w - 0.007, 0.003, 0.0015], 0, 'matte');
      }
    });
    x += w + 0.002;
  }
  const spine = [0x223948, 0x525751, 0xa44726, 0x676563];
  let base = 1.071;
  for (const [i, tint] of spine.entries()) {
    const h = 0.053 + 0.015 * Math.sin(2.8 * i);
    const depth = i === 1 ? 0.4591 : 0.453;
    k.at([0.367 + 0.019 * Math.sin(i), base, depth], [0, 0.127 * Math.cos(i * 8), 0], () => {
      k.box(tint, [-0.159, h / 2, 0], [0.012, h - 0.001, 0.238], 0.004, 'fabric');
      for (const y of [0.002, h - 0.002]) {
        k.box(tint, [0, y, 0], [0.326, 0.004, 0.238], 0.001, 'fabric');
      }
      k.part(
        pages(0.31, h - 0.008, 0.226, i).translate(0, h / 2, 0),
        i % 2 ? bone : 0xc4b9a3,
        'matte',
      );
      if (i === 3) mark('almanac', [0.011, h + 0.00045, 0], 0.133, 0, true);
      if (i === 2) k.box(0x82311a, [-0.09, h * 0.64, 0.116], [0.012, 0.0016, 0.043], 0, 'fabric');
    });
    base += h;
  }
}

function flask(k: Kit, x: number, y: number, z: number, col: number, h: number) {
  k.at([x, y, z], [0, 0, 0], () => {
    flaskSocket(k);
    k.pool([0, 0.003, 0], 0.232, 0.226);
    k.round(ink, [0, 0.008, 0], 0.062, 0.016, 'matte');
    const bottle = [
      [0.06, 0.013],
      [0.063, 0.018],
      [0.063, h - 0.017],
      [0.062, h - 0.008],
      [0.059, h],
      [0.051, h + 0.008],
      [0.051, h + 0.016],
    ];
    k.part(
      new LatheGeometry(
        bottle.map(([r, v]) => new Vector2(r, v)),
        42,
      ),
      col,
      'paint',
    );
    k.round(zinc, [0, h + 0.014, 0], 0.053, 0.011, 'alloy');
    k.round(rubber, [0, h + 0.024, 0], 0.054, 0.01, 'matte');
    k.round(ink, [0, h + 0.042, 0], 0.056, 0.029, 'matte');
    k.round(rubber, [0, h + 0.06, 0], 0.056, 0.008, 'matte', 'y', 0.052);
    k.round(col, [0, h + 0.064, 0], 0.044, 0.002, 'paint');
    for (let i = 0; i < 24; i++) {
      k.at([0, h + 0.041, 0], [0, (i * Math.PI) / 12, 0], () => {
        k.box(0x2f3435, [0, 0, 0.055], [0.006, 0.023, 0.004], 0, 'matte');
      });
    }
    k.round(zinc, [0, 0.047, 0], 0.0635, 0.013, 'alloy');
    k.round(zinc, [0, 0.061, 0], 0.0635, 0.004, 'alloy');
  });
}

function cubby(k: Kit, mark: Mark) {
  k.box(0x352e2c, [0.168, 1.344, 0.082], [0.951, 2.211, 0.116]);
  for (const y of [0.697, 1.046, 1.579, 2.157]) {
    k.box(gunmetal, [0.168, y, 0.403], [0.964, 0.05, 0.543], 0.01);
    k.box(zinc, [0.168, y, 0.67], [0.932, 0.023, 0.022], 0.004, 'alloy');
  }
  k.box(ink, [0.165, 2.131, 0.416], [0.873, 0.019, 0.079], 0.004);
  k.box(gunmetal, [0.165, 2.125, 0.457], [0.855, 0.023, 0.008], 0.002, 'alloy');
  k.led(white, [0.165, 2.119, 0.416], [0.847, 0.014, 0.041], 1.69);
  k.box(ink, [0.161, 1.551, 0.61], [0.807, 0.014, 0.061], 0.003);
  k.led(0xffd7b2, [0.161, 1.544, 0.61], [0.791, 0.009, 0.026], 1.19);
  k.pool([0.152, 1.995, 0.143], 1.07, 0.992, 0xffaf79, true, 0.04);
  for (const y of [0.331, 0.548]) drawer(k, 0.17, y, 0.691, 0.937, 0.209, 0x605c50);
  folios(k, mark);
  shelfBand(k);
  flask(k, -0.165, 1.604, 0.442, 0x8d4930, 0.313);
  flask(k, -0.004, 1.604, 0.355, 0x6a8170, 0.244);
  flask(k, 0.421, 1.604, 0.508, 0xb19c77, 0.165);
  k.box(0x5b625f, [0.176, 1.7215, 0.312], [0.181, 0.235, 0.205], 0.012);
  k.box(0x3b4444, [0.176, 1.826, 0.312], [0.188, 0.021, 0.214], 0.009);
  k.box(zinc, [0.176, 1.806, 0.419], [0.041, 0.041, 0.009], 0.003, 'alloy');
  mark('code', [0.176, 1.728, 0.416], 0.14);
  mark('provisions', [0.213, 1.964, 0.141], 0.045, -half + 0.019);
  for (const x of [-0.04, 0.39]) {
    k.box(0x504f40, [x, 0.85, 0.439], [0.409, 0.252, 0.42], 0.049, 'fabric');
    k.box(0x6b715f, [x, 0.911, 0.448], [0.39, 0.125, 0.433], 0.011, 'fabric');
    for (const s of [-1, 1]) {
      k.box(0x2f332a, [x + s * 0.118, 0.85, 0.447], [0.034, 0.256, 0.452], 0.011, 'fabric');
      k.box(brass, [x + s * 0.118, 0.871, 0.679], [0.051, 0.052, 0.016], 0.005, 'alloy');
      k.box(0x2f332a, [x + s * 0.118, 0.871, 0.689], [0.035, 0.025, 0.009], 0.004, 'fabric');
    }
    mark('code', [x, 0.914, 0.666], 0.103);
  }
}

export function lockers(k: Kit, mark: Mark) {
  k.at([-3.34, 0, 2.04], [0, half, 0], () => {
    k.pool([0.29, 0.005, 0.493], 3.133, 1.657);
    k.box(ink, [0.29, 0.115, 0.367], [2.355, 0.23, 0.646], 0.028);
    k.box(0x332e2b, [0.29, 2.485, 0.377], [2.416, 0.078, 0.732], 0.017);
    k.box(ink, [-0.594, 1.311, 0.347], [0.616, 2.288, 0.673], 0.02);
    k.box(ink, [1.059, 1.311, 0.347], [0.859, 2.288, 0.673], 0.02);
    door(k, mark, -0.61, 0.566, 0x555c5d, false);
    door(k, mark, 1.065, 0.788, 0x81796a, true);
    mark('badge', [-0.641, 1.722, 0.756], 0.212, -0.196);
    for (const x of [-0.892, -0.312, 0.645, 1.476]) {
      k.box(gunmetal, [x, 1.332, 0.384], [0.042, 2.312, 0.647], 0.011);
    }
    cubby(k, mark);
  });
}
