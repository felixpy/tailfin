import * as T from 'three/webgpu';
import {
  attribute,
  float,
  mix,
  positionGeometry,
  positionLocal,
  screenSize,
  step as threshold,
  texture,
  uniform,
  uv,
  vec2,
} from 'three/tsl';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { VehicleContext } from '../index';
import { glassPanes, glassCoat } from './glass-walk';
import { easedEdge, groutWidth, pavingPlan, stoneOrigin, stonePitch } from './paving';
import { cutMap } from './shell-texture';

import { moisture, reach, rows } from './deck-moisture';
const films = new WeakMap<VehicleContext, T.DataTexture>();
const strips = [
  { side: true, sign: -1 },
  { side: true, sign: 1 },
  { side: false, sign: -1 },
  { side: false, sign: 1 },
] as const;

function addFilm(plane: T.PlaneGeometry, height: number, walkway: boolean) {
  const plan = pavingPlan(walkway);
  const vertices: number[] = [],
    finish: number[] = [],
    texels: number[] = [],
    normals: number[] = [],
    indices: number[] = [];
  for (const [i, { side, sign }] of strips.entries()) {
    const extent = side ? 10 : 4.2;
    function corner(a: number, d: number, u: number, v: number) {
      const x = side ? sign * (3.8 + d) : a;
      const z = side ? a : sign * (7.5 + d) - 1.5;
      vertices.push(x, -z - 1.5, height);
      finish.push((x + u) / stonePitch, (z + v) / stonePitch);
      normals.push(0, 0, 1);
      texels.push((a + extent) / (2 * extent), (i + d / reach) / 4);
    }
    function course(
      start: number,
      count: number,
      span: number,
      d0: number,
      d1: number,
      joint: number,
      center?: number,
    ) {
      for (let j = 0; j < count; j++) {
        const a = start + span * j + joint,
          b = start + span * (j + 1) - joint;
        const n = vertices.length / 3;
        const mid = start + span * (j + 0.5);
        const cx = center === undefined ? 0 : side ? center : mid;
        const cz = center === undefined ? 0 : side ? mid : center;
        const offset = stoneOrigin(cx, -0.023, cz);
        const u = offset - cx,
          v = -offset - cz;
        corner(a, d0, u, v);
        corner(b, d0, u, v);
        corner(b, d1, u, v);
        corner(a, d1, u, v);
        if ((side ? sign : -sign) > 0) indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
        else indices.push(n, n + 2, n + 1, n, n + 3, n + 2);
      }
    }
    for (const [d, e] of [
      [0.012, 0.058],
      [0.064, 0.074],
      [0.08, 0.09],
      [0.096, 0.315],
    ] as const) {
      course(side ? -9 : -4.12, side ? 15 : 8, side ? 1 : 1.03, d, e, 0.0019);
    }
    const inset = groutWidth / 2 + easedEdge;
    for (const [x0, x1, z0, z1, cols, slabRows] of plan[i]!) {
      const start = side ? z0 : x0;
      const count = side ? slabRows : cols;
      const pitch = ((side ? z1 : x1) - start) / count;
      const cross = side ? cols : slabRows;
      const thick = (side ? x1 - x0 : z1 - z0) / cross;
      for (let k = 0; k < cross; k++) {
        const center = (side ? x0 : z0) + (k + 0.5) * thick;
        const d = side ? sign * center - 3.8 : sign * (center + 1.5) - 7.5;
        const begin = d - thick / 2 + inset;
        const end = Math.min(1.94, d + thick / 2 - inset);
        if (end > begin) course(start, count, pitch, begin, end, inset, center);
      }
    }
  }
  if (walkway)
    glassPanes((x, z, etch, edge) => {
      const i = vertices.length / 3;
      vertices.push(x, -z - 1.5, height);
      normals.push(0, 0, 1);
      texels.push(2 + etch, edge);
      finish.push(0, 0);
      return i;
    }, indices);
  const film = new T.BufferGeometry();
  plane.setAttribute(
    'stoneUV',
    new T.Float32BufferAttribute(new Float32Array(plane.attributes['position']!.count * 2), 2),
  );
  film.setAttribute('stoneUV', new T.Float32BufferAttribute(finish, 2));
  film.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  film.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  film.setAttribute('uv', new T.Float32BufferAttribute(texels, 2));
  film.setIndex(indices);
  const result = mergeGeometries([plane, film]);
  plane.dispose();
  film.dispose();
  return result;
}

