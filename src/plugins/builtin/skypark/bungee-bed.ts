import { MathUtils } from 'three/webgpu';

export const gravity = 9.80665;
export const stance = 0.96;
export const wall = -6.2;
export const deckHalf = 3;
export const deckLength = 12;
export const liftDoor = deckLength - 1.6;
export const launchZ = wall + 0.86;
export const half = 12;
export const span = 27;
export const rim = -11.8;
export const center = wall - span * 0.5;
export const far = wall - span;
export const target = wall - 4.8;
export const backHeight = 0.2;
export const portal = 0;
export const minClearance = 32;
export const netTop = 4.08;
export const padding = 0.463;
export const channel = deckHalf - padding;

export function timeToFall(vy: number, drop: number) {
  return (vy + Math.sqrt(vy * vy + 2 * gravity * Math.max(0, drop))) / gravity;
}

export function surface(x: number, z: number) {
  if (z >= wall) return rim;
  return rim - 0.245 * (1 - (x / half) ** 2) * (1 - (((z - center) * 2) / span) ** 2);
}

export function clearance(x: number, z: number) {
  return Math.min(half - Math.abs(x), wall - z, z - far);
}

const { smoothstep, clamp } = MathUtils;
export function legWork(impact: number) {
  return gravity * 1.31 * smoothstep(impact, 3, 12) * (1 - smoothstep(impact, 15.92, 17.19));
}
export function reaction(
  depth: number,
  vy: number,
  stiffness: number,
  deepest: number,
  push: number,
  stopping: boolean,
) {
  const pressure = gravity * Math.min(1, depth / 0.15);
  const spring = depth * (stiffness + 0.325 * depth * depth);
  const damping = vy * (stopping ? 2.61 : 0.085) * smoothstep(depth, 0, 0.25);
  const u = deepest ? clamp(depth / deepest, 0, 1) : 0;
  const legs = deepest ? (push * 6 * u * (1 - u)) / deepest : 0;
  return Math.max(0, pressure + spring - damping + legs);
}

export function forecastRebound(impact: number, stiffness: number, depth: number) {
  const dt = 1 / 180,
    work = legWork(impact);
  let vy = -impact,
    deepest = 0;
  for (let i = 1; i <= 270; i++) {
    vy += (reaction(depth, vy, stiffness, deepest, work, false) - gravity) * dt;
    if (vy >= 0 && !deepest) deepest = depth;
    depth -= vy * dt;
    if (depth <= 0 && vy > 0) return { after: i * dt, speed: vy };
  }
  return undefined;
}

export function bed() {
  let footX = 0,
    footZ = target,
    depth = 0,
    crest = 0,
    travel = 0;
  let east = 0,
    west = 0,
    front = 0,
    back = 0;
  function press(x: number, z: number, drop: number) {
    if (drop === 0) {
      release(0);
      return;
    }
    footX = x;
    footZ = z;
    depth = drop;
    crest = travel = 0;
    const radius = 3.65 + 4.53 * MathUtils.smoothstep(drop, 0, 3.4);
    east = 1 / Math.min(half - x, radius);
    west = 1 / Math.min(half + x, radius);
    front = 1 / Math.min(z - far, radius);
    back = 1 / Math.min(wall - z, radius);
  }
  function release(speed: number) {
    depth = 0;
    crest = Math.min(0.238, speed * 0.014);
    travel = 0;
  }
  function advance(dt: number) {
    if (crest > 0 && (travel += dt) > 1.34) crest = 0;
  }
  function height(x: number, z: number) {
    const rest = surface(x, z);
    if (!depth && !crest) return rest;
    const dx = x - footX,
      dz = z - footZ;
    if (depth) {
      const u = dx * (dx < 0 ? west : east),
        v = dz * (dz < 0 ? front : back);
      const a = Math.max(0, 1 - u * u),
        b = Math.max(0, 1 - v * v);
      return rest - depth * a * a * b * b;
    }
    const d = Math.hypot(dx, dz) - travel * 9.4;
    if (Math.abs(d) > 3.15) return rest;
    const fade = MathUtils.smoothstep(clearance(x, z), 0, 1.6);
    const packet = (1 - (d / 3.15) ** 2) ** 2;
    return (
      rest +
      crest *
        fade *
        packet *
        Math.cos(d * 1.72) *
        Math.min(1, travel * 19) *
        (1 - travel / 1.34) ** 2
    );
  }
  return {
    press,
    release,
    advance,
    height,
    get moving() {
      return depth > 0 || crest > 0;
    },
  };
}
export type Bed = ReturnType<typeof bed>;
