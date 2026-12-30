import { Vector2 } from 'three/webgpu';
import type { Footprint, SlidingWall } from './plan';

export function pushCircle(foot: Vector2, radius: number, wall: Footprint, velocity?: Vector2) {
  const { x, z, w, d, r } = wall;
  const dx = foot.x - x,
    dz = foot.y - z;
  const px = Math.abs(dx) - (w / 2 - r),
    pz = Math.abs(dz) - (d / 2 - r);
  const reach = r + radius;
  if (px >= reach || pz >= reach) return;
  const ax = dx < 0 ? -1 : 1,
    az = dz < 0 ? -1 : 1;
  let nx = px > pz ? ax : 0,
    nz = px > pz ? 0 : az;
  let dist = Math.max(px, pz);
  if (px > 0 && pz > 0) {
    dist = Math.hypot(px, pz);
    if (dist >= reach) return;
    nx = (px * ax) / dist;
    nz = (pz * az) / dist;
  }
  foot.x += nx * (reach - dist);
  foot.y += nz * (reach - dist);
  if (!velocity) return;
  const impulse = Math.min(0, nx * velocity.x + nz * velocity.y);
  velocity.x -= nx * impulse;
  velocity.y -= nz * impulse;
}

function pushPanel(foot: Vector2, radius: number, wall: SlidingWall, velocity: Vector2) {
  const center = wall.openingX;
  if (center === undefined) return pushCircle(foot, radius, wall, velocity);
  const side = wall.x - center;
  if ((foot.x - center) * side < 0) return;
  pushCircle(foot, radius, wall, velocity);
  if ((foot.x - center) * side >= 0) return;

  const gap = Math.abs(side) - wall.w / 2;
  const stop = wall.d / 2 + Math.sqrt(Math.max(0, radius * radius - gap * gap));
  foot.set(center, wall.z + (foot.y < wall.z ? -stop : stop));
  velocity.setScalar(0);
}

export function walker(blocks: readonly Footprint[], radius = 0.238) {
  const foot = new Vector2();
  const velocity = new Vector2();
  const wanted = new Vector2();
  function place(x: number, z: number) {
    foot.set(x, z);
    velocity.setScalar(0);
  }
  function advance(
    dt: number,
    input: Vector2,
    bearing: number,
    moving: readonly SlidingWall[] = [],
  ) {
    if (dt <= 0) return 0;
    const duration = Math.min(2, dt);
    const steps = Math.ceil(duration * 90),
      t = duration / steps;
    const c = Math.cos(bearing),
      s = Math.sin(bearing);
    wanted.set(input.x * c - input.y * s, -input.y * c - input.x * s);
    const response = wanted.lengthSq() ? 20 : 33;
    const gain = -Math.expm1(-response * t);
    const coast = gain / response;
    let distance = 0;
    for (let i = 0; i < steps; i++) {
      const x = foot.x,
        z = foot.y;
      foot.addScaledVector(wanted, t - coast).addScaledVector(velocity, coast);
      velocity.lerp(wanted, gain);
      for (let j = 0; j < 2; j++) {
        for (const b of blocks) pushCircle(foot, radius, b, velocity);
        for (const b of moving) pushPanel(foot, radius, b, velocity);
      }
      distance += Math.hypot(foot.x - x, foot.y - z);
    }
    if (velocity.lengthSq() < 1e-6) velocity.setScalar(0);
    return distance;
  }
  return { foot, velocity, place, advance };
}
