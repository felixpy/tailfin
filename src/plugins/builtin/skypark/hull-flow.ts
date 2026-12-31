import {
  CustomBlending,
  DataTexture,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  Mesh,
  MeshBasicNodeMaterial,
  OneMinusSrcAlphaFactor,
  Quaternion,
  RedFormat,
  RepeatWrapping,
  SrcAlphaFactor,
  Vector3,
  Vector4,
  ZeroFactor,
  type Object3D,
} from 'three/webgpu';
import {
  attribute,
  cameraPosition,
  cross,
  dot,
  float,
  mix,
  modelWorldMatrixInverse,
  positionLocal,
  smoothstep,
  texture,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import type { VehiclePose } from '@/plugins/sdk';
import { eddyScaleM, hullFlowShape } from './hull-flow-paths';
import { speedLimitsKmh } from './motion';
import type { ShipContext } from './spec';

const { clamp, smoothstep: ease, lerp } = MathUtils;

function mist() {
  const size = 256;
  const field = new Float32Array(size * size);
  let state = 758219;
  for (let period = 8, weight = 0.54; period <= 128; period *= 2, weight *= 0.53) {
    const noise = new Float32Array(period * period);
    for (let i = 0; i < noise.length; i++) {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      noise[i] = state / 4294967296 - 0.5;
    }
    const lattice = (a: number, b: number) => noise[(b % period) * period + (a % period)]!;
    for (let y = 0; y < size; y++) {
      const v = (y * period) / size,
        j = Math.floor(v),
        fy = ease(v - j, 0, 1);
      for (let x = 0; x < size; x++) {
        const u = (x * period) / size,
          i = Math.floor(u),
          fx = ease(u - i, 0, 1);
        const lo = lerp(lattice(i, j), lattice(i + 1, j), fx);
        const hi = lerp(lattice(i, j + 1), lattice(i + 1, j + 1), fx);
        field[y * size + x]! += lerp(lo, hi, fy) * weight;
      }
    }
  }
  const map = new DataTexture(
    Uint8Array.from(field, (n) => clamp(128 + n * 330, 0, 255)),
    size,
    size,
    RedFormat,
  );
  map.wrapS = map.wrapT = RepeatWrapping;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

type FlowContext = Pick<ShipContext, 'airflow' | 'id' | 'lighting'>;
type Motion = Pick<
  VehiclePose,
  'dt' | 'weather' | 'speedMps' | 'verticalSpeedMps' | 'bankRightRad' | 'pitchRad'
>;

const humidity: Record<Motion['weather'], number> = {
  'sky-clear': 0.17,
  'clear-alpine': 0.47,
  'golden-cumulus': 1,
  'overcast-rain': 1.08,
  thunderstorm: 1.13,
  'imc-storm': 1.15,
};

export function flowState({ id, airflow, lighting }: FlowContext) {
  const drive = new Vector4(),
    wake = new Vector3(),
    sun = new Vector3(),
    tint = new Vector3();
  const wind = new Vector3(),
    inverse = new Quaternion();
  const cruise = speedLimitsKmh(id).cruise / 3.6;
  const tile = 8 * eddyScaleM[id];
  let phase = 0;
  let moisture: number | undefined;
  let shade: number | undefined;
  return {
    drive,
    wake,
    sun,
    tint,
    advance(pose: Motion, attitude: Quaternion) {
      inverse.copy(attitude).invert();
      wind.set(airflow?.wind.x ?? 0, 0, airflow?.wind.z ?? 0).applyQuaternion(inverse);
      const headingSpeed = Math.sqrt(Math.max(0, pose.speedMps ** 2 - pose.verticalSpeedMps ** 2));
      const speed = Math.max(0, headingSpeed + wind.z);
      const bank = clamp(pose.bankRightRad * 6, -1, 1);
      const drift = clamp(wind.x / Math.max(speed, 65) + bank * 0.05, -0.16, 0.16);
      const climb = clamp(
        Math.sin(pose.pitchRad) - pose.verticalSpeedMps / Math.max(speed, 65),
        -0.1,
        0.1,
      );
      const dt = Math.max(0, pose.dt);
      const wet = humidity[pose.weather];
      const target = wet * (0.38 + 0.72 * clamp(airflow?.cloudCoverage ?? 0.52, 0, 1));
      const sky = wet > 1 ? 0.74 : 1;
      moisture = MathUtils.damp(moisture ?? target, target, 3.4, dt);
      shade = MathUtils.damp(shade ?? sky, sky, 3.4, dt);
      const pressure =
        ease(speed / cruise, 0.24, 0.95) *
        (1 + 0.24 * Math.abs(bank) + 0.14 * ease(speed / cruise, 1, 1.4));
      const elevation = lighting.sunElevation;
      const el = (elevation * Math.PI) / 180,
        az = (lighting.sunAzimuth * Math.PI) / 180;
      sun
        .set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el))
        .applyQuaternion(inverse);
      const daylight = ease(elevation, -9, 12) * shade;
      const amber = 1 - ease(elevation, 0, 30);
      tint.set(
        0.013 + daylight * (1.26 + amber * 0.51),
        0.024 + daylight * (1.35 - amber * 0.29),
        0.058 + daylight * (1.56 - amber * 0.84),
      );
      phase = (phase + (speed * dt) / tile) % 8;
      const response = wake.z === 0 ? 1 : -Math.expm1(-dt * 1.35);
      wake.set(lerp(wake.x, drift, response), lerp(wake.y, climb, response), Math.max(speed, 65));
      drive.set(phase, airflow?.visible === false ? 0 : pressure * moisture, drift, climb);
    },
  };
}

