import * as T from 'three/webgpu';
import { attribute } from 'three/tsl';
import type { ShipContext } from './spec';

const { smoothstep, lerp, clamp } = T.MathUtils;
const period = 1 / 40;
const inertia = 0.087;
const slip = (age: number) => -inertia * Math.expm1(-age / inertia);
const spread = (age: number) =>
  0.092 + 0.33 * (1 - Math.exp(-age * 7)) + age * (0.93 + 0.074 * age);
const lifetime = 5.4;
const capacity = Math.ceil(lifetime / period);
const instances = 1536;
const sides = [0, 1] as const;
type Wind = { readonly x: number; readonly z: number };

function vapour() {
  const n = 128;
  const turbulence = new Float32Array(n * n);
  let seed = 8653;
  for (const cell of [32, 16, 8, 4, 2]) {
    const width = n / cell + 1;
    const grid = Float32Array.from({ length: width * width }, () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296 - 0.5;
    });
    for (let j = 0; j < turbulence.length; j++) {
      const u = (j % n) / cell,
        v = Math.floor(j / n) / cell;
      const i = Math.floor(u) + Math.floor(v) * width;
      const a = smoothstep(u % 1, 0, 1),
        b = smoothstep(v % 1, 0, 1);
      const value = lerp(
        lerp(grid[i]!, grid[i + 1]!, a),
        lerp(grid[i + width]!, grid[i + width + 1]!, a),
        b,
      );
      turbulence[j] = turbulence[j]! + value * Math.sqrt(cell / 32);
    }
  }
  const bytes = new Uint8ClampedArray(n * n * 4);
  for (let i = 0; i < turbulence.length; i++) {
    const x = (((i % n) + 0.5) / n - 0.5) * 2,
      y = ((Math.floor(i / n) + 0.5) / n - 0.5) * 2;
    const noise = turbulence[i]!;
    const warp = 0.31 * noise;
    const radial = (x + warp) ** 2 + (y + 0.105 * Math.sin(5 * x + noise * 2)) ** 2;
    const edge = 1 - smoothstep(Math.max(Math.abs(x), Math.abs(y)), 0.76, 1);
    const shade = 193 + 111 * noise - 32 * y;
    bytes[i * 4] = bytes[i * 4 + 1] = bytes[i * 4 + 2] = shade;
    bytes[i * 4 + 3] =
      255 *
      edge *
      (1 - smoothstep(radial, 0.01, 1.08)) *
      smoothstep(0.88 + noise * 0.87 - radial * 0.36, 0, 1);
  }
  const map = new T.DataTexture(new Uint8Array(bytes.buffer), n, n);
  map.generateMipmaps = map.needsUpdate = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  return map;
}

function pair() {
  return [new T.Vector3(), new T.Vector3()] as const;
}

