import { Euler, MathUtils, Quaternion, Vector3 } from 'three/webgpu';

const { lerp, smoothstep } = MathUtils;
const up = new Vector3(0, 1, 0);
export const opening = new Vector3(0, 0.607, 1.47);
export const forward = new Vector3(0.644, 0.17, -1.28);
export const delay = 0.68;
const aft = opening;
const baseline = new Vector3(0, aft.y - forward.y, aft.z - forward.z);
const spacing = baseline.length();
baseline.normalize();
const normal = new Vector3(0, baseline.z, -baseline.y);

export function deployment() {
  const attitude = new Quaternion(),
    axis = new Quaternion();
  const euler = new Euler(),
    lift = new Vector3(),
    launch = new Vector3();
  const junction = new Vector3(),
    skirt = new Vector3(),
    crown = new Vector3();
  const state = {
    attitude,
    axis,
    junction,
    skirt,
    crown,
    time: 0,
    opening: 0,
    extraction: 0,
    release: 0,
    slider: 0,
    fullness: 0,
    radius: 0,
    depth: 0,
    brake: 0,
  };
  function sample(elapsed: number, initialPitch: number, initialRoll: number) {
    const t = elapsed - delay;
    state.time = t;
    const pull = (state.opening = smoothstep(t, 0, 0.46));
    const extension = (state.extraction = smoothstep(t, 0.19, 1.58));
    const reef = smoothstep(t, 1.22, 3.1);
    const release = (state.release = smoothstep(t, 10, 11.55));
    state.slider = smoothstep(t, 2.62, 5.55);
    const full = (state.fullness = smoothstep(t, 2.75, 5.81));
    state.brake = smoothstep(t, 1.34, 6.9);
    const pitchUp = smoothstep(t, 1.4, 3.58);
    const noseLow = smoothstep(t, 3.72, 7.95);
    const settle = Math.max(0, t - 10);
    const rebound = Math.sin(settle * 1.91) * Math.exp(-0.53 * settle) * release;
    const roll =
      full * (0.055 * Math.sin(t * 1.41) * Math.exp(-0.25 * settle) + 0.018 * Math.sin(t * 0.61));
    const pitching =
      initialPitch * (1 - pitchUp) +
      0.276 * pitchUp -
      0.835 * noseLow +
      0.538 * release -
      0.186 * rebound +
      0.024 * full * Math.sin(t * 1.04);
    attitude.setFromEuler(
      euler.set(
        pitching,
        0.046 * full * Math.sin(t * 0.78),
        initialRoll * (1 - pitchUp) + roll,
        'YXZ',
      ),
    );

    const rearLength = lerp(3.68, 5.1, release);
    const along = (5.53 ** 2 - forward.x ** 2 - rearLength ** 2 + spacing ** 2) / (2 * spacing);
    const rise = Math.sqrt(Math.max(0, 5.53 ** 2 - forward.x ** 2 - along ** 2));
    junction
      .set(0, forward.y, forward.z)
      .addScaledVector(baseline, along)
      .addScaledVector(normal, rise);
    junction.lerpVectors(opening, junction, pull).applyQuaternion(attitude);
    const swing = Math.max(0, t - 4);
    const angle =
      0.33 +
      0.825 * smoothstep(t, 0.11, 1.7) -
      1.155 * smoothstep(t, 2.9, 7.8) +
      full * (0.118 * Math.sin(1.35 * swing) * Math.exp(-0.14 * swing) + 0.04 * Math.sin(t * 0.73));
    lift.set(roll * 0.78, Math.cos(angle), Math.sin(angle)).normalize();
    launch.set(0, 1, 0).applyQuaternion(attitude);
    lift.lerpVectors(launch, lift, smoothstep(t, 0, 1.15)).normalize();
    axis.setFromUnitVectors(up, lift);

    state.radius =
      extension * (0.131 + 0.755 * reef + 6.04 * full) * (1 + full * 0.009 * Math.sin(t * 1.96));
    state.depth = smoothstep(t, 0.94, 1.87) * (9.12 - 2.82 * full + 0.17 * reef);
    const suspension = Math.sqrt(15.2 ** 2 - state.radius ** 2) * extension;
    skirt.copy(junction).addScaledVector(lift, suspension);
    crown.copy(skirt).addScaledVector(lift, state.depth);
  }
  return { state, sample };
}

export type Deployment = ReturnType<typeof deployment>['state'];
