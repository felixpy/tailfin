import * as T from 'three/webgpu';
import {
  dFdx,
  dFdy,
  dot,
  float,
  fwidth,
  instanceIndex,
  mix,
  modelViewMatrix,
  normalView,
  positionLocal,
  positionViewDirection,
  reflect,
  texture,
  uv,
  varying,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import type { VehicleContext } from '@/plugins/sdk';
import { paintedColor } from '@/plugins/sdk/surface';
import { type Yard } from './ship-fabrication';
import { orbit } from './ship-district-kit';
import { earthReturn } from './ship-district-glazing';
import { gallery } from './ship-gallery';
import { length, sidePoint, strip } from './ship-crescent';

const width = 1024,
  height = 256;
const apertureScale = 180;

const group = 4;
export function suiteAtlas(step: 1 | 4 = 1) {
  const data = new Uint8ClampedArray((width / step) * (height / step) * 4);
  let state = 7121;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let start = 0; start < width;) {
    const stop = Math.min(width, start + group * (3 + Math.floor(random() * 6)));
    const core = random() < 0.17;
    for (let base = 0; base < height;) {
      const top = Math.min(height, base + group * (2 + Math.floor(random() * 4)));
      const shift = random();
      const warm = random() < 0.76;
      const colour = warm
        ? [1, 0.58 + 0.16 * random(), 0.29 + 0.11 * random()]
        : [0.61 + 0.14 * random(), 0.805, 1];
      const level = core ? 0.038 : shift < 0.33 ? 0.029 : shift < 0.78 ? 0.153 : 0.353;
      const windows = 0.43 + 0.47 * random();
      for (let y = base; y < top; y += group) {
        const lounge = random() < 0.27;
        const dim = !lounge && random() < 0.33 ? 0.49 : 1;
        for (let x = start; x < stop; x += group) {
          const shutter = random() > windows;
          const lamp = level * dim * (shutter ? 0.34 : 0.71 + 0.42 * random());
          const side = random();
          for (let j = 0; j < group; j += step)
            for (let i = 0; i < group; i += step) {
              const k = 4 * (((y + j) * width) / (step * step) + (x + i) / step);
              data[k] = 255 * lamp * colour[0]!;
              data[k + 1] = 255 * lamp * colour[1]!;
              data[k + 2] = 255 * lamp * colour[2]!;
              data[k + 3] = 255 * side;
            }
        }
      }
      base = top;
    }
    start = stop;
  }
  return new Uint8Array(data.buffer);
}

export function beltGlass(ctx: VehicleContext) {
  const map = ctx.bag.track(new T.DataTexture(suiteAtlas(group), width / group, height / group));
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  const shade = ctx.bag.track(
    new T.MeshPhysicalNodeMaterial({
      name: 'Selene · crescent galleries',
      ior: 1.49,
      metalness: 0.018,
      specularIntensity: 0.53,
    }),
  );
  const grid = uv()
    .div(group)
    .add(varying(float(instanceIndex)).mul(vec2(71, 17)));
  const footprint = fwidth(grid);
  const near = footprint.x.max(footprint.y).smoothstep(0.24, 0.91).oneMinus();
  const centre = grid.sub(grid.fract().sub(0.5).mul(near));
  const dims = vec2(width / group, height / group);
  const hall = texture(map, centre.div(dims)).grad(dFdx(grid).div(dims), dFdy(grid).div(dims));
  const face = dot(normalView, positionViewDirection).abs().clamp();
  const { opening, glow, reveal } = gallery(ctx, grid, hall.a, footprint, near, face);
  const fresnel = face.oneMinus().pow(4);
  const ray = vec4(reflect(positionViewDirection.negate(), normalView), 0).mul(modelViewMatrix).xyz;
  const lift = dot(ray.xy, varying(positionLocal).xy.normalize());
  const gaps = paintedColor.rg.mul(apertureScale);
  const gap = lift.greaterThan(0).select(gaps.r, gaps.g);
  const open = gap.mul(ray.z.abs()).sub(lift.abs().mul(65)).smoothstep(-9, 9);
  const sky = earthReturn(ctx).mul(fresnel.mul(0.49).add(0.103));
  const reflection = mix(vec3(0.008, 0.012, 0.017), sky, open);
  const returnLight = gaps.r.min(gaps.g).smoothstep(0, 43);
  shade.colorNode = mix(reveal, vec3(0.006, 0.013, 0.022), opening);
  shade.roughnessNode = mix(0.53, hall.a.mul(0.079).add(0.081), opening);
  shade.aoNode = returnLight.mul(0.47).add(0.53);
  const light = hall.rgb.mul(glow).mul(face.mul(0.54).add(0.46));
  shade.emissiveNode = light.add(reflection).mul(opening).mul(returnLight.mul(0.32).add(0.68));
  return shade;
}

export function curtain(yard: Yard, glass: Yard) {
  const level = 1696 / 6;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const base = -848 + i * level;
      const edge = (progress: number, depth: number) => (s: number) =>
        sidePoint(s, base + progress * level, side, -depth);
      const band = (
        skin: Yard['alloy'],
        colour: number,
        a: number,
        da: number,
        b: number,
        db: number,
        shadow = 1,
      ) => strip(skin, colour, -length, length, 96, edge(a, da), edge(b, db), side > 0, 1, shadow);
      band(yard.oxide, 0x141e25, 0, 141, 0.092, 84, 0.84);
      band(yard.alloy, 0x778187, 0.092, 84, 0.13, 84);
      band(yard.oxide, 0x343d44, 0.13, 84, 0.174, 131, 0.63);
      band(yard.alloy, 0x9a978a, 0.174, 131, 0.19, 132);
      band(yard.oxide, 0x20272b, 0.19, 132, 0.204, 152, 0.54);
      const pane = glass.blanket;
      const start = pane.p.length;
      band(pane, 0xffe2be, 0.204, 152, 0.794, 154);
      for (let j = start; j < pane.p.length; j += 6) {
        const radius = (at: number) => {
          const x = pane.p[at]!,
            y = pane.p[at + 1]!;
          const r = Math.hypot(x, y);
          const index = (at / 3) * 2;
          pane.uv[index] =
            (Math.atan2(y, x) * (orbit + base + level / 2)) / 7.2 + i * 153 + side * 199;
          pane.uv[index + 1] = (orbit - r) / 3.8 + side * 91;
          return r;
        };
        const inner = radius(j),
          outer = radius(j + 3);
        pane.c[j] = pane.c[j + 4] = (outer - inner) / apertureScale;
        pane.c[j + 1] = pane.c[j + 3] = 0;
      }
      band(yard.oxide, 0x171e24, 0.794, 154, 0.806, 139);
      band(yard.alloy, 0x969fa0, 0.806, 139, 0.827, 136);
      band(yard.oxide, 0x272e32, 0.827, 136, 0.855, 94);
      band(yard.alloy, 0x70777b, 0.855, 94, 0.888, 94);
      band(yard.oxide, 0x21282d, 0.888, 94, 1, 141, 0.61);
    }
  }
}