function createTrail(ctx: ShipContext, world: T.Group) {
  const { bag } = ctx;
  const eddies = Float32Array.from({ length: 1024 }, (_, i) => {
    const n = Math.imul(i + 539, 0x9e3779b1);
    return Math.imul(n ^ (n >>> 13), 0x85ebca6b) / 2147483648;
  });
  function field(x: number) {
    const i = Math.floor(x);
    return lerp(eddies[i & 1023]!, eddies[(i + 1) & 1023]!, smoothstep(x - i, 0, 1));
  }
  const geometry = bag.track(new T.PlaneGeometry(1, 1));
  const density = new T.InstancedBufferAttribute(new Float32Array(instances), 1);
  density.setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('density', density);
  const material = bag.track(
    new T.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: true,
      map: bag.track(vapour()),
      side: T.DoubleSide,
      blending: T.CustomBlending,
      blendSrc: T.SrcAlphaFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneMinusSrcAlphaFactor,
    }),
  );
  material.forceSinglePass = true;
  material.opacityNode = attribute('density', 'float');
  const trail = bag.track(new T.InstancedMesh(geometry, material, instances));
  trail.name = 'Skydiver · signal smoke';
  trail.frustumCulled = false;
  trail.renderOrder = 3;
  trail.visible = false;
  trail.count = 0;
  trail.instanceMatrix.setUsage(T.DynamicDrawUsage);
  world.add(trail);
  const dye = [new T.Color(0xd13326), new T.Color(0x168ecc)] as const;
  const ankles = [ctx.model.getNode('AnkleL'), ctx.model.getNode('AnkleR')] as const;
  const shins = [ctx.model.getNode('KneeL'), ctx.model.getNode('KneeR')] as const;
  const samples = Array.from({ length: capacity }, () => ({
    source: pair(),
    velocity: pair(),
    age: 0,
    seed: 0,
    pass: 0,
  }));
  const wake = pair();
  const current = pair(),
    previous = pair(),
    tail = pair();
  const tip = { source: current, velocity: wake, age: 0, seed: 0, pass: 0 };
  let head = 0,
    count = 0,
    pass = 0,
    path = 0,
    travelled = 0,
    residue = 0;
  let connected = false;
  function sample(age: number, t: number, wind: Wind) {
    const puff = samples[head]!;
    puff.age = age;
    puff.seed = path - (1 - t) * travelled;
    puff.pass = pass;
    for (const i of sides) {
      const point = puff.source[i].lerpVectors(previous[i], current[i], t);
      puff.velocity[i].copy(wake[i]);
      point.x += wind.x * age;
      point.z += wind.z * age;
    }
    head = (head + 1) % capacity;
    count = Math.min(capacity, count + 1);
  }
  function pointAt(i: number) {
    return samples[(head - count + i + capacity) % capacity]!;
  }
  function advance(dt: number, enabled: boolean, body: T.Group, wind: Wind) {
    if (!enabled && connected && residue > 1e-6) sample(0, 1, wind);
    if (dt > 0) {
      for (let k = 0; k < count; k++) {
        const puff = pointAt(k);
        puff.age += dt;
        for (const p of puff.source) {
          p.x += wind.x * dt;
          p.z += wind.z * dt;
        }
      }
      while (count && pointAt(0).age >= lifetime) count--;
    }
    if (!enabled) {
      connected = false;
      return;
    }
    for (const i of sides) {
      const bone = ankles[i];
      const sign = i ? 1 : -1;
      if (bone) {
        bone.localToWorld(current[i].set(sign * 0.05324, -0.01484, 0.08842));
        const shin = shins[i];
        if (shin)
          current[i].lerp(
            shin.localToWorld(tail[i].set(sign * 0.05724, -0.05984, -0.32858)),
            0.958,
          );
      } else body.localToWorld(current[i].set(sign * 0.16, -0.79, 0.1));
    }
    if (!connected) {
      for (const v of wake) v.setScalar(0);
      pass++;
      residue = 0;
      sample(0, 1, wind);
    } else if (dt > 0) {
      travelled = 0;
      for (const i of sides) {
        const v = wake[i].subVectors(current[i], previous[i]).multiplyScalar(1 / dt);
        v.x -= wind.x;
        v.z -= wind.z;
        travelled += v.length() * dt * 0.5;
        if (ankles[i]) {
          const launch = tail[i].set(i ? 5.2 : -5.2, 0, 2.8).applyQuaternion(body.quaternion);
          v.add(launch);
        }
        v.clampLength(0, 690);
      }
      path += travelled;
      if (count && residue === 0 && pointAt(count - 1).age === dt) {
        const start = pointAt(count - 1);
        if (start.pass === pass && !start.velocity[0].lengthSq())
          for (const i of sides) start.velocity[i].copy(wake[i]);
      }
      const elapsed = dt + residue;
      const steps = Math.floor((elapsed + 1e-9) / period);
      residue = Math.max(0, elapsed - steps * period);
      for (let j = Math.min(capacity, steps) - 1; j >= 0; j--) {
        const age = residue + j * period;
        sample(age, 1 - age / dt, wind);
      }
    }
    for (const i of sides) previous[i].copy(current[i]);
    connected = true;
  }

  const end = new T.Vector3(),
    center = new T.Vector3(),
    size = new T.Vector3();
  const ray = new T.Vector3(),
    view = new T.Vector3(),
    sun = new T.Vector3();
  const normal = new T.Vector3(0, 0, 1),
    tangent = new T.Vector3();
  const toBody = new T.Vector3(),
    projected = new T.Vector3();
  const axis = new T.Quaternion(),
    matrix = new T.Matrix4();
  const pigment = new T.Color(),
    haze = new T.Color(0xf3e7d6);
  function draw(camera: T.PerspectiveCamera, body: T.Group) {
    trail.count = 0;
    if (!count) {
      trail.visible = false;
      return;
    }
    view.set(0, 0, -1).applyQuaternion(camera.quaternion);
    const distance = toBody.subVectors(body.position, camera.position).dot(view);
    const near = Math.max(0.44, camera.near * 1.08);
    const az = T.MathUtils.degToRad(ctx.lighting.sunAzimuth);
    const el = T.MathUtils.degToRad(ctx.lighting.sunElevation);
    sun.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
    const day = smoothstep(ctx.lighting.sunElevation, -7, 19);
    const backlight = smoothstep(sun.dot(view), 0.12, 1) * day;
    let last = -1,
      lastAge = 0,
      lastPath = 0;
    tip.seed = path;
    tip.pass = pass;
    const visibleCount = count + Number(connected && residue > 1e-6);
    for (let k = 0; k < visibleCount; k++) {
      const { source, velocity, age, seed, pass: id } = k < count ? pointAt(k) : tip;
      const fresh = id !== last;
      const retained = slip(age);
      const available = Math.floor((instances - trail.count) / 2) - (visibleCount - k - 1);
      const limit = Math.min(available, Math.ceil(32 / (1 + 2.3 * age) ** 2));
      for (const i of sides) {
        const start = tail[i];
        end.copy(source[i]).addScaledVector(velocity[i], retained);
        if (fresh) start.copy(end);
        const length = tangent.subVectors(end, start).length();
        const profile = Math.max(0, 1 - Math.abs(tangent.dot(view)) / Math.max(0.001, length));
        const slices = Math.min(limit, Math.max(1, Math.ceil(length / (spread(age) * 0.34))));
        const spacing = length / slices;
        for (let j = 1; j <= slices; j++) {
          const a = j / slices;
          const t = fresh ? age : lerp(lastAge, age, a);
          const along = (fresh ? seed : lerp(lastPath, seed, a)) + i * 117.3;
          const edge = 1 - Math.exp(-t * 22);
          const radius = spread(t);
          const curl = field(along * 0.57 + t * 0.92);
          const wave = field(along * 0.22 - t * 0.57 + 72);
          const turbulent = field(along * 2.95 + t * 0.83 + 13);
          const diameter = radius * (1 + edge * (0.31 * wave + 0.19 * turbulent));
          const width = clamp(spacing * 2.6, diameter, diameter * (1 + edge * 1.45));
          const drift = radius * edge;
          center.lerpVectors(start, end, a);
          center.x += drift * (0.48 * curl + 0.15 * turbulent);
          center.y +=
            t * 0.28 + drift * (0.42 * field(along * 0.48 + t * 0.96 + 190) + 0.28 * wave);
          center.z += drift * (0.42 * field(along * 0.37 - t * 0.87 + 357) - 0.12 * turbulent);
          const depth = ray.subVectors(center, camera.position).dot(view);
          const clearance = Math.max(near, width * 0.7);
          if (depth <= clearance) continue;
          const gap = projected
            .copy(ray)
            .multiplyScalar(distance / depth)
            .sub(toBody)
            .length();
          const protection = lerp(
            1,
            smoothstep(gap - Math.min(0.31, (width * distance * 0.24) / depth), 0.41, 0.93),
            smoothstep(distance - depth, -0.06, 0.52) * edge,
          );
          const shade = 0.74 + 0.26 * field(along * 0.81 + t * 0.57 + 517) + 0.17 * turbulent;
          const fade = (1 - smoothstep(t, 0.8, lifetime)) / (1 + t * 0.65);
          const opacity =
            clamp((spacing * 3.6) / width, 0.23, 1) * (0.69 + 0.31 * Math.sqrt(profile));
          const nozzle = 1 - smoothstep(t, 0.012, 0.135);
          const densityScale = (0.84 + 0.12 * nozzle) * Math.max(opacity, 0.68 * nozzle);
          const focus = smoothstep(depth, clearance, Math.max(clearance + 0.84, width * 2.65));
          const alpha = Math.min(0.58, densityScale * fade * shade * focus * protection);
          if (alpha < 0.004) continue;
          axis
            .setFromAxisAngle(normal, turbulent * 2.2 + curl * 1.8 + t * 0.85)
            .premultiply(camera.quaternion);
          matrix.compose(center, axis, size.set(width * (1.16 + 0.18 * wave), width, 1));
          pigment
            .copy(dye[i])
            .lerp(haze, 0.042 + 0.14 * backlight + 0.23 * smoothstep(t, 0, lifetime))
            .multiplyScalar(
              (0.09 + 0.71 * day + 0.09 * backlight) * (1 + 0.14 * curl + 0.12 * wave),
            );
          trail.setMatrixAt(trail.count, matrix);
          trail.setColorAt(trail.count, pigment);
          density.setX(trail.count++, alpha);
        }
        start.copy(end);
      }
      last = id;
      lastAge = age;
      lastPath = seed;
    }
    trail.visible = trail.count > 0;
    if (trail.visible) {
      trail.instanceMatrix.needsUpdate = true;
      trail.instanceColor!.needsUpdate = true;
      density.needsUpdate = true;
    }
  }
  return {
    advance,
    draw,
    reset() {
      count = head = path = travelled = residue = 0;
      connected = trail.visible = false;
      trail.count = 0;
    },
    rebase(reproject: (x: number, z: number) => Wind) {
      function shift(p: T.Vector3) {
        const q = reproject(p.x, p.z);
        p.x = q.x;
        p.z = q.z;
      }
      for (let k = 0; k < count; k++) for (const p of pointAt(k).source) shift(p);
      if (connected)
        for (const i of sides) {
          shift(previous[i]);
          current[i].copy(previous[i]);
        }
    },
  };
}

export function jumpSmoke(ctx: ShipContext, world: T.Group) {
  let trail: ReturnType<typeof createTrail> | undefined;
  let enabled = false;
  return {
    get enabled() {
      return enabled;
    },
    toggle() {
      trail ??= createTrail(ctx, world);
      enabled = !enabled;
    },
    step(dt: number, body: T.Group, wind: Wind, camera: T.PerspectiveCamera) {
      if (!trail) return;
      trail.advance(dt, enabled, body, wind);
      trail.draw(camera, body);
    },
    frame(camera: T.PerspectiveCamera, body: T.Group) {
      trail?.draw(camera, body);
    },
    rebase(reproject: (x: number, z: number) => Wind) {
      trail?.rebase(reproject);
    },
    reset() {
      enabled = false;
      trail?.reset();
    },
  };
}
