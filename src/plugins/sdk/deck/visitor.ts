import { Group, MathUtils, Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import type { VehicleContext } from '../index';
import { CrewSteps } from './locomotion';
import { operator } from './operator';

interface Interior {
  floor: number;
  shoulder: readonly [number, number, number];
  ceiling: number;
  clear(x: number, z: number): boolean;
}

export function visitor(ctx: VehicleContext, parent: Group, room: Interior) {
  const anchor = new Group();
  anchor.position.y = room.floor;
  parent.add(anchor);
  const crew = operator(ctx, anchor);
  const steps = new CrewSteps();
  const frame = { x: 0, z: 0, yaw: 0, pitch: 0 };
  const arm = new Vector3(),
    target = new Vector3(),
    up = new Vector3(0, 1, 0);
  const basis = new Matrix4();
  let reach = 1,
    cut = true,
    inFrame = false;
  function advance(dt: number, distance: number, x: number, z: number, yaw: number, pitch: number) {
    frame.x = x;
    frame.z = z;
    frame.yaw = yaw;
    frame.pitch = pitch;
    steps.update(dt, distance, frame);
  }
  function clear(t: number) {
    return room.clear(frame.x + t * arm.x, frame.z + t * arm.z);
  }
  function show(dt: number, visible: boolean) {
    inFrame = crew(dt, steps, frame, visible);
  }
  function follow(dt: number, position: Vector3, look: Quaternion, third: boolean) {
    arm.set(...room.shoulder).applyQuaternion(look);
    let limit = 1;
    if (arm.y > 0) limit = Math.min(limit, (room.ceiling - position.y - 0.17) / arm.y);
    if (arm.y < 0) limit = Math.min(limit, (room.floor + 0.34 - position.y) / arm.y);
    if (!clear(limit)) {
      let t = 0;
      for (let i = 0; i < 10; i++) {
        const test = (t + limit) * 0.5;
        if (clear(test)) t = test;
        else limit = test;
      }
      limit = t;
    }
    reach = cut || limit < reach ? limit : MathUtils.damp(reach, limit, 14, dt);
    cut = false;
    show(dt, third && arm.length() * reach > 0.78);
    if (!inFrame) return;
    target.set(0, -0.68, -4.36).applyQuaternion(look).add(position);
    position.addScaledVector(arm, reach);
    look.setFromRotationMatrix(basis.lookAt(position, target, up));
  }
  return {
    steps,
    advance,
    follow,
    show,
    reset() {
      steps.reset();
      cut = true;
      inFrame = false;
    },
    subject() {
      if (inFrame) return anchor.localToWorld(new Vector3(frame.x, 1.06, frame.z));
      return undefined;
    },
  };
}
export type Visitor = ReturnType<typeof visitor>;
