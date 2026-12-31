import {
  archTop,
  benchTop,
  loungeOffset,
  clubFloor,
  daisEdge,
  hallEnd,
  hallWidth,
  plinth,
} from './gallery-plan';
import { clubStrips, upperPiers } from './club-lanterns';
import { mezzanine } from './mezzanine';
import {
  bronze,
  edge,
  heart,
  teak,
  joint,
  reveal,
  satin,
  type Point,
  type Shell,
  type Stock,
} from './shell-parts';

const smoked: Stock = ['wood', 0x78503b, 0.49, 0];
const moss: Stock = ['stone', 0x666761, 0.68, 0];
const limestone: Stock = ['stone', 0xd3c7ac, 0.56, 0];
const cedar: Stock = ['wood', 0xa47958, 0.41, 0];
const lamp: Stock = ['light', 0xffe1b0, 0, 0, 2.46];

function bench(b: Shell, z: number, width: number) {
  b.block(reveal, [6.739, 0.149, z], [0.772, 0.298, width - 0.245], 0.009);
  b.block(moss, [6.71, 0.152, z], [0.768, 0.269, width - 0.263], 0.008);
  b.block(smoked, [6.632, 0.337, z], [1.046, 0.082, width - 0.011], 0.008);
  b.block(bronze, [6.119, 0.346, z], [0.028, 0.021, width - 0.017], 0.003);
  for (let i = 0; i < benchTop.count; i++) {
    b.block(
      cedar,
      [
        benchTop.x - loungeOffset + benchTop.width / 2 + benchTop.pitch * i,
        benchTop.y - plinth - 0.0275,
        z,
      ],
      [benchTop.width, 0.055, width - 0.046],
      0.005,
      0.94 + 0.088 * Math.sin(i * 7.525),
    );
  }
  for (let i = 0; i < 4; i++) {
    const mid = z + width * ((i + 0.5) / 4 - 0.5);
    b.block(heart, [7.039, 0.887, mid], [0.096, 0.913, width * 0.25 - 0.008], 0.006, 1.04, 0.079);
    b.block(teak, [6.978, 0.888, mid], [0.04, 0.868, width * 0.25 - 0.015], 0.005, 0.96, 0.079);
  }
  b.block(satin, [7.002, 1.364, z], [0.151, 0.018, width - 0.005], 0.003);
}

function service(b: Shell) {
  const z = 7.78;
  b.block(reveal, [7.021, 1.229, z], [0.181, 2.458, 2.162], 0.008);
  for (const sign of [-1, 1]) {
    const t = z + sign * 0.493;
    b.block(smoked, [6.934, 1.224, t], [0.081, 2.39, 0.978], 0.004);
    b.block(cedar, [6.878, 1.301, t], [0.041, 2.206, 0.952], 0.004, 0.94);
    b.block(bronze, [6.869, 0.105, t], [0.053, 0.113, 0.952], 0.003);
    b.block(reveal, [6.838, 1.122, z + sign * 0.126], [0.051, 0.445, 0.102], 0.006);
    b.rod(satin, [6.819, 0.943, z + sign * 0.126], [6.819, 1.298, z + sign * 0.126], 0.016);
    b.block(edge, [6.966, 1.24, z + sign * 1.079], [0.31, 2.48, 0.135], 0.006);
  }
  b.block(heart, [6.901, 2.493, z], [0.412, 0.103, 2.303], 0.008);
  b.block(lamp, [6.855, 2.43, z], [0.039, 0.027, 1.94], 0.004);
}

export const rescueMount: Point = [10.173, 0, hallEnd + 9.99];

function dais(b: Shell) {
  const tiers = [
    [-0.262, 0],
    [-0.262, plinth / 2],
    [0, plinth / 2],
    [0, plinth],
    [0.148, plinth],
  ] as const;
  const count = 114;
  const pitch = (10 - hallEnd) / count;
  for (let i = 0; i < count; i++) {
    const a = hallEnd + i * pitch,
      c = a + pitch;
    const at = (z: number, d: number, h: number): Point => [daisEdge(z) + d, h, z];
    for (let k = 1; k < tiers.length; k++) {
      const [d, h] = tiers[k - 1]!,
        [u, v] = tiers[k]!;
      b.face(
        k % 2 ? limestone : heart,
        [at(a, d, h), at(c, d, h), at(c, u, v), at(a, u, v)],
        0.82,
        a,
      );
      if (k % 2) {
        b.rod(bronze, at(a, d - 0.002, v - 0.014), at(c, d - 0.002, v - 0.014), 0.012, 8);
      }
    }
    const n = 3;
    for (let j = 0; j < n; j++) {
      const x = (z: number, f: number) =>
        daisEdge(z) + 0.148 + ((hallWidth - daisEdge(z) - 0.148) * f) / n;
      const u = a + 0.002,
        v = c - 0.002;
      b.face(
        cedar,
        [
          [x(u, j), plinth, u],
          [x(v, j), plinth, v],
          [x(v, j + 1), plinth, v],
          [x(u, j + 1), plinth, u],
        ],
        0.77 + 0.123 * Math.sin(1726 * i + 63 * j),
        i,
        j * 112,
      );
    }
    b.face(
      smoked,
      [
        at(a, 0.148, plinth - 0.009),
        at(c, 0.148, plinth - 0.009),
        [hallWidth, plinth - 0.009, c],
        [hallWidth, plinth - 0.009, a],
      ],
      0.34,
      a,
    );
  }
}

