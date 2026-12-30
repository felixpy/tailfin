import {
  atan,
  Break,
  clamp,
  dFdx,
  dFdy,
  dot,
  float,
  floor,
  fract,
  If,
  int,
  length,
  log,
  Loop,
  max,
  min,
  mix,
  mod,
  texture,
  uniformArray,
  uniformTexture,
  vec2,
  vec4,
} from 'three/tsl';
import * as T from 'three/webgpu';
import { TILE_PX } from '@/world/world-constants';
import type { Direction, Scalar } from './orbital-field';
import {
  createOrbitPages,
  LAYER_STRIDE,
  DAY_LEVELS,
  LEVELS,
  NIGHT_ZOOM,
  MAX_FOOTPRINT,
  MAX_ZOOM,
  MIN_ZOOM,
  SLOT_SIDE,
} from './orbital-pages';

const stride = 2 ** MAX_ZOOM;
const slots = SLOT_SIDE ** 2;
const nightSide = 2 ** NIGHT_ZOOM;

export function createOrbitalImagery() {
  const pages = createOrbitPages();
  const entries = uniformArray<'vec4'>(pages.table, 'vec4');
  const empty = new T.DataArrayTexture(new Uint8Array(4), 1, 1, 1);
  const atlas = uniformTexture(empty);

  function sample(p: Direction, elevation: Scalar) {
    const unlit = elevation.lessThan(0).toConst();
    const north = clamp(p.y, float(-0.99999), float(0.99999)).toConst();
    const u = atan(p.x, dot(p.xz, p.xz).lessThan(1e-9).select(float(1), p.z))
      .div(2 * Math.PI)
      .add(0.5);
    const v = log(north.add(1).div(north.oneMinus()))
      .div(-4 * Math.PI)
      .add(0.5);
    const coord = vec2(fract(u), v).toConst();
    const scale = float(1 / (2 * Math.PI))
      .div(max(float(1e-6), dot(p.xz, p.xz)))
      .toConst();
    const derivative = (d: Direction) =>
      vec2(p.z.mul(d.x).sub(p.x.mul(d.z)), d.y.negate())
        .mul(scale)
        .toConst();
    const dx = derivative(dFdx(p));
    const dy = derivative(dFdy(p));
    const x = length(dx).toConst(),
      y = length(dy).toConst();
    const axis = x.greaterThan(y).select(dx, dy).toConst();
    const pixel = max(min(x, y), max(x, y).mul(0.25)).mul(TILE_PX).toConst();
    const rgba = vec4(0).toVar();
    const remaining = float(1).toVar();
    If(coord.y.greaterThan(0).and(coord.y.lessThan(1)), () => {
      const count = unlit.select(float(nightSide), float(stride)).toVar();
      const start = unlit.select(int(LEVELS - 1), int(DAY_LEVELS - 1)).toConst();
      Loop(DAY_LEVELS, ({ i }) => {
        If(count.lessThan(2 ** MIN_ZOOM), () => {
          Break();
        });
        const st = coord.mul(count).toConst();
        const tile = floor(st).toConst();
        const slot = dot(mod(tile, vec2(SLOT_SIDE)), vec2(1, SLOT_SIDE));
        const index = int(slot).add(start.sub(i).mul(slots));
        const page = entries.element(index).toConst();
        const tag = dot(tile, vec2(1, stride)).add(1);
        const coverage = pixel.mul(count).toConst();
        If(page.x.equal(tag).and(coverage.lessThan(MAX_FOOTPRINT)), () => {
          const uv = fract(st).toConst();
          const edges = mod(floor(vec4(page.w).div(vec4(1, 32, 1024, 32768))), vec4(32)).div(31);
          const margin = vec4(uv, uv.oneMinus()).smoothstep(0, 0.19);
          const edge = mix(min(edges, vec4(page.z)), vec4(page.z), margin).toConst();
          const diagonals = mod(
            floor(vec4(page.y).div(vec4(1, 16, 256, 4096).mul(LAYER_STRIDE))),
            vec4(16),
          ).div(15);
          const corner = mix(
            min(diagonals, vec4(page.z)),
            vec4(page.z),
            max(margin.xzxz, margin.yyww),
          );
          const fade = min(edge, corner);
          const ready = min(min(fade.x, fade.z), min(fade.y, fade.w));
          const layer = int(mod(page.y, float(LAYER_STRIDE)));
          const weight = coverage
            .smoothstep(1.15, MAX_FOOTPRINT)
            .oneMinus()
            .mul(ready)
            .mul(remaining)
            .toConst();
          const offset = axis.mul(count).mul(0.25);
          const a = texture(atlas, uv.add(offset)).depth(layer).level(float(0));
          const b = texture(atlas, uv.sub(offset)).depth(layer).level(float(0));
          rgba.addAssign(a.add(b).mul(weight.mul(0.5)));
          remaining.subAssign(weight);
          If(remaining.lessThan(0.0005), () => {
            Break();
          });
        });
        count.mulAssign(0.5);
      });
    });
    return {
      color: rgba.div(max(float(0.0001), remaining.oneMinus())).toConst(),
      weight: remaining.oneMinus().toConst(),
    };
  }

  return {
    sample,
    pages,
    bind(map?: T.DataArrayTexture) {
      atlas.value = map ?? empty;
    },
  };
}

export type OrbitalImagery = ReturnType<typeof createOrbitalImagery>;
