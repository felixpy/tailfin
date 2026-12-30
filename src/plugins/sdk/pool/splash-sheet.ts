import * as T from 'three/webgpu';
import {
  attribute,
  mix,
  normalView,
  positionLocal,
  positionView,
  positionViewDirection,
  texture,
  vec3,
} from 'three/tsl';
import type { VehicleContext } from '../index';
import { airVisibility, splashLight } from './splash-light';
import type { Track } from './splash-track';
import { WalkTrack } from './splash-walk';

const count = 128;
const levels = 9;
const smooth = T.MathUtils.smoothstep;

export function crown(ctx: VehicleContext, map: T.DataTexture) {
  const g = ctx.bag.track(new T.BufferGeometry());
  const position = new T.BufferAttribute(new Float32Array(6 * count * levels), 3);
  const wet = new T.BufferAttribute(new Float32Array(4 * count * levels), 2);
  const indices: number[] = [];
  for (let i = 0; i < 2 * count; i++) {
    for (let j = 0; j < levels - 1; j++) {
      const a = i * levels + j,
        b = ((i + 1) % count === 0 ? i + 1 - count : i + 1) * levels + j;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  g.setAttribute('position', position.setUsage(T.DynamicDrawUsage));
  g.setAttribute('wet', wet.setUsage(T.DynamicDrawUsage));
  g.setIndex(indices);
  g.setAttribute(
    'normal',
    new T.BufferAttribute(new Float32Array(position.array.length), 3).setUsage(T.DynamicDrawUsage),
  );
  const mat = ctx.bag.track(
    new T.MeshBasicNodeMaterial({
      name: 'Pool · ejected film',
      transparent: true,
      fog: false,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
    }),
  );
  const film = attribute('wet', 'vec2');
  const rim = normalView.dot(positionViewDirection).abs().clamp().oneMinus().pow(3);
  const cells = texture(map, positionLocal.xz.mul(0.69).add(positionLocal.y.mul(0.83)).add(0.5));
  const froth = rim.mul(0.59).add(film.y.mul(0.28)).add(cells.r.mul(0.55));
  mat.colorNode = mix(vec3(0.018, 0.157, 0.184), vec3(0.704, 0.902, 0.959), froth.clamp()).mul(
    splashLight(ctx),
  );
  mat.opacityNode = film.x
    .mul(froth.mul(0.45).add(0.095))
    .mul(cells.g.mul(0.21).add(cells.r.mul(0.88)).add(0.39))
    .mul(airVisibility())
    .mul(positionView.z.negate().smoothstep(0.13, 0.48));
  const mesh = new T.Mesh(g, mat);
  mesh.renderOrder = 4;
  mesh.frustumCulled = false;
  mesh.name = mat.name;

  function sample(t: number, energy: number, phase: number, entry: Track) {
    const closure = entry.closedAt;
    const elapsed = Math.max(0, t - closure);
    const life = 0.155 + 0.143 * energy;
    mesh.visible = t > 0 && elapsed < life;
    if (!mesh.visible) return;
    mesh.position.copy(entry.line.centre);
    const walking = entry instanceof WalkTrack;
    let active = 0;
    function ridge(centre: T.Vector3, span: number, age: number, weight: number, offsetPhase = 0) {
      if (age < 0 || weight <= 0) return;
      const offset = active++ * count * levels;
      const dx = centre.x - mesh.position.x,
        dz = centre.z - mesh.position.z;
      const fall = 1 - smooth(elapsed, 0.016, life);
      const sole = walking ? 1 - smooth(age, 0.008, 0.069) : 0;
      const charge =
        (walking ? smooth(age + 0.011, 0, 0.029) : smooth(age, 0, 0.05)) *
        (0.69 + 0.31 * smooth(energy, 0.08, 0.42));
      const rebound = Math.sin(Math.PI * smooth(elapsed, 0, life));
      const crest =
        charge *
        fall *
        (1 - 0.53 * sole) *
        ((walking ? 0.011 + 0.053 * energy : 0.019 + 0.079 * energy) +
          0.108 * span +
          rebound * (0.023 + 0.026 * energy));
      const width = (walking ? 0.069 + 0.056 * energy : 0.135 + 0.095 * energy) + 0.27 * elapsed;
      for (let i = 0; i < count; i++) {
        const a = (i * 2 * Math.PI) / count;
        const u = a + phase + offsetPhase;
        const ripple = walking
          ? 0.155 * Math.cos(3 * u + 2.3 * t + Math.sin(2 * a + offsetPhase)) +
            0.065 * Math.sin(6 * u - 10 * t + 0.7 * Math.cos(3 * a))
          : Math.sin(7 * u + 8 * t) * 0.17 + Math.cos(13 * u - 12 * t) * 0.113;
        const lobe = walking
          ? 0.48 +
            0.174 * Math.sin(2 * u + 0.7) +
            ripple +
            0.16 * Math.sin(a - 5.3 * t + offsetPhase)
          : 0.52 + 0.23 * Math.sin(3 * a + 0.7) + ripple + 0.21 * Math.cos(2 * a - 3.4 * t);
        const reach =
          (span * 0.93 + (walking ? 0.007 : 0.045) + elapsed * (0.68 + 0.47 * energy)) *
          (1 + ripple * 0.42);
        const ca = Math.cos(a),
          sa = Math.sin(a);
        for (let j = 0; j < levels; j++) {
          const n = offset + i * levels + j;
          const s = j / (levels - 1);
          const grain = walking
            ? Math.cos(5 * u + 1.5 * s + t * 9) * Math.sin(3 * u - 1.3 * s)
            : Math.cos(19 * u + s * 11 + t * 15) * Math.sin(12 * u - 7 * s);
          const arc = Math.sin(Math.PI * s);
          const radius = Math.max(
            0.018,
            reach + width * (s - 0.37) + (walking ? 0.004 : 0.019) * grain * arc,
          );
          const y =
            crest * arc * arc * (lobe + (walking ? 0.047 : 0.185) * grain) - 0.016 * (1 - arc);
          position.setXYZ(n, dx + radius * ca, y, dz + radius * sa * (1 + 0.63 * sole));
          wet.setXY(
            n,
            weight *
              fall *
              charge *
              arc *
              (1 - 0.22 * sole) *
              (walking ? 0.13 + 0.28 * lobe + 0.12 * grain : 0.28 + 0.45 * lobe + 0.22 * grain),
            0.35 + 0.28 * grain + 0.28 * arc,
          );
        }
      }
    }
    if (walking) {
      const { left, right } = entry.line;
      ridge(left.centre, left.radius, t - entry.start(0), 1);
      ridge(right.centre, right.radius, t - entry.start(1), entry.split, 1.48);
    } else ridge(entry.line.centre, entry.line.radius || 0.065, t, 1);
    g.setDrawRange(0, (active * indices.length) / 2);
    position.needsUpdate = wet.needsUpdate = true;
    g.computeVertexNormals();
  }
  return { mesh, sample };
}
