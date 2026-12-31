import * as T from 'three/webgpu';
import {
  cameraPosition,
  dot,
  float,
  fract,
  fwidth,
  mix,
  modelViewMatrix,
  normalLocal,
  normalView,
  normalWorld,
  positionLocal,
  positionViewDirection,
  positionWorld,
  reflect,
  smoothstep,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import type { VehicleContext } from '@/plugins/sdk';
import { earthGlint } from './ship-earth-glint';
import { paintedColor } from '@/plugins/sdk/surface';

export function earthReturn(ctx: VehicleContext) {
  const light = uniform(1).onRenderUpdate(() =>
    T.MathUtils.smoothstep(ctx.lighting.sunElevation, -18, 26),
  );
  const ratio = float(6371000).div(positionWorld.y.max(1).add(6371000));
  const horizon = ratio.mul(ratio).oneMinus().sqrt().negate();
  const ray = reflect(positionWorld.sub(cameraPosition).normalize(), normalWorld.normalize());
  const h = ray.y.sub(horizon);
  const earth = smoothstep(-0.041, 0.026, h).oneMinus();
  const limb = smoothstep(0.002, 0.042, h.abs()).oneMinus();
  const limbLight = vec3(0.24, 0.4, 0.66)
    .mul(earth)
    .add(vec3(0.065, 0.215, 0.47).mul(limb))
    .mul(light);
  return earthGlint(ctx, ray, limbLight, vec3(0.78, 0.87, 1));
}

function curtain(ctx: VehicleContext) {
  const w = 512,
    h = 256;
  const bytes = new Uint8Array(w * h * 4);
  const piers = [0, 13, 24, 39, 51, 63];
  const floors = [0, 7, 16, 22, 31];
  for (let row = 0; row < 32; row++)
    for (let col = 0; col < 64; col++) {
      const bay = piers.findIndex((x) => x >= col);
      const deck = floors.findIndex((y) => y >= row);
      const lobby =
        ((row === 4 || row === 5) && bay === 2) || ((row === 25 || row === 26) && bay === 4);
      const passage = (row === 17 || row === 28) && (bay === 3 || bay === 5);
      const sleep = (bay + deck * 3) % 4 === 2;
      const wall =
        piers.includes(col) ||
        floors.includes(row) ||
        (row > 11 && row < 21 && col > 23 && col < 28) ||
        (row > 24 && col >= 53 && col <= 60);
      const unit = Math.floor(col / (sleep ? 3 : 5));
      const shade = Math.cos(unit * 9.1 + row * 11.79);
      const warm = lobby ? 0.9 : passage ? 0.64 : 0.27 + 0.205 * Math.sin(unit * 1.3 + row * 1.7);
      const glow = lobby ? 203 : passage ? 139 : sleep ? 78 : 105 + 21 * shade;
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 8; x++) {
          const i = 4 * ((row * 8 + y) * w + col * 8 + x);
          const column = x === 0 || (x === 7 && (col % 3 === 1 || sleep));
          const lintel = y === 7 && !(lobby && (row === 4 || row === 25));
          const sill = y === 0 && !(lobby && (row === 5 || row === 26));
          const blind = !lobby && !passage && ((shade > 0.76 && y > 4) || (sleep && y < 3));
          const open = !wall && !column && !sill && !lintel && !blind;
          const face = 115 + 42 * Math.cos(bay * 3.18 + deck * 1.39);
          bytes[i] = open ? 255 : 0;
          bytes[i + 1] = Math.round(glow * (y > 4 ? 1.18 : 0.85));
          bytes[i + 2] = Math.round(
            wall ? face : blind ? 102 : lintel ? 55 : sill ? 136 : column ? 71 : 105,
          );
          bytes[i + 3] = Math.round(255 * warm);
        }
    }
  const t = ctx.bag.track(new T.DataTexture(bytes, w, h));
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.magFilter = T.LinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return texture(t);
}

