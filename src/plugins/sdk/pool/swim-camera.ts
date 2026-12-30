import { MathUtils, Vector3, type Euler } from 'three/webgpu';
import { lookPitch } from '../look-pitch';
import { stairwell, waterDatum as water } from './pool-entry';
import { x as divider } from './lane-axis';
import { hallEnd, arcade, clubFloor, archTop } from './gallery-plan';
import { upperPiers } from './club-lanterns';
import type { Swimmer } from './swim-avatar';

const { clamp, smoothstep, lerp, damp } = MathUtils;
const { sin, cos, atan2 } = Math;
const poolLeft = -3.6,
  poolRight = 3.6,
  poolFront = -8.76,
  poolBack = 5.76;

function clearSwimmer(
  lens: Vector3,
  target: Vector3,
  left: number,
  right: number,
  back: number,
  moving = false,
) {
  const radius = 2.22;
  const dx = lens.x - target.x,
    dz = lens.z - target.z;
  const distance = Math.hypot(dx, dz);
  if (distance >= radius) return;
  let best = Infinity;
  function consider(x: number, z: number) {
    if (!moving && (x < left || x > right || z < poolFront || z > back)) return;
    x = clamp(x, left, right);
    z = clamp(z, poolFront, back);
    const loss = Math.max(0, radius - Math.hypot(x - target.x, z - target.z));
    const cost = (x - target.x - dx) ** 2 + (z - target.z - dz) ** 2 + 4 * loss ** 2;
    if (cost < best) {
      best = cost;
      lens.x = x;
      lens.z = z;
    }
  }
  if (distance > 0)
    consider(target.x + (dx * radius) / distance, target.z + (dz * radius) / distance);
  function lateral(x: number) {
    if (Math.abs(x - target.x) >= radius) return;
    const along = Math.sqrt(radius ** 2 - (x - target.x) ** 2);
    consider(x, target.z + along);
    consider(x, target.z - along);
  }
  function longitudinal(z: number) {
    if (Math.abs(z - target.z) >= radius) return;
    const along = Math.sqrt(radius ** 2 - (z - target.z) ** 2);
    consider(target.x + along, z);
    consider(target.x - along, z);
  }
  lateral(left);
  lateral(right);
  longitudinal(poolFront);
  longitudinal(back);
}

