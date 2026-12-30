import { MathUtils, type Node, Vector2, type Vector3 } from 'three/webgpu';
import { cos, dot, exp, float, sin, uniform, vec2 } from 'three/tsl';

export const swell = [
  [1.17, 1.36, 0.0049],
  [-0.25, 0.82, 0.00276],
  [0.56, 0.59, 0.00153],
  [-1.32, 2.28, 0.00585],
  [2.68, 1.64, 0.00391],
] as const;

const spectrum = [
  ...swell,
  [2.2, 0.353, 0.000668],
  [-1.72, 0.197, 0.000421],
  [-2.81, 0.133, 0.000286],
  [-0.72, 0.089, 0.000188],
  [0.37, 0.058, 0.000109],
  [1.84, 0.035, 0.000059],
] as const;

const waves = spectrum.map(([angle, wavelength, amplitude]) => {
  const k = (2 * Math.PI) / wavelength;
  const short = wavelength < 0.3;
  const rate = Math.sqrt(9.81 * k + (short ? 0.000072 * k ** 3 : 0));
  return { angle, amplitude, k, rate, short };
});

export const rmsSlope = Math.sqrt(waves.reduce((sum, w) => sum + (w.k * w.amplitude) ** 2, 0) / 4);

function pulse(p: Node<'vec2'>, event: Node<'vec3'>) {
  const d = p.sub(event.xy);
  const r = d
    .dot(d)
    .add(0.018 ** 2)
    .sqrt();
  const age = event.z;
  const k = 10.75;
  const omega = Math.sqrt(9.81 * k);
  const radial = r.sub(age.mul(omega / (2 * k)));
  const envelope = exp(radial.pow2().mul(-2).sub(age.mul(0.76)))
    .mul(0.028)
    .mul(age.smoothstep(0, 0.074));
  const phase = r.mul(k).sub(age.mul(omega));
  const height = sin(phase).mul(envelope);
  const derivative = cos(phase).mul(envelope).mul(k).sub(radial.mul(height).mul(4));
  return { height, slope: d.div(r).mul(derivative) };
}

type Source = Node<'vec3'> & { value: Vector3 };

export function pulseWeights(wake: Vector3, previous: Vector3, weights: Vector2) {
  const delay = Math.abs(wake.z - previous.z);
  const separation = Math.hypot(wake.x - previous.x, wake.y - previous.y);
  const overlap =
    (1 - MathUtils.smoothstep(delay, 0.016, 0.043)) *
    (1 - MathUtils.smoothstep(separation, 0.159, 0.291));
  const fade = 1 - MathUtils.smoothstep(wake.z, 0.09, 0.86);
  return weights.set(1, fade).divideScalar(1 + overlap * fade);
}

export function waveField(
  p: Node<'vec2'>,
  clock: Node<'float'>,
  ...sources: [Node<'vec3'>] | [Source, Source]
) {
  const u = vec2(0.79, 1.44);
  const v = vec2(1.05, -0.34);
  const patch = vec2(p.dot(u).add(clock.mul(0.23)), p.dot(v).sub(clock.mul(0.32)));
  const drift = patch.sin();
  const warped = p.add(drift.mul(0.127));
  const packet = drift.dot(vec2(0.36, -0.28)).add(1);
  let altitude: Node<'float'> = float(0);
  let slope: Node<'vec2'> = vec2(0);
  let shortHeight: Node<'float'> = float(0);
  let shortSlope: Node<'vec2'> = vec2(0);
  for (const { angle, amplitude, k, rate, short } of waves) {
    const direction = vec2(Math.cos(angle) * k, Math.sin(angle) * k);
    const phase = dot(warped, direction)
      .sub(clock.mul(rate))
      .add(angle * 5);
    const height = sin(phase).mul(amplitude);
    const footprint = phase.fwidth().smoothstep(0.81, 2.97).oneMinus();
    const gradient = direction.mul(cos(phase).mul(amplitude).mul(footprint));
    if (short) {
      shortHeight = shortHeight.add(height);
      shortSlope = shortSlope.add(gradient);
    } else {
      altitude = altitude.add(height);
      slope = slope.add(gradient);
    }
  }
  const local = slope.add(shortSlope.mul(packet));
  const chain = local.mul(0.127).add(vec2(0.36, -0.28).mul(shortHeight)).mul(patch.cos());
  const gradient = local.add(u.mul(chain.x)).add(v.mul(chain.y));

  const ring = pulse(p, sources[0]);
  const height = altitude.add(shortHeight.mul(packet));
  if (sources.length === 1)
    return { altitude: height.add(ring.height), slope: gradient.add(ring.slope) };
  const [wake, previous] = sources;
  const tail = pulse(p, previous);
  const weights = new Vector2(1, 0);
  const gain = uniform(weights).onRenderUpdate(() =>
    pulseWeights(wake.value, previous.value, weights),
  );
  return {
    altitude: height.add(ring.height.mul(gain.x)).add(tail.height.mul(gain.y)),
    slope: gradient.add(ring.slope.mul(gain.x)).add(tail.slope.mul(gain.y)),
  };
}
