import {
  BufferGeometry,
  CustomBlending,
  DataTexture,
  Float32BufferAttribute,
  LOD,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  Mesh,
  MeshBasicNodeMaterial,
  Object3D,
  OneFactor,
  OneMinusSrcAlphaFactor,
  RepeatWrapping,
  SrcAlphaFactor,
  Vector3,
  ZeroFactor,
} from 'three/webgpu';
import {
  abs,
  attribute,
  cameraPosition,
  clamp,
  dot,
  length,
  mix,
  modelWorldMatrixInverse,
  normalize,
  positionLocal,
  screenSize,
  smoothstep,
  texture,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { refractJets } from './jet-heat-capture';
import type { VehicleContext } from './index';

type Station = readonly [x: number, y: number, z: number];
interface Plant {
  readonly stations: readonly Station[];
  readonly radius: number;
  readonly limit: number;
  readonly slope: number;
  readonly reach: number;
}

export const airbusNozzle = [10.5, -3.37, -4.385] as const;
const installations = {
  'a350-1000': {
    stations: [airbusNozzle],
    radius: 0.835,
    slope: 0,
    limit: 245,
    reach: 16,
  },
  'c-17': {
    stations: [
      [7.61, 0.102, -9.592],
      [14.27, -0.369, -5.635],
    ],
    radius: 0.535,
    slope: 0,
    limit: 191,
    reach: 18,
  },
  'an-225': {
    stations: [
      [10.82, 0.023, -13.067],
      [19.12, -0.294, -8.415],
      [26.69, -0.744, -3.772],
    ],
    radius: 0.817,
    slope: 0,
    limit: 274,
    reach: 16,
  },
  'sky-gate': {
    stations: [
      [1138, -319, 5393],
      [1862, -319, 5393],
    ],
    radius: 264,
    slope: 0,
    limit: 32200,
    reach: 7.6,
  },
  corona: null,
  nadir: null,
} as const satisfies Record<string, Plant | null>;

const ringSize = 14;

function envelopes({ stations, radius, slope, reach }: Plant) {
  const shape = new BufferGeometry();
  const positions: number[] = [];
  const origins: number[] = [];
  const indices: number[] = [];
  const n = ringSize;
  for (const [x, y, z] of stations)
    for (const sign of [-1, 1]) {
      const base = positions.length / 3;
      for (const s of [0, reach]) {
        const spread = radius * (1.36 + 0.112 * s);
        for (let i = 0; i < n; i++) {
          const angle = (i * Math.PI * 2) / n;
          positions.push(
            x * sign + spread * Math.cos(angle),
            y + s * radius * slope + spread * Math.sin(angle),
            z + s * radius,
          );
          origins.push(sign * x, y, z, sign * x * 0.173);
        }
      }
      for (let i = 0; i < n; i++) {
        const a = base + i,
          b = base + ((i + 1) % n);
        indices.push(a, b, b + n, a, b + n, a + n);
        if (i > 0 && i < n - 1) indices.push(base, b, a, base + n, a + n, b + n);
      }
    }
  shape.setAttribute('position', new Float32BufferAttribute(positions, 3));
  shape.setAttribute('jetOrigin', new Float32BufferAttribute(origins, 4));
  shape.setIndex(indices);
  return shape;
}

function gradients() {
  const n = 128;
  const bytes = new Uint8ClampedArray(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = (x * 2 * Math.PI) / n,
        v = (y * 2 * Math.PI) / n;
      const a = 3 * u + 2 * v + 1.5 * Math.sin(3 * v - 2 * u);
      const b = 4 * v - u + 1.7 * Math.cos(u + 2 * v);
      const c = 7 * u - 5 * v + 1.9 * Math.sin(a);
      const d = 5 * u + 9 * v + 1.1 * Math.cos(b);
      const k = 4 * (x + y * n);
      bytes[k] = 128 + 63 * Math.sin(a) + 39 * Math.cos(c) + 21 * Math.sin(d);
      bytes[k + 1] = 128 + 59 * Math.cos(b) - 37 * Math.cos(c) + 26 * Math.sin(d);
      bytes[k + 2] = 128 + 88 * Math.sin(a + b) + 33 * Math.cos(c - d);
      bytes[k + 3] = 255;
    }
  const map = new DataTexture(new Uint8Array(bytes.buffer), n, n);
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

type UpdateHeat = (
  throttle: number,
  elapsed: number,
  sunElevation: number,
  visible: boolean,
) => void;

export function attachJetHeat(
  root: Object3D,
  bag: VehicleContext['bag'],
  id: keyof typeof installations,
): UpdateHeat {
  const plant = installations[id];
  if (!plant) return () => {};
  const { limit, radius, slope, reach } = plant;
  const shape = bag.track(envelopes(plant));
  const material = bag.track(
    new MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      toneMapped: false,
      blending: CustomBlending,
      blendSrc: SrcAlphaFactor,
      blendDst: OneMinusSrcAlphaFactor,
      blendSrcAlpha: ZeroFactor,
      blendDstAlpha: OneFactor,
    }),
  );
  const mesh = new Mesh(shape, material);
  mesh.name = 'Jet refraction';
  mesh.renderOrder = 3;
  const lod = new LOD();
  lod.name = 'Hot exhaust';
  lod.addLevel(mesh, 0);
  lod.addLevel(new Object3D(), limit);
  lod.visible = false;
  root.add(lod);

  const drive = uniform(new Vector3());
  const clock = drive.x,
    power = drive.y,
    sun = drive.z;
  const origin = attribute('jetOrigin', 'vec4');
  const eye = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz;
  const p = positionLocal.sub(origin.xyz).div(radius);
  const ray = normalize(positionLocal.sub(eye));
  const axis = normalize(vec3(0, slope, 1));
  const facing = dot(ray, axis);
  const bias = 0.057;
  const station = dot(p, axis)
    .sub(dot(ray, p).mul(facing))
    .add(2.86 * bias)
    .div(facing.mul(facing).oneMinus().add(bias))
    .clamp(0, reach);
  const center = axis.mul(station);
  const hit = p.sub(ray.mul(dot(ray, p.sub(center))));
  const distance = length(hit.sub(center));
  const width = station.mul(0.106).add(1.23);
  const q = distance.div(width);
  const edge = smoothstep(0.48, 1, q).oneMinus();
  const shear = smoothstep(0.06, 0.62, q).mul(0.46).add(0.54);
  const tail = smoothstep(
    power.mul(0.15).add(0.11),
    power.mul(0.46).add(0.54),
    station.div(reach),
  ).oneMinus();
  const layer = smoothstep(0, 0.93, station).mul(edge).mul(tail);
  const view = abs(facing);
  const far = smoothstep(limit * 0.54, limit * 0.95, length(eye)).oneMinus();
  const map = bag.track(gradients());
  const drift = station.sub(clock);
  const base = hit.xy.mul(vec2(0.216, 0.34)).add(origin.w);
  const field = texture(map, base.add(vec2(drift.mul(-0.074), drift.mul(0.115))));
  const ripples = texture(
    map,
    base.yx
      .mul(1.93)
      .add(field.xy.mul(0.13))
      .add(vec2(drift.mul(0.146), clock.mul(0.082))),
  );
  const slopeXY = mix(field.xy, ripples.yz, 0.44).sub(0.5);
  const scale = clamp(screenSize.y.div(900), 0.75, 1.85);
  const bend = slopeXY
    .mul(scale)
    .mul(power.mul(5.5).add(1.4))
    .mul(shear)
    .mul(view.mul(0.31).add(0.91))
    .mul(sun.mul(0.35).add(0.65));
  material.colorNode = refractJets(bag, shape, 2 * ringSize, bend);
  material.opacityNode = layer.mul(far).mul(power.mul(0.47).add(0.34));

  let previous = -1;
  return (throttle, elapsed, sunElevation, visible) => {
    const powerNow = MathUtils.clamp(throttle, 0, 1);
    const dt = previous < 0 || elapsed < previous ? 0 : elapsed - previous;
    previous = elapsed;
    const factor = id === 'sky-gate' ? 0.23 : 1;
    const flow = drive.value.x + dt * (1.84 + 4.32 * powerNow) * factor;
    drive.value.set(flow, powerNow, MathUtils.smoothstep(sunElevation, -10, 16));
    lod.visible = visible && powerNow > 0.012;
  };
}
