import * as T from 'three/webgpu';
import { mix, normalView, positionView, positionViewDirection, vec3 } from 'three/tsl';
import type { VehicleContext } from '../index';
import { shellDimensions } from './shell-dimensions';
import { airVisibility, bubbleVisibility, splashLight } from './splash-light';
import { EntryTrack, type Track } from './splash-track';

const smooth = T.MathUtils.smoothstep;
const axis = new T.Vector3(0, 1, 0);

export function particles(ctx: VehicleContext, count: number, bubbles: boolean, impact = false) {
  const g = ctx.bag.track(new T.SphereGeometry(1, 6, 4));
  const mat = ctx.bag.track(
    new T.MeshBasicNodeMaterial({
      name: bubbles ? 'Pool · entrained air' : 'Pool · spray',
      transparent: true,
      depthWrite: false,
      fog: false,
    }),
  );
  if (bubbles) {
    mat.blending = T.CustomBlending;
    mat.blendSrc = T.SrcAlphaFactor;
    mat.blendDst = T.OneMinusSrcAlphaFactor;
    mat.blendSrcAlpha = T.ZeroFactor;
    mat.blendDstAlpha = T.OneFactor;
  }
  const edge = normalView.dot(positionViewDirection).clamp().oneMinus();
  const lens = edge.smoothstep(0.094, 0.67);
  const catchLight = normalView.y.smoothstep(bubbles ? -0.18 : 0.26, 0.92);
  mat.colorNode = mix(
    bubbles ? vec3(0.211, 0.415, 0.438) : vec3(0.064, 0.24, 0.29),
    vec3(0.83, 0.923, 0.965),
    lens.mul(0.39).add(catchLight.mul(0.61)),
  );
  const opacity = positionView.z
    .negate()
    .smoothstep(0.18, bubbles ? 0.72 : 0.54)
    .mul(
      lens
        .mul(bubbles ? 0.5 : 0.42)
        .add(catchLight.mul(bubbles ? 0.25 : 0.17))
        .add(bubbles ? 0.155 : 0.18),
    );
  if (impact) {
    const glint = normalView.dot(vec3(-0.36, 0.76, 0.53)).smoothstep(0.86, 0.98);
    mat.colorNode = mat.colorNode.add(glint.mul(0.33)).mul(splashLight(ctx));
  }
  mat.opacityNode = impact ? opacity.mul(bubbles ? bubbleVisibility() : airVisibility()) : opacity;
  const mesh = ctx.bag.track(new T.InstancedMesh(g, mat, count));
  mesh.name = mat.name;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.renderOrder = bubbles ? 0 : 5;
  return mesh;
}

