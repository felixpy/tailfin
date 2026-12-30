import { Group } from 'three/webgpu';
import type { VehicleContext } from '@/plugins/sdk';
import { Parts } from './room-parts';
import { lowerContact, releaseStroke, captureStroke, type ElevatorRide } from './elevator-ride';
import { mount, structure } from './elevator-model-yard';
import { gangway } from './elevator-gangway';
import { suspension } from './elevator-suspension';
import { landing } from './elevator-landing';

export function elevatorTerminals(ctx: VehicleContext) {
  const top = new Group(),
    base = new Group();
  top.name = 'Selene · upper concourse';
  base.name = 'Selene · transfer concourse';
  const finish = structure(ctx);
  const frame = new Parts();
  suspension(frame);
  mount(ctx, top, 'suspension gantry', frame, finish);
  const capture = landing(ctx, base, finish);
  const port = gangway(ctx, top, finish),
    dock = gangway(ctx, base, finish);
  function animate(ride: ElevatorRide) {
    top.position.y = ride.travel;
    base.position.y = ride.lowerAltitude - ride.altitude;
    base.visible = base.position.y > -20000;
    top.visible = top.position.y < 24000;
    const settle = lowerContact(ride.tripTime, ride.up);
    const free = ride.up ? 1 - captureStroke(ride.tripTime) : releaseStroke(ride.tripTime);
    port.position.z = 0.47 * free;
    dock.position.z = 0.47 * (1 - settle);
    capture(ride.destination, settle);
  }
  return { top, base, animate };
}
