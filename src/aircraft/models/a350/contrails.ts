import * as THREE from 'three/webgpu';
import type { DisposableBag } from '@engine/core/disposable';
import { airbusNozzle } from '@/plugins/sdk/jet-heat';
import { KT_TO_MPS } from '@/config/units';
import type { FlightTelemetry } from '@/contracts';

const { clamp, smoothstep } = THREE.MathUtils;
const spacing = 0.009;
const count = 400;
const cellSize = 80;
const formationDelay = 0.11;
const [nozzleOffset, nozzleY, nozzleZ] = airbusNozzle;

const driftTime = (age: number) => (age < 0.14 ? (age * age) / 0.28 : age - 0.07);

type Weather = Pick<
  FlightTelemetry,
  'oatC' | 'posY' | 'inCloud' | 'weather' | 'tasKt' | 'throttle' | 'onGround'
>;
export function icePotential(f: Weather, coverage: number) {
  if (f.onGround || f.oatC >= -40 || f.posY < 6800) return 0;
  const moisture = clamp(Math.max(f.inCloud, f.weather === 'sky-clear' ? 0 : coverage), 0, 1);
  const cold = smoothstep(-f.oatC, 40, 52);
  return (
    cold *
    smoothstep(f.tasKt, 208, 320) *
    smoothstep(moisture, 0.09, 0.56) *
    smoothstep(f.throttle, 0.08, 0.52)
  );
}

const hash = (v: number) => {
  const n = Math.sin(12.297 * v + 51.37) * 12435.529;
  return n - Math.floor(n);
};
function crystalMap() {
  const n = cellSize,
    data = new Uint8Array(n * n * 16);
  for (let face = 0; face < 4; face++) {
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const u = ((x + 0.5) / n - 0.5) * 2,
          v = ((y + 0.5) / n - 0.5) * 2;
        let turbulence = 0;
        for (let k = 0; k < 5; k++) {
          const step = 2.3 * 2 ** k;
          const i = Math.floor(u * step),
            j = Math.floor(v * step);
          const a = smoothstep(u * step - i, 0, 1),
            b = smoothstep(v * step - j, 0, 1);
          const q = i + 311 * j + face * 9154;
          const top = THREE.MathUtils.lerp(hash(q), hash(q + 1), a);
          const bottom = THREE.MathUtils.lerp(hash(q + 311), hash(q + 312), a);
          turbulence += (THREE.MathUtils.lerp(top, bottom, b) - 0.5) * 0.57 ** k;
        }
        const radius = Math.hypot(u, v);
        const density =
          (1 - smoothstep(radius + 0.29 * turbulence, 0.023, 0.92)) *
          (1 - smoothstep(radius, 0.72, 0.998));
        const offset = (x + face * n + y * n * 4) * 4;
        data[offset] =
          data[offset + 1] =
          data[offset + 2] =
            255 * clamp(0.91 + 0.23 * turbulence, 0, 1);
        data[offset + 3] = 255 * density;
      }
    }
  }
  const map = new THREE.DataTexture(data, n * 4, n);
  map.generateMipmaps = true;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.needsUpdate = true;
  return map;
}

function createTrail(world: THREE.Group, bag: DisposableBag) {
  const geometry = bag.track(new THREE.BufferGeometry());
  const pos = new THREE.BufferAttribute(new Float32Array(2 * count * 12), 3).setUsage(
    THREE.DynamicDrawUsage,
  );
  const colors = new THREE.BufferAttribute(new Float32Array(2 * count * 16), 4).setUsage(
    THREE.DynamicDrawUsage,
  );
  const uv = new THREE.BufferAttribute(new Float32Array(2 * count * 8), 2);
  const indices: number[] = [];
  const puffs = Array.from({ length: 2 * count }, (_, i) => {
    const j = i * 4;
    indices.push(j, j + 1, j + 2, j, j + 2, j + 3);
    const left = Math.floor(hash(i + 11) * 4) / 4;
    for (let k = 0; k < 4; k++)
      uv.setXY(j + k, left + (k === 0 || k === 3 ? 0 : 0.25), k < 2 ? 0 : 1);
    return {
      birth: -10,
      point: new THREE.Vector3(),
      shaft: new THREE.Vector3(),
      spread: new THREE.Vector3(),
      density: 0,
      angle: hash(i + 91) * Math.PI * 2,
      noise: hash(i + 4),
    };
  });
  geometry.setAttribute('color', colors);
  geometry.setAttribute('position', pos);
  geometry.setAttribute('uv', uv);
  geometry.setIndex(indices);
  const material = bag.track(
    new THREE.MeshBasicMaterial({
      map: bag.track(crystalMap()),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.SrcAlphaFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    }),
  );
  const batch = new THREE.Mesh(geometry, material);
  batch.frustumCulled = false;
  batch.name = 'Trent XWB · ice crystals';
  batch.visible = false;
  batch.renderOrder = 4;
  world.add(batch);
  return { puffs, batch, pos, colors };
}

