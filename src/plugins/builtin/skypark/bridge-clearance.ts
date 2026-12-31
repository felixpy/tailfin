import type { Vector3 } from 'three/webgpu';

export function obstacle(x: number, z: number, width: number, depth: number, yaw = 0) {
  return { x, z, w: width * 0.5, d: depth * 0.5, c: Math.cos(yaw), s: Math.sin(yaw) };
}

type Obstacle = ReturnType<typeof obstacle>;
const skin = 0.000001;

export function clearance(
  side: number,
  front: number,
  aft: number,
  fittings: readonly Obstacle[],
  radius: number,
) {
  function clear(x: number, z: number, r = radius): boolean {
    if (!(r >= 0 && Math.abs(x) + r <= side && z - r >= front && z + r <= aft)) return false;
    for (let i = 0; i < fittings.length; ++i) {
      const box = fittings[i]!;
      const dx = x - box.x,
        dz = z - box.z;
      const u = Math.abs(dx * box.c - dz * box.s) - box.w;
      if (u >= r) continue;
      const v = Math.abs(dx * box.s + dz * box.c) - box.d;
      if (v < r && (u <= 0 || v <= 0 || u * u + v * v < r * r)) return false;
    }
    return true;
  }

  let distance = 0,
    nx = 0,
    nz = 0;
  function hit(t: number, x: number, z: number) {
    if (t < -skin || t >= distance) return;
    distance = Math.max(0, t);
    nx = x;
    nz = z;
  }

  function sweep(box: Obstacle, x: number, z: number, vx: number, vz: number) {
    const { w, d, s, c } = box;
    const u = x * c - z * s,
      v = x * s + z * c;
    const a = vx * c - vz * s,
      b = vx * s + vz * c;
    if (
      Math.abs(u) > w + radius + Math.abs(a) * distance ||
      Math.abs(v) > d + radius + Math.abs(b) * distance
    )
      return;
    if (Math.abs(a) > 1e-10) {
      const sign = a < 0 ? 1 : -1;
      const t = (sign * (w + radius) - u) / a;
      if (Math.abs(v + b * t) <= d) hit(t, sign * c, -sign * s);
    }
    if (Math.abs(b) > 1e-10) {
      const sign = b < 0 ? 1 : -1;
      const t = (sign * (d + radius) - v) / b;
      if (Math.abs(u + a * t) <= w) hit(t, sign * s, sign * c);
    }
    for (let i = -1; i <= 1; i += 2) {
      for (let j = -1; j <= 1; j += 2) {
        const x0 = u - i * w,
          z0 = v - j * d;
        const along = -(a * x0 + b * z0);
        if (along <= 0 || along > distance + radius) continue;
        const across = a * z0 - b * x0;
        const h = radius * radius - across * across;
        if (h <= 0) continue;
        const t = along - Math.sqrt(h);
        const px = (x0 + a * t) / radius,
          pz = (z0 + b * t) / radius;
        if (i * px >= 0 && j * pz >= 0) hit(t, c * px + s * pz, c * pz - s * px);
      }
    }
  }

  function move(point: Vector3, dx: number, dz: number): void {
    for (let pass = 0; pass < 6; ++pass) {
      const length = Math.hypot(dx, dz);
      if (!Number.isFinite(length) || length < 1e-10) return;
      const vx = dx / length,
        vz = dz / length;
      const { x, z } = point;
      distance = length + skin;
      if (vx > 0) hit((side - radius - x) / vx, -1, 0);
      if (vx < 0) hit((-side + radius - x) / vx, 1, 0);
      if (vz > 0) hit((aft - radius - z) / vz, 0, -1);
      if (vz < 0) hit((front + radius - z) / vz, 0, 1);
      for (let i = 0; i < fittings.length; ++i) {
        const box = fittings[i]!;
        sweep(box, x - box.x, z - box.z, vx, vz);
      }
      if (distance > length) {
        point.x += dx;
        point.z += dz;
        return;
      }
      const travel = Math.max(0, distance - skin);
      point.x += vx * travel;
      point.z += vz * travel;
      const slide = (vx * nz - vz * nx) * (length - travel);
      dx = nz * slide;
      dz = -nx * slide;
    }
  }
  return { clear, move };
}
