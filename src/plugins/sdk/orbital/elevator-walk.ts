import { MathUtils, Vector3 } from 'three/webgpu';
import type { ElevatorRide } from './elevator-ride';

const { clamp } = MathUtils;

export function cabinWalk() {
  const foot = new Vector3(),
    velocity = new Vector3(),
    intent = new Vector3(),
    normal = new Vector3();
  function place(x: number, z: number) {
    foot.set(x, 0, z);
    velocity.setScalar(0);
  }
  function constrain() {
    normal.set(clamp(foot.x, -1.26, 1.26), 0, clamp(foot.z, -1.24, 0.81)).sub(foot);
    const distance = normal.length();
    if (distance <= 0.4) return;
    normal.multiplyScalar(1 / distance);
    foot.addScaledVector(normal, distance - 0.4);
    velocity.addScaledVector(normal, -Math.min(0, velocity.dot(normal)));
  }
  function step(ride: ElevatorRide, turn: number, dt: number) {
    if (dt <= 0) return 0;
    const c = Math.cos(turn),
      s = Math.sin(turn);
    intent
      .set(ride.strafe * c - ride.forward * s, 0, -ride.forward * c - ride.strafe * s)
      .clampLength(0, 1)
      .multiplyScalar(ride.sprint ? 2.38 : 1.29);
    const response = intent.lengthSq() ? 19 : 32;
    const interval = Math.min(0.15, dt);
    const steps = Math.ceil(interval * 60);
    const t = interval / steps;
    const gain = -Math.expm1(-response * t);
    const coast = gain / response;
    let distance = 0;
    for (let i = 0; i < steps; i++) {
      const { x, z } = foot;
      foot.addScaledVector(intent, t - coast).addScaledVector(velocity, coast);
      velocity.lerp(intent, gain);
      constrain();
      distance += Math.hypot(foot.x - x, foot.z - z);
    }
    if (!intent.lengthSq() && velocity.lengthSq() < 1e-6) velocity.setScalar(0);
    return distance;
  }
  return { foot, place, step };
}
