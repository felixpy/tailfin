import {
  Fn,
  If,
  cross,
  dot,
  float,
  getViewPosition,
  max,
  mix,
  normalize,
  screenSize,
  screenUV,
  uniform,
  vec2,
  vec4,
} from 'three/tsl';
import { Vector4, type Node, type PerspectiveCamera, type TextureNode } from 'three/webgpu';
import type { WaterVolume } from './water-volume';

type V = Node<'vec3'>;
type U = Node<'vec2'>;

const pattern = Array.from({ length: 18 }, (_, i) => {
  const phase = (Math.PI * 2 * i) / 6 + Math.floor(i / 6) * 0.52;
  const radius = [0.086, 0.32, 0.77][Math.floor(i / 6)]!;
  return [Math.cos(phase) * radius, Math.sin(phase) * radius] as const;
});

export function contactPlane(out: Vector4, volume?: WaterVolume) {
  if (!volume) return out.set(0, 0, 0, 1);
  const m = volume.viewToWater.elements;
  return out.set(m[1], m[4], m[7], volume.eye.y);
}

export function createContactShadow(camera: PerspectiveCamera, depth: TextureNode) {
  const inverse = uniform(camera.projectionMatrixInverse);
  const enabled = uniform(0);
  const plane = uniform(new Vector4(0, 0, 0, 1));
  const quality = uniform(1);
  const at = (uv: U) => getViewPosition(uv, depth.sample(uv).level(float(0)).r, inverse).toConst();
  const obscurance = (p: V) => {
    const stride = vec2(1).div(screenSize).toConst();
    const tangent = (x: number, y: number) => {
      const step = stride.mul(vec2(x, y));
      const a = at(screenUV.add(step)).sub(p).toConst();
      const b = p.sub(at(screenUV.sub(step))).toConst();
      return a.z.abs().lessThan(b.z.abs()).select(a, b).toConst();
    };
    const n = normalize(cross(tangent(1, 0), tangent(0, -1))).toConst();
    const metres = p.z
      .negate()
      .mul(inverse.mul(vec4(0, 1, 0, 0)).y)
      .mul(2)
      .div(screenSize.y)
      .toConst();
    const radius = float(0.185).div(max(metres, 0.00001)).clamp(5, 56).toConst();
    const range = radius.mul(metres).max(0.021).toConst();
    const sum = float(0).toVar();
    const taps = (start: number, end: number) => {
      for (const [x, y] of pattern.slice(start, end)) {
        const offset = vec2(x, y).mul(radius).round().mul(stride).toConst();
        const sampleUV = vec2(screenUV)
          .add(offset)
          .max(stride.mul(0.5))
          .min(stride.mul(0.5).oneMinus());
        const v = at(sampleUV).sub(p).toConst();
        const d = dot(v, v).max(1e-10).sqrt().toConst();
        const above = dot(n, v).div(d).sub(0.083).max(0);
        const reach = d.div(range).smoothstep(0.26, 1.28).oneMinus();
        sum.addAssign(above.mul(reach));
      }
    };
    taps(0, 12);
    If(quality.greaterThan(0), () => taps(12, 18));
    return sum
      .div(mix(12, 18, quality))
      .mul(mix(1.42, 1.88, quality))
      .min(0.46);
  };
  return {
    set(active: boolean, full: boolean, water?: WaterVolume) {
      contactPlane(plane.value, water);
      enabled.value = active ? 1 : 0;
      quality.value = full ? 1 : 0;
    },
    apply(color: Node<'vec4'>, waterline: Node<'float'>) {
      return Fn(() => {
        const visibility = float(1).toVar();
        If(enabled.greaterThan(0), () => {
          const p = at(screenUV);
          const clearance = dot(plane, vec4(p, 1))
            .mul(waterline.smoothstep(-0.002, 0.002).mul(2).sub(1))
            .toConst();
          If(p.z.lessThan(-0.03).and(p.z.greaterThan(-10)).and(clearance.greaterThan(0)), () => {
            const fade = p.z
              .negate()
              .smoothstep(5, 10)
              .oneMinus()
              .mul(clearance.smoothstep(0, 0.055));
            visibility.subAssign(obscurance(p).mul(fade));
          });
        });
        return vec4(color.rgb.mul(visibility), color.a);
      })();
    },
  };
}
