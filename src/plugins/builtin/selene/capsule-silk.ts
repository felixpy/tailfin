import * as T from 'three/webgpu';
import {
  attribute,
  cameraPosition,
  cameraProjectionMatrix,
  cross,
  modelWorldMatrixInverse,
  normalLocal,
  normalWorld,
  positionLocal,
  screenSize,
  uniform,
  uv,
  varying,
  vec3,
  vec4,
  vertexColor,
} from 'three/tsl';
import { bridle } from './capsule-bridle';
import type { VehicleContext } from '@/plugins/sdk';
import type { CapsuleFlight } from './capsule-flight';

const tau = 2 * Math.PI;
const gores = 48;
const radius = 8.42;
const skirt = 1.56;
const slices = [0, 0.032, 0.224, 0.5, 0.776, 0.968, 1];

function makeGores(ctx: VehicleContext) {
  const position: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  const pigment = new T.Color();
  function ring(gore: number, low: number, high: number, dye: number, gap = false) {
    for (let i = 0; i < slices.length; i++) {
      if (gap && i > 1 && i < slices.length - 2) continue;
      const u = slices[i]!;
      const phi = (tau * (gore + u)) / gores;
      const rib = Math.pow(Math.sin(u * Math.PI), 0.68);
      const base = position.length / 3;
      for (const t of [low, high]) {
        const theta = 0.13 + (skirt - 0.13) * t;
        const inflate = rib * Math.sin(theta) * (0.137 + 0.024 * Math.sin(t * 31 + gore * 1.31));
        const r = Math.sin(theta) * (radius + inflate);
        const y = Math.cos(theta) * (6.19 + inflate) - 0.14 * rib * t * t;
        position.push(Math.cos(phi) * r, y, Math.sin(phi) * r);
        pigment.setHex(dye);
        const tape = gap || i === 0 || i === slices.length - 1;
        const shade = tape
          ? 0.615
          : (0.78 + 0.22 * rib) * (0.91 + 0.09 * Math.sin(t * 27 + gore * 0.76) ** 2);
        colors.push(pigment.r * shade, pigment.g * shade, pigment.b * shade);
      }
      if (i > 0 && (!gap || i === 1 || i === slices.length - 1))
        index.push(base - 2, base, base + 1, base - 2, base + 1, base - 1);
    }
  }
  const stripe = 0xc94624,
    milk = 0xf1ebdd,
    cord = 0x813b2a;
  for (let g = 0; g < gores; g++) {
    const c = g % 12 < 6 ? stripe : milk;
    ring(g, 0.562, 0.575, c, true);
    ring(g, 0.744, 0.761, c, true);
    ring(g, 0.909, 0.92, c, true);
    for (const [a, b, dye] of [
      [0, 0.032, cord],
      [0.032, 0.12, stripe],
      [0.12, 0.195, milk],
      [0.195, 0.32, c],
      [0.32, 0.44, c],
      [0.44, 0.55, c],
      [0.55, 0.562, cord],
      [0.575, 0.656, c],
      [0.656, 0.731, c],
      [0.731, 0.744, milk],
      [0.761, 0.821, c],
      [0.821, 0.884, c],
      [0.884, 0.909, milk],
      [0.92, 0.97, stripe],
      [0.97, 1, cord],
    ] as const)
      ring(g, a, b, dye);
  }
  const geometry = ctx.bag.track(new T.BufferGeometry());
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

export function createSilk(ctx: VehicleContext) {
  const root = new T.Group();
  root.name = 'Selene · reefed recovery chutes';
  const fabric = ctx.bag.track(
    new T.MeshStandardNodeMaterial({
      side: T.DoubleSide,
      roughness: 0.89,
      vertexColors: true,
    }),
  );
  const key = new T.Vector3();
  const sun = uniform(key).onRenderUpdate(() => {
    const el = ctx.lighting.sunElevation * T.MathUtils.DEG2RAD;
    const az = ctx.lighting.sunAzimuth * T.MathUtils.DEG2RAD;
    return key.set(Math.cos(el) * Math.sin(az), Math.sin(el), -Math.cos(el) * Math.cos(az));
  });
  const through = normalWorld.dot(sun).negate().max(0).mul(sun.y.smoothstep(-0.08, 0.28));
  fabric.emissiveNode = vertexColor().rgb.mul(through.mul(0.42).add(0.11));
  const umbrellas = ctx.bag.track(new T.InstancedMesh(makeGores(ctx), fabric, bridle.count));
  const cable = ctx.bag.track(new T.BufferGeometry());
  cable.setAttribute(
    'position',
    new T.Float32BufferAttribute([0, -0.5, 0, 0, -0.5, 0, 0, 0.5, 0, 0, 0.5, 0], 3),
  );
  cable.setAttribute(
    'normal',
    new T.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3),
  );
  cable.setAttribute('uv', new T.Float32BufferAttribute([-1, 0, 1, 0, -1, 1, 1, 1], 2));
  cable.setIndex([0, 1, 2, 1, 3, 2]);
  const count = bridle.count * (gores + 1);
  const widths = new Float32Array(count).fill(0.0085);
  for (let i = 0; i < count; i += gores + 1) widths[i] = 0.035;
  cable.setAttribute('halfWidth', new T.InstancedBufferAttribute(widths, 1));
  const braid = ctx.bag.track(
    new T.MeshBasicNodeMaterial({
      side: T.DoubleSide,
      forceSinglePass: true,
      transparent: true,
      depthWrite: false,
      blending: T.CustomBlending,
      blendSrc: T.SrcAlphaFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneMinusSrcAlphaFactor,
    }),
  );
  const eye = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz.sub(positionLocal);
  const across = cross(normalLocal, eye)
    .add(vec3(0.00001, 0.00001, 0))
    .normalize();
  const projection = cameraProjectionMatrix.mul(vec4(0, 1, 0, 0)).y.mul(screenSize.y);
  const width = attribute('halfWidth', 'float');
  const spanPx = eye.length().mul(1.65).div(projection).max(width);
  const coverage = varying(width.div(spanPx).sqrt());
  braid.positionNode = positionLocal.add(across.mul(spanPx).mul(uv().x));
  braid.colorNode = vec3(0.36, 0.302, 0.224).mul(sun.y.smoothstep(-0.08, 0.44).mul(0.78).add(0.29));
  braid.opacityNode = coverage.mul(uv().x.abs().smoothstep(0.31, 1).oneMinus());
  const lines = ctx.bag.track(new T.InstancedMesh(cable, braid, count));
  umbrellas.name = 'Selene · ring sails';
  lines.name = 'Selene · suspension lines';
  for (const mesh of [umbrellas, lines]) {
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled = false;
    root.add(mesh);
  }
  const up = new T.Vector3(0, 1, 0);
  const anchor = new T.Vector3(),
    hub = new T.Vector3(),
    end = new T.Vector3();
  const drift = new T.Vector3(),
    wind = new T.Vector3(),
    cutWind = new T.Vector3();
  const cut = new T.Quaternion();
  let attached = true;
  const puff = new T.Vector3(),
    direction = new T.Vector3(),
    span = new T.Vector3();
  const orient = new T.Quaternion(),
    matrix = new T.Matrix4();
  const at = new T.Vector3(),
    scale = new T.Vector3();
  function rope(id: number, a: T.Vector3, b: T.Vector3) {
    span.subVectors(b, a);
    const length = Math.max(0.001, span.length());
    scale.set(1, length, 1);
    at.lerpVectors(a, b, 0.5);
    orient.setFromUnitVectors(up, span.normalize());
    lines.setMatrixAt(id, matrix.compose(at, orient, scale));
  }
  const transform = new T.Matrix4();
  const { smoothstep } = T.MathUtils;
  function animate(
    f: CapsuleFlight,
    attitude: T.Quaternion,
    air: { readonly x: number; readonly z: number },
  ) {
    const free = f.released;
    if (free === 0) attached = true;
    root.visible = f.extraction > 0.001 && free < 18;
    if (!root.visible) return;
    const t = f.elapsed;
    const paid = f.extraction;
    const tow = smoothstep(f.range, 12, 35) / Math.max(14, f.sink);
    wind.set(air.x, 0, air.z).applyAxisAngle(up, -f.course);
    drift.copy(f.velocity).applyAxisAngle(up, -f.orientation.y).sub(wind).multiplyScalar(-tow);
    if (free > 0 && attached) {
      attached = false;
      cut.copy(attitude);
      cutWind.copy(wind);
    }
    const unload = smoothstep(free, 0, 2.48);
    const carry = free + 0.47 * Math.expm1(-free / 0.47);
    const fall = free * 0.61 - 2.85 * Math.expm1(-free / 0.25);
    const separate = 8.3 * unload + 0.56 * carry;
    const dx = 0.029 * Math.sin(t * 0.82) + T.MathUtils.clamp(drift.x * 0.48, -0.148, 0.148);
    const dz = 0.021 * Math.cos(t * 0.67) + T.MathUtils.clamp(drift.z * 0.68, -0.156, 0.156);
    for (let i = 0; i < bridle.count; i++) {
      const a = (i * tau) / bridle.count;
      const phase = t * 1.54 + a * 2;
      const bloom = f.chute * (1 + 0.128 * Math.sin(a) * (1 - f.chute));
      const opening = (0.022 + 0.978 * bloom) * (1 - 0.115 * unload);
      const radiusScale = paid * opening * (1 + 0.006 * Math.sin(phase));
      const depthScale = paid * (1.47 - 0.47 * smoothstep(bloom, 0.38, 1));
      anchor
        .set(Math.sin(a) * bridle.radius, bridle.height, -Math.cos(a) * bridle.radius)
        .applyQuaternion(attached ? attitude : cut);
      if (!attached) {
        anchor.addScaledVector(cutWind, carry);
        anchor.x += Math.sin(a) * separate;
        anchor.z -= Math.cos(a) * separate;
        anchor.y += 15 - f.range - fall;
      }
      const spread = 0.099 + 0.412 * bloom + 0.009 * Math.sin(phase) - 0.378 * unload;
      direction.set(Math.sin(a) * spread + dx, 1, -Math.cos(a) * spread + dz).normalize();
      hub.copy(anchor).addScaledVector(direction, bridle.riser * paid);
      rope(i * (gores + 1), anchor, hub);
      const rim = Math.sin(skirt) * radius * radiusScale;
      const projected = Math.sqrt((bridle.line * paid) ** 2 - rim * rim);
      puff.copy(hub).addScaledVector(direction, projected - Math.cos(skirt) * 6.19 * depthScale);
      orient.setFromUnitVectors(up, direction);
      scale.set(radiusScale, depthScale, radiusScale);
      transform.compose(puff, orient, scale);
      umbrellas.setMatrixAt(i, transform);
      for (let j = 0; j < gores; j++) {
        const phi = (j * tau) / gores;
        const r = Math.sin(skirt) * radius;
        end
          .set(Math.cos(phi) * r, Math.cos(skirt) * 6.19, Math.sin(phi) * r)
          .applyMatrix4(transform);
        rope(i * (gores + 1) + 1 + j, hub, end);
      }
    }
    lines.instanceMatrix.needsUpdate = true;
    umbrellas.instanceMatrix.needsUpdate = true;
  }
  return { root, animate };
}
