import * as T from 'three/webgpu';
import {
  cameraPosition,
  float,
  mix,
  modelWorldMatrixInverse,
  positionLocal,
  texture,
  uniform,
  vec3,
  vec4,
} from 'three/tsl';
import type { VehicleContext } from '@/plugins/sdk';
import type { CapsuleFlight } from './capsule-flight';

function cloudField(ctx: VehicleContext) {
  const n = 256,
    mask = n - 1;
  const values = new Float32Array(n * n);
  const height = new Float32Array(n * n);
  let seed = 21951;
  for (let i = 0; i < values.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    values[i] = seed / 4294967296;
  }
  for (let span = 32; span >= 2; span /= 2) {
    const cells = n / span,
      last = cells - 1;
    const weight = 0.405 * Math.pow(span / 32, 0.613);
    for (let y = 0; y < n; y++) {
      const v = y / span,
        iy = Math.floor(v),
        t = v - iy;
      const b = t * t * (3 - 2 * t),
        row = iy * cells,
        after = ((iy + 1) & last) * cells;
      for (let x = 0; x < n; x++) {
        const u = x / span,
          ix = Math.floor(u),
          s = u - ix,
          right = (ix + 1) & last;
        const a = s * s * (3 - 2 * s);
        const p = values[row + ix]! * (1 - a) + values[row + right]! * a;
        const q = values[after + ix]! * (1 - a) + values[after + right]! * a;
        const m = p * (1 - b) + q * b;
        const i = y * n + x;
        height[i] = height[i]! + weight * (m * 0.63 + 0.37 * (1 - Math.abs(2 * m - 1)));
      }
    }
  }
  const data = new Uint8ClampedArray(n * n * 4);
  const at = (x: number, y: number) => height[(y & mask) * n + (x & mask)]!;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4,
        h = at(x, y);
      data[i] = 255 * h;
      data[i + 1] = 128 + (at(x - 1, y) - at(x + 1, y)) * 860;
      data[i + 2] = 128 + (at(x, y - 1) - at(x, y + 1)) * 860;
      data[i + 3] = 181 + (4 * h - at(x - 5, y) - at(x + 5, y) - at(x, y - 5) - at(x, y + 5)) * 211;
    }
  const map = ctx.bag.track(new T.DataTexture(new Uint8Array(data.buffer), n, n));
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

