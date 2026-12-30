import * as T from 'three/webgpu';
import {
  float,
  fwidth,
  mix,
  normalLocal,
  normalMap,
  positionLocal,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
  vertexColor,
} from 'three/tsl';
import { footContact, workLight } from './tower-light';
import type { VehicleContext } from '../index';
import { poolIrradiance } from './irradiance';
import { poolPrecision } from './precision';
import { shellDimensions } from './shell-dimensions';
import { roomGloss } from './shell-finish';
import { roomShade } from './shell-light';

type Surface = 'teak' | 'concrete' | 'grip' | 'alloy';

function finish(ctx: VehicleContext, kind: Surface, scale: readonly [number, number]) {
  const n = 256;
  const st = new Float32Array(n * n);
  const pixels = new Uint8ClampedArray(n * n * 4);
  let seed = 523;
  const grain = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296 - 0.5;
  };
  const flutes = Float32Array.from({ length: n }, grain);
  const stagger = Float32Array.from({ length: (n * n) / 64 }, grain);
  const k = (2 * Math.PI) / n;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const p = j * n + i;
      const x = i * k,
        y = j * k;
      const speck = grain();
      let z = 0,
        grey = 0,
        rough = 0;
      if (kind === 'concrete') {
        const pore = grain() > 0.491;
        const bloom =
          Math.sin(3 * x + 2 * Math.sin(y)) + Math.cos(8 * y + 4 * x) + Math.sin(11 * x - 6 * y);
        z = pore ? -0.33 : speck * 0.067;
        grey = 0.939 + bloom * 0.013 + speck * 0.07 - (pore ? 0.35 : 0);
        rough = 0.64 + speck * 0.16;
      } else if (kind === 'grip') {
        const line = j + ((i >> 3) % 2) * 4;
        const cell = (i >> 3) + ((line % n) >> 3) * (n >> 3);
        const dx = stagger[cell]!;
        const dy = stagger[(cell + 719) % stagger.length]!;
        const bead = Math.max(0, 1 - Math.hypot((i % 8) - 3.5 + dx, (line % 8) - 3.5 + dy) / 3.51);
        const granule = grain();
        const crown = Math.sqrt(bead) * (1 + 0.157 * dx);
        z = crown * 0.438 + speck * 0.086;
        grey = 0.711 + crown * 0.233 + speck * 0.121 + granule * 0.081;
        rough = 0.5 + granule;
      } else if (kind === 'teak') {
        const bend = 2.4 * Math.sin(x) + Math.cos(2 * x + 3 * y) + 0.52 * Math.sin(5 * x + 2 * y);
        const knot = flutes[(n + Math.round(j + bend)) % n]!;
        z = 0.16 * knot + 0.08 * Math.cos(32 * y + 2.5 * bend);
        grey = 0.83 + z * 0.83 + speck * 0.064;
        rough = 0.4 + z * 0.5;
      } else {
        const brushing = flutes[j]! + speck * 0.51;
        z = 0.026 * brushing;
        grey = 0.92 + brushing * 0.071;
        rough = 0.27 + brushing * 0.12;
      }
      st[p] = z;
      pixels[p * 4] = grey * 255;
      pixels[p * 4 + 1] = rough * 255;
    }
  const h = (x: number, y: number) => st[((y + n) % n) * n + ((x + n) % n)]!;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const p = 4 * (j * n + i);
      pixels[p + 2] = 127.5 + 117 * (h(i - 1, j) - h(i + 1, j));
      pixels[p + 3] = 127.5 + 117 * (h(i, j - 1) - h(i, j + 1));
    }
  const map = ctx.bag.track(new T.DataTexture(new Uint8Array(pixels.buffer), n, n));
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 8;
  map.needsUpdate = true;
  return texture(map, uv().div(vec2(...scale)));
}

