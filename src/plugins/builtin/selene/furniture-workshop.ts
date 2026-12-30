import * as T from 'three/webgpu';
import {
  attribute,
  cameraPosition,
  Fn,
  If,
  mix,
  texture,
  vec2,
  uv,
  modelWorldMatrix,
  modelViewMatrix,
  normalMap,
  positionLocal,
  positionWorld,
  vec3,
  vec4,
  vertexColor,
} from 'three/tsl';
import type { VehicleContext } from '@/plugins/sdk';
import { enamel } from '@/plugins/sdk/orbital/room-finish';
import { berthLight } from '@/plugins/sdk/orbital/room-light';

function foam(ctx: VehicleContext) {
  const n = 384;
  const data = new Uint8ClampedArray(n * n * 4);
  let seed = 471699;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < n * n; i++) {
    data[i * 4 + 2] = 128;
    data[i * 4 + 3] = 128;
  }
  for (let j = 0; j < 1220; j++) {
    const theta = random() * Math.PI * 2;
    const arc =
      0.51 +
      0.3 * Math.cos(theta * 3 + 0.38) +
      0.15 * Math.cos(theta * 8) +
      0.121 * Math.sin(theta * 19);
    if (arc < 0.53 && random() > 0.097) continue;
    const r = 0.59 + 2.92 * random() ** 7;
    const away = Math.max(0, arc - 0.44) * 47 * random() ** 1.86;
    if (away < 0.16 && r > 1.6) continue;
    const radius = n / 2 - 12 - r * 0.46 - away;
    const cx = n / 2 + Math.sin(theta) * radius;
    const cy = n / 2 + Math.cos(theta) * radius;
    for (let y = Math.floor(cy - r); y < cy + r; y++) {
      for (let x = Math.floor(cx - r); x < cx + r; x++) {
        const dx = (x - cx) / r,
          dy = (y - cy) / r;
        const d = dx * dx + dy * dy;
        if (d > 1) continue;
        const i = (x + n * y) * 4;
        const l = (1 - d) ** 0.5;
        data[i] = r < 1.41 ? 38 + random() * 44 : 171 - 163 * l + random() * 17;
        data[i + 1] = r > 1.2 ? 240 * l : 13;
        data[i + 2] = 128 + dx * 89;
        data[i + 3] = 128 + dy * 89;
      }
    }
  }
  const map = ctx.bag.track(new T.DataTexture(new Uint8Array(data.buffer), n, n));
  map.name = 'Selene · coffee meniscus';
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return texture(
    map,
    positionLocal.xz
      .sub(vec2(2.507, -0.591))
      .mul(1 / 0.094)
      .add(0.5),
  );
}

export function polished(ctx: VehicleContext, contact: T.Node<'float'>) {
  const mat = ctx.bag.track(
    new T.MeshStandardNodeMaterial({
      name: 'Selene · ceramic and counter laminate',
    }),
  );
  const surface = attribute('finish', 'vec2');
  const top = surface.x.smoothstep(0.19, 0.32);
  const grain = enamel(ctx);
  const p = positionLocal;
  const wrist = p.x
    .sub(2.38)
    .abs()
    .smoothstep(0.036, 0.185)
    .oneMinus()
    .mul(p.z.add(1.26).abs().smoothstep(0.34, 0.662).oneMinus());
  const brew = surface.x.smoothstep(0.081, 0.109).oneMinus();
  const bubbles = foam(ctx);
  const cup = top.oneMinus().sub(brew);
  const fleck = texture(grain.value, uv().mul(vec2(3.6, 5.34)));
  const iron = fleck.r
    .smoothstep(0.556, 0.648)
    .oneMinus()
    .mul(cup)
    .mul(vertexColor().b.smoothstep(0.086, 0.58).mul(-0.67).add(1));
  const r = p.xz.sub(vec2(2.469, -0.657)).length().sub(0.042);
  const mark = r
    .add(fleck.g.sub(0.5).mul(0.0019))
    .abs()
    .smoothstep(0.00052, 0.0031)
    .oneMinus()
    .mul(grain.g.smoothstep(0.319, 0.61))
    .mul(top);
  const rubbed = grain.g.sub(0.48).mul(0.21).sub(wrist.mul(0.084));
  const rough = surface.x
    .add(rubbed.mul(top.mul(0.91).add(cup.mul(0.24))))
    .add(iron.mul(0.16))
    .sub(mark.mul(0.112))
    .add(bubbles.r.mul(brew).mul(0.12))
    .clamp(0.061, 0.56);
  const body = vertexColor()
    .rgb.mul(
      grain.r
        .sub(0.76)
        .mul(top.mul(0.21).add(cup.mul(0.38)))
        .add(top.mul(-0.154).add(0.962)),
    )
    .mul(iron.mul(-0.348).add(1))
    .mul(vec3(0.161, 0.213, 0.245).mul(mark).oneMinus());
  const color = mix(body, vec3(0.31, 0.166, 0.067), bubbles.r.mul(brew));
  const { ao, scatter, specular } = berthLight(ctx);
  const shade = ao.mul(contact);
  const relief = grain.ba
    .sub(0.5)
    .mul(top.mul(0.56).add(cup.mul(0.041)))
    .add(fleck.ba.sub(0.5).mul(cup).mul(0.071))
    .add(0.5);
  const tilt = bubbles.ba.sub(0.5).mul(brew).mul(1.59);
  const normal = normalMap(vec3(relief, 1))
    .add(modelViewMatrix.mul(vec4(tilt.x, 0, tilt.y, 0)).xyz)
    .normalize();
  const globe = ctx.reflectSky;
  const resolve = globe
    ? (ray: T.Node<'vec3'>, mean: T.Node<'vec3'>) =>
        Fn(() => {
          const distance = cameraPosition
            .sub(modelWorldMatrix.mul(vec4(2.61, 0.868, -0.739, 1)).xyz)
            .length();
          const result = mean.toVar();
          If(distance.lessThan(2.41), () => {
            const world = modelWorldMatrix.mul(vec4(ray, 0)).xyz.normalize();
            const scene = globe(positionWorld, world, 'orbit').clamp(0, 2.1);
            const fine = rough.smoothstep(0.104, 0.385).oneMinus();
            const weight = distance.smoothstep(1.24, 2.41).oneMinus().mul(fine).mul(0.74);
            result.assign(mix(result, scene, weight));
          });
          return result;
        })()
    : undefined;
  mat.normalNode = normal;
  mat.metalnessNode = surface.y;
  mat.roughnessNode = rough;
  mat.aoNode = shade;
  mat.colorNode = color.mul(shade);
  mat.emissiveNode = color
    .mul(scatter)
    .add(specular(color, surface.y, rough, normal, resolve))
    .mul(shade);
  return mat;
}