export function createRecoveryClouds(ctx: VehicleContext) {
  const field = cloudField(ctx);
  const origin = uniform(new T.Vector3());
  const light = uniform(new T.Vector3());
  const amount = uniform(0);
  const mat = ctx.bag.track(
    new T.MeshBasicNodeMaterial({
      name: 'Selene · upper cloud banks',
      side: T.BackSide,
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: T.CustomBlending,
      blendSrc: T.SrcAlphaFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneFactor,
    }),
  );
  const eye = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz;
  const ray = positionLocal.sub(eye).normalize();
  const p = origin.add(eye.mul(34));
  const drop = ray.y.negate().max(0.01);
  const discriminant = drop.pow2().sub(p.y.mul(2 / 6380));
  const path = p.y.mul(2).div(drop.add(discriminant.max(0.00001).sqrt()));
  const grazing = discriminant.smoothstep(0.00004, 0.005);
  const point = p.xz.add(ray.xz.mul(path));
  const shutter = uniform(0);
  const sample = (st: T.Node<'vec2'>) => texture(field, st).bias(shutter);
  const broad = sample(point.mul(1 / 51.31));
  const bank = sample(point.mul(1 / 15.47).add(broad.gb.mul(0.026)));
  const incline = ray.xz.div(drop.max(0.2));
  const weather = broad.r.mul(0.31).add(bank.r.mul(0.14)).toVar();
  let transmission: T.Node<'float'> = float(1);
  let top: T.Node<'float'> = float(0);
  for (let i = 0; i < 7; i++) {
    const level = 1.12 - i * (1.24 / 6);
    const at = point.sub(incline.mul((level - 0.48) * 1.84));
    const plume = sample(at.mul(1 / 10.72).add(broad.gb.mul(0.014))).r;
    const density = weather.add(plume.mul(0.55)).smoothstep(0.38, 0.74);
    const portion = density
      .smoothstep(level - 0.157, level + 0.147)
      .mul(transmission)
      .toVar();
    top = top.add(portion.mul(level));
    transmission = transmission.sub(portion);
  }
  const height = top.toVar();
  const relief = point.sub(incline.mul(height.sub(0.48).mul(1.63)));
  const cap = sample(relief.mul(1 / 10.72).add(broad.gb.mul(0.014)));
  const ridge = sample(relief.mul(1 / 3.38).add(bank.gb.mul(0.009)));
  const veil = sample(relief.mul(1 / 0.76).add(ridge.gb.mul(0.008)));
  const gradient = cap.gb.mul(0.55).add(ridge.gb.mul(0.32)).add(veil.gb.mul(0.13)).sub(0.502);
  const normal = vec3(gradient.x, 0.19, gradient.y).normalize();
  const face = normal.dot(light).smoothstep(-0.42, 0.86);
  const penumbra = texture(
    field,
    relief
      .add(light.xz.mul(0.56))
      .mul(1 / 10.72)
      .add(broad.gb.mul(0.014)),
  );
  const shade = penumbra.r.sub(cap.r).smoothstep(0, 0.241);
  const cavity = cap.a.mul(0.3).add(ridge.a.mul(0.46)).add(veil.a.mul(0.24));
  const cloud = height.sub(0.54).mul(0.85).add(0.57).clamp();
  const depth = mix(cloud, cloud.smoothstep(0.31, 0.91), 0.46);
  const erosion = ridge.r.mul(0.65).add(veil.r.mul(0.35)).sub(0.55);
  const body = depth
    .mul(0.56)
    .add(face.mul(0.29))
    .add(cavity.mul(0.18))
    .add(erosion.mul(0.46))
    .sub(shade.mul(0.149))
    .add(0.042)
    .clamp();
  const albedo = mix(vec3(0.126, 0.181, 0.277), vec3(1.47, 1.43, 1.35), body.pow(1.5));
  const daylight = light.y.smoothstep(-0.16, 0.36);
  const exposure = daylight.mul(0.91).add(0.036);
  const haze = path.smoothstep(14, 135).mul(0.46);
  mat.colorNode = mix(albedo, vec3(0.59, 0.772, 1.035), haze).mul(exposure);
  const broken = broad.r.mul(0.72).add(bank.r.mul(0.28)).smoothstep(0.238, 0.43);
  mat.opacityNode = grazing
    .mul(amount)
    .mul(broken)
    .mul(float(1).sub(haze.mul(0.49)));
  const geometry = ctx.bag.track(
    new T.SphereGeometry(1, 48, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
  );
  const root = new T.Mesh(geometry, mat);
  root.name = mat.name;
  root.scale.setScalar(34000);
  root.renderOrder = -35;
  root.frustumCulled = false;
  root.visible = false;
  const up = new T.Vector3(0, 1, 0);
  function animate(f: CapsuleFlight) {
    const altitude = f.altitude * 0.001;
    root.visible = altitude < 58;
    if (!root.visible) return;
    origin.value.copy(f.groundTrack).applyAxisAngle(up, -f.orientation.y).multiplyScalar(0.001);
    origin.value.y = altitude - 9.21;
    const az = ctx.lighting.sunAzimuth * T.MathUtils.DEG2RAD;
    const el = ctx.lighting.sunElevation * T.MathUtils.DEG2RAD;
    light.value
      .set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el))
      .applyAxisAngle(up, -f.course);
    shutter.value = Math.min(2.8, Math.log2(1 + (Math.abs(f.forward) * f.clock) / 2300));
    amount.value = 0.96 * (1 - T.MathUtils.smoothstep(altitude, 22, 58));
  }
  return { root, animate };
}
