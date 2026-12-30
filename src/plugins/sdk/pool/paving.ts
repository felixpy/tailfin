import { gallery } from './glass-walk';

export type Paving = readonly [
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  columns: number,
  rows: number,
];

export const groutWidth = 0.0038;
export const easedEdge = 0.0028;
export const stonePitch = 1.5;

type Courses = readonly Paving[];
export function pavingPlan(walkway: boolean): readonly [Courses, Courses, Courses, Courses] {
  return [
    walkway
      ? [
          [-7.2, gallery.inside, -10, gallery.front, 4, 1],
          [-7.2, gallery.inside, gallery.rear, 10, 4, 4],
        ]
      : [[-7.2, -4.2, -10, 10, 4, 16]],
    walkway ? [[4.2, 6.12, -10, 10, 3, 24]] : [[4.2, 7.2, -10, 10, 4, 16]],
    [[-4.2, 4.2, -10, -9.4, 7, 1]],
    [[-4.2, 4.2, 6.4, 10, walkway ? 12 : 7, walkway ? 5 : 4]],
  ];
}

export function stoneOrigin(x: number, y: number, z: number) {
  return 37.31 * Math.sin(x * 41.21 + z * 183.53 + y * 13.03);
}
