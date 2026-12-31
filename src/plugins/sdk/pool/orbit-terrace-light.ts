import type { Node } from 'three/webgpu';
import { float, Fn, If, vec3 } from 'three/tsl';
import { barShelf } from './irradiance-sources';
import { terrace } from './orbit-terrace-plan';

type V = Node<'vec3'>;
type F = Node<'float'>;

export const cardLamp = [-9.51, 3.421, 5.703] as const;
export const cardTable = 1.816;
export const readerTable = 1.612;
export const galleyStrip = [-12.411, 3.3285, 6.127, 4.149] as const;
export const shelfStrip = [-12.596, 3.572, -2.705, 2.965] as const;
export const lowShelfStrip = [-12.615, 2.46, -2.705, 2.965] as const;
export const readingStrip = [-12.515, 3.572, -6.051, 2.663] as const;
export const boothLamp = [-8.538, 9.219, -4.9005] as const;
export const barLamps = [-8.908, 9.326, 1.936, 4.724, 7.441] as const;
export const brewLamp = [-12.295, 2.367, galleyStrip[2] - 0.77, 0.207] as const;

function down(p: V, n: V, source: V, radius: number, flux: number) {
  const d = source.sub(p);
  const distance = d.dot(d).add(radius * radius);
  const l = d.div(distance.sqrt());
  const mask = l.y.smoothstep(0.3, 0.84).mul(d.y.smoothstep(0, 0.089));
  return n.dot(l).max(0).mul(mask).mul(flux).div(distance);
}

function strip(p: V, n: V, [x, y, z, length]: readonly [number, number, number, number]) {
  const along = float(z).sub(p.z);
  const run = length / 2;
  const d = vec3(float(x).sub(p.x), float(y).sub(p.y), along.sub(along.clamp(-run, run)));
  const distance = d.dot(d).add(0.034);
  const incidence = n.dot(d).max(0).mul(d.y.max(0)).div(distance);
  const reach = float(run + 0.15)
    .sub(along.abs())
    .smoothstep(-0.12, 0.29);
  const guard = p.x.smoothstep(x + 0.021, x + 1.12).oneMinus();
  return incidence.mul(reach).mul(guard).mul(0.536).div(distance.sqrt().add(0.3));
}

function gallerySpots(p: V, n: V) {
  const upper = p.y.greaterThan(3.67);
  const y = upper.select(float(3.68 + 1.442), float(1.442));
  const side = p.z.lessThan(-0.558).select(float(-3.38), float(2.264));
  const main = p.z.div(2.608).round().clamp(-1, 1).mul(2.608);
  const source = vec3(6.587, y, upper.select(side, main));
  const d = source.sub(p);
  const dsq = d.dot(d).add(0.011);
  const l = d.div(dsq.sqrt());
  const beam = l.dot(vec3(0.406, 0.914, 0)).smoothstep(0.43, 0.948);
  const direct = n.dot(l).max(0).mul(beam).mul(0.378).div(dsq).mul(d.y.smoothstep(0, 0.15));
  const sourceX = upper.select(float(5.667), float(6.933));
  const height = upper.select(float(6.63), float(3.152));
  const reach = height.sub(p.y);
  const line = vec3(sourceX.sub(p.x), reach, 0);
  const falloff = line.dot(line).add(0.792);
  const wash = n.dot(line).max(0).mul(reach.max(0)).div(falloff).div(falloff.sqrt());
  const wrap = n
    .dot(vec3(-0.871, 0.49, 0))
    .max(0)
    .mul(0.142);
  const bay = upper.select(float(8.958), float(2.88)).sub(p.z.abs()).smoothstep(-0.22, 0.545);
  const cutoff = reach.smoothstep(0.21, 1.89).mul(p.x.smoothstep(5.22, 6.183));
  const floor = upper.select(p.y.sub(3.68), p.y).smoothstep(0.049, 0.338);
  const spill = wash.mul(0.432).add(wrap).mul(bay).mul(cutoff).mul(floor);
  return direct.mul(p.x.smoothstep(4.85, 5.567)).add(spill);
}

