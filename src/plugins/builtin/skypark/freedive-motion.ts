import { MathUtils, Vector3 } from 'three/webgpu';
import type { MotionControls } from '@/plugins/sdk';
import { axis, bore, shoulder } from '@/plugins/sdk/pool/shaft-parts';

export const targetDepth = 30;
export const guideX = 0;
export const guideZ = axis;
export const startAngle = 0.57;
export const initialYaw = startAngle - 0.24;
export const initialPitch = -0.44;
export const swimSpeed = 1.85;
const startRadius = 1.64;
const windowRadius = bore - 0.88;
const stop = targetDepth + 0.5;
const dry = -0.142;
const { clamp, damp, lerp, smoothstep } = MathUtils;

type Phase = 'ready' | 'descent' | 'return' | 'complete';
type Steering = Pick<MotionControls, 'rollAxis' | 'pitchAxis' | 'throttleAxis' | 'sprint'>;

export function shortest(angle: number) {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

function limit(depth: number) {
  return lerp(2.34, windowRadius, clamp((depth - 2.1) / (-shoulder - 1.5), 0, 1));
}

export function breathHold(water: number) {
  const s = {
    phase: 'ready' as Phase,
    clock: 0,
    elapsed: 0,
    depth: 0,
    maxDepth: 0,
    stroke: 0,
    force: 0,
    descent: 0,
    angle: startAngle,
    turn: 0,
    inspect: 0,
    facingLine: 1,
    radius: startRadius,
    forwardSpeed: 0,
    nearGlass: 0,
    eye: new Vector3(),
    velocity: new Vector3(),
  };
  const { eye, velocity } = s;
  const desired = new Vector3();
  let immersion = dry;

  function rearm() {
    s.phase = 'ready';
    s.maxDepth = s.elapsed = 0;
  }
  function reset() {
    rearm();
    s.clock = s.depth = s.stroke = s.force = s.descent = s.turn = 0;
    s.angle = startAngle;
    s.facingLine = 1;
    s.forwardSpeed = s.inspect = s.nearGlass = 0;
    s.radius = startRadius;
    immersion = dry;
    eye.set(
      guideX + startRadius * Math.sin(startAngle),
      water - dry,
      guideZ + startRadius * Math.cos(startAngle),
    );
    velocity.setScalar(0);
  }
  function constrain() {
    const x = eye.x - guideX;
    const z = eye.z - guideZ;
    const r = Math.hypot(x, z);
    s.angle = Math.atan2(x, z);
    s.radius = clamp(r, 0.87, limit(s.depth));
    if (s.radius === r) return;
    const nx = x / r;
    const nz = z / r;
    eye.x = guideX + nx * s.radius;
    eye.z = guideZ + nz * s.radius;
    const radial = velocity.x * nx + velocity.z * nz;
    if (radial * (r - s.radius) > 0) {
      velocity.x -= radial * nx;
      velocity.z -= radial * nz;
    }
  }
  function integrate(h: number, lateral: number) {
    s.clock += h;
    velocity.lerp(desired, -Math.expm1(-6.5 * h));
    if (velocity.lengthSq() < 1e-8) velocity.setScalar(0);
    eye.x += velocity.x * h;
    eye.z += velocity.z * h;
    immersion = clamp(immersion - velocity.y * h, dry, stop);
    if (immersion === dry || immersion === stop) velocity.y = 0;
    s.depth = Math.max(0, immersion);
    constrain();

    if ((s.phase === 'ready' || s.phase === 'complete') && immersion > dry) {
      s.phase = 'descent';
      s.elapsed = s.maxDepth = 0;
    }
    if (s.phase === 'descent' || s.phase === 'return') {
      s.elapsed += h;
      s.maxDepth = Math.max(s.maxDepth, s.depth);
      if (s.depth >= targetDepth) s.phase = 'return';
      if (immersion === dry) s.phase = s.phase === 'return' ? 'complete' : 'ready';
    }
    s.force = damp(s.force, Math.min(1, velocity.length() / swimSpeed), 5.4, h);
    s.stroke += h * (2.19 + s.force * 2.79);
    s.turn = damp(s.turn, lateral, 7.5, h);
  }
  function step(dt: number, input: Steering, yaw = initialYaw, pitch = initialPitch) {
    if (!(dt > 0) || !Number.isFinite(dt)) return;
    const forward = clamp(input.pitchAxis, -1, 1);
    const lateral = clamp(input.rollAxis, -1, 1);
    const level = forward * Math.cos(pitch);
    const sin = Math.sin(yaw),
      cos = Math.cos(yaw);
    desired
      .set(
        lateral * cos - level * sin,
        forward * Math.sin(pitch) + clamp(input.throttleAxis, -1, 1),
        -lateral * sin - level * cos,
      )
      .clampLength(0, 1)
      .multiplyScalar(input.sprint ? 3.3 : swimSpeed);
    const duration = Math.min(dt, 60);
    const steps = Math.ceil(duration * 120);
    for (let i = 0; i < steps; i++) integrate(duration / steps, lateral);
    const wave = (1 - smoothstep(immersion, dry, -0.01)) * 0.012 * Math.sin(2.73 * s.clock);
    eye.y = water - immersion + wave;
    s.descent = -velocity.y;
    s.forwardSpeed = -velocity.x * sin - velocity.z * cos;
    s.nearGlass = smoothstep(s.radius, 6.84, windowRadius);
    s.facingLine = smoothstep(Math.cos(yaw - s.angle), 0.72, 0.95);
    s.inspect =
      smoothstep(s.depth, 26.4, 29.39) *
      (1 - smoothstep(s.radius, 0.87, 1.32)) *
      smoothstep(s.descent, 0.05, 0.6) *
      s.facingLine;
  }
  reset();
  return { state: s, step, rearm, reset };
}

export type Freediver = ReturnType<typeof breathHold>['state'];
