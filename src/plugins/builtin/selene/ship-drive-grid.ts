import {
  AdditiveBlending,
  BufferGeometry,
  Float32BufferAttribute,
  type Group,
  InstancedMesh,
  MathUtils,
  Matrix4,
  MeshBasicNodeMaterial,
  MeshStandardNodeMaterial,
  SphereGeometry,
} from 'three/webgpu';
import {
  dot,
  floor,
  fract,
  fwidth,
  length,
  mix,
  normalView,
  positionViewDirection,
  smoothstep,
  uniform,
  uv,
  vec2,
  vec3,
} from 'three/tsl';
import type { VehicleContext } from '@/plugins/sdk';
import { polar, tau } from './ship-fabrication';

export const portCount = 6;
export const portOrbit = 811;
export const ports = Array.from({ length: portCount }, (_, i) =>
  polar((i * tau) / portCount, portOrbit, 0),
);
export const radius = 146;
export const gridZ = 9284;
export const sides = 64;

function optics() {
  const p: number[] = [],
    n: number[] = [],
    tex: number[] = [],
    indices: number[] = [];
  const rows = 10;
  p.push(0, 0, 7);
  n.push(0, 0, 1);
  tex.push(0.5, 0.5);
  for (let j = 1; j <= rows; j++) {
    const t = j / rows;
    for (let i = 0; i < sides; i++) {
      const a = (tau * i) / sides;
      const point = polar(a, radius * t, 7 * (1 - t * t));
      p.push(point.x, point.y, point.z);
      const norm = polar(a, (14 * t) / radius, 1).normalize();
      n.push(norm.x, norm.y, norm.z);
      tex.push(0.5 + point.x / (2 * radius), 0.5 + point.y / (2 * radius));
      const k = 1 + (j - 1) * sides + i,
        next = 1 + (j - 1) * sides + ((i + 1) % sides);
      if (j === 1) indices.push(0, k, next);
      else indices.push(k - sides, k, next, next, next - sides, k - sides);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new Float32BufferAttribute(p, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(n, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(tex, 2));
  return geometry;
}

export function ionGrids({ bag }: VehicleContext, exterior: Group, load = uniform(0.5)) {
  const metal = bag.track(new MeshStandardNodeMaterial({ name: 'Selene · ion optics' }));
  const coord = uv().sub(0.5);
  const pitch = coord.mul(vec2(84, (84 * 2) / Math.sqrt(3)));
  const phase = fract(floor(pitch.y.add(0.5)).mul(0.5));
  const cell = fract(pitch.add(vec2(phase, 0)).add(0.5)).sub(0.5);
  const d = length(cell.mul(vec2(1, Math.sqrt(3) / 2)));
  const sample = fwidth(pitch.x).max(fwidth(pitch.y));
  const aa = sample.mul(0.36).max(0.012);
  const clear = smoothstep(0.18, 0.72, sample).oneMinus();
  const open = smoothstep(aa.negate(), aa, d.sub(0.344)).oneMinus();
  const radial = length(coord);
  const footprint = fwidth(radial).max(0.003);
  const margin = smoothstep(footprint.negate(), footprint, radial.sub(0.447));
  const edge = smoothstep(0.457, 0.499, radial);
  const hole = mix(0.429, open, clear).mul(margin.oneMinus());
  const bevel = smoothstep(0.008, 0.068, d.sub(0.371).abs())
    .oneMinus()
    .mul(clear)
    .mul(margin.oneMinus());
  const deposit = smoothstep(0.22, 0.428, radial);
  const seat = mix(vec3(0.107, 0.119, 0.144), vec3(0.218, 0.205, 0.178), deposit);
  const metalReturn = mix(seat, vec3(0.006, 0.009, 0.014), hole);
  metal.colorNode = metalReturn.add(bevel.mul(0.081)).mul(edge.mul(-0.64).add(1));
  metal.metalnessNode = hole.mul(-0.62).add(0.74);
  metal.roughnessNode = hole.mul(0.31).add(0.393).sub(bevel.mul(0.108)).sub(margin.mul(0.087));
  const path = dot(normalView, positionViewDirection).abs().clamp();
  const incidence = path.smoothstep(0.42, 0.975).mul(0.79).add(0.21);
  metal.emissiveNode = mix(vec3(0.109, 0.229, 0.598), vec3(0.096, 0.174, 0.435), deposit)
    .mul(hole)
    .mul(load)
    .mul(incidence);

  const glow = bag.track(
    new MeshBasicNodeMaterial({
      name: 'Selene · xenon afterglow',
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      fog: false,
    }),
  );
  glow.colorNode = vec3(0.19, 0.34, 0.82);
  glow.opacityNode = path.pow(1.7).mul(load).mul(0.052);

  const screens = bag.track(new InstancedMesh(bag.track(optics()), metal, ports.length));
  const plasma = bag.track(
    new InstancedMesh(bag.track(new SphereGeometry(1, 36, 22)), glow, ports.length),
  );
  screens.name = metal.name;
  screens.receiveShadow = true;
  plasma.name = glow.name;
  const transform = new Matrix4();
  for (const [i, center] of ports.entries()) {
    screens.setMatrixAt(i, transform.makeTranslation(center.x, center.y, gridZ));
    plasma.setMatrixAt(
      i,
      transform.makeScale(159, 159, 318).setPosition(center.x, center.y, gridZ + 27),
    );
  }
  exterior.add(screens, plasma);
  return (throttle: number) => {
    load.value = MathUtils.smoothstep(throttle, 0.025, 1);
    plasma.visible = load.value > 0;
  };
}
