import * as T from 'three/webgpu';
import {
  attribute,
  positionLocal,
  positionView,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
} from 'three/tsl';
import type { VehicleContext } from '../index';
import { airVisibility, splashLight } from './splash-light';
import type { Track } from './splash-track';
import { WalkTrack } from './splash-walk';

function frothMap(ctx: VehicleContext) {
  const n = 256;
  const pixels = new Uint8Array(n * n * 2);
  let seed = 149003;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function dab(x: number, y: number, radius: number, strength: number, field: number) {
    const x1 = x + radius;
    const y1 = y + radius;
    const rr = radius * radius;
    for (let j = Math.ceil(y - radius); j <= y1; j++) {
      for (let k = Math.ceil(x - radius); k <= x1; k++) {
        const d = ((k - x) ** 2 + (j - y) ** 2) / rr;
        if (d >= 1) continue;
        const alpha = field ? (1 - d) ** 2 : Math.min(1, 4 * (1 - d)) * (0.55 + 0.45 * d);
        const i = 2 * ((j & 255) * n + (k & 255)) + field;
        pixels[i] = Math.min(255, pixels[i]! + 255 * alpha * strength);
      }
    }
  }
  for (let i = 0; i < 196; i++) {
    const x = n * random(),
      y = n * random();
    dab(x, y, 8 + 23 * random(), 0.15 + 0.66 * random(), 1);
    for (let j = 0; j < 75; j++) {
      const bearing = 2 * Math.PI * random();
      const range = random() * 25;
      dab(
        x + range * Math.sin(bearing),
        y + range * Math.cos(bearing),
        0.67 + 1.94 * random() ** 2,
        0.23 + 0.77 * random(),
        0,
      );
    }
  }
  const map = ctx.bag.track(new T.DataTexture(pixels, n, n, T.RGFormat));
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function foam(ctx: VehicleContext) {
  const mat = ctx.bag.track(
    new T.MeshBasicNodeMaterial({
      name: 'Pool · aerated wake',
      transparent: true,
      depthWrite: false,
      fog: false,
      side: T.DoubleSide,
      forceSinglePass: true,
    }),
  );
  const clock = uniform(0);
  const turn = uniform(0);
  const density = attribute('aeration', 'float');
  const map = frothMap(ctx);
  const p = positionLocal.xz;
  const wobble = p.yx
    .mul(vec2(6.1, 9.7))
    .add(clock.mul(vec2(1.78, -2.21)))
    .sin()
    .mul(0.052)
    .add(p.mul(vec2(29, 47)).sub(clock.mul(3.28)).cos().mul(0.006));
  const flow = p.add(wobble).add(clock.mul(vec2(0.027, 0.141)));
  const coordsA = vec2(
    flow.x.mul(0.46).add(flow.y.mul(0.24)),
    flow.y.mul(0.55).sub(flow.x.mul(0.17)),
  ).add(turn);
  const banks = texture(map, coordsA);
  const field = texture(
    map,
    flow
      .sub(wobble.mul(0.44))
      .mul(1.38)
      .add(clock.mul(vec2(0.055, -0.036)))
      .add(turn.mul(0.23)),
  );
  const patches = banks.g
    .mul(0.72)
    .add(field.g.mul(0.37))
    .sub(clock.mul(0.215))
    .smoothstep(0.062, 0.67);
  const footprint = uv().sub(0.5).length().smoothstep(0.027, 0.493).oneMinus();
  mat.colorNode = vec3(0.566, 0.858, 0.883).mul(field.r.mul(0.44).add(0.56)).mul(splashLight(ctx));
  mat.opacityNode = field.r
    .mul(0.82)
    .add(0.192)
    .mul(footprint)
    .mul(patches)
    .mul(density)
    .mul(airVisibility().mul(0.477).add(0.523))
    .mul(positionView.z.negate().smoothstep(0.067, 0.32));
  const pieces = 40;
  let seed = 32813;
  function draw() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const parcels = Array.from({ length: pieces }, () => ({
    delay: draw(),
    angle: 6.283 * draw(),
    width: 0.52 + draw() * 0.95,
    expansion: 1.53 + draw() * 3.12,
    drift: 0.046 + 0.167 * draw(),
    spin: 1.42 * draw() - 0.71,
    life: 0.47 + 0.53 * draw(),
    volume: 0.68 + 0.64 * draw(),
  }));
  const geometry = ctx.bag.track(new T.BufferGeometry());
  const vertices = new T.BufferAttribute(new Float32Array(pieces * 12), 3).setUsage(
    T.DynamicDrawUsage,
  );
  const weight = new T.BufferAttribute(new Float32Array(pieces * 4), 1).setUsage(
    T.DynamicDrawUsage,
  );
  const coords = new T.BufferAttribute(new Float32Array(pieces * 8), 2);
  const triangles: number[] = [];
  for (let i = 0; i < pieces; i++) {
    const n = i * 4;
    triangles.push(n, n + 1, n + 2, n + 2, n + 3, n);
    coords
      .setXY(n, 0, 0)
      .setXY(n + 1, 0, 1)
      .setXY(n + 2, 1, 1)
      .setXY(n + 3, 1, 0);
  }
  geometry.setIndex(triangles);
  geometry.setAttribute('position', vertices);
  geometry.setAttribute('aeration', weight);
  geometry.setAttribute('uv', coords);
  const mesh = new T.Mesh(geometry, mat);
  mesh.name = mat.name;
  mesh.renderOrder = 3;
  mesh.frustumCulled = false;
  function sample(t: number, energy: number, phase: number, entry: Track) {
    const life = 1.37 + energy * 1.14;
    mesh.visible = t > 0 && t < life;
    if (!mesh.visible) return;
    clock.value = t;
    turn.value = phase * 0.127;
    let live = 0;
    const closure = entry.closedAt;
    const walking = entry instanceof WalkTrack;
    const interval = walking ? 0.0129 : 0.0112;
    for (let i = 0; i < pieces; i++) {
      const seal = i === pieces - 1;
      const parcel = parcels[i]!;
      const side = i % 2;
      const start = walking ? entry.start(side) : 0;
      const launch = seal
        ? closure
        : start + (i < 2 ? 0 : (i - 0.4 + parcel.delay * 0.83) * interval);
      if (launch > t || launch > closure) continue;
      const age = t - launch;
      const source = entry.at(launch, side)!;
      const f = 1 - Math.exp(-parcel.expansion * age);
      const a = phase + parcel.angle;
      const angle = a + parcel.spin * f;
      const x = source.centre.x + (0.023 + parcel.drift * f) * Math.cos(a);
      const z =
        source.centre.z - (0.053 + parcel.drift * 0.68) * f + parcel.drift * f * Math.sin(a);
      const r = (source.radius || 0.088) + 0.147 + (0.196 + 0.27 * energy) * f + 0.04 * age;
      const u = Math.cos(angle) * r,
        v = Math.sin(angle) * r;
      const pressure =
        T.MathUtils.smoothstep(age, 0, walking ? 0.013 : 0.034) *
        (1 - T.MathUtils.smoothstep(age, 0.097, parcel.life * (life - launch)));
      const previous = entry.at(launch - 0.02, side)!;
      const run = source.centre.distanceTo(previous.centre);
      const spread = 0.27 + 0.73 * T.MathUtils.smoothstep(run, 0, 0.139);
      const alpha = (0.081 + 0.166 * energy) * pressure * parcel.volume * (seal ? 1.49 : spread);
      const n = 4 * live++;
      for (let j = 0; j < 4; j++) {
        const dx = j < 2 ? -1 : 1,
          dz = (j === 0 || j === 3 ? -1 : 1) * parcel.width;
        vertices.setXYZ(n + j, x + u * dx - v * dz, 0.003, z + v * dx + u * dz);
        weight.setX(n + j, alpha);
      }
    }
    geometry.setDrawRange(0, 6 * live);
    vertices.needsUpdate = weight.needsUpdate = true;
  }
  return { mesh, sample, map };
}