export function contrails(root: THREE.Object3D, world: THREE.Group, bag: DisposableBag) {
  let trail: ReturnType<typeof createTrail> | undefined;
  const engines = [-1, 1].map((side) => ({
    side,
    previous: new THREE.Vector3(),
    point: new THREE.Vector3(),
  }));
  const axis = new THREE.Vector3(),
    span = new THREE.Vector3(),
    origin = new THREE.Vector3();
  const orientation = new THREE.Quaternion();
  const right = new THREE.Vector3(),
    up = new THREE.Vector3(),
    diagonal = new THREE.Vector3();
  const forward = new THREE.Vector3(),
    toJet = new THREE.Vector3(),
    ray = new THREE.Vector3();
  let clock = 0,
    birth = 0,
    next = 0,
    last = -10,
    following = false;
  const maxAge = (count - 1) * spacing;
  function reset() {
    if (trail) {
      trail.batch.visible = false;
      for (const puff of trail.puffs) puff.birth = -10;
    }
    clock = next = birth = 0;
    following = false;
    last = -10;
  }
  function rebase(project: (x: number, z: number) => { x: number; z: number }) {
    if (!trail) return;
    function shift(v: THREE.Vector3) {
      const point = project(v.x, v.z);
      v.x = point.x;
      v.z = point.z;
    }
    for (const e of engines) shift(e.previous);
    for (const p of trail.puffs) if (clock - p.birth < maxAge) shift(p.point);
  }

  function update(
    f: FlightTelemetry,
    dt: number,
    camera: THREE.Camera,
    wind: { x: number; z: number },
    sun: number,
    coverage: number,
  ) {
    const density = icePotential(f, coverage);
    const h = clamp(dt, 0, 0.25);
    clock += h;
    if (density < 0.001 && clock - last > maxAge) {
      if (trail) trail.batch.visible = false;
      following = false;
      return;
    }
    const { puffs, batch, pos, colors } = (trail ??= createTrail(world, bag));
    root.getWorldQuaternion(orientation);
    root.getWorldPosition(origin);
    origin.add(ray.set(0, nozzleY, nozzleZ).applyQuaternion(orientation));
    forward.set(0, 0, -1).applyQuaternion(camera.quaternion);
    right.set(1, 0, 0).applyQuaternion(camera.quaternion);
    up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    toJet.subVectors(origin, camera.position);
    const inverseRangeSq = 1 / Math.max(1, toJet.lengthSq());
    const puffSpacing = spacing * f.tasKt * KT_TO_MPS;
    const axialHaze = Math.min(0.012, 0.5 * puffSpacing * Math.sqrt(inverseRangeSq));
    axis.set(0, 0, 1).applyQuaternion(orientation);
    span.set(1, 0, 0).applyQuaternion(orientation);
    for (const engine of engines) {
      engine.point.copy(origin).addScaledVector(span, engine.side * nozzleOffset);
      if (!following) engine.previous.copy(engine.point);
    }
    if (!following) birth = clock;
    following = true;

    while (birth <= clock) {
      if (density > 0.001) {
        const t = h > 0 ? clamp(1 - (clock - birth) / h, 0, 1) : 1;
        for (const e of engines) {
          const puff = puffs[next]!;
          puff.birth = birth;
          puff.density = density;
          puff.point.lerpVectors(e.previous, e.point, t);
          puff.shaft.copy(axis);
          puff.spread.copy(span).multiplyScalar(e.side);
          next = (next + 1) % puffs.length;
        }
        last = birth;
      }
      birth += spacing;
    }
    for (const e of engines) e.previous.copy(e.point);
    const daylight = smoothstep(sun, -8, 14);
    const sunset = smoothstep(sun, -9, 4) * (1 - smoothstep(sun, 4, 31));
    const light = (0.052 + daylight * 0.96) * (1 - 0.38 * clamp(f.inCloud, 0, 1));
    const red = light + 0.4 * sunset,
      green = light + 0.21 * sunset,
      blue = light + 0.069;
    let visible = false;
    for (let i = 0; i < puffs.length; i++) {
      const p = puffs[i]!;
      const age = clock - p.birth;
      if (age > maxAge) {
        if (!p.density) continue;
        p.density = 0;
        for (let j = 0; j < 4; j++) colors.setW(i * 4 + j, 0);
        continue;
      }
      const drift = driftTime(age) - driftTime(Math.max(0, age - h));
      p.point.x += wind.x * drift;
      p.point.z += wind.z * drift;
      const turn = p.angle + age * 0.74;
      const sine = Math.sin(turn),
        cosine = Math.cos(turn);
      const entrained = 1 - Math.exp(-age * 1.26);
      const radius = (2.3 + 1.85 * Math.sqrt(age) + 0.46 * age) * (0.83 + 0.3 * p.noise);
      const bend = age * 1.27 + sine * radius * 0.16 * entrained;
      origin
        .copy(p.point)
        .addScaledVector(p.shaft, 12.65 * (1 - Math.exp(-age * 4.9)))
        .addScaledVector(p.spread, bend);
      origin.y += -1.46 * age + cosine * radius * 0.2 * entrained;
      ray.subVectors(origin, camera.position);
      const depth = ray.dot(forward) / radius;
      const v = i * 4;
      if (depth < 1.5 || age < formationDelay) {
        for (let j = 0; j < 4; j++) {
          pos.setXYZ(v + j, origin.x, origin.y, origin.z);
          colors.setW(v + j, 0);
        }
        continue;
      }
      const near = smoothstep(depth, 1.5, 5.6);
      const axial = ray.dot(p.shaft);
      const lateral = Math.sqrt(Math.max(0, 1 - (axial * axial) / ray.lengthSq()));
      const profile = lateral * (1.65 - 0.65 * lateral);
      const spacingScale = profile + (1 - profile) * (0.03 + 0.29 * smoothstep(axial, -20, 100));
      const fraction = clamp(ray.dot(toJet) * inverseRangeSq, 0, 1);
      const clearance = ray.addScaledVector(toJet, -fraction).length() - nozzleOffset * fraction;
      const sightline = THREE.MathUtils.lerp(
        axialHaze,
        spacingScale,
        smoothstep(clearance / radius, 0.5, 3.1),
      );
      const growth = smoothstep(age, formationDelay, 0.215) * (1 - smoothstep(age, 0.91, maxAge));
      const opacity = (0.394 * p.density * growth * near * sightline) / (1 + 0.62 * age);
      if (opacity > 0.001) visible = true;
      const extent = radius * (0.66 + 0.34 * smoothstep(depth, 3.5, 10));
      const a = (cosine - sine) * extent,
        b = (cosine + sine) * extent;
      const { x, y, z } = origin;
      diagonal.copy(right).multiplyScalar(a).addScaledVector(up, b);
      pos.setXYZ(v, x - diagonal.x, y - diagonal.y, z - diagonal.z);
      pos.setXYZ(v + 2, x + diagonal.x, y + diagonal.y, z + diagonal.z);
      diagonal.copy(right).multiplyScalar(b).addScaledVector(up, -a);
      pos.setXYZ(v + 1, x + diagonal.x, y + diagonal.y, z + diagonal.z);
      pos.setXYZ(v + 3, x - diagonal.x, y - diagonal.y, z - diagonal.z);
      for (let j = 0; j < 4; j++) colors.setXYZW(v + j, red, green, blue, opacity);
    }
    batch.visible = visible;
    pos.needsUpdate = colors.needsUpdate = true;
  }
  return { update, reset, rebase };
}
