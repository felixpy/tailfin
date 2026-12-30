import {
  abs,
  color,
  floor,
  length,
  mix,
  mx_noise_float,
  positionLocal,
  smoothstep,
  vec2,
} from 'three/tsl';
import { MeshStandardNodeMaterial, type MeshStandardMaterial } from 'three/webgpu';

export const leverPitch = 0.051;
export const innerHeight = 0.344;
export const outerHeight = 0.285;

export function thrustGrips(source: MeshStandardMaterial) {
  const m = new MeshStandardNodeMaterial({
    name: source.name,
    metalness: source.metalness,
    vertexColors: source.vertexColors,
    envMapIntensity: 0.699,
  });
  const p = positionLocal;
  const index = floor(p.x.div(leverPitch).add(3)).sub(2.5);
  const x = abs(p.x.sub(index.mul(leverPitch)));
  const y = p.y.sub(mix(innerHeight, outerHeight, smoothstep(1.6, 2.4, abs(index))));
  const radius = length(vec2(y, p.z));
  const crown = smoothstep(0.004, 0.041, y.add(p.z.mul(0.26)));
  const shoulder = smoothstep(0.016, 0.0215, x).mul(smoothstep(0.035, 0.04, radius));
  const grain = mx_noise_float(p.mul(387));
  const rub = crown.mul(smoothstep(0.026, 0.042, radius));
  const enamel = mix(color(source.color), color(0xeca327), rub.mul(0.42));
  const patches = mx_noise_float(p.mul(59)).mul(0.53);
  const bare = smoothstep(0.78, 1.14, grain.add(crown.mul(0.54)).add(patches)).mul(shoulder);
  const cap = smoothstep(0.005, 0.0056, radius).oneMinus();
  const slot = smoothstep(0.00032, 0.0007, abs(y.sub(p.z.mul(index.mul(0.31))))).oneMinus();
  const fastener = mix(color(0x807e74), color(0x2c2926), slot);
  m.colorNode = mix(mix(enamel, color(0x887e69), bare), fastener, cap);
  m.roughnessNode = rub.mul(-0.147).add(source.roughness).add(grain.mul(0.039));
  m.metalnessNode = mix(source.metalness, 0.68, bare.max(cap));
  return m;
}