function salon(p: V, n: V) {
  const [x, y, a, b, c] = barLamps;
  const booth = down(p, n, vec3(...boothLamp), 0.409, 1.231);
  const lamp = (z: number) => down(p, n, vec3(x, y, z), 0.293, 0.852);
  const pendants = lamp(a).add(lamp(b)).add(lamp(c));
  const { x: rear, z, length, upper, lower } = barShelf;
  const shelf = p.y
    .lessThan(lower + 0.052)
    .select(strip(p, n, [rear, lower, z, length]), strip(p, n, [rear, upper, z, length]));
  const task = shelf.mul(p.y.smoothstep(8.38, 8.565)).mul(0.764);
  const seated = p.z.lessThan(-0.572);
  const side = p.x.add(7.49).div(2.74);
  const window = n
    .dot(vec3(0.719, 0.695, 0))
    .max(0)
    .mul(0.248)
    .add(0.067);
  const transmission = window.div(side.pow2().add(1)).mul(p.y.sub(6.93).smoothstep(0, 0.516));
  const wall = p.x.add(8.636).pow2().add(p.y.sub(8.061).pow2()).add(1.784);
  const bounce = n.y.negate().mul(0.27).add(0.281).div(wall);
  const reflection = bounce.mul(p.y.smoothstep(7.986, 8.236));
  const received = seated.select(booth, pendants.add(task));
  return received.add(reflection).add(transmission).mul(p.x.smoothstep(-7.99, -7.581).oneMinus());
}

function seating(p: V, n: V) {
  const reading = p.z.lessThan(0);
  const tabletop = reading.select(
    vec3(-8.45, readerTable, -6.02),
    vec3(cardLamp[0], cardTable, cardLamp[2]),
  );
  const d = tabletop.sub(p);
  const dsq = d.dot(d).add(1.1);
  const returnLight = n.dot(d).div(dsq.sqrt()).max(0).mul(0.356).add(0.124).div(dsq);
  const wall = n
    .dot(vec3(0.58, 0.793, -0.187))
    .max(0)
    .mul(0.105);
  return returnLight
    .add(wall)
    .mul(p.y.smoothstep(1.108, 1.495))
    .mul(p.y.smoothstep(2.65, 3.92).oneMinus());
}

function brewer(p: V, n: V) {
  const [x, y, z, offset] = brewLamp;
  const side = p.z.lessThan(z).select(float(z - offset), float(z + offset));
  const source = vec3(x, y, side);
  const d = source.sub(p);
  const dsq = d.dot(d).add(0.003);
  const l = d.div(dsq.sqrt());
  const beam = l.dot(vec3(0.46, 0.888, 0)).smoothstep(0.44, 0.91);
  return n.dot(l).max(0).mul(beam).mul(0.048).div(dsq).mul(p.y.smoothstep(2.013, 2.05));
}

function nosing(p: V, n: V) {
  const { first, going, rise, left, right } = terrace;
  const slot = float(first).sub(p.x).div(going).ceil().clamp(0, 5);
  const z = p.z.lessThan((left + right) * 0.5).select(float(left + 0.139), float(right - 0.139));
  const lens = vec3(float(first - 0.01).sub(slot.mul(going)), slot.add(1).mul(rise).sub(0.072), z);
  const d = lens.sub(p);
  const zGap = d.z.abs().sub(0.078).max(0);
  const dsq = d.x.pow2().add(d.y.pow2()).add(zGap.pow2());
  const front = d.x.smoothstep(-0.03, 0).oneMinus();
  const cast = n.dot(d).max(0).div(d.dot(d).add(0.0026).sqrt());
  return cast.mul(front).mul(d.y.smoothstep(0, 0.068)).mul(0.0037).div(dsq.add(0.008));
}

export function terraceLight(p: V, n: V) {
  return Fn(() => {
    const light: F = float(0).toVar();
    If(p.x.lessThan(-4.24).and(p.y.lessThan(10.75)), () => {
      If(p.x.greaterThan(-7.24).and(p.y.lessThan(1.09)), () => {
        light.assign(nosing(p, n));
      })
        .ElseIf(p.y.lessThan(4.1).and(p.y.greaterThan(0.96)), () => {
          const chess = down(p, n, vec3(...cardLamp), 0.299, 0.867);
          const chair = down(p, n, vec3(-9.723, 2.584, -5.995), 0.091, 0.362);
          const bar = strip(p, n, galleyStrip);
          const low = strip(p, n, lowShelfStrip).mul(0.7);
          const rack = p.y.lessThan(2.482).select(low, strip(p, n, shelfStrip));
          const reader = strip(p, n, readingStrip);
          const mask = p.x.smoothstep(-8, -7.07).oneMinus().mul(p.y.smoothstep(0.96, 1.08));
          light.assign(
            chess
              .add(chair)
              .add(bar)
              .add(rack)
              .add(reader)
              .add(brewer(p, n))
              .add(seating(p, n))
              .mul(mask),
          );
        })
        .ElseIf(p.y.greaterThan(6.928).and(p.x.lessThan(-7.58)), () => {
          light.assign(salon(p, n));
        });
    }).ElseIf(p.x.greaterThan(4.85).and(p.y.greaterThan(0)).and(p.y.lessThan(6.63)), () => {
      light.assign(gallerySpots(p, n));
    });
    return vec3(1, 0.758, 0.506).mul(light);
  })();
}
