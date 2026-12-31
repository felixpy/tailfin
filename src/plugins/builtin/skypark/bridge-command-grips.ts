import * as T from 'three/webgpu';
import { box, disc, frame, rail, type Finishes } from './cockpit-hardware';
import { shafts } from './bridge-quadrant';
import { handled } from './bridge-handling';

function arc(g: T.Group, mat: T.Material, r: number, depth: number, start: number, span: number) {
  const tube = new T.TorusGeometry(r, depth, 16, Math.max(12, Math.round(13 * span)), span);
  const rim = new T.Mesh(tube.rotateZ(start), mat);
  g.add(rim);
  return rim;
}

const spindle = 264;

function survey(grip: T.Group, lever: T.Group, m: Finishes) {
  box(grip, m.satin, [0, spindle / 2 - 11, -5], [43, spindle - 6, 43], 13);
  const wheel = frame(grip, [0, spindle, -8], -0.54);
  disc(wheel, m.carbon, [0, 0, -13], 43, 43, 32);
  disc(wheel, m.satin, [0, 0, 9], 37, 11, 32, 32);
  disc(wheel, m.rubber, [0, 0, 17], 28, 8, 30);
  disc(wheel, m.red, [0, 0, 23], 14, 11, 18);
  handled(arc(wheel, m.grip, 121, 18, 0, Math.PI * 2), [82, 83, 12], [63, 58, 21]);
  for (let i = 0; i < 3; i++) {
    const spoke = frame(wheel, [0, 0, 0], 0, 0, (i * 2 * Math.PI) / 3);
    box(spoke, m.satin, [0, 75, -5], [25, 94, 15], 6);
    box(spoke, m.liner, [0, 75, 1], [12, 72, 9], 4);
    arc(spoke, m.edge, 121, 19, Math.PI / 2 - 0.16, 0.32);
    box(spoke, m.red, [0, 121, 20], [9, 28, 4], 2);
  }
  const spinner = frame(wheel, [-120, 0, 23]);
  disc(spinner, m.satin, [0, 0, 0], 18, 28);
  handled(disc(spinner, m.grip, [0, 0, 44], 23, 71, 28, 29), [0, 17, 15], [28, 25, 46]);
  disc(spinner, m.satin, [0, 0, 80], 24, 7, 20);
  disc(spinner, m.rubber, [0, 0, 85], 18, 8);
  box(lever, m.satin, [0, 204, 0], [shafts.nadir.width, 394, shafts.nadir.depth], 8);
  box(lever, m.liner, [0, 333, 0], [52, 102, 59], 12);
  for (const s of [-1, 1]) {
    box(lever, m.satin, [s * 30, 365, 0], [13, 99, 60], 6);
    box(lever, m.red, [s * 33, 368, 31], [5, 67, 7], 3);
  }
  const cross = frame(lever, [0, 421, 0], 0, Math.PI / 2);
  disc(cross, m.carbon, [0, 0, 0], 44, 202, 30);
  for (const s of [-1, 1]) {
    handled(disc(cross, m.red, [0, 0, s * 64], 46, 68, 48), [-20, 29, 2], [47, 43, 47], 0.9);
    disc(cross, m.rubber, [0, 0, s * 105], 47.5, 21, 48);
    disc(cross, m.edge, [0, 0, s * 117], 32, 8, 40, 31);
    disc(cross, m.carbon, [0, 0, s * 122], 18, 7, 8);
    for (const d of [-1, 1]) disc(cross, m.carbon, [0, 0, s * 68 + d * 22], 46.8, 3, 48);
  }
  box(lever, m.satin, [0, 344, 43], [35, 22, 42], 6);
  box(lever, m.rubber, [0, 344, 62], [109, 24, 27], 10);
  box(lever, m.ivory, [0, 425, 44], [29, 9, 6], 2);
}

function harness(grip: T.Group, lever: T.Group, m: Finishes) {
  box(grip, m.satin, [0, spindle / 2 + 1.5, -5], [46, spindle - 4, 55], 17);
  const yoke = frame(grip, [0, spindle, 0], -0.35);
  arc(yoke, m.satin, 112, 19, 0.68, Math.PI * 2 - 1.36);
  handled(arc(yoke, m.grip, 112, 22, Math.PI * 0.61, Math.PI * 0.78), [-109, 18, 12], [31, 72, 29]);
  for (const side of [-1, 1]) {
    const joint = Math.PI * (1 + side * 0.39);
    arc(yoke, m.satin, 112, 23.5, joint - 0.041, 0.082);
    arc(yoke, m.liner, 112, 24, joint - 0.02, 0.04);
  }
  for (const s of [-1, 1]) {
    rail(yoke, m.satin, [0, 0, 0], [86, s * 71, 0], 25, 36, 8);
    rail(yoke, m.liner, [86, s * 71, 0], [86, s * 34, 0], 37, 46, 12);
    disc(yoke, m.satin, [86, s * 71, 0], 21, 48, 24);
    disc(yoke, m.liner, [86, s * 71, 0], 12, 50, 20);
    disc(yoke, m.rubber, [86, s * 71, 0], 8, 56, 6);
  }
  box(yoke, m.grip, [86, 0, 0], [52, 119, 59], 20);
  box(yoke, m.ivory, [86, 0, 28], [17, 70, 5], 2);
  disc(yoke, m.fascia, [0, 0, 0], 46, 64, 22);
  disc(yoke, m.satin, [0, 0, 33], 39, 11, 24, 36);
  disc(yoke, m.liner, [0, 0, 41], 29, 12, 24);
  disc(yoke, m.accent, [0, 0, 49], 16, 8, 22);
  box(lever, m.satin, [0, 169, 0], [shafts.corona.width, 324, shafts.corona.depth], 12);
  box(lever, m.liner, [0, 310, 0], [78, 54, 59], 13);
  for (const s of [-1, 1]) {
    rail(lever, m.satin, [s * 21, 301, 0], [s * 112, 387, 0], 27, 39, 11);
    box(lever, m.fascia, [s * 112, 396, 0], [34, 86, 66], 16);
    disc(lever, m.satin, [s * 112, 400, 32], 24, 11, 22);
    disc(lever, m.rubber, [s * 112, 400, 40], 14, 9, 8);
  }
  const handle = frame(lever, [0, 411, 0], 0, Math.PI / 2);
  disc(handle, m.satin, [0, 0, 0], 39, 245, 32);
  handled(disc(handle, m.grip, [0, 0, 0], 43, 179, 36), [-28, 24, 12], [42, 36, 77]);
  for (const s of [-1, 1]) disc(handle, m.edge, [0, 0, s * 89], 45, 8, 28);
  box(lever, m.ivory, [0, 423, 41], [134, 6, 4], 2);
  box(lever, m.accent, [0, 395, 41], [23, 12, 6], 3);
}

export function specialistGrips(
  id: 'corona' | 'nadir',
  m: Finishes,
  stick: T.Group,
  thrust: T.Group,
) {
  if (id === 'corona') harness(stick, thrust, m);
  else survey(stick, thrust, m);
}
