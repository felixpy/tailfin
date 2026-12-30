import { Group, MathUtils, type Object3D } from 'three/webgpu';
import type { ElevatorRide, Park } from './elevator-ride';
import { shutterClosure } from './elevator-ride';

type Station = Park | 'selene';
const berths: Record<Station, readonly [number, number, number]> = {
  'sky-gate': [5300, -0.56, 0.12],
  corona: [1870, 0.38, -0.08],
  nadir: [1320, -0.46, 0.11],
  selene: [17100, -0.91, -0.14],
};

export function rendezvousPose(mount: Group, id: Station, gap: number, time: number) {
  const [clearance, bearing, along] = berths[id];
  const d = Math.abs(gap);
  const approach = MathUtils.smootherstep(d, 0, clearance * 3.8);
  const orbit = id === 'selene';
  const run = d / Math.hypot(1, d / (orbit ? 51000 : 32000));
  const lateral = clearance + run * (orbit ? 2.75 : 3.21);
  mount.visible = shutterClosure(time) < 1;
  mount.position.set(lateral, gap, along * lateral * (1 - 1.9 * approach));
  mount.rotation.y = bearing;
}

export function rendezvous(ride: ElevatorRide, origin: Park | undefined, hull?: Object3D) {
  const start = new Group();
  start.name = 'Departure berth';
  const finish = ride.recoveryMount;
  finish.name = 'Arrival berth';
  function board() {
    if (!hull || start.children.length) return;
    const exterior = hull.clone();
    exterior.visible = true;
    start.add(exterior);
  }
  function update() {
    const orbit = ride.travel;
    const park = ride.lowerAltitude - ride.altitude;
    rendezvousPose(start, origin ?? 'selene', ride.up ? park : orbit, ride.tripTime);
    if (ride.selected && ride.departed) {
      rendezvousPose(finish, ride.stop.id, ride.up ? orbit : park, ride.tripTime);
    } else finish.visible = false;
  }
  return { start, finish, board, update };
}
