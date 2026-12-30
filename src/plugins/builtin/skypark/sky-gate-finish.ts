import {
  DoubleSide,
  type Node,
  MeshBasicNodeMaterial,
  MeshPhysicalNodeMaterial,
  MeshStandardNodeMaterial,
  PhysicalLightingModel,
} from 'three/webgpu';
import {
  cameraPosition,
  dot,
  fwidth,
  normalLocal,
  normalWorld,
  positionWorld,
  vec2,
  length,
  mix,
  positionLocal,
  texture,
  uniform,
  uv,
  vec3,
  vertexColor,
} from 'three/tsl';
import { proceduralBumpNormal } from '@/plugins/sdk/surface';
import type { HullReflection } from './sky-gate-reflection';
import { galleryGlass } from './sky-gate-gallery-glass';
import { summitGlass } from './sky-gate-summit-glass';
import { summitDeck } from './sky-gate-summit-deck';
import { hatchLighting } from './sky-gate-longeron-light';
import { foldBalconies, paneTransmission, resortFinishes } from './sky-gate-resort-finish';
import { enamelFilm } from './hull-enamel';
import { eaveShadow } from './sky-gate-eaves';
import { rolledMetal, serviceSkin, tile } from './sky-gate-machining';
import type { ShipContext } from './spec';

function enamel() {
  const n = 1024;
  const pixels = new Uint8ClampedArray(n * n * 4);
  let state = 2309;
  const rand = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const courses = [
    [168, 0, 376, 768],
    [224, 191, 582, 906],
    [381, 91, 499],
    [628, 0, 292, 734],
    [748, 241, 641],
    [826, 104, 370, 813],
    [1024, 0, 472],
  ] as const;
  let start = 0;
  for (const [end, ...cuts] of courses) {
    const major = start === 0 || start === 381;
    const conduit = end - start < 82;
    for (const [j, left] of cuts.entries()) {
      const width = (cuts[j + 1] ?? n + cuts[0]) - left;
      const paint = (conduit ? 219 : 230) + 18 * rand();
      const satin = 77 + 43 * rand();
      const lift = 26 + 37 * rand();
      const span = end - start;
      const inspection = conduit && j === 1;
      for (let y = start; y < end; y++) {
        const v = y - start;
        const cross = Math.min(v, span - v);
        const crown = 4 * (v / span) * (1 - v / span);
        const curl = Math.min(1, cross * 0.21);
        const run = rand();
        const streak = run ** 8;
        for (let x = left; x < left + width; x++) {
          const u = x - left;
          const fleck = rand();
          const along = Math.min(u, width - u);
          const edge = Math.min(along, cross);
          const turn = Math.min(1, along * 0.136);
          const camber = turn * curl * (0.34 + 0.66 * crown);
          const lap = major && v === 0;
          const joint = u === 0 && !conduit;
          const bay = inspection && u > 10 && u < 45 && v > 9 && v < 25;
          const rebate = bay && (u === 11 || u === 44 || v === 10 || v === 24);
          let level = paint + 3 * (fleck - 0.5) - run * 2;
          if (lap) level = 57 + 14 * fleck;
          else if (joint) level = 92 + 17 * fleck;
          else if (edge === 0) level = 152 + 17 * fleck;
          else if (u === width - 1 || v === span - 1) level = 253;
          else if (u < 5 || v < 4) level -= (5 - edge) * (4 + 3 * run);
          if (conduit && cross < 3) level *= 0.87;
          if (u < 72) level -= (72 - u) * streak * 0.48;
          if (bay) level *= rebate ? 0.36 : v === 19 && u < 23 ? 0.55 : 0.92;
          if (joint && (v < 6 || v > end - start - 6)) level *= 0.58;
          if (major && v === 5 && u > 6 && u < 40 && u % 9 === 0) level *= 0.55;
          const address = (y * n + (x % n)) * 4;
          const trough = lap || joint || rebate;
          const wear = Math.max(0, 237 - level);
          pixels[address] = trough ? 48 : edge === 0 ? 106 : 157 + lift * camber - wear * 0.17;
          pixels[address + 1] = trough ? 181 : satin + run * 5 + fleck * 6 + wear * 0.49;
          pixels[address + 2] = trough ? 71 : edge === 1 ? 129 : conduit ? 49 : 17;
          pixels[address + 3] = level;
        }
      }
    }
    start = end;
  }
  return tile(new Uint8Array(pixels.buffer), n, n);
}

