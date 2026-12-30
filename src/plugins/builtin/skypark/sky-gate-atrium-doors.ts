import { Group, type Matrix4, type Mesh } from 'three/webgpu';
import type { ShipContext } from './spec';
import type { Coatings } from './sky-gate-finish';
import { Works } from './sky-gate-works';
import { proximity } from './proximity';

const bronze = 0xa48357;
const recess = 0x252526;

function portico() {
  const w = new Works();
  w.block('trim', 0x99856b, 0, 0.028, -0.137, 4.36, 0.056, 0.375);
  w.block('trim', 0x363332, 0, 0.053, -0.311, 4.21, 0.017, 0.017);
  for (const side of [-1, 1]) {
    w.block('trim', recess, side * 2.076, 1.282, 0.067, 0.136, 2.53, 0.536);
    w.block('trim', bronze, side * 2.058, 1.278, -0.203, 0.068, 2.49, 0.047);
    w.block('trim', 0x594437, side * 2.097, 0.145, -0.148, 0.166, 0.254, 0.2);
    w.block('trim', recess, side * 0.028, 1.23, 0.059, 0.055, 2.371, 0.23);
    w.block('trim', bronze, side * 0.134, 1.022, -0.137, 0.036, 0.434, 0.031);
    for (const h of [0.843, 1.201])
      w.block('trim', 0x83603c, side * 0.134, h, 0.021, 0.044, 0.056, 0.318);
    w.block('trim', recess, side * 1.946, 3.282, -0.501, 0.06, 0.061, 1.57);
    w.beam('trim', bronze, [side * 1.946, 4.4, 0.123], [side * 1.946, 3.295, -1.117], 0.042);
    w.block('trim', bronze, side * 1.946, 4.41, 0.076, 0.119, 0.274, 0.392);
    w.block('trim', 0x574e43, side * 2.035, 2.875, -0.102, 0.103, 0.735, 0.52);
  }
  w.block('trim', recess, 0, 2.511, 0.078, 4.294, 0.135, 0.604);
  w.block('trim', bronze, 0, 2.497, -0.226, 4.22, 0.055, 0.035);
  w.block('trim', 0x222830, 0, 3.198, -0.561, 4.92, 0.095, 1.59);
  w.block('trim', bronze, 0, 3.179, -1.364, 4.922, 0.052, 0.042);
  for (let i = 0; i < 10; i++)
    w.block('trim', 0x947152, 0, 3.125, -0.159 - i * 0.12, 4.811, 0.057, 0.082);
  return w;
}

export function atriumDoors(ctx: ShipContext, paint: Coatings, placements: Matrix4[]) {
  const door = portico().finish(ctx, paint).children[0] as Mesh;
  const entries = new Group();
  for (const side of [-1, 1]) {
    const line = proximity(
      ctx,
      'Sky Gate · hotel entrances',
      door.geometry,
      paint.trim,
      placements,
      145,
      12,
    );
    line.scale.x = side;
    entries.add(line);
  }
  return entries;
}