export const slipstreamLayer = 1;

export function attachHullFlow(
  root: Object3D,
  ctx: Pick<ShipContext, 'bag' | 'id' | 'lighting' | 'airflow'>,
) {
  const { bag, id } = ctx;
  const state = flowState(ctx);
  const drive = uniform(state.drive),
    wake = uniform(state.wake),
    sun = uniform(state.sun),
    tint = uniform(state.tint);
  const map = bag.track(mist());
  const material = bag.track(
    new MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      fog: false,
      blending: CustomBlending,
      blendSrc: SrcAlphaFactor,
      blendDst: OneMinusSrcAlphaFactor,
      blendSrcAlpha: ZeroFactor,
      blendDstAlpha: OneMinusSrcAlphaFactor,
    }),
  );
  material.forceSinglePass = true;
  const axis = attribute('flowAxis', 'vec4');
  const band = attribute('flowBand', 'vec4');
  const pressure = attribute('flowDensity', 'vec3');
  const station = band.x.div(8 * eddyScaleM[id]).sub(drive.x);
  const seed = pressure.x.add(drive.x.mul(0.125).mul(pressure.y));
  const current = texture(map, vec2(station, seed)).level(float(3)).r.sub(0.5);
  const shear = texture(map, vec2(station.mul(1.75), seed.add(0.335)))
    .level(float(3))
    .r.sub(0.5);
  const age = band.w.div(wake.z);
  const drift = vec3(mix(drive.zw, wake.xy, smoothstep(0.1, 1.4, age)), 0).mul(band.w);
  const across = vec3(axis.z, 0, axis.x.negate()).normalize();
  const up = cross(axis.xyz, across);
  const free = smoothstep(0, eddyScaleM[id] * 0.54, band.x);
  const lift = up.mul(band.z.mul(shear).mul(0.88).mul(free));
  const turn = across.mul(axis.w.mul(current).mul(0.83).mul(free));
  const path = positionLocal.add(drift).add(lift).add(turn);
  const eye = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz;
  const sight = eye.sub(path);
  const normal = cross(axis.xyz, sight.div(sight.length().max(1)));
  const offset = vec2(dot(normal, across).mul(axis.w), dot(normal, up).mul(band.z));
  const ellipse = offset.div(offset.length().max(band.z.min(axis.w).mul(0.07)));
  const rim = across.mul(ellipse.x.mul(axis.w)).add(up.mul(ellipse.y.mul(band.z)));
  material.positionNode = path.add(rim.mul(band.y).mul(current.mul(0.55).add(1)));

  const radius = band.y;
  const patch = texture(map, vec2(station, seed.add(radius.mul(0.096)))).r;
  const warp = texture(map, vec2(station.mul(2.125), seed.add(0.33).add(radius.mul(0.24)))).r;
  const grain = texture(
    map,
    vec2(station.mul(2.75), seed.add(radius.mul(1.14)).add(warp.mul(0.16))),
  ).r;
  const filament = radius.add(warp.sub(0.5).mul(0.51)).add(grain.sub(0.5).mul(0.16)).abs();
  const veil = smoothstep(0.03, 0.84, filament).oneMinus();
  const density = veil
    .mul(smoothstep(0.12, 0.82, patch).mul(0.82).add(0.18))
    .mul(grain.mul(0.76).add(0.46));
  const view = eye.sub(positionLocal);
  const proximity = smoothstep(8, 65, view.length());
  const bearing = pressure.y.mul(dot(sun, across));
  const side = pressure.y.mul(drive.z).mul(1.35).add(1);
  const silver = dot(view.div(view.length().max(1)), sun)
    .negate()
    .max(0)
    .pow(4);
  const light = bearing.mul(0.13).add(0.63).add(silver.mul(0.16)).add(grain.mul(0.12));
  const amount = smoothstep(0.64, 1.38, drive.y).mul(0.06).add(0.045);
  material.colorNode = tint.mul(light);
  material.opacityNode = pressure.z
    .mul(drive.y)
    .mul(density)
    .mul(side)
    .mul(proximity)
    .mul(amount)
    .min(0.084);
  const mesh = new Mesh(bag.track(hullFlowShape(id)), material);
  mesh.name = 'Shoulder condensation';
  mesh.visible = false;
  mesh.renderOrder = 4;
  root.add(mesh);
  return (pose: VehiclePose, exterior: boolean, monitorOnly = false) => {
    state.advance(pose, root.quaternion);
    mesh.layers.set(monitorOnly ? slipstreamLayer : 0);
    mesh.visible =
      exterior && (monitorOnly || pose.cameraMode !== 'cockpit') && state.drive.y > 0.002;
  };
}
