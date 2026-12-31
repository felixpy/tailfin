import { MathUtils, Vector4, type Vector3 } from 'three/webgpu';
import { x as lane } from './lane-axis';
import { stairwell, waterDatum } from './pool-entry';
import { swell } from './ripples';

type Kind = 'ring' | 'ball' | 'board';
type Mooring = readonly [Kind, number, number, number, number];

const layouts: Record<string, Mooring[]> = {
  corona: [
    ['ring', 0, -2.18, 2.6, 0.72],
    ['ball', 2, -1.52, 3.29, 0.49],
    ['board', 1, 1.43, 0.68, 0.84],
    ['ball', 1, -2.96, -3.92, 1.3],
    ['ring', 2, 0.4, -5.57, -0.56],
  ],
  'sky-gate': [
    ['ball', 1, -2.98, 3.67, 1.13],
    ['ring', 2, 0.23, 2.43, 0.23],
    ['ring', 0, -2.57, -1.29, -1.1],
    ['ball', 0, 1.63, -5.22, 0.7],
    ['board', 2, 1.32, -5.95, -0.86],
  ],
  nadir: [
    ['board', 2, 0.51, 1.86, -0.46],
    ['ring', 1, -2.74, 0.47, 1.18],
    ['ball', 0, -2.08, -0.05, 0.23],
    ['board', 0, -1.38, -6.78, 1.12],
  ],
};

const { sin, cos, sqrt, hypot } = Math;
const { clamp, smoothstep } = MathUtils;
const radius = { ring: 0.47, ball: 0.195, board: 0.277 };
const mass = { ring: 1, ball: 0.31, board: 0.66 };
const modes = swell.map(([angle, wavelength, amplitude]) => {
  const k = (2 * Math.PI) / wavelength;
  return {
    k,
    x: k * cos(angle),
    z: k * sin(angle),
    rate: sqrt(9.81 * k),
    phase: angle * 5,
    amplitude,
  };
});

function raft(seed: Mooring) {
  const [kind, variant, x, z, yaw] = seed;
  const r = radius[kind];
  return {
    kind,
    variant,
    x,
    z,
    yaw,
    r,
    homeX: x,
    homeZ: z,
    invMass: 1 / mass[kind],
    vx: 0,
    vz: 0,
    spin: 0,
    pitch: 0,
    roll: 0,
    lift: 0,
    wet: new Vector4(x, -z - 1.5, kind === 'ring' ? 0.34 : kind === 'board' ? -0.21 : 0.082, 0),
    motion: new Vector4(cos(yaw), sin(yaw), 0, 0),
    waves: modes.map((w) => ({
      ...w,
      amplitude:
        w.amplitude *
        (kind === 'ring'
          ? (cos(w.x * 0.336) + cos(w.z * 0.336) + 2 * cos(w.x * 0.238) * cos(w.z * 0.238)) * 0.25
          : 1 / (1 + (w.k * (kind === 'ball' ? 0.033 : 0.101)) ** 2)),
    })),
  };
}
type Raft = ReturnType<typeof raft>;

function surface(body: Raft, time: number, h: number) {
  const u = body.x + 0.127 * sin(0.79 * body.x + 1.44 * body.z + 0.23 * time);
  const v = body.z + 0.127 * sin(1.05 * body.x - 0.34 * body.z - 0.32 * time);
  let y = 0,
    dx = 0,
    dz = 0;
  for (const w of body.waves) {
    const wave = w.x * u + w.z * v - w.rate * time + w.phase;
    y += sin(wave) * w.amplitude;
    const slope = cos(wave) * w.amplitude;
    dx += w.x * slope;
    dz += w.z * slope;
  }
  body.lift = y;
  const compliance = body.kind === 'ring' ? 0.31 : 0.72;
  const response = -Math.expm1(-h * 16);
  body.roll += (clamp(dx * compliance + body.vx * 0.068, -0.14, 0.14) - body.roll) * response;
  body.pitch += (clamp(-dz * compliance - body.vz * 0.068, -0.14, 0.14) - body.pitch) * response;
  const drag = 1.23 + 1.29 * hypot(body.vx, body.vz);
  const tide = time * 0.265 + body.homeZ * 1.14;
  body.vx += h * (0.048 * cos(tide) - dx * 1.19 + 0.078 * (body.homeX - body.x) - drag * body.vx);
  body.vz +=
    h * (0.055 * sin(tide * 0.73) - dz * 1.19 + 0.074 * (body.homeZ - body.z) - drag * body.vz);
  body.x += body.vx * h;
  body.z += body.vz * h;
  body.spin += h * (0.037 * sin(tide) - 1.42 * body.spin);
  body.yaw += body.spin * h;
}