function throughLobby(point: Vector3, target: Vector3, opening: number) {
  const frame = 9.55;
  if (Math.max(point.z, target.z) < frame) return;
  const half = Math.min(0.86, 1.084 * opening - 0.17);
  if (half <= 0 || (target.z < frame && Math.abs(target.x) > half)) {
    point.z = Math.min(point.z, frame);
    return;
  }
  const reach = smoothstep(Math.min(target.z, point.z), 10.51, 10.87);
  const side = lerp(half, 1.127, reach);
  point.x = clamp(point.x, -side, side);
  point.y = Math.min(point.y, 2.43);
  point.z = Math.min(point.z, 12.781);
}
export function swimCamera(floor?: number, training = false, lobby?: { readonly opening: number }) {
  const bottom = floor ?? -1.45;
  const target = new Vector3(),
    ideal = new Vector3(),
    prior = new Vector3();
  let lift = 0,
    shoulder = 1;
  return function follow(
    lens: Vector3,
    look: Euler,
    s: Swimmer,
    yaw: number,
    pitch: number,
    dt: number,
    cut: boolean,
  ) {
    const wet = s.place === 'swim';
    const deep = wet ? smoothstep(s.depth, 0.09, 0.52) : 0;
    const basin = (wet && s.depth > 0.012) || (!cut && lift < 0);
    const a = sin(yaw),
      b = cos(yaw);
    const boom = wet ? lerp(2.96, 2.66, deep) : 2.53;
    const tilt = clamp(pitch - (wet ? 0.291 : 0.146), -1.15, 0.53);
    const above = wet
      ? lerp(water + 0.14, s.focus.y + 0.04, deep)
      : s.height - 0.244 + (s.place === 'climb' ? 0.22 * (1 - s.exit.t) : 0);
    target.copy(wet ? s.focus : lens).setY(above);
    let left = basin ? poolLeft : -6.74;
    let right = basin ? poolRight : Math.max(arcade - 0.27, target.x + 0.065);
    const front = basin ? poolFront : hallEnd + 0.49;
    let back = basin ? poolBack : 9.55;
    const backX = target.x + boom * a * cos(tilt);
    const backZ = target.z + boom * b * cos(tilt);
    if (lobby && !basin && target.z > 6.84) {
      const pass = Math.min(
        smoothstep(lobby.opening, 0.32, 0.89),
        1 - smoothstep(Math.abs(target.x), 0.69, 0.86),
      );
      back = lerp(back, 12.781, target.z > 9.545 ? 1 : pass);
      if (target.z > 9.545) {
        left = -1.127;
        right = 1.127;
      }
    }
    if (wet && floor === undefined) {
      if (training && basin) {
        const immersed = cut ? 1 : smoothstep(water - lift, 0.126, 0.178);
        const release = smoothstep(s.depth, 0.24, 0.48) * immersed;
        if ((cut ? backX : prior.x) < divider) right = lerp(divider - 0.34, right, release);
        else left = lerp(divider + 0.34, left, release);
      }
      const edge = stairwell.x - stairwell.steps * stairwell.going;
      const reach = smoothstep(
        Math.min(right, Math.max(backX, target.x)),
        edge - 0.54,
        edge - 0.14,
      );
      const landing = stairwell.z - stairwell.half - 0.34;
      back = lerp(back, landing, reach);
      if (basin && back > landing) {
        const rail = edge - 0.23;
        if (left >= rail || (!cut && prior.x >= rail)) back = landing;
        else if (backZ + 2.24 > landing) right = Math.min(right, rail);
      }
      const ladder = 1 - smoothstep(Math.abs(backZ + 0.558), 0.59, 1.16);
      right = Math.min(right, lerp(right, 2.96, ladder));
    }
    const x = clamp(backX, left, right),
      z = clamp(backZ, front, back);
    const range = Math.hypot(x - target.x, z - target.z);
    const blocked = 1 - smoothstep(range, 0.26, 1.93);
    if (cut || basin || blocked < 0.01) shoulder = 1;
    const offset = lerp(wet ? 0.48 : 0.32, 1.64, deep) + 1.76 * (1 - deep) * blocked;
    const sight = (side: number) =>
      Math.hypot(
        clamp(x + b * side * offset, left, right) - target.x,
        clamp(z - a * side * offset, front, back) - target.z,
      );
    if (!basin && sight(shoulder) < 1.26 && sight(-shoulder) > sight(shoulder) + 0.36)
      shoulder *= -1;
    ideal.set(
      clamp(x + b * offset * shoulder, left, right),
      above - sin(tilt) * boom + 0.31,
      clamp(z - a * offset * shoulder, front, back),
    );
    if (wet) {
      const crossing = lerp(water + 0.18, water - 0.18, smoothstep(s.depth, 0.105, 0.205));
      ideal.y = lerp(
        lerp(Math.max(water + 0.35, ideal.y), crossing, smoothstep(s.depth, 0, 0.105)),
        clamp(target.y + 0.34 - sin(tilt) * 0.48, bottom + 0.258, water - 0.18),
        smoothstep(s.depth, 0.205, 0.52),
      );
    } else {
      const low = s.place === 'gallery' ? clubFloor + 0.36 : 0.372;
      const high = s.place === 'deck' && ideal.x > 5.27 ? 2.488 : archTop - 0.504;
      ideal.y = clamp(ideal.y, low, high);
    }
    if (basin) clearSwimmer(ideal, target, left, right, back);
    if (lobby) throughLobby(ideal, target, lobby.opening);
    const transition = wet || s.place === 'climb';
    const maxTravel = 7.5 * dt;
    const travel = Math.hypot(ideal.x - prior.x, ideal.z - prior.z);
    if (!cut && (transition || blocked > 0 || travel > 0.3)) {
      const underwater = basin && lift < water + 0.1;
      const response = underwater ? 5.4 : 14;
      const responseStep = damp(0, 1, response, dt);
      const step = transition
        ? Math.min(responseStep, maxTravel / Math.max(0.001, travel))
        : responseStep;
      ideal.x = lerp(prior.x, ideal.x, step);
      ideal.z = lerp(prior.z, ideal.z, step);
      if (basin) {
        const inside =
          ideal.x >= left - 0.025 &&
          ideal.x <= right + 0.025 &&
          ideal.z >= front - 0.025 &&
          ideal.z <= back + 0.025;
        if (underwater || inside) {
          ideal.x = clamp(ideal.x, left, right);
          ideal.z = clamp(ideal.z, front, back);
          clearSwimmer(ideal, target, left, right, back, true);
        } else {
          const separation = Math.hypot(ideal.x - target.x, ideal.z - target.z);
          ideal.y = Math.max(ideal.y, 0.32 + 1.28 * (1 - smoothstep(separation, 0, 1.95)));
        }
      }
    }
    if (target.x > arcade - 0.27 && ideal.x > arcade - 0.27) {
      for (const pier of upperPiers) {
        if (target.z < pier) ideal.z = Math.min(ideal.z, pier - 0.26);
        else ideal.z = Math.max(ideal.z, pier + 0.26);
      }
    }
    if (lobby) throughLobby(ideal, target, lobby.opening);
    if (!cut && transition) {
      const distance = Math.hypot(ideal.x - prior.x, ideal.z - prior.z);
      if (distance > maxTravel) {
        ideal.x = lerp(prior.x, ideal.x, maxTravel / distance);
        ideal.z = lerp(prior.z, ideal.z, maxTravel / distance);
      }
    }
    prior.copy(ideal);
    const height = damp(lift, ideal.y, 11.4, dt);
    const crossing = (lift - water) * (height - water) < 0;
    const elevation = crossing ? 0 : Math.min(Math.abs(lift - water), Math.abs(height - water));
    const vertical = wet
      ? Math.min(maxTravel, dt * lerp(1.12, 7.5, smoothstep(elevation, 0.123, 0.43)))
      : maxTravel;
    lift = cut ? ideal.y : transition ? clamp(height, lift - vertical, lift + vertical) : height;
    if (lobby && Math.max(ideal.z, target.z) > 9.55) lift = Math.min(2.43, lift);
    lens.copy(ideal);
    lens.y = lift;
    const lead = (wet ? 0.14 : 0.64) * (1 - blocked);
    target.x -= lead * a;
    target.z -= lead * b;
    if (wet)
      target.y = lerp(Math.max(water - 0.14, s.focus.y), s.focus.y, deep) + sin(pitch) * 0.32;
    else target.y += sin(pitch) * 0.53 - (0.085 + blocked * 0.19);
    target.sub(lens);
    look.set(
      lookPitch(atan2(target.y, Math.hypot(target.x, target.z)), pitch),
      atan2(-target.x, -target.z),
      0,
    );
  };
}
