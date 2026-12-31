import * as T from 'three/webgpu';
import {
  dot,
  mix,
  normalView,
  positionLocal,
  positionViewDirection,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
} from 'three/tsl';
import type { VehicleContext } from '@/plugins/sdk';
import type { CapsuleFlight } from './capsule-flight';

const profile = [
  [0, -2.08],
  [1.16, -2.02],
  [1.81, -1.91],
  [2.13, -1.68],
  [2.33, -1.39],
  [2.4, -1.13],
  [2.46, -0.77],
  [2.58, -0.27],
  [2.77, 0.52],
  [2.84, 1.4],
  [2.76, 2.4],
  [2.46, 3.5],
  [2.05, 5.5],
  [1.69, 8.5],
  [1.87, 12.0],
  [2.28, 17.0],
] as const;

export function thermalField(ctx: VehicleContext) {
  let seed = 46172;
  const data = new Uint8Array(128 * 128);
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    data[i] = seed >>> 24;
  }
  const field = ctx.bag.track(new T.DataTexture(data, 128, 128, T.RedFormat));
  field.wrapS = field.wrapT = T.RepeatWrapping;
  field.magFilter = T.LinearFilter;
  field.minFilter = T.LinearMipmapLinearFilter;
  field.generateMipmaps = true;
  field.needsUpdate = true;
  return field;
}

export function createPlasma(ctx: VehicleContext, field: T.DataTexture) {
  const root = new T.Group();
  root.name = 'Selene · shock layer';
  const up = new T.Vector3(0, 1, 0);
  const inverse = new T.Quaternion(),
    airflow = new T.Vector3();
  const slip = uniform(new T.Vector3());
  const time = uniform(0),
    energy = uniform(0),
    contrast = uniform(1);
  for (const outer of [false, true]) {
    const points = profile.map(
      ([r, y]) => new T.Vector2(r * (outer ? 1.105 : 1), outer ? y * 1.1 - 0.15 : y),
    );
    const shell = ctx.bag.track(new T.LatheGeometry(points, 64));
    const gas = ctx.bag.track(
      new T.MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        fog: false,
        blending: T.CustomBlending,
        blendSrc: T.SrcAlphaFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
        blendSrcAlpha: T.ZeroFactor,
        blendDstAlpha: T.OneFactor,
        forceSinglePass: true,
      }),
    );
    const h = positionLocal.y.add(1.55);
    const turn = uv().x;
    const distance = h.sub(1.18).max(0);
    const flutter = turn
      .mul(19 * Math.PI * 2)
      .add(h.mul(0.87))
      .sub(time.mul(6.3))
      .sin()
      .add(
        turn
          .mul(14 * Math.PI * 2)
          .sub(h.mul(1.51))
          .add(time.mul(4.73))
          .sin()
          .mul(0.56),
      );
    const scale = flutter.mul(distance.smoothstep(0, 9)).mul(0.113).mul(contrast).add(1);
    gas.positionNode = positionLocal
      .mul(vec3(scale, 1, scale))
      .add(slip.mul(distance).mul(distance.smoothstep(0, 4)));
    const flow = vec2(turn, h.mul(0.0035).sub(time.mul(0.067)));
    const curl = texture(field, vec2(turn, h.mul(0.032).sub(time.mul(0.21)))).r.sub(0.5);
    const streak = texture(field, flow.add(vec2(curl.mul(0.011), 0))).r;
    const eddy = texture(field, flow.mul(3).add(curl.mul(0.039))).r;
    const noise = streak.mul(0.77).add(eddy.mul(0.23)).sub(0.5).mul(contrast);
    const incidence = dot(normalView, positionViewDirection).abs().oneMinus().clamp();
    const edge = incidence.pow2().mul(0.84).add(0.024);
    const front = h.abs().mul(-1.45).exp();
    const tail = h
      .max(0)
      .mul(outer ? -0.34 : -0.185)
      .exp();
    const ribbons = noise.add(0.31).clamp().pow(2.27).mul(tail);
    const rim = front.mul(0.67).add(0.054).mul(edge);
    const density = rim
      .mul(tail)
      .add(ribbons.mul(edge.add(0.281)).mul(2.61))
      .mul(energy);
    const bow = mix(vec3(2.86, 0.29, 0.058), vec3(5.64, 1.31, 0.198), front);
    const glow = mix(bow, vec3(1.89, 0.182, 0.088), h.smoothstep(0.9, 12));
    gas.colorNode = outer ? vec3(1.27, 0.231, 0.118) : glow;
    const opticalDepth = density.mul(h.smoothstep(7, 17).oneMinus()).mul(outer ? 0.37 : 1.08);
    gas.opacityNode = opticalDepth.negate().exp().oneMinus();
    const mesh = new T.Mesh(shell, gas);
    mesh.name = outer ? 'Selene · outer shock' : 'Selene · hot wake';
    root.add(mesh);
  }
  function animate(f: CapsuleFlight, calm: boolean, attitude: T.Quaternion) {
    time.value = f.elapsed;
    energy.value = f.heat ** 1.75;
    contrast.value = calm ? 0.26 : 1;
    root.visible = f.heat > 0.005;
    if (!root.visible) return;
    inverse.copy(attitude).invert();
    airflow.copy(f.velocity).negate().applyAxisAngle(up, -f.orientation.y).applyQuaternion(inverse);
    slip.value
      .set(airflow.x, 0, airflow.z)
      .divideScalar(Math.max(1, airflow.y))
      .clampLength(0, 0.4);
  }
  return { root, animate };
}
