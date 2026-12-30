import * as T from 'three/webgpu';
import {
  atan,
  float,
  mix,
  modelViewMatrix,
  positionViewDirection,
  positionLocal,
  reflect,
  refract,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import {
  axis,
  bearing,
  bed,
  bore,
  corner,
  frame,
  porcelain,
  sector,
  wetFace,
  thickness,
  lip,
  pitch,
  polar,
  rubber,
  shoulder,
  titanium,
  type Parts,
  type Stock,
} from './shaft-parts';

const segments = 224;
const rim: Stock = ['alloy', 0x7f969b, 0.235, 0.77];
const gland: Stock = ['alloy', 0x132128, 0.57, 0.045];
const glazing: Stock = ['acrylic', 0xffffff, 0, 0];

function contour(delta: number) {
  return Array.from({ length: segments }, (_, i) => {
    const t = (i * Math.PI * 2) / segments;
    const u = Math.cos(t),
      v = Math.sin(t);
    const max = Math.max(Math.abs(u), Math.abs(v)),
      min = Math.min(Math.abs(u), Math.abs(v));
    if (delta > 1) return [(u * sector * 0.5 * bore) / max, (v * pitch * 0.5) / max] as const;
    const flat = frame - corner;
    const r = corner + delta;
    const s =
      min * (r + flat) < max * flat
        ? (r + flat) / max
        : (min + max) * flat + Math.sqrt(Math.max(0, r * r - (max - min) ** 2 * flat * flat));
    return [u * s, v * s] as const;
  });
}

const profiles = [
  [2, bore],
  [0.258, bore],
  [0.227, 8.981],
  [0.213, 8.943],
  [0.187, 8.902],
  [0.083, 8.902],
  [0.066, 8.913],
  [0.045, 8.928],
  [0.025, 9.012],
  [0.026, 9.017],
  [0.008, 9.021],
  [0, wetFace + 0.002],
  [0.013, wetFace + thickness - 0.035],
  [0.028, wetFace + thickness - 0.027],
  [0.019, wetFace + thickness],
] as const;
const loops = profiles.map(([delta, r]) => ({ r, path: contour(delta) }));

function band(b: Parts, a: number, y: number, paint: Stock, start: number, end: number) {
  const positions: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  for (let i = start; i <= end; i++) {
    const { r, path } = loops[i]!;
    for (let j = 0; j < segments; j++) {
      const [x, v] = path[j]!;
      positions.push(...polar(a + x / bore, r, y + v));
      uv.push(x, v);
      if (i === end) continue;
      const p = (i - start) * segments + j;
      const q = (i - start) * segments + ((j + 1) % segments);
      indices.push(p, q, p + segments, q, q + segments, p + segments);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  b.add(paint, g);
}

function aperture(b: Parts, a: number, y: number) {
  band(b, a, y, porcelain, 0, 1);
  band(b, a, y, gland, 1, 2);
  band(b, a, y, lip, 2, 4);
  band(b, a, y, titanium, 4, 5);
  band(b, a, y, rim, 5, 6);
  band(b, a, y, lip, 6, 7);
  band(b, a, y, titanium, 7, 9);
  band(b, a, y, rubber, 9, 11);
  band(b, a, y, gland, 11, 12);
  band(b, a, y, lip, 12, 14);
  for (const sign of [-1, 1]) {
    const knuckle = frame - corner + (corner + 0.131) * Math.SQRT1_2;
    for (const side of [-1, 1]) {
      const at = (r: number) => polar(a + (knuckle * sign) / bore, r, y + side * knuckle);
      b.pin(lip, at(8.907), at(8.891), 0.062, 14, 0.053);
      b.pin(gland, at(8.891), at(8.886), 0.037);
      b.pin(rim, at(8.886), at(8.863), 0.026, 6);
      b.pin(gland, at(8.863), at(8.862), 0.011, 6);
    }
    for (const n of [-1.27, -0.43, 0.43, 1.27]) {
      for (const [x, v] of [
        [n, sign * (frame + 0.132)],
        [sign * (frame + 0.132), n],
      ] as const) {
        const angle = a + x / bore;
        b.pin(gland, polar(angle, 8.906, y + v), polar(angle, 8.894, y + v), 0.033, 10);
        b.pin(rim, polar(angle, 8.895, y + v), polar(angle, 8.873, y + v), 0.022, 6);
      }
    }
  }
}

export function ports(b: Parts) {
  const start = Math.PI - bearing;
  b.arc(
    porcelain,
    [
      [bore, shoulder],
      [bore, bed],
    ],
    440,
    start + sector / 2,
    2 * Math.PI - sector,
  );
  b.arc(
    glazing,
    [
      [wetFace, shoulder],
      [wetFace, bed],
    ],
    64,
    start - sector / 2,
    sector,
  );
  for (let j = 0; j < 5; j++) aperture(b, bearing, shoulder - (j + 0.5) * pitch);
}

type V = T.Node<'vec3'>;

export function seals(p: V) {
  const angle = atan(p.x.add(0.00001), p.z.sub(axis).negate()).sub(bearing);
  const arc = angle.abs().mul(bore);
  const section = p.y.sub(shoulder).div(pitch).fract().sub(0.5).abs().mul(pitch);
  const q = vec2(arc, section).sub(frame - corner);
  const edge = float(corner).sub(q.max(0).length()).sub(q.x.max(q.y).min(0));
  return { edge, section };
}

function radialHit(origin: V, dir: V, radius: number, near = false) {
  const a = dir.xz.dot(dir.xz).max(0.000001);
  const b = origin.xz.dot(dir.xz);
  const delta = b
    .pow2()
    .sub(a.mul(origin.xz.dot(origin.xz).sub(radius * radius)))
    .max(0)
    .sqrt();
  return b
    .negate()
    .add(near ? delta.negate() : delta)
    .div(a)
    .max(0);
}

export function liningDistance(origin: V, ray: V) {
  const barrel = radialHit(origin, ray, bore);
  const base = origin.y.sub(bed).max(0).div(ray.y.negate().max(0.000001));
  const slope = ray.y.max(0.000001);
  const start = float(shoulder).sub(origin.y).max(0).div(slope);
  const stop = barrel.min(base);
  const travel = start.min(stop);
  const at = origin.xz.add(ray.xz.mul(travel));
  const taper = slope.mul(5.5 / 6);
  const a = ray.xz.dot(ray.xz).sub(taper.pow2());
  const b = at.dot(ray.xz).add(taper.mul(bore));
  const c = float(bore * bore)
    .sub(at.dot(at))
    .max(0);
  const root = b.pow2().add(a.mul(c)).max(0).sqrt().add(b);
  const rise = c.div(root.max(0.000001)).min(float(6).div(slope));
  return stop.min(travel.add(rise));
}

export function acrylicTrace() {
  const water = 1.333,
    resin = 1.49;
  const eye = vec4(positionViewDirection, 0).mul(modelViewMatrix).xyz.normalize();
  const origin = positionLocal.sub(vec3(0, 0, axis));
  const radial = (p: V) => vec3(p.x, 0, p.z).normalize();
  const inside = radial(origin).negate();
  const incoming = refract(eye.negate(), inside, water / resin).toVar();
  const outer = origin.add(incoming.mul(radialHit(origin, incoming, wetFace + thickness))).toVar();
  const axisOut = radial(outer);
  const incidence = axisOut.dot(incoming).clamp();
  const k = incidence
    .pow2()
    .oneMinus()
    .mul(resin * resin)
    .oneMinus();
  const spread = k.fwidth().mul(0.72).add(0.038);
  const span = k.add(spread).max(0);
  const outgoing = k
    .greaterThan(spread)
    .select(k, span.pow2().div(spread.mul(4)))
    .max(0)
    .sqrt();
  const s = incidence.mul(resin);
  const t = outgoing.mul(resin);
  const rs = s.sub(outgoing).div(s.add(outgoing).max(0.001)).pow2();
  const rp = incidence.sub(t).div(incidence.add(t).max(0.001)).pow2();
  const reflected = mix(float(1), rs.add(rp).mul(0.5), k.smoothstep(spread.negate(), spread));
  const back = reflect(incoming, axisOut);
  const inner = outer.add(back.mul(radialHit(outer, back, wetFace, true))).toVar();
  const ray = refract(back, radial(inner), resin / water).toVar();
  const near = inside.dot(eye).clamp().oneMinus().pow(5).mul(0.953).add(0.0031);
  const fresnel = reflected.oneMinus().mul(near.oneMinus()).oneMinus();
  const seat = seals(positionLocal).edge.smoothstep(0.002, 0.021);
  const inset = seals(inner.add(vec3(0, 0, axis))).edge;
  const alpha = fresnel.oneMinus().mul(0.968).mul(seat).oneMinus().clamp(0.002, 1);
  return { ray, inner, alpha, fresnel, seat, inset };
}
