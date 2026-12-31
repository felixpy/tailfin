import * as T from 'three/webgpu';
import {
  atan,
  attribute,
  fwidth,
  mix,
  uniform,
  normalLocal,
  positionLocal,
  texture,
  vec2,
  vec3,
  vertexColor,
} from 'three/tsl';
import { immersedWall } from './shaft-refraction';
import { proceduralBumpNormal, reflection, surface } from '@/plugins/sdk/surface';
import type { VehicleContext } from '@/plugins/sdk';
import { axis, bearing, bed, sector, pitch, shoulder } from '@/plugins/sdk/pool/shaft-parts';
function enamel({ bag }: VehicleContext) {
  const size = 256;
  const data = new Uint8Array(size * size * 2);
  let state = 937;
  const sample = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000 - 0.5;
  };
  for (let x = 0; x < size; x++) {
    const seam = sample() * 91;
    let bead = 0;
    for (let y = 0; y < size; y++) {
      const index = (x + size * y) * 2;
      const grain = sample();
      bead = bead * 0.875 + grain * 0.125;
      data[index] = Math.round(128 + seam + bead * 93 + grain * 42);
      data[index + 1] = Math.round(128 + grain * 117 + bead * 55);
    }
  }
  const map = bag.track(new T.DataTexture(data, size, size, T.RGFormat));
  map.name = 'Pressure shell · rolled enamel';
  map.wrapT = map.wrapS = T.RepeatWrapping;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

