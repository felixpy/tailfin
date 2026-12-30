import * as T from 'three/webgpu';
import { attribute, float, mix, normalLocal, normalMap, texture, uv, vec2, vec3 } from 'three/tsl';
import type { VehicleContext } from '../index';
import { poolIrradiance } from './irradiance';
import { poolPrecision } from './precision';
import { decodeLuggage, type LuggageData } from './orbit-luggage-data';
import { prepareShellLighting, roomShade } from './shell-light';

function weave(ctx: VehicleContext, height: Uint8Array, loops: boolean) {
  const rgba = new Uint8ClampedArray(256 * 256 * 4);
  for (let y = 0; y < 256; y++) {
    const rib = Math.cos((2 * Math.PI * y * 48) / 256);
    for (let x = 0; x < 256; x++) {
      const i = x + 256 * y;
      const dx = height[((x + 255) % 256) + 256 * y]! - height[((x + 1) % 256) + 256 * y]!;
      const dy = height[x + 256 * ((y + 255) % 256)]! - height[x + 256 * ((y + 1) % 256)]!;
      rgba[4 * i] = loops ? 175 + height[i]! * 0.46 : 162 + height[i]! * 0.62;
      rgba[4 * i + 1] = 157 + height[i]! * 0.54 + rib * 23;
      rgba[4 * i + 2] = 127.5 + dx * (loops ? 0.44 : 0.26);
      rgba[4 * i + 3] = 127.5 + dy * (loops ? 0.44 : 0.26);
    }
  }
  const map = ctx.bag.track(new T.DataTexture(new Uint8Array(rgba.buffer), 256, 256));
  map.name = loops ? 'Pool · towel pile' : 'Pool · ripstop';
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

function duffel(ctx: VehicleContext, data: LuggageData) {
  const g = ctx.bag.track(new T.BufferGeometry());
  g.setAttribute('position', new T.BufferAttribute(data.positions, 3));
  g.setAttribute('uv', new T.BufferAttribute(data.uvs, 2));
  g.setAttribute('dye', new T.BufferAttribute(data.pigment, 3));
  g.setAttribute('surface', new T.BufferAttribute(data.finish, 4, true));
  g.setIndex(new T.BufferAttribute(data.indices, 1));
  g.computeVertexNormals();
  const material = ctx.bag.track(
    new T.MeshStandardNodeMaterial({ name: 'Pool · swim kit', side: T.DoubleSide }),
  );
  material.contextNode = poolPrecision();
  const finish = attribute('surface', 'vec4');
  const ao = finish.w;
  const kind = finish.z.mul(3);
  const webbing = kind.sub(1).abs().oneMinus().max(0);
  const fittings = kind.sub(2).abs().oneMinus().max(0);
  const cotton = kind.sub(2).max(0);
  const textile = texture(weave(ctx, data.nylon, false), uv().mul(31.25));
  const pile = texture(weave(ctx, data.terry, true), uv().mul(25));
  const brightness = mix(mix(textile.r, textile.g, webbing), pile.r, cotton);
  const pigment = attribute('dye', 'vec3')
    .mul(mix(brightness, float(1), fittings))
    .toVar();
  const relief = mix(mix(textile.ba, pile.ba, cotton), vec2(0.5), fittings);
  const gi = poolIrradiance(ctx, normalLocal.normalize(), float(1));
  const light = gi.diffuse(vec3(0.165, 0.204, 0.221));
  material.colorNode = pigment.mul(roomShade(ctx)).mul(ao.sqrt());
  material.normalNode = normalMap(vec3(relief, 1));
  material.roughnessNode = finish.x.add(brightness.sub(0.85).mul(-0.11)).clamp(0.23, 0.97);
  material.metalnessNode = finish.y;
  material.aoNode = ao.mul(gi.occlusion);
  material.emissiveNode = pigment.mul(light).mul(ao);
  const mesh = new T.Mesh(g, material);
  mesh.name = material.name;
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

function contact(ctx: VehicleContext, data: LuggageData) {
  const g = ctx.bag.track(new T.BufferGeometry());
  g.setAttribute('position', new T.BufferAttribute(data.pad, 3));
  g.setAttribute('uv', new T.BufferAttribute(data.seatUV, 2));
  g.setIndex(new T.BufferAttribute(data.triangles, 1));
  const map = ctx.bag.track(new T.DataTexture(data.shade, 192, 224, T.RedFormat));
  map.name = 'Pool · lounger contact';
  map.minFilter = map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  const material = ctx.bag.track(
    new T.MeshBasicNodeMaterial({
      name: map.name,
      color: 0x171517,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      blending: T.CustomBlending,
      blendSrc: T.SrcAlphaFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneFactor,
    }),
  );
  material.contextNode = poolPrecision();
  material.opacityNode = texture(map, uv()).r;
  const surface = new T.Mesh(g, material);
  surface.name = material.name;
  return surface;
}

export async function addOrbitLuggage(ctx: VehicleContext, room: T.Group): Promise<boolean> {
  if (ctx.id !== 'selene' || ctx.bag.isDisposed) return false;
  const controller = new AbortController();
  ctx.bag.add(() => controller.abort());
  let data: LuggageData;
  try {
    const response = await fetch(new URL('./orbit-luggage.bin', import.meta.url), {
      signal: controller.signal,
    });
    if (!response.ok || !response.body) return false;
    const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
    const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    if (ctx.bag.isDisposed) return false;
    data = decodeLuggage(bytes);
  } catch {
    return false;
  }
  const kit = duffel(ctx, data),
    shadow = contact(ctx, data);
  room.add(kit, shadow);
  ctx.bag.add(() => room.remove(kit, shadow));
  prepareShellLighting(ctx, room);
  return true;
}