const stairLip = stairwell.x - stairwell.steps * stairwell.going;
const stops = [
  { x: stairLip, z: stairwell.z, half: stairwell.half + 0.055 },
  { x: 3.12, z: -0.558, half: 0.538 },
];

function barrier(a: Raft, stop: (typeof stops)[number]) {
  const x = a.x - stop.x,
    z = a.z - stop.z;
  if (x <= -a.r || Math.abs(z) >= stop.half + a.r) return;
  const ox = Math.min(x, 0),
    oz = z - clamp(z, -stop.half, stop.half);
  const d = hypot(ox, oz);
  if (d >= a.r) return;
  const nx = d ? ox / d : -1,
    nz = d ? oz / d : 0;
  const correction = d ? a.r - d : x + a.r;
  a.x += correction * nx;
  a.z += correction * nz;
  const into = Math.min(0, a.vx * nx + a.vz * nz) * 1.34;
  a.vx -= into * nx;
  a.vz -= into * nz;
}
function contain(a: Raft, right: number) {
  for (const stop of stops) barrier(a, stop);
  const left = -3.75 + a.r,
    limit = right - a.r;
  const front = -8.94 + a.r,
    back = 5.94 - a.r;
  if (a.x < left || a.x > limit) {
    a.vx = (a.x < left ? 1 : -1) * Math.abs(a.vx) * 0.32;
    a.x = clamp(a.x, left, limit);
  }
  if (a.z < front || a.z > back) {
    a.vz = (a.z < front ? 1 : -1) * Math.abs(a.vz) * 0.32;
    a.z = clamp(a.z, front, back);
  }
}

function collide(a: Raft, b: Raft) {
  const x = b.x - a.x,
    z = b.z - a.z;
  const r = a.r + b.r + 0.016;
  const d = hypot(x, z),
    nx = d ? x / d : 1,
    nz = d ? z / d : 0;
  const inv = a.invMass + b.invMass;
  const shift = (r - d) / inv;
  const approach = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
  const impulse = (Math.max(0, approach) * 1.34) / inv;
  a.x -= nx * shift * a.invMass;
  a.z -= nz * shift * a.invMass;
  b.x += nx * shift * b.invMass;
  b.z += nz * shift * b.invMass;
  a.vx -= nx * impulse * a.invMass;
  a.vz -= nz * impulse * a.invMass;
  b.vx += nx * impulse * b.invMass;
  b.vz += nz * impulse * b.invMass;
}

export interface SwimPoint {
  from: Vector3;
  to: Vector3;
  radius: number;
}

function touch(
  a: Raft,
  points: readonly SwimPoint[],
  fraction: number,
  dt: number,
  h: number,
  right: number,
) {
  const board = a.kind === 'board',
    ring = a.kind === 'ring';
  const height = board ? 0.015 : ring ? 0.096 : 0.18;
  const vertical = board ? 0.019 : ring ? 0.105 : 0.195;
  const horizontal = board ? 0.057 : ring ? 0.131 : 0.195;
  const c = cos(a.yaw),
    s = sin(a.yaw);
  let depth = 0,
    nx = 0,
    nz = 0,
    turn = 0;
  for (const { from, to, radius: r } of points) {
    const x = a.x - (from.x + (to.x - from.x) * fraction);
    const z = a.z - (from.z + (to.z - from.z) * fraction);
    if (x * x + z * z > (a.r + r) ** 2) continue;
    const y =
      from.y + (to.y - from.y) * fraction - waterDatum - a.lift + x * a.roll - z * a.pitch - height;
    const rise = clamp((to.y - from.y) / dt, 0, 2.2);
    const lead = rise * (r > 0.084 ? 0.12 : 0.023);
    const top = vertical + r;
    if (y > top || y < -top - lead) continue;
    const t = clamp(y / top, -1, 1);
    const span = (horizontal + r) * sqrt(1 - t * t);
    let dx = x,
      dz = z,
      d = hypot(x, z);
    let overlap = (ring ? 0.338 : 0) + span - d;
    if (board) {
      const u = c * x - s * z,
        v = s * x + c * z;
      const du = u - clamp(u, -0.096, 0.096),
        dv = v - clamp(v, -0.182, 0.182);
      d = hypot(du, dv);
      dx = c * du + s * dv;
      dz = c * dv - s * du;
      overlap = span - d;
      if (!d) {
        const side = 0.096 - Math.abs(u) < 0.182 - Math.abs(v);
        dx = side ? c * Math.sign(u || 1) : s * Math.sign(v || 1);
        dz = side ? -s * Math.sign(u || 1) : c * Math.sign(v || 1);
        d = 1;
        overlap += side ? 0.096 - Math.abs(u) : 0.182 - Math.abs(v);
      }
    }
    if (y < -top) overlap *= smoothstep(y, -top - lead, -top);
    if (overlap > depth) {
      depth = overlap;
      nx = d ? dx / d : 1;
      nz = d ? dz / d : 0;
      turn = (z * nx - x * nz) * 6 + ((nx * (to.z - from.z) - nz * (to.x - from.x)) * 0.09) / dt;
    }
  }
  if (depth) push(a, right, h, depth, nx, nz, turn);
}

