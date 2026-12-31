import { type Works, ivory, porcelain, ink, slate, trim, lerp } from './sky-gate-works';
import { brass, nacre, gunmetal, facade, type Drum } from './sky-gate-summit-ring';
import { observatory } from './sky-gate-summit-fin';
import { overlook } from './sky-gate-summit-gardens';
import { loggia } from './sky-gate-summit-loggia';
import { apron, pierBays, type Frontage } from './sky-gate-summit-deck';

const pearl = 0xf7f0e0;
const gold = 0xffc270;

function rakers(w: Works, drum: Drum, h: number, base: number, top: number, head: number) {
  const flange = [
    [-1, -1, 0x465258],
    [-1, 0.71, porcelain],
    [-0.83, 1, ivory],
    [-0.64, 1, nacre],
    [-0.55, 0.72, trim],
    [0.55, 0.72, trim],
    [0.64, 1, nacre],
    [0.83, 1, ivory],
    [1, 0.71, porcelain],
    [1, -1, 0x465258],
    [-1, -1, 0x465258],
  ] as const;
  const leg = [
    [h - 0.29, 1.34, slate],
    [h + 2.1, 1.34, gunmetal],
    [h + 2.6, 1.21, brass],
    [h + 4.6, 1.17, nacre],
    [h + 11, 0.94, pearl],
    [top - 11, 0.82, ivory],
    [top - 3.4, 1.07, nacre],
    [top - 2.8, 1.07, brass],
    [top - 2.3, 1.2, trim],
    [top + 0.24, 1.2, slate],
  ] as const;
  for (const i of pierBays(drum)) {
    const column = drum.jamb(i, (base + head) * 0.5);
    w.skin(
      'alloy',
      (j, k) => (k < 3 || k > 6 ? leg[k]![2] : flange[j]![2]),
      flange.map((_, j) => j),
      leg.map((_, k) => k),
      (j, k) => {
        const [y, scale] = leg[k]!;
        const [l, d] = flange[j]!;
        return column(y, lerp(base, head, (y - h) / (top - h)), l * scale * 9.8, d * scale * 6.45);
      },
      (j, k) => [j * 4.7, leg[k]![0] - h],
    );
  }
}

function balcony(
  w: Works,
  drum: Drum,
  y: number,
  r: number,
  inside: number,
  details: Frontage = {},
) {
  const { profile, screen } = drum;
  apron(w, drum, y, r, inside, details);
  profile(y, 0, r - 2.1, [
    [0.31, r - 2.1, gunmetal, 'alloy'],
    [0.38, r - 2.1, 0xffbb7a, 'light'],
    [0.45, r - 2.1, gunmetal, 'alloy'],
    [0.45, r - 2.54, brass, 'alloy'],
    [0, r - 2.54, gunmetal, 'alloy'],
  ]);
  screen(y + 0.45, r - 2.31, y + 3.18, r - 2.55, 1);
  profile(y, 1.07, r - 2.345, [
    [1.07, r - 2.51, gunmetal, 'alloy'],
    [1.15, r - 2.51, brass, 'alloy'],
    [1.16, r - 2.345, brass, 'alloy'],
  ]);
  profile(y, 3.11, r - 2.47, [
    [3.22, r - 2.47, trim, 'alloy'],
    [3.24, r - 2.63, brass, 'alloy'],
    [3.11, r - 2.63, gunmetal, 'alloy'],
  ]);
}

function cornice(drum: Drum, top: number, rim: number, edge: number) {
  drum.profile(top, -16, rim, [
    [-16, edge - 12, 0x63594e, 'alloy'],
    [-16, edge - 9.6, ink, 'alloy'],
    [-15.2, edge - 8.6, gold, 'light'],
    [-15.2, edge - 7.4, ink, 'alloy'],
    [-13.7, edge - 3.5, trim, 'alloy'],
    [-11.3, edge - 0.6, porcelain],
    [-8.9, edge + 0.55, ivory],
    [-4.4, edge + 0.55, pearl],
    [-3.5, edge + 0.35, brass, 'alloy'],
    [-1.35, edge - 0.7, ivory],
    [0, edge - 2, nacre],
  ]);
}

function suites(w: Works, drum: Drum, roof: number) {
  const forward = drum.z < 0;
  const floors = forward
    ? ([
        [262, 253, 292],
        [246, 237, 274],
        [227, 222, 255],
        [225, 241, 282],
      ] as const)
    : ([
        [260, 246, 286],
        [234, 241, 282],
      ] as const);
  const pitch = (roof - 123 - 682) / floors.length;
  loggia(w, drum, 682, 306, false);
  if (forward) {
    loggia(w, drum, 682 + pitch * 2, 272, true);
    overlook(w, drum, 682 + pitch, 246);
  }
  for (const [i, [base, head, edge]] of floors.entries()) {
    const bottom = 682 + i * pitch;
    const next = bottom + pitch;
    facade(w, drum, bottom, base, next - 16, head, false);
    const ledge = i === 0 ? 306 : floors[i - 1]![2] - 2;
    const details: Frontage = {};
    if (!i) details.roof = 'lower';
    else if (forward && i === 2) details.roof = 'upper';
    else if (forward && i === 1) details.roof = 'gallery';
    if (!i) details.leg = [288, head + 13];
    else if (i === floors.length - 1) details.leg = [base + 16, head + 20];
    balcony(w, drum, bottom, ledge, base, details);
    if (details.leg) rakers(w, drum, bottom, details.leg[0], next - 16, details.leg[1]);
    if (i + 1 === floors.length)
      drum.profile(next, -16, head, [
        [-16, edge - 9, slate, 'alloy'],
        [-14, edge - 6, brass, 'alloy'],
        [-10, edge - 5, porcelain],
        [-4, edge - 7, ivory],
        [0, 270, nacre],
      ]);
    else cornice(drum, next, head, edge);
  }
}

function arrival(w: Works, drum: Drum, h: number) {
  drum.profile(h, -123, 270, [
    [-113, 276, slate, 'alloy'],
    [-111, 278, brass, 'alloy'],
    [-108, 284, trim, 'alloy'],
    [-101, 298, porcelain],
    [-96, 304, ivory],
    [-91, 307, pearl],
    [-85, 307, nacre],
    [-84, 306.5, brass, 'alloy'],
    [-80, 305, ivory],
    [-76, 301, porcelain],
    [-73, 296, nacre],
  ]);
  balcony(w, drum, h - 73, 296, 282);
  facade(w, drum, h - 73, 282, h - 29, 289, true);
  drum.profile(h, -29, 289, [
    [-29, 292, slate, 'alloy'],
    [-28, 293, gold, 'light'],
    [-26, 295, ink, 'alloy'],
    [-24, 298, gunmetal, 'alloy'],
    [-21, 300, brass, 'alloy'],
    [-17, 301, 0xadb2ae, 'alloy'],
    [-14, 301, ivory],
    [-11, 300, pearl],
    [-7, 295, ivory],
    [-3, 287, nacre],
    [0, 281, ivory],
    [0, 270, porcelain],
    [0, 268, brass, 'alloy'],
    [0, 255, slate, 'alloy'],
    [1, 253, trim, 'alloy'],
    [3, 250, nacre],
  ]);
}

export function summit(w: Works, drum: Drum, height: number) {
  suites(w, drum, height);
  arrival(w, drum, height);
  observatory(w, drum, height);
}