function gripFinish(base: T.Node<'vec3'>, grain: ReturnType<typeof finish>, luma: T.Node<'float'>) {
  const p = positionLocal;
  const fromLip = p.z.sub(3.9);
  const edgeAA = fwidth(fromLip).max(0.001);
  const tape = fromLip
    .sub(0.056)
    .smoothstep(edgeAA.negate(), edgeAA)
    .oneMinus()
    .mul(normalLocal.y.clamp());
  const lip = mix(base, vec3(0.82, 0.8, 0.64).mul(luma), tape);
  const joint = p.x.abs().sub(0.5).abs();
  const width = fwidth(p.x).max(0.0015);
  const seam = joint.div(width).smoothstep(0.24, 1.1).oneMinus().mul(float(0.0015).div(width));
  const polish = p.xz.sub(vec2(0, 4.14)).div(vec2(0.46, 0.53));
  const wear = polish.dot(polish).negate().exp().mul(normalLocal.y.clamp());
  const patch = (size: number) => texture(grain.value, p.xz.div(size)).g;
  const moisture = patch(13).mul(0.51).add(patch(3.7).mul(0.32)).add(patch(0.86).mul(0.17));
  const damp = moisture.add(wear.mul(0.18)).smoothstep(0.41, 0.92).mul(normalLocal.y.clamp());
  const rough = luma.mul(-0.38).add(1.015).add(grain.g.sub(0.5).mul(0.12));
  return {
    pigment: lip
      .mul(seam.mul(-0.34).add(1))
      .mul(wear.mul(-0.07).add(1))
      .mul(damp.mul(-0.17).add(1)),
    relief: rough.sub(wear.mul(0.09)).sub(damp.mul(0.217)).clamp(0.245, 0.86),
  };
}

export function finishes(ctx: VehicleContext, diver: T.Object3D | undefined, level: number) {
  const sky = uniform(1).onRenderUpdate(() =>
    T.MathUtils.smoothstep(ctx.lighting.sunElevation, -8, 15),
  );
  const window = normalLocal.z.mul(-0.3).add(0.54);
  const room = vec3(0.13, 0.091, 0.056).mul(normalLocal.y.mul(0.28).add(0.72));
  const shade = roomShade(ctx).toVar();
  const gi = poolIrradiance(ctx, normalLocal.normalize(), sky);
  const fill = vec3(0.28, 0.34, 0.39).mul(window).mul(sky).add(room);
  const general = workLight();
  const { height } = shellDimensions(ctx);
  function solid(name: Surface, scale: readonly [number, number], metalness: number) {
    const material = ctx.bag.track(
      new T.MeshStandardNodeMaterial({
        name: 'Pool · tower ' + name,
        metalness,
        envMapIntensity: 1.04,
      }),
    );
    material.contextNode = poolPrecision();
    const spot = name === 'grip' ? workLight(diver, level) : general;
    const indirect = gi.diffuse(fill.add(spot), spot);
    const g = finish(ctx, name, scale);
    const minified =
      name === 'grip' ? fwidth(uv()).length().smoothstep(0.00127, 0.00331) : float(0);
    const luma = mix(g.r, float(0.787), minified);
    const tint = vertexColor().rgb.mul(luma);
    const layer = name === 'grip' ? gripFinish(tint, g, luma) : { pigment: tint, relief: g.g };
    const contact = name === 'grip' ? footContact(diver, level) : float(1);
    const base = layer.pigment.toVar();
    material.colorNode = base.mul(shade).mul(contact);
    material.aoNode = gi.occlusion.mul(contact);
    material.roughnessNode = layer.relief;
    const detail = normalMap(vec3(mix(g.ba, vec2(0.5), minified), 1));
    material.normalNode = detail;
    const gloss =
      name !== 'concrete'
        ? roomGloss(
            height,
            detail,
            layer.relief,
            sky,
            name === 'alloy' ? base.mul(0.77) : vec3(0.042),
          )
        : vec3(0);
    material.emissiveNode = base.mul(indirect).add(gloss).mul(contact);
    return material;
  }
  return {
    concrete: solid('concrete', [0.83, 0.83], 0),
    alloy: solid('alloy', [0.36, 0.16], 0.78),
    teak: solid('teak', [0.78, 0.18], 0),
    grip: solid('grip', [0.176, 0.176], 0.01),
    lens: ctx.bag.track(
      new T.MeshBasicMaterial({
        name: 'Pool · platform downlights',
        vertexColors: true,
        color: new T.Color().setRGB(2.17, 2.17, 2.17),
      }),
    ),
  };
}