function saturationAt(map: T.DataTexture, coords: T.Node<'vec2'>) {
  return texture(map, coords).r.smoothstep(0.044, 0.88);
}

export function deckMoisture(ctx: VehicleContext) {
  const map = films.get(ctx);
  if (!map) return;
  const { x, z } = positionLocal;
  const across = z.add(1.5);
  const side = x.abs().greaterThanEqual(4.2).or(across.abs().lessThanEqual(7.5));
  const u = side.select(z.div(20), x.div(8.4)).add(0.5);
  const distance = side.select(x.abs().sub(3.8), across.abs().sub(7.5));
  const strip = side.select(float(0), float(2)).add(threshold(0, side.select(x, z)));
  const v = distance
    .div(reach)
    .clamp(0.5 / rows, 1 - 0.5 / rows)
    .add(strip)
    .div(4);
  return saturationAt(map, vec2(u, v)).mul(distance.smoothstep(1.83, 1.94).oneMinus());
}

export function wetDeck(ctx: VehicleContext, plane: T.PlaneGeometry, waterLevel: number) {
  const height = 0.00042 - waterLevel;
  const glass = ctx.id !== 'selene' ? glassCoat() : undefined;
  const geometry = addFilm(plane, height, !!glass);
  const trace = moisture(ctx);
  const { map } = trace;
  films.set(ctx, map);
  ctx.bag.add(() => films.delete(ctx));
  const lift = uniform(height);
  const eye = new T.Vector3();
  const onDeck = threshold(float(height * 0.72), positionGeometry.z);
  const saturation = saturationAt(map, uv().mul(onDeck)).toConst();
  const polish = texture(cutMap(ctx, 'stone'), attribute('stoneUV', 'vec2'));
  const slope = polish.ba.sub(128 / 255).abs();
  const pores = polish.g
    .sub(0.5)
    .mul(4.7)
    .add(polish.r.sub(0.867).mul(2.8))
    .add(slope.x.add(slope.y).mul(4.2))
    .clamp(-0.18, 0.54);
  const skin = saturation
    .sub(pores)
    .smoothstep(0.164, 0.747)
    .mul(saturation.smoothstep(0.034, 0.15));
  const fill = mix(saturation, skin, 0.63).toConst();
  const relief = polish.g.sub(0.5).mul(fill.mul(-0.82).add(1));
  const mip = float(4.36)
    .add(relief.mul(1.9))
    .sub(fill.mul(fill.mul(0.68).add(0.32)).mul(3.8))
    .add(screenSize.y.div(1080).log2())
    .max(0.55);
  return {
    geometry,
    trace,
    onDeck,
    lift,
    bias: onDeck.mul(glass ? mix(mip, glass.blur, glass.pane) : mip),
    opacity(water: T.Node<'float'>, cosine: T.Node<'float'>) {
      const attenuation = onDeck.oneMinus().mul(water);
      return glass ? attenuation.add(glass.opacity(cosine)) : attenuation;
    },
    setup(mesh: T.Mesh, target: T.Object3D) {
      target.position.z = height;
      const before = mesh.onBeforeRender;
      ctx.bag.add(() => {
        mesh.onBeforeRender = before;
        target.removeFromParent();
      });
      mesh.onBeforeRender = (_renderer, _scene, camera) => {
        mesh.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld));
        lift.value = height * T.MathUtils.smoothstep(eye.z, 0.01, 0.123);
        target.position.z = lift.value;
        target.updateMatrixWorld();
      };
    },
    coat(base: T.Node<'vec3'>, reflected: T.Node<'vec3'>, cosine: T.Node<'float'>) {
      const visible = lift.div(height).mul(cosine.smoothstep(0.0003, 0.016));
      const grazing = cosine.clamp().oneMinus();
      const fresnel = grazing
        .pow(5)
        .mul(glass ? 0.914 : 0.979)
        .add(glass ? 0.086 : 0.021);
      const sheen = fresnel.add(fresnel.oneMinus().mul(grazing.pow2()).mul(0.29));
      const film = fill.mul(visible);
      const stone = base.mul(film.mul(glass ? -0.27 : -0.078).add(1));
      const damp = mix(stone, reflected, film.mul(sheen));
      return glass ? mix(damp, glass.color(base, reflected, cosine), glass.pane) : damp;
    },
  };
}
