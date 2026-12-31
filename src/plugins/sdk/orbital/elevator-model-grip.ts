import type { Parts } from './room-parts';
import { gun, rubber, shadow, zinc } from './room-parts';
import { disk, fixture, nickel, turn } from './capsule-model-skin';
import { bronze, champagne, leather, umber } from './elevator-model-trim';

export const handhold = { offset: 1.337, center: 1.0195, reach: 0.111, pitch: 0.2485 };

function saddle(rail: Parts, sign: number) {
  const y = sign * handhold.pitch;
  disk(rail, shadow, 0.012, 0.0405, 0.005, 32, 0, y);
  disk(rail, bronze, 0.016, 0.038, 0.011, 32, 0, y);
  disk(rail, nickel, 0.026, 0.034, 0.003, 32, 0, y);
  disk(rail, gun, 0.028, 0.024, 0.006, 24, 0, y);
  disk(rail, champagne, 0.033, 0.019, 0.007, 24, 0, y);
  disk(rail, nickel, 0.039, 0.014, 0.066, 24, 0, y);
  for (const d of [-1, 1]) {
    disk(rail, umber, 0.028, 0.004, 0.0018, 12, 0, y + d * 0.029);
    disk(rail, zinc, 0.029, 0.0035, 0.0015, 12, 0, y + d * 0.029);
    disk(rail, shadow, 0.03, 0.0017, 0.0009, 6, 0, y + d * 0.029);
  }
  const cap = fixture(rail, [0, y, handhold.reach], sign > 0 ? 0 : Math.PI);
  turn(
    cap,
    champagne,
    [
      [-0.032, 0.0201],
      [-0.032, 0.023],
      [-0.0305, 0.0247],
      [-0.026, 0.0247],
      [-0.025, 0.024],
      [-0.019, 0.024],
      [-0.018, 0.0245],
      [0.023, 0.0245],
      [0.025, 0.0238],
      [0.028, 0.02],
      [0.0285, 0.018],
      [0.0285, 0.011],
    ],
    32,
  );
  turn(
    cap,
    gun,
    [
      [-0.011, 0.024],
      [-0.01, 0.0248],
      [0.01, 0.0248],
      [0.011, 0.024],
    ],
    32,
  );
  turn(
    cap,
    nickel,
    [
      [-0.008, 0.0245],
      [-0.007, 0.0251],
      [0.007, 0.0251],
      [0.008, 0.0245],
    ],
    32,
  );
  cap.rod(rubber, [0, 0.024, 0], [0, 0.029, 0], 0.0119, 24);
  cap.rod(zinc, [0, 0.028, 0], [0, 0.03, 0], 0.0094, 24);
  cap.rod(gun, [0, 0.029, 0], [0, 0.0305, 0], 0.0044, 6);
}

export function handrail(wall: Parts, side: number) {
  const r = handhold;
  const rail = fixture(wall, [side * r.offset, r.center, 0]);
  const leatherwork = fixture(rail, [0, 0, r.reach]);
  leatherwork.rod(umber, [0, -0.229, 0], [0, 0.229, 0], 0.0217, 28);
  turn(
    leatherwork,
    leather,
    [
      [-0.215, 0.0212],
      [-0.214, 0.0225],
      [-0.211, 0.023],
      [-0.135, 0.0232],
      [-0.065, 0.0226],
      [0.067, 0.0224],
      [0.142, 0.023],
      [0.211, 0.023],
      [0.214, 0.0225],
      [0.215, 0.0212],
    ],
    32,
  );
  for (const s of [-1, 1]) saddle(rail, s);
}