function bays(b: Shell) {
  for (let i = 0; i < upperPiers.length; i++) {
    const z = upperPiers[i]!;
    b.block(smoked, [8.858, 1.51, z], [2.424, 2.47, 0.146], 0.009);
    b.block(bronze, [8.858, 0.344, z], [2.434, 0.127, 0.158], 0.004);
    b.block(bronze, [8.858, 2.485, z], [2.434, 0.026, 0.159], 0.003);
    if (i === 0) continue;
    const mid = (z + upperPiers[i - 1]!) / 2;
    for (const [bottom, h] of [
      [plinth, clubFloor - 0.17],
      [clubFloor, archTop],
    ] as const) {
      const y = bottom + (h - bottom) * 0.5;
      b.block(limestone, [8.924, h - 0.024, mid], [2.47, 0.05, 3.49], 0, 0.83);
      for (const x of [7.852, 9.861]) {
        b.block(bronze, [x, h - 0.053, mid], [0.063, 0.018, 3.486]);
      }
      for (const u of [mid - 1.398, mid + 1.398]) {
        b.block(heart, [8.856, h - 0.052, u], [2.369, 0.052, 0.094], 0.009);
      }
      if (bottom === plinth) {
        b.block(heart, [8.211, h - 0.082, mid], [0.151, 0.069, 3.39], 0.008);
        const strip = clubStrips.gallery;
        b.block(lamp, [strip.x, strip.y + 0.005, mid], [strip.width, 0.009, strip.length]);
        b.block(bronze, [8.139, h - 0.102, mid], [0.014, 0.025, 3.307]);
        if (i === 5 || i === 2) {
          for (let q = 0; q < 3; q++) {
            const v = mid + 1.028 * (q - 1);
            b.block(cedar, [10.047, 1.458, v], [0.028, 2.026, 0.974], 0.006, 0.804);
            b.block(smoked, [10.023, 1.458, v], [0.024, 1.976, 0.914], 0.008);
          }
          b.block(bronze, [9.987, 1.964, mid], [0.048, 0.482, 0.18], 0.008);
          b.rod(bronze, [9.993, 1.793, mid], [9.859, 1.793, mid], 0.021);
          b.rod(lamp, [9.863, 1.851, mid], [9.863, 2.104, mid], 0.083, 16);
          for (const t of [1.838, 2.096])
            b.rod(satin, [9.863, t, mid], [9.863, t + 0.018, mid], 0.092, 16);
        }
        for (let j = 0; j < 7; j++) {
          const v = mid + (j - 3) * 0.501;
          b.block(
            i === 3 ? limestone : smoked,
            [10.102, y, v],
            [0.079, h - bottom - 0.013, 0.497],
            0.005,
            0.944 + 0.052 * Math.sin(i * 70 + j),
          );
          b.block(bronze, [10.059, y, v + 0.224], [0.014, h - bottom - 0.013, 0.01]);
        }
      }
      if (bottom === clubFloor || i === 3 || i === 1) {
        b.rod(reveal, [8.732, h, mid], [8.732, h - 0.331, mid], 0.012);
        b.rod(satin, [8.732, h - 0.32, mid], [8.732, h - 0.351, mid], 0.142);
        for (let j = 0; j < 3; j++) {
          const a = (j * 2 * Math.PI) / 3,
            u = 8.732 + 0.173 * Math.sin(a),
            v = mid + 0.173 * Math.cos(a);
          b.rod(bronze, [8.732, h - 0.337, mid], [u, h - 0.317, v], 0.009, 10);
          b.rod(lamp, [u, h - 0.316, v], [u, h - 0.187, v], 0.064, 16);
          b.rod(bronze, [u, h - 0.319, v], [u, h - 0.298, v], 0.069, 16);
        }
      }
    }
  }
}

export function gallery(b: Shell, connected = false) {
  dais(b);
  mezzanine(b);
  bays(b);
  b.translated([loungeOffset, plinth, 0], (local) => {
    bench(local, 0.56, 3.29);
    service(local);
  });
  if (!connected) b.translated(rescueMount, (local) => headwall(local, clubFloor - 0.166));
}

export function headwall(b: Shell, h: number) {
  const f = (x: number) => -9.955 + 0.416 * ((x + 0.75) / 6.03) ** 2;
  const begin = -6.13,
    top = h - 0.02;
  b.block(moss, [-5.08, h * 0.5, -9.962], [2.126, h, 0.113]);
  b.block(joint, [-5.08, h * 0.5, -9.91], [2.126, h, 0.138]);
  for (let i = 0; i < 21; i++) {
    const x = begin + 0.052 + 0.099 * i;
    const d = 0.13 + 0.047 * Math.cos(i * 0.203) + 0.008 * Math.cos(2.632 * i);
    b.block(heart, [x, (top + 0.16) * 0.5, f(x) + 0.022], [0.089, top - 0.17, 0.087], 0.006, 0.84);
    b.block(
      cedar,
      [x, (top + 0.16) * 0.5, f(x) + d * 0.5],
      [0.064, top - 0.17, d],
      0.007,
      0.95 + 0.083 * Math.cos(i * 4.81),
    );
  }
  b.block(
    bronze,
    [-4.034, (top + 0.16) * 0.5, f(-4.034) + 0.041],
    [0.024, top - 0.17, 0.103],
    0.004,
  );
}
