import {
  DataTexture,
  MathUtils,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  type Node,
  type Group,
  type Object3D,
} from 'three/webgpu';
import {
  cameraWorldMatrix,
  dot,
  float,
  mix,
  modelWorldMatrixInverse,
  normalWorld,
  positionLocal,
  positionView,
  positionWorld,
  reflect,
  uniform,
  texture,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import type { ShipContext } from './spec';
import { spanX } from './sky-gate-span';
import { bandCoverage } from './strip-coverage';

function isMesh(object: Object3D): object is Mesh {
  return object instanceof Mesh;
}

const width = 1024;
const height = 320;
const range = 12288;

export function hullReflection(ctx: ShipContext) {
  const pixels = new Uint8Array(width * height * 4);
  const map = ctx.bag.track(new DataTexture(pixels, width, height));
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  const bake = (side: Group) => {
    const depth = new Float32Array(width * height).fill(Infinity);
    for (const mesh of side.children) {
      if (!isMesh(mesh) || Array.isArray(mesh.material) || mesh.material.transparent) continue;
      const geometry = mesh.geometry;
      const index = geometry.index;
      if (!index) continue;
      const position = geometry.getAttribute('position');
      const colors = geometry.getAttribute('color');
      const coords = new Float32Array(position.count * 2);
      const key = mesh.name.split(' • ')[1];
      const shade =
        key === 'rooms' || key === 'glass'
          ? [0.043, 0.075, 0.087]
          : key === 'teak'
            ? [0.37, 0.198, 0.086]
            : key === 'alloy'
              ? [0.35, 0.41, 0.46]
              : [0.63, 0.69, 0.72];
      for (let k = 0; k < position.count; k++) {
        coords[k * 2] = (position.getZ(k) * width) / range + width / 2 - 0.5;
        coords[k * 2 + 1] = (position.getY(k) * width) / range + height / 2 - 0.5;
      }
      for (let i = 0; i < index.count; i += 3) {
        const a = index.getX(i),
          b = index.getX(i + 1),
          c = index.getX(i + 2);
        const ax = coords[a * 2]!,
          ay = coords[a * 2 + 1]!,
          bx = coords[b * 2]!,
          by = coords[b * 2 + 1]!,
          cx = coords[c * 2]!,
          cy = coords[c * 2 + 1]!;
        const x0 = Math.ceil(Math.min(ax, bx, cx)),
          x1 = Math.floor(Math.max(ax, bx, cx));
        const y0 = Math.ceil(Math.min(ay, by, cy)),
          y1 = Math.floor(Math.max(ay, by, cy));
        if (x1 < x0 || y1 < y0) continue;
        const det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
        if (Math.abs(det) < 0.00001) continue;
        const az = position.getX(a),
          bz = position.getX(b),
          cz = position.getX(c);
        const gain = 255 * Math.min(1, 0.82 + ay * 0.0014);
        for (let y = y0; y <= y1; y++)
          for (let x = x0; x <= x1; x++) {
            const u = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / det;
            const v = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / det;
            if (u < 0 || v < 0 || u + v > 1) continue;
            const t = az + u * (bz - az) + v * (cz - az);
            const pixel = y * width + x;
            if (t > depth[pixel]!) continue;
            depth[pixel] = t;
            const out = 4 * pixel;
            const w = 1 - u - v;
            pixels[out] =
              gain * (w * colors.getX(a) + u * colors.getX(b) + v * colors.getX(c)) * shade[0]!;
            pixels[out + 1] =
              gain * (w * colors.getY(a) + u * colors.getY(b) + v * colors.getY(c)) * shade[1]!;
            pixels[out + 2] =
              gain * (w * colors.getZ(a) + u * colors.getZ(b) + v * colors.getZ(c)) * shade[2]!;
            pixels[out + 3] = 255;
          }
      }
    }
    map.needsUpdate = true;
  };
  const view = cameraWorldMatrix.mul(vec4(positionView.negate(), 0)).xyz.normalize();
  const ray = reflect(view.negate(), normalWorld);
  const local = modelWorldMatrixInverse.mul(vec4(ray, 0)).xyz;
  const channel = positionLocal.x.abs().smoothstep(spanX(2160), spanX(2350)).oneMinus();
  const toward = positionLocal.x.lessThan(0).select(local.x, local.x.negate());
  const distance = positionLocal.x.abs().add(spanX(1880)).div(toward.max(0.03));
  const hit = positionLocal.zy
    .add(local.zy.mul(distance))
    .div(range)
    .mul(vec2(1, width / height))
    .add(0.5);
  const profile = texture(map, hit).bias(float(0.41));
  const glancing = dot(normalWorld, view).abs().clamp().oneMinus();
  const grazing = glancing.pow(5);
  const lighting = ctx.reflectSky
    ? ctx.reflectSky(positionWorld, ray, 'glazing').max(0).min(5)
    : vec3(0.31, 0.48, 0.6);
  const margin = hit.min(hit.oneMinus());
  const facing = toward
    .smoothstep(0.04, 0.1)
    .mul(channel)
    .mul(margin.x.min(margin.y).smoothstep(0, 0.012));
  const coverage = profile.a.mul(facing);
  const day = uniform(1).onRenderUpdate(() =>
    MathUtils.smoothstep(ctx.lighting.sunElevation, -8, 22),
  );
  const fill = day.mul(0.96).add(0.04);
  const hull = profile.rgb.mul(fill).mul(facing);
  const reflected = lighting.mul(coverage.oneMinus()).add(hull);
  const sky = local.y.smoothstep(-0.21, -0.024).mul(0.79).add(0.21);
  const lower = vec3(0.082, 0.113, 0.144).mul(fill);
  const guard = mix(lower, lighting, sky).mul(coverage.oneMinus()).add(hull);
  return { bake, grazing, glancing, reflected, guard, local };
}

export type HullReflection = ReturnType<typeof hullReflection>;

export function doorReflection(
  mirror: HullReflection,
  sillHeight: Node<'float'>,
  rise: Node<'float'>,
  slope: Node<'float'>,
  pixel: Node<'float'>,
  fill: Node<'float'>,
) {
  const terrace = rise.sub(5).abs().lessThan(0.26);
  const hit = sillHeight.add(slope.mul(terrace.select(1.58, 1.78)));
  const deck = hit.smoothstep(-0.09, 0.07);
  const roof = rise.sub(hit).smoothstep(0.38, 0.56);
  const rail = bandCoverage(hit.sub(1.11), float(0.034), pixel.max(0.064));
  const glass = mirror.guard.mul(vec3(0.47, 0.62, 0.67));
  const outside = mix(glass, mirror.reflected, hit.smoothstep(1.04, 1.17));
  const shade = mix(vec3(0.114, 0.066, 0.036), vec3(0.044, 0.039, 0.033), deck).mul(fill);
  const reflected = mix(shade, outside, deck.mul(roof));
  const cap = vec3(0.258, 0.158, 0.076).mul(fill);
  return rise.greaterThan(6.35).select(mirror.reflected, mix(reflected, cap, rail));
}
