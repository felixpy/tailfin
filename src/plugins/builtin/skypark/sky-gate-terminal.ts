import type { Point } from './spec';
import { entrance } from './sky-gate-terminal-vestibule';
import { spanX } from './sky-gate-span';
import { type Works, ivory, porcelain, ink, slate, trim, span, turn, lerp } from './sky-gate-works';
import { brass, nacre, gunmetal, rotunda, type Drum } from './sky-gate-summit-ring';
import { summit } from './sky-gate-summit';

const alabaster = 0xc3bcac;

type Finish = Parameters<Works['skin']>[0];
type Course = Drum['course'];

function lift(w: Works, x: number, z: number, grade: number, drum: Drum) {
  const { course, run, at, jamb } = rotunda(w, x, z, 4.79, 28);
  const side = Math.sign(x);
  const start = (-side * turn) / 4;
  const surround = (
    finish: Finish,
    tint: number,
    h: number,
    r: number,
    top: number,
    rim: number,
  ) => {
    const edge = (i: number, j: number) => {
      const radius = j ? rim : r;
      const corner = Math.asin(17.49 / (4.79 * radius));
      const angle = i === 0 ? corner : i === 28 ? turn - corner : (i * turn) / 28;
      return at(start + angle, grade + (j ? top : h), radius);
    };
    const stations = span(0, 28, 28);
    const distance = w.course(stations, (i) => edge(i, 0));
    w.skin(finish, tint, stations, [0, 1], edge, (i, j) => [
      distance(i),
      j * Math.hypot(top - h, rim - r),
    ]);
  };
  surround('ashlar', alabaster, -0.32, 53, 2.7, 53);
  surround('ceramic', ivory, 2.7, 53, 4.1, 49);
  const levels = Math.ceil((376 - grade) / 60);
  const pitch = (376 - grade - 4.1) / levels;
  for (let j = 0; j < levels; j++) {
    const a = grade + 4.1 + pitch * j;
    course(a, 49, a + pitch - 5, 49, 'rooms', 0xfff3dd);
    course(a + pitch - 5, 49, a + pitch - 3, 52, 'alloy', gunmetal);
    course(a + pitch - 3, 52, a + pitch - 1, 52, 'ceramic', nacre);
    course(a + pitch - 1, 52, a + pitch, 49, 'alloy', brass);
  }
  for (let i = 0; i < run.length - 1; i++) {
    const post = jamb(i, 49);
    const profile = [
      [-1.23, -0.55, slate],
      [-1.23, 2.63, brass],
      [1.23, 2.63, brass],
      [1.23, -0.55, slate],
    ] as const;
    w.skin(
      'alloy',
      (j) => profile[j]![2],
      [0, 1, 2, 3],
      [grade + (i === (side > 0 ? 0 : 14) ? 8.49 : 2.9), 379.6],
      (j, h) => post(h, 49, profile[j]![0], profile[j]![1]),
    );
  }
  entrance(w, x, z, grade);
  course(376, 49, 380, 54, 'alloy', gunmetal);
  course(380, 54, 385, 54, 'plate', nacre);
  course(385, 54, 387, 53, 'alloy', brass);
  const section = drum.run.map((_, i) => i);
  const edge = (i: number) => at(run[i]!, 387, 53);
  const length = w.course(section, (i) => drum.at(drum.run[i]!, 414, 150));
  w.skin(
    'plate',
    porcelain,
    section,
    [0, 1],
    (i, j) => {
      if (j) return drum.at(drum.run[i]!, 414, 150);
      const a = edge(Math.floor(i / 2)),
        b = edge(Math.ceil(i / 2));
      return [(a[0] + b[0]) / 2, 387, (a[2] + b[2]) / 2];
    },
    (i, j) => [length(i), j * 95],
  );
}

export const backing = 302;

function abutment(w: Works, drum: Drum, side: number, z: number) {
  const angle = (-side * turn) / 4;
  const step = turn / (drum.run.length - 1);
  const section = [
    [533, 230, 0, 'plate', nacre],
    [589, 276, 1, 'plate', nacre],
    [628, 310, 1, 'plate', nacre],
    [637, 314, 1, 'plate', ivory],
    [640, 308, 1, 'alloy', trim],
    [663, 308, 1, 'rooms', 0xfffcf3],
    [666, 315, 1, 'alloy', slate],
    [673, 315, 1, 'plate', ivory],
    [678, 310, 0.84, 'plate', ivory],
    [682, 306, 0, 'alloy', trim],
  ] as const;
  const face = (t: number, i: number): Point => {
    const [y, r, weight] = section[i]!;
    const [x, , station] = drum.at(angle + t * step, y, r);
    const blend = weight * Math.min(1, (6 - Math.abs(t)) / 2);
    return [lerp(x, side * backing, blend), y, lerp(station, z + side * t * 63, blend)];
  };
  for (let i = 1; i < section.length; i++) {
    const [y, r] = section[i - 1]!;
    const [top, rim, , finish, tint] = section[i]!;
    drum.course(y, r, top, rim, finish, tint, side);
    for (const [a, b] of [
      [-6, -4],
      [-4, 4],
      [4, 6],
    ] as const)
      w.skin('plate', a === -4 ? nacre : porcelain, span(a, b, b - a), [i - 1, i], face, (t, j) => [
        t * 63,
        section[j]![0],
      ]);
  }
}

function shoulder(course: Course) {
  course(414, 150, 445, 198, 'plate', nacre);
  course(445, 198, 449, 199, 'alloy', brass);
  course(449, 199, 451, 193, 'alloy', ink);
  course(451, 193, 515, 207, 'rooms', 0xfffcf3);
  course(515, 207, 519, 226, 'alloy', slate);
  course(519, 226, 525, 231, 'plate', porcelain);
  course(525, 231, 533, 230, 'alloy', gunmetal);
}

export function terminal(w: Works, side: number, z: number, height: number, grade: number) {
  const x = spanX(1830) * side;
  const drum = rotunda(w, x, z, 1.61, 56);
  lift(w, 592 * side, z, grade, drum);
  abutment(w, drum, side, z);
  shoulder(drum.course);
  summit(w, drum, height);
}