function push(
  a: Raft,
  right: number,
  h: number,
  depth: number,
  nx: number,
  nz: number,
  turn: number,
) {
  const edge = a.r + 0.035;
  if ((a.x < -3.75 + edge && nx < 0) || (a.x > right - edge && nx > 0)) {
    nz = Math.sign(nz || a.vz || -a.z || 1);
    nx = 0;
  } else if ((a.z < -8.94 + edge && nz < 0) || (a.z > 5.94 - edge && nz > 0)) {
    nx = Math.sign(nx || a.vx || -a.x || 1);
    nz = 0;
  }
  const correction = Math.min(depth, h * 5);
  a.x += nx * correction;
  a.z += nz * correction;
  const gain = Math.min((correction / h) * 0.56, 1.9 + 0.25 * a.invMass - a.vx * nx - a.vz * nz);
  if (gain > 0) {
    a.vx += gain * nx;
    a.vz += gain * nz;
    a.spin += gain * clamp(turn, -0.73, 0.73);
  }
}

function displace(
  a: Raft,
  head: Vector3,
  centre: Vector3,
  h: number,
  right: number,
  tracked: boolean,
) {
  const immersion = smoothstep(head.y - waterDatum, -0.53, -0.14);
  if (!immersion) return;
  const dx = centre.x - head.x,
    dz = centre.z - head.z;
  const t = clamp(
    ((a.x - head.x) * dx + (a.z - head.z) * dz) / Math.max(0.001, dx * dx + dz * dz),
    -0.5,
    2.2,
  );
  const x = a.x - head.x - t * dx,
    z = a.z - head.z - t * dz;
  const range = hypot(x, z);
  const gap = range - a.r - (tracked ? 0.33 : 0.43);
  if (gap > 0.35) return;
  const nx = range ? x / range : 1,
    nz = range ? z / range : 0;
  const wave = h * immersion * (1 - smoothstep(gap, -0.18, 0.35)) * (0.24 + 0.04 * a.invMass);
  a.vx += wave * nx;
  a.vz += wave * nz;
  if (!tracked && gap < 0) push(a, right, h, -gap * immersion, nx, nz, dx * nz - dz * nx);
}

export function poolDrift(id: string) {
  const rafts = (layouts[id] ?? []).map(raft);
  const right = id === 'nadir' ? lane - 0.195 : 3.75;
  let elapsed = 0;
  function step(dt: number, head?: Vector3, centre?: Vector3, points?: readonly SwimPoint[]) {
    if (!(dt > 0) || !Number.isFinite(dt)) return;
    const duration = Math.min(dt, 2);
    elapsed += dt - duration;
    const count = Math.ceil(duration * 120);
    const h = duration / count;
    for (let k = 0; k < count; k++) {
      elapsed += h;
      for (const a of rafts) {
        surface(a, elapsed, h);
        if (head && centre) displace(a, head, centre, h, right, !!points?.length);
        if (points?.length) touch(a, points, (k + 1) / count, duration, h, right);
      }
      for (let pass = 0; pass < 3; pass++) {
        let overlap = false;
        for (let i = 0; i < rafts.length; i++) {
          const a = rafts[i]!;
          for (let j = i + 1; j < rafts.length; j++) {
            const b = rafts[j]!;
            if ((a.x - b.x) ** 2 + (a.z - b.z) ** 2 >= (a.r + b.r + 0.016) ** 2) continue;
            collide(a, b);
            overlap = true;
          }
          contain(a, right);
        }
        if (!overlap) break;
      }
    }
    for (const a of rafts) {
      a.wet.set(a.x, -a.z - 1.5, a.wet.z, hypot(a.vx, a.vz));
      a.motion.set(cos(a.yaw), sin(a.yaw), a.vx, -a.vz);
    }
  }
  for (const a of rafts) surface(a, 0, 0);
  return { rafts, step };
}
