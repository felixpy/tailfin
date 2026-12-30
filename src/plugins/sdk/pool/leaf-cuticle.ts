import * as T from 'three/webgpu';
import {
  float,
  modelViewMatrix,
  positionLocal,
  positionViewDirection,
  texture,
  vec3,
  vec4,
} from 'three/tsl';
import type { VehicleContext } from '../index';
import { poolLanterns, readingLamps } from './club-lanterns';
import { hallEnd } from './gallery-plan';
import { orbitalKey } from './irradiance-sources';

const { abs, cos, sin, exp, PI } = Math;
const side = 192;
const size = side * 2;
const gutter = 8;
const kinds = { pothos: 0, paddle: 1, lily: 2, stalk: 3 } as const;

export function cuticle(g: T.BufferGeometry, kind: keyof typeof kinds, phase = 0) {
  const cell = kinds[kind];
  const uv = g.getAttribute('uv');
  const span = side - 2 * gutter;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i),
      v = uv.getY(i);
    const drift = 0.018 * sin(PI * v) * sin(phase + 6 * v) * (2 * u - 1);
    uv.setXY(
      i,
      ((cell % 2) * side + gutter + span * u) / size,
      ((cell >> 1) * side + gutter + span * (v + drift)) / size,
    );
  }
  return g;
}

function epidermis() {
  const relief = new Float32Array(size * size);
  const bytes = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = ((y % side) + 0.5 - gutter) / (side - 2 * gutter);
    for (let x = 0; x < size; x++) {
      const cell = (x >= side ? 1 : 0) + (y >= side ? 2 : 0);
      const i = x + y * size;
      const u = (2 * ((x % side) + 0.5 - gutter)) / (side - 2 * gutter) - 1;
      const pore = sin((x * 123.45 + y * 67.89) * (i + 0.1));
      if (cell === kinds.stalk) {
        const grain = sin(PI * u * 11 + v) + cos(PI * u * 4);
        relief[i] = 0.043 * grain + 0.013 * pore;
        bytes[4 * i] = 211 + 12 * grain;
        bytes[4 * i + 1] = 155 + 7 * pore;
        continue;
      }
      const vine = cell === kinds.pothos,
        wide = cell === kinds.paddle;
      const d = abs(u);
      const rib = exp(-((d / ((wide ? 0.046 : 0.028) * (1.2 - 0.76 * v))) ** 2));
      const arch = (vine ? 0.238 : wide ? 0.102 : 0.178) * d * (0.76 + 0.39 * d);
      const plane = v - arch * (1.3 - 0.74 * v) + (wide ? 0.0034 : 0.009) * sin(4 * u + 16 * v);
      const phase = 2 * PI * (vine ? 6.3 : wide ? 23 : 13.7) * plane + sin(23 * plane + u);
      const seam = exp((cos(phase) - 1) * (vine ? 26 : 6)) * (1 - d * 0.69);
      const striae = cos(phase * (vine ? 4 : 3) + 0.7 * sin(52 * u + 18 * v));
      const tissue = sin(17 * u + 35 * v) * sin(13 * u - 27 * v) + 0.61 * sin(37 * u + 79 * v);
      const ripple = cos(phase - 0.36) * (vine ? 0.072 : 0.053);
      const rim = exp(-125 * abs(1 - d));
      relief[i] =
        0.76 * rib +
        0.274 * seam +
        ripple +
        0.032 * striae +
        0.027 * tissue +
        0.014 * pore +
        0.19 * rim;
      bytes[4 * i] =
        182 + 80 * rib + 55 * seam + 6 * striae + 134 * ripple + 8 * tissue + 6 * pore + 48 * rim;
      bytes[4 * i + 1] = (wide ? 121 : 106) + 46 * rib + 17 * seam - 6 * tissue + 8 * pore;
    }
  }
  for (let i = size; i < size * (size - 1); i++) {
    bytes[4 * i + 2] = 128 + 56 * (relief[i - 1]! - relief[i + 1]!);
    bytes[4 * i + 3] = 128 + 41 * (relief[i - size]! - relief[i + size]!);
  }
  return new Uint8Array(bytes.buffer);
}

let pixels: Uint8Array | undefined;
export function leafMap(ctx: VehicleContext) {
  pixels ??= epidermis();
  const map = ctx.bag.track(new T.DataTexture(pixels, size, size));
  map.name = 'Pool · leaf veins';
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return texture(map);
}

type Vector = T.Node<'vec3'>;
type Scalar = T.Node<'float'>;
export function throughLeaf(
  ctx: VehicleContext,
  light: Vector,
  detail: Vector,
  tint: Scalar,
  rough: Scalar,
  day: Scalar,
) {
  const p = positionLocal;
  const eye = vec4(positionViewDirection, 0).mul(modelViewMatrix).xyz.normalize();
  const n = vec4(detail, 0).mul(modelViewMatrix).xyz.normalize();
  const thin = rough.smoothstep(0.4, 0.61).mul(-0.64).add(1);
  const end = p.z.sub(hallEnd).smoothstep(0, 6);
  const window =
    ctx.id === 'selene' ? vec3(...orbitalKey) : vec3(end.mul(-0.74).sub(0.26), 0.42, end.sub(1.26));
  const direction = window.normalize();
  const incidence = n.dot(direction);
  const through = eye.dot(direction).negate().smoothstep(-0.28, 0.95).mul(0.73).add(0.27);
  const higher = p.y.smoothstep(0.44, 1.78).mul(0.68).add(0.32);
  const reach = ctx.id === 'selene' ? float(0.68) : p.x.smoothstep(1.4, 9.62).mul(-0.53).add(1);
  const aperture = higher.mul(reach).mul(day);
  const scatter = incidence.negate().clamp().mul(through).mul(aperture);
  let transmitted = vec3(0.73, 0.924, 0.421).mul(scatter);
  const ambient = incidence
    .mul(0.19)
    .add(0.24)
    .mul(aperture)
    .mul(vec3(0.87, 0.94, 1));
  if (ctx.id === 'selene') {
    const line = vec3(float(6.933).sub(p.x), float(3.152).sub(p.y), 0);
    const turn = n.dot(line.normalize());
    const wash = turn.abs().mul(0.49).add(0.31).div(line.dot(line).add(0.48));
    transmitted = transmitted.add(vec3(1, 0.74, 0.46).mul(wash));
  } else {
    const first = poolLanterns[0]!;
    const pitch = poolLanterns[1]!.z - first.z;
    const dz = p.z.sub(first.z);
    const dy = p.y.sub(p.y.greaterThan(3.13).select(float(readingLamps[0]!.y), float(first.y)));
    const lamp = vec3(
      float(first.x).sub(p.x),
      dy.clamp(-first.half, first.half).sub(dy),
      dz
        .div(pitch)
        .round()
        .clamp(0, poolLanterns.length - 1)
        .mul(pitch)
        .sub(dz),
    );
    const facing = n.dot(lamp.normalize()).negate().clamp();
    const energy = facing.mul(0.108).div(lamp.dot(lamp).add(0.084));
    transmitted = transmitted.add(vec3(1, 0.73, 0.23).mul(energy));
  }
  const ridge = tint.smoothstep(0.84, 0.99);
  return light
    .mul(vec3(0.89, 0.94, 1))
    .add(ambient)
    .add(transmitted.mul(thin))
    .mul(vec3(0.53, 0.18, -0.08).mul(ridge).add(1));
}