function skinDetails() {
  const width = 512,
    height = 256;
  const pixels = new Uint8ClampedArray(width * height * 4);
  const rails = [0, 81, 131, 188, 256];
  for (let i = 1; i < rails.length; i++) {
    const start = rails[i - 1]!,
      end = rails[i]!;
    const pitch = i === 2 ? 128 : 256;
    const offset = [0, 29, 0, 153, 91][i]!;
    for (let y = start; y < end; y++) {
      const v = y - start;
      for (let x = 0; x < width; x++) {
        const u = (x + offset) % pitch;
        const side = Math.min(u, pitch - u);
        const row = Math.min(v, end - y);
        const rim = Math.min(side, row);
        const lap = v === 0 || u === 0;
        const fastener =
          (side === 4 && row > 6 && v % 13 === 7) ||
          ((i === 2 || i === 4) && v === 4 && u % 16 === 8);
        const seal = lap || fastener;
        const lower = Math.min(u, v) === 1;
        const wear = Math.max(0, 5 - rim);
        const abrasion = ((Math.imul(x + 43 * y, 1103515245) >>> 18) & 63) / 63;
        const index = 4 * (y * width + x);
        pixels[index] = seal ? (lap ? 55 : 90) : lower ? 134 : rim === 1 ? 196 : 168;
        pixels[index + 1] = seal ? (lap ? 181 : 63) : 101 + 22 * abrasion + wear * 4;
        pixels[index + 2] = fastener ? 225 : rim === 1 ? 47 : 1;
        pixels[index + 3] = seal
          ? lap
            ? 112
            : 96
          : lower
            ? 205
            : rim === 1
              ? 255
              : 248 - wear * 2;
      }
    }
  }
  const layer = tile(new Uint8Array(pixels.buffer), width, height);
  layer.name = 'Sky Gate · lap joints and flush pins';
  return layer;
}

class OvercastBounce extends PhysicalLightingModel {
  override ambientOcclusion(builder: Parameters<PhysicalLightingModel['ambientOcclusion']>[0]) {
    super.ambientOcclusion(builder);
    type Components = Parameters<PhysicalLightingModel['direct']>[0]['reflectedLight'];
    const { reflectedLight } = builder.context as { reflectedLight: Components };
    const lower = normalWorld.y.negate().smoothstep(-0.2, 0.86);
    const diffuse = reflectedLight.indirectDiffuse as Node<'vec3'>;
    const direct = reflectedLight.directDiffuse as Node<'vec3'>;
    const light = dot(direct.add(diffuse), vec3(0.2126, 0.7152, 0.0722));
    const fill = lower.mul(0.84).add(0.27).div(light.mul(8).pow(2).add(1));
    diffuse.mulAssign(vec3(1.74, 1.69, 1.61).mul(fill).add(1));
  }
}