export function interiorLight(grid: T.Node<'vec2'>, detail: T.Node<'float'>) {
  const radial = positionLocal.xy.normalize();
  const eye = vec4(positionViewDirection, 0).mul(modelViewMatrix).xyz.normalize();
  const up = dot(eye.xy, radial);
  const across = dot(eye.xy, vec2(radial.y, radial.x.negate()));
  const axial = normalLocal.z.abs().greaterThan(0.55);
  const rim = dot(normalLocal.xy, radial).abs().greaterThan(0.65);
  const face = dot(normalView, positionViewDirection).abs().max(0.1);
  const slope = vec2(
    axial.or(rim).select(across, eye.z.negate()),
    rim.select(eye.z.negate(), up),
  ).div(face);
  const half = vec2(3.6, 1.9);
  const pos = fract(grid).mul(2).sub(1).mul(half);
  const limit = half.sub(slope.sign().mul(pos)).div(slope.abs().max(0.002));
  const z = limit.x.min(limit.y).min(6.6);
  const at = pos.add(slope.mul(z));
  const rear = smoothstep(6.51, 6.6, z);
  const ceiling = smoothstep(1.48, 1.84, at.y);
  const wall = rear.mul(0.3).add(0.54).sub(ceiling.mul(0.23));
  const aperture = smoothstep(0.04, 0.16, at.x.abs().sub(0.93))
    .oneMinus()
    .mul(rear)
    .mul(smoothstep(1.39, 1.49, at.y).oneMinus());
  const cove = smoothstep(0.04, 0.19, at.y.sub(1.41).abs()).oneMinus().mul(z.mul(0.16).clamp());
  const corners = at.x.abs().smoothstep(3.16, 3.59).mul(at.y.abs().smoothstep(1.03, 1.85));
  const kick = at.y.smoothstep(-1.88, -1.73);
  const indirect = wall
    .sub(aperture.mul(0.36))
    .mul(corners.mul(-0.31).add(1))
    .mul(kick.mul(0.45).add(0.55));
  return mix(0.71, indirect.add(cove.mul(0.93)), detail);
}

export function facade(ctx: VehicleContext) {
  const mat = ctx.bag.track(
    new T.MeshPhysicalNodeMaterial({
      name: 'Selene · inhabited decks',
      ior: 1.46,
      specularIntensity: 0.46,
      metalness: 0.07,
    }),
  );
  const grid = uv().mul(vec2(64, 32));
  const footprint = fwidth(grid);
  const detail = smoothstep(0.042, 0.39, footprint.x.max(footprint.y)).oneMinus();
  const panel = curtain(ctx);
  const glass = panel.r;
  const radiance = interiorLight(grid, detail);
  const face = dot(normalView, positionViewDirection).abs().max(0.1);
  const group = grid.div(vec2(13, 6)).floor();
  const occupancy = dot(group, vec2(4.91, 7.28)).cos().mul(0.37).add(0.63);
  const tint = mix(vec3(0.052, 0.103, 0.153), vec3(0.48, 0.26, 0.117), panel.a.mul(occupancy));
  const room = tint.mul(mix(panel.g, 0.33, occupancy.oneMinus().mul(0.34))).mul(radiance);
  const reveal = vec3(0.036, 0.056, 0.078).mul(panel.b);
  const sky = earthReturn(ctx).mul(face.oneMinus().pow(3).mul(0.22).add(0.059));
  mat.colorNode = paintedColor.rgb.mul(mix(panel.b.mul(1.5), 0.17, glass));
  mat.emissiveNode = mix(reveal, room.add(sky), glass);
  mat.roughnessNode = mix(0.49, panel.g.mul(0.21).add(0.071), glass);
  return mat;
}

export function cabinFinish(ctx: VehicleContext) {
  const m = ctx.bag.track(
    new T.MeshStandardNodeMaterial({
      name: 'Selene · observation interiors',
      roughness: 0.57,
      metalness: 0.04,
    }),
  );
  m.colorNode = paintedColor.rgb.mul(0.28);
  const st = uv();
  const edge = st.min(st.oneMinus());
  const clear = smoothstep(0.0, 0.116, edge.x.min(edge.y));
  const footprint = fwidth(st);
  const weight = smoothstep(0.056, 0.41, footprint.x.max(footprint.y)).oneMinus();
  const occlusion = mix(0.87, clear.mul(0.48).add(0.52), weight);
  const vertical = dot(normalLocal.xy, positionLocal.xy.normalize());
  const bounce = smoothstep(0.05, 0.85, st.x).mul(0.31).add(0.42);
  const lit = mix(bounce, vertical.mul(-0.145).add(0.52), vertical.abs());
  const lamp = smoothstep(0.84, 0.99, paintedColor.r);
  m.emissiveNode = paintedColor.rgb.mul(mix(occlusion.mul(lit), 1.2, lamp));
  return m;
}