export function spray(ctx: VehicleContext, bubbles: boolean) {
  const count = bubbles ? 1856 : 512;
  const mesh = particles(ctx, count, bubbles, true);
  const depth = Math.min(3.31, -shellDimensions(ctx).bottom - 0.22);
  const pos = new T.Vector3(),
    scale = new T.Vector3(),
    velocity = new T.Vector3();
  const orient = new T.Quaternion(),
    matrix = new T.Matrix4();
  let seed = bubbles ? 77653 : 92901;
  const draw = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const field = Array.from({ length: count }, () => {
    const angle = draw() * 2 * Math.PI;
    const size = draw();
    return {
      angle,
      size,
      travel: bubbles ? draw() ** 1.27 : draw(),
      speed: draw(),
      arrival: draw(),
      offset: draw(),
      life: draw(),
      along: draw(),
      radius: bubbles ? 0.00187 + 0.00874 * size ** 1.89 : 0.00157 + 0.00495 * size ** 2,
    };
  });

  function sample(t: number, energy: number, phase: number, entry: Track) {
    let live = 0;
    const dive = entry instanceof EntryTrack;
    const amount = Math.ceil(count * (bubbles ? 0.64 + 0.36 * energy : 0.41 + 0.59 * energy));
    if (t > (bubbles ? 3.24 : 1.18)) {
      mesh.visible = false;
      mesh.count = 0;
      return;
    }
    for (let i = 0; i < amount; i++) {
      const f = field[i]!;
      const a = f.angle + phase;
      if (bubbles) {
        const collar = i % 8 === 0;
        const leading = i % 8 <= 5;
        const launch = !dive
          ? entry.start(i % 2) + 0.004 + f.arrival * 0.36
          : collar
            ? 0.005 + 0.264 * f.arrival
            : leading
              ? 0.018 + 0.443 * f.arrival
              : 0.019 + 1.395 * f.arrival;
        const age = t - launch;
        const life = Math.min(3.21 - launch, 0.56 + f.life * 2.24);
        if (age <= 0 || age >= life) continue;
        const drag = 1 - Math.exp(-4.88 * age);
        const sweep = a + 0.72 * Math.sin(3.98 * age + f.travel * 6.9);
        if (dive) {
          if (collar) {
            if (launch > entry.closedAt) continue;
            pos.copy(entry.at(launch)!.centre);
            pos.y -= 0.018 + (0.09 + 0.42 * f.travel) * drag;
          } else {
            if (!entry.shed(launch, f.offset, f.along, leading, pos, velocity)) continue;
            pos.addScaledVector(velocity, ((0.53 + 0.38 * f.speed) * drag) / 4.88);
          }
          const spread =
            (0.06 + 0.105 * f.travel + 0.052 * drag + 0.088 * age) * (0.83 + energy * 0.38);
          pos.x += spread * Math.cos(sweep) + 0.035 * drag * Math.sin(6.1 * pos.y + 2 * t);
          pos.z += spread * Math.sin(sweep);
        } else {
          const spread =
            (0.09 + 0.235 * drag + 0.117 * age) * (0.77 + energy * 0.45) * Math.sqrt(f.offset);
          const source = entry.at(launch, i % 2);
          pos.set(
            spread * Math.cos(sweep),
            -(0.143 + depth * f.travel) * drag,
            spread * Math.sin(sweep) - (0.36 * f.travel + 0.12) * drag,
          );
          if (source) pos.add(source.centre);
        }
        pos.y += (age - drag / 4.88) * (0.123 + 0.21 * f.size);
        if (pos.y > -0.008) continue;
        const radius =
          f.radius *
          smooth(age, 0, 0.026) *
          (1 - smooth(age, 0.73 * life, life)) *
          smooth(-pos.y, 0.008, 0.034);
        scale.set(radius, radius * (0.78 + 0.27 * f.speed), radius);
        orient.identity();
      } else {
        const returning = f.offset < 0.27;
        const closed = entry.closedAt;
        const initial = dive ? 0 : entry.start(i % 2);
        const launch = returning
          ? closed + 0.061 * f.arrival
          : initial + 0.002 + 0.284 * (dive ? f.arrival : f.arrival ** 1.42);
        if (!returning && launch > closed) continue;
        const age = t - launch;
        if (age <= 0) continue;
        const source = dive ? entry.at(launch) : entry.at(launch, i % 2);
        const drag = 1.34 + 1.48 * (1 - f.size);
        const decay = Math.exp(-drag * age);
        const flight = (1 - decay) / drag;
        const lift = (1.09 + 1.76 * energy) * (0.52 + 0.87 * f.speed) * (returning ? 1.22 : 1);
        const terminal = 9.81 / drag;
        const y = (lift + terminal) * flight - terminal * age;
        if (y <= 0) continue;
        const lateral = (0.52 + 1.24 * energy) * (0.31 + f.travel) * (returning ? 0.36 : 1);
        const radius = (returning ? 0.02 : (source?.radius || 0.121) + 0.022) + lateral * flight;
        const ca = Math.cos(a),
          sa = Math.sin(a);
        pos.set(radius * ca, y, radius * sa - 0.51 * flight);
        if (source) pos.add(source.centre);
        else pos.z -= 0.6 * launch;
        velocity.set(
          lateral * ca * decay,
          (lift + terminal) * decay - terminal,
          (lateral * sa - 0.51) * decay,
        );
        const r = f.radius * smooth(y, 0, 0.021);
        scale.set(r, r * (1 + 0.21 * velocity.length()), r);
        orient.setFromUnitVectors(axis, velocity.normalize());
      }
      mesh.setMatrixAt(live++, matrix.compose(pos, orient, scale));
    }
    mesh.count = live;
    mesh.visible = live > 0;
    if (live) mesh.instanceMatrix.needsUpdate = true;
  }
  return { mesh, sample };
}
