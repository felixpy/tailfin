import { clearance, obstacle } from './bridge-clearance';
import { chair, desk } from './bridge-footings';
import { comms } from './bridge-headset';
import type { ShipId } from './spec';

export function bridgeFloorplan(id: ShipId) {
  const radio = comms[id];
  const fittings = [
    obstacle(0, -0.38, 1.08, 0.81),
    obstacle(0, 2.06, 2.18, 0.44),
    obstacle(-5.56, 0.4, 0.57, 0.76),
  ];
  for (const side of [-1, 1]) {
    fittings.push(
      obstacle(side * 5.68, 0.88, 0.54, 2.37),
      obstacle(side * 2.925, 2.025, 1.86, 0.58),
    );
    const yaw = side * desk.yaw;
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    const bank = (u: number, v: number, w: number, d: number) =>
      obstacle(
        (side * desk.x + c * u + s * v) * 0.001,
        (desk.z + c * v - s * u) * 0.001,
        0.001 * w,
        0.001 * d,
        yaw,
      );
    fittings.push(
      bank(0, -90, 2200, 1100),
      obstacle(
        (side * chair.x + s * chair.pivotZ) * 0.001,
        (chair.z + c * chair.pivotZ) * 0.001,
        0.73,
        0.98,
        yaw,
      ),
    );
    if (side === radio.side) {
      const length = radio.reach + 175;
      fittings.push(bank(-side * (1028 + length * 0.5), radio.rail + 111, length, 282));
    }
  }
  return {
    spawn: [-radio.side * 0.9, 0.32] as const,
    floor: (_x: number, _z: number) => -1.65,
    ...clearance(5.54, -5.235, 1.965, fittings, 0.238),
  };
}