export function coatings(ctx: ShipContext, mirror: HullReflection) {
  const { bag } = ctx;
  const sheet = bag.track(enamel());
  const base = { vertexColors: true, side: DoubleSide } as const;
  const grain = texture(sheet);
  const fine = texture(bag.track(skinDetails()), uv().mul(vec2(1248 / 16, 912 / 8)));
  const moulding = texture(
    bag.track(serviceSkin()),
    uv()
      .mul(vec2(1248 / 258, 912 / 181))
      .add(0.254),
  );
  const plate = bag.track(
    new MeshPhysicalNodeMaterial({ ...base, name: 'Sky Gate · aerospace enamel', clearcoat: 0.22 }),
  );
  plate.setupLightingModel = () => new OvercastBounce(true);
  plate.receivedShadowNode = eaveShadow(ctx);
  const film = enamelFilm(ctx);
  const paint = grain.a
    .mul(0.73)
    .add(0.267)
    .mul(moulding.a.mul(0.67).add(0.328))
    .mul(fine.a.mul(0.42).add(0.595));
  plate.colorNode = vec3(paint)
    .mul(mix(vec3(1), vec3(0.88, 0.94, 1), moulding.b))
    .mul(film.tint);
  plate.normalNode = proceduralBumpNormal(
    grain.r.mul(0.49).add(fine.r.mul(0.007)).add(moulding.r.mul(0.067)),
    1,
  );
  const roughness = grain.g
    .mul(0.35)
    .add(moulding.g.mul(0.53))
    .add(fine.g.mul(0.12))
    .add(film.roughness)
    .clamp(0.272, 0.73);
  plate.metalnessNode = moulding.b.mul(0.69).max(fine.b.mul(0.63)).add(0.012);
  plate.clearcoatNode = fine.b.oneMinus().mul(0.25).mul(moulding.a);
  plate.clearcoatNormalNode = plate.normalNode;
  plate.roughnessNode = roughness;
  plate.clearcoatRoughnessNode = roughness.mul(0.64).add(0.024);
  plate.aoNode = grain.r.mul(0.38).add(moulding.r.mul(0.41)).add(fine.r.mul(0.19)).add(0.39).min(1);
  const alloy = bag.track(
    new MeshStandardNodeMaterial({ ...base, name: 'Sky Gate · satin titanium' }),
  );
  alloy.setupLightingModel = () => new OvercastBounce(false);
  alloy.positionNode = foldBalconies();
  const brushed = rolledMetal(ctx);
  const satin = brushed.g
    .mul(0.54)
    .add(brushed.r.oneMinus().mul(0.112))
    .add(film.roughness.mul(0.52))
    .add(0.101);
  alloy.roughnessNode = satin.clamp(0.24, 0.59);
  alloy.metalnessNode = brushed.b.mul(0.76).add(0.064).clamp(0.27, 0.79);
  alloy.colorNode = vec3(brushed.a.mul(0.88).add(0.202)).mul(film.tint);
  alloy.envMapIntensity = 1.16;
  const trim = bag.track(new MeshStandardNodeMaterial({ ...base, metalness: 0.38 }));
  trim.roughnessNode = satin.add(0.11).clamp(0.3, 0.65);
  trim.colorNode = vec3(film.tint);
  const panesUV = uv().mul(vec2(112, 84));
  const edge = panesUV.fract().sub(0.5).abs();
  const pixel = fwidth(panesUV).max(vec2(0.0001));
  const seal = edge.sub(vec2(0.493, 0.489)).div(pixel).add(0.5).clamp();
  const line = seal.x.max(seal.y).mul(pixel.length().smoothstep(0.22, 0.88).oneMinus());
  const pavilion = bag.track(
    new MeshStandardNodeMaterial({
      ...base,
      ...paneTransmission,
      metalness: 0.026,
      roughness: 0.119,
      envMapIntensity: 0.2,
    }),
  );
  const grazing = dot(normalWorld, positionWorld.sub(cameraPosition).normalize())
    .abs()
    .min(1)
    .oneMinus()
    .pow(3);
  const alpha = grazing.mul(0.49).add(0.23);
  pavilion.opacityNode = mix(alpha, 0.84, line);
  pavilion.colorNode = mix(vec3(0.021, 0.077, 0.093), vec3(0.062, 0.087, 0.099), line);
  pavilion.emissiveNode = mirror.reflected
    .mul(mix(vec3(0.054, 0.075, 0.084), vec3(0.66, 0.69, 0.72), mirror.grazing))
    .mul(line.mul(0.92).oneMinus())
    .div(alpha);
  const glass = bag.track(
    new MeshStandardNodeMaterial({
      ...base,
      roughness: 0.19,
      metalness: 0.12,
      envMapIntensity: 0.74,
    }),
  );
  const panel = uv().mul(vec2(1248 / 6.5, 912 / 3.7));
  const footprint = fwidth(panel).max(vec2(0.0001));
  const ridge = panel.fract().sub(0.5).abs();
  const resolution = footprint
    .length()
    .smoothstep(0.225, 0.7)
    .oneMinus()
    .mul(normalLocal.y.abs().smoothstep(0.54, 0.91));
  const lip = ridge.sub(vec2(0.49, 0.484)).div(footprint).add(0.5).clamp();
  const spacer = lip.x.max(lip.y).mul(resolution);
  glass.colorNode = vec3(spacer.mul(-0.71).add(1));
  glass.roughnessNode = spacer.mul(0.29).add(0.19);
  glass.emissiveNode = mirror.reflected
    .mul(mix(vec3(0.056, 0.092, 0.108), vec3(0.62, 0.65, 0.67), mirror.grazing))
    .mul(spacer.mul(-0.804).add(1));
  const lamp = (energy: number) => {
    const material = bag.track(new MeshBasicNodeMaterial(base));
    material.color.setScalar(energy);
    return material;
  };
  const hot = lamp(2.6);
  const rotor = bag.track(
    new MeshStandardNodeMaterial({ ...base, roughness: 0.39, metalness: 0.52 }),
  );
  const power = uniform(1).onRenderUpdate(() => hot.color.r);
  const radius = length(positionLocal.xy)
    .mul(1 / 230)
    .clamp();
  rotor.emissiveNode = vertexColor()
    .rgb.mul(vec3(0.12, 0.06, 0.028))
    .mul(power)
    .mul(radius.add(0.3));
  const resort = resortFinishes(ctx, mirror, sheet, trim);
  return {
    ...resort,
    hatch: hatchLighting(ctx, resort.ceramic, alloy, trim),
    galleryGlass: galleryGlass(ctx, mirror),
    summitGlass: summitGlass(ctx, mirror),
    summitDeck: summitDeck(ctx, sheet),
    pavilion,
    plate,
    alloy,
    trim,
    glass,
    light: lamp(0.92),
    rotor,
    hot,
    pulse: lamp(6.4),
  };
}

export type Coatings = ReturnType<typeof coatings>;