export function pressureFinish(ctx: VehicleContext) {
  const source = new T.MeshStandardMaterial({ name: 'Pressure shell' });
  const mat = ctx.bag.track(surface(source, { skyFill: vec3(3.69, 3.05, 2.16) }));
  source.dispose();
  const stock = attribute('finish', 'vec2');
  const p = positionLocal;
  const z = p.z.sub(axis);
  const height = p.y.sub(shoulder);
  const plate = height.div(pitch).fract().sub(0.5).abs().mul(pitch);
  const arc = atan(p.x.add(0.00001), z.negate()).sub(bearing);
  const azimuth = arc.div(sector);
  const r = vec2(p.x, z).length();
  const seam = azimuth.fract().sub(0.5).abs().mul(r.max(0.87).mul(sector));
  const grain = texture(enamel(ctx), vec2(azimuth, height.div(pitch))).rg.sub(0.5);
  const pixel = fwidth(p).length().max(0.001);
  const foreground = pixel.smoothstep(0.04, 0.13).oneMinus();
  const seamLine = seam.sub(0.009).div(pixel).smoothstep(-0.6, 0.6).oneMinus().mul(foreground);
  const track = seam.sub(0.069).abs().max(p.y.mul(1.8).fract().sub(0.5).abs().mul(0.5556));
  const fastener = track.sub(0.017).div(pixel).smoothstep(-0.5, 0.5).oneMinus().mul(foreground);
  const shade = seam
    .smoothstep(0, 0.127)
    .oneMinus()
    .mul(0.152)
    .add(seamLine.mul(0.63))
    .add(fastener.mul(0.48));
  const lower = height.smoothstep(-0.14, 0.06).oneMinus();
  const drum = lower.mul(p.y.smoothstep(bed - 0.06, bed + 0.084));
  const glazed = stock.x.lessThan(0.15);
  const paint = stock.y.smoothstep(0.43, 0.47).oneMinus().mul(stock.x.smoothstep(0.193, 0.256));
  const hoopShade = plate
    .smoothstep(pitch * 0.5 - 0.379, pitch * 0.5 - 0.118)
    .mul(drum)
    .mul(0.401);
  const reserve = height.smoothstep(0.5, 0.899).oneMinus().mul(lower.oneMinus()).mul(0.205);
  const wash = grain.x.mul(0.104).add(grain.y.mul(0.07));
  const skin = paint;
  const toKey = azimuth.add(0.5).fract().sub(0.5).abs().mul(r).mul(sector);
  const root = toKey
    .smoothstep(0.187, 0.507)
    .oneMinus()
    .mul(p.y.smoothstep(-4.369, -4.021))
    .mul(p.y.smoothstep(-2.03, -1.845).oneMinus());
  const shell = r
    .sub(
      p.y
        .add(2.773)
        .mul(-4.072 / 4.206)
        .add(4.704),
    )
    .abs()
    .smoothstep(0.054, 0.139)
    .oneMinus();
  const flank = toKey
    .smoothstep(0.149, 0.712)
    .oneMinus()
    .mul(shell)
    .mul(p.y.smoothstep(-5.057, -4.092))
    .mul(0.273);
  const collar = p.y.add(4.451).div(0.152).pow2().add(1).reciprocal().mul(shell).mul(0.369);
  const neck = p.y.smoothstep(-3.79, -1.56).mul(0.31);
  const heel = r
    .sub(6.078)
    .abs()
    .sub(0.311)
    .max(toKey.sub(0.318))
    .max(0)
    .div(0.077)
    .pow2()
    .add(1)
    .reciprocal()
    .mul(p.y.add(4.036).abs().smoothstep(0.022, 0.123).oneMinus());
  const sole = ctx.id === 'sky-gate' ? -1.86 : ctx.id === 'corona' ? -1.665 : -1.55;
  const underPlate = p.y.sub(sole).abs().div(0.166).pow2().add(1).reciprocal().mul(0.772);
  const lip = r
    .sub(4.608)
    .abs()
    .div(0.214)
    .pow2()
    .add(1)
    .reciprocal()
    .mul(p.y.add(2.035).abs().smoothstep(0.073, 0.157).oneMinus());
  const shoulderShadow = neck
    .max(root.mul(shell).mul(0.391))
    .max(flank)
    .max(collar)
    .max(heel.mul(0.594))
    .max(lip.mul(0.529))
    .max(underPlate);
  const hatch = p.y.smoothstep(bed - 0.757, bed - 0.559).oneMinus();
  const ring = r.sub(3.18).abs().min(r.sub(6.235).abs()).min(r.sub(7.685).abs());
  const undercut = ring.div(0.15).pow2().add(1).reciprocal().mul(hatch).mul(0.325);
  const groove = r
    .sub(1.388)
    .abs()
    .min(r.sub(3.895).abs())
    .min(r.sub(6.034).abs())
    .min(r.sub(7.413).abs());
  const incision = groove
    .sub(0.0105)
    .div(pixel)
    .smoothstep(-0.48, 0.48)
    .oneMinus()
    .mul(hatch)
    .mul(foreground);
  const satin = shade.mul(skin).max(incision.mul(0.508));
  const fasteners = plate
    .sub(pitch * 0.5 - 0.209)
    .abs()
    .max(azimuth.mul(9).fract().sub(0.5).abs().mul(0.5236));
  const cap = fasteners
    .sub(0.023)
    .div(pixel)
    .smoothstep(-0.5, 0.5)
    .oneMinus()
    .mul(foreground)
    .mul(drum)
    .mul(skin);
  const occlusion = satin
    .oneMinus()
    .mul(hoopShade.oneMinus())
    .mul(reserve.oneMinus())
    .mul(shoulderShadow.oneMinus())
    .mul(undercut.oneMinus())
    .mul(cap.mul(-0.53).add(1));
  const tint = vertexColor().rgb;
  const oxide = grain.x.mul(0.157).add(0.047).mul(hoopShade);
  mat.colorNode = tint.mul(occlusion).mul(wash.sub(oxide).mul(skin).add(1));
  mat.aoNode = occlusion;
  mat.roughnessNode = stock.x.add(satin.mul(0.22)).add(wash.mul(1.38).mul(skin)).clamp(0.085, 0.77);
  const joint = seam.smoothstep(0.001, 0.029).oneMinus();
  const bevel = fasteners.smoothstep(0.006, 0.04).oneMinus().mul(drum);
  mat.normalNode = proceduralBumpNormal(
    grain.g.mul(0.039).sub(joint).sub(bevel.mul(0.746)).mul(skin).sub(incision.mul(0.91)),
    0.0055,
  );
  mat.metalnessNode = stock.y;
  const sky = reflection(ctx.reflectSky, [0.109, 0.135, 0.158]);
  const polish = stock.y.mul(stock.x.oneMinus()).mul(occlusion);
  const returnLight = sky.min(0.39).mul(tint.sqrt()).mul(polish).mul(0.76);
  const underside = normalLocal.y.negate().smoothstep(0.025, 0.91);
  const ambient = mix(vec3(0.13, 0.154, 0.182), vec3(0.207, 0.194, 0.179), underside);
  const elevation = uniform(0).onRenderUpdate(() => ctx.lighting.sunElevation);
  const daylight = elevation.smoothstep(-5, 12);
  const shellLight = ambient.mul(tint).mul(occlusion).mul(polish).mul(daylight);
  mat.emissiveNode = glazed.select(
    sky.add(immersedWall().mul(daylight.mul(0.726).add(0.274))),
    returnLight.add(shellLight),
  );
  return mat;
}
