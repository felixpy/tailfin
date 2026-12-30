import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RedFormat,
  RepeatWrapping,
} from 'three/webgpu';
import { atan, float, mix, positionLocal, select, texture, uv, vec2, vec3 } from 'three/tsl';
import { pressureGlass } from '@/plugins/sdk/pressure-glass';
import { promenade } from './promenade-layout';
import { promenadeDay } from './promenade-envelope-finish';
import { lightVector } from './promenade-envelope-light';
import { reflectedWall } from './promenade-fixtures';
import type { ShipContext } from './spec';

function residue(ctx: ShipContext) {
  const w = 384,
    h = 192;
  const data = new Uint8ClampedArray(w * h);
  let seed = 173;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let j = 0; j < 4; j++) {
    const a = 10 + random() * 310;
    const b = 22 + random() * 142;
    for (let i = 0; i < 4; i++) {
      const x = a + 5.2 * i,
        y = b + 9 * Math.cos(0.83 * i - 0.95);
      const gain = 31 + 107 * random();
      for (let dy = -9; dy <= 9; dy++)
        for (let dx = -6; dx <= 6; dx++) {
          const along = dx + dy * 0.32;
          const d = (along / 2.7) ** 2 + (dy / 5.1) ** 2;
          const k = Math.round(y + dy) * w + Math.round(x + dx);
          data[k] = data[k]! + gain * Math.exp(-d * 1.2) * (0.42 + random());
        }
    }
  }
  const streak = Float32Array.from({ length: h }, random);
  const edge = (r: number) =>
    Math.abs(r) >= 14 ? 0 : (1 - Math.abs(r) / 14) * (0.12 + 0.88 * streak[Math.round(r + 19)]!);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const dx = x - 179;
      const arc = Math.hypot(dx * 0.89, y - 233) - 149;
      const overlap = Math.hypot(dx - 18, y - 251) - 118;
      const pressure = Math.min(1, Math.max(0, (156 - Math.abs(dx)) / 43));
      const film = (edge(arc) + 0.53 * edge(overlap)) * pressure;
      data[i] = data[i]! + film * 46 + random() ** 64 * 23;
    }
  const map = ctx.bag.track(new DataTexture(new Uint8Array(data.buffer), w, h, RedFormat));
  map.name = 'Nadir · laminate microhaze';
  map.wrapS = map.wrapT = RepeatWrapping;
  map.generateMipmaps = true;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.needsUpdate = true;
  const p = positionLocal;
  const angle = atan(p.x, p.z.negate());
  const level = p.y.sub(promenade.floor);
  const belt = level.sub(1.437).abs().smoothstep(0.18, 0.468).oneMinus();
  const mark = texture(
    map,
    vec2(angle.mul(372 / (Math.PI * 2)), level.mul(1.04).add(angle.mul(18).sin().mul(0.173))),
  ).r;
  const reach = angle.mul(39).sin().add(angle.mul(28).cos().mul(0.64));
  return mark.mul(belt).mul(reach.smoothstep(-0.117, 0.932));
}

export function galleryGlazing(ctx: ShipContext) {
  const { floor, ceiling, inside, outside } = promenade;
  const day = promenadeDay(ctx);
  const film = residue(ctx);
  const sun = lightVector(ctx);
  return pressureGlass(ctx, {
    name: 'Nadir · curved gallery laminate',
    thickness: 0.056,
    normal: select(
      positionLocal.y.greaterThan(ceiling),
      vec3(0, -1, 0),
      vec3(positionLocal.x, 0, positionLocal.z).negate().normalize(),
    ),
    room: { min: [-outside, floor, -outside], max: [outside, ceiling, outside] },
    edge: uv().x.min(uv().y),
    reflection(ray, at, blur) {
      const xy = ray.xz;
      const a = xy.dot(xy).max(0.00001);
      const b = at.xz.dot(xy);
      const c = at.xz.dot(at.xz);
      const d = b.pow2().sub(c.sub(inside * inside).mul(a));
      const through = b
        .pow2()
        .sub(c.sub(outside * outside).mul(a))
        .max(0)
        .sqrt();
      const wall = d.greaterThan(0).and(b.lessThan(0));
      const far = select(wall, d.max(0).sqrt().negate(), through).sub(b).div(a);
      const above = ray.y.greaterThan(0);
      const deck = select(above, float(ceiling), float(floor))
        .sub(at.y)
        .abs()
        .div(ray.y.abs().max(0.0001));
      const run = far.min(deck).max(0.001);
      const hit = at.add(ray.mul(run));
      const r = hit.xz.length();
      const h = hit.y.sub(floor);
      const frost = blur.mul(run).add(0.012);
      const { light: lamps, veneer } = reflectedWall(ctx, hit, h, frost);
      const side = mix(
        vec3(0.062, 0.054, 0.051),
        vec3(0.23, 0.196, 0.158),
        h.smoothstep(0, 3.65),
      ).mul(mix(vec3(1), vec3(0.82, 0.54, 0.32), veneer));
      const light = mix(
        vec3(0.095, 0.081, 0.068),
        vec3(0.294, 0.266, 0.237),
        r.smoothstep(90.7, 91.15),
      );
      const horizontal = select(above, vec3(0.319, 0.287, 0.256), light);
      const beyond = vec3(0.116, 0.153, 0.19).mul(day.mul(0.7).add(0.038));
      const cabin = deck.sub(far).smoothstep(frost.mul(-4), frost.mul(4));
      const room = mix(horizontal, select(wall, side, beyond), cabin);
      const edge = r
        .sub(inside + 0.59)
        .pow2()
        .add(h.sub(4.93).pow2());
      const cove = float(0.014).div(edge.add(0.047).add(frost.pow2()));
      const base = room.mul(mix(vec3(0.38, 0.295, 0.18), vec3(0.66, 0.69, 0.76), day));
      const reflected = base
        .add(vec3(1, 0.656, 0.316).mul(cove))
        .add(lamps.mul(cabin).mul(select(wall, 1, 0)));
      const normal = vec3(at.x, 0, at.z).normalize();
      const look = ray.sub(normal.mul(normal.dot(ray).mul(2)));
      const lightAxis = look.dot(sun).clamp().pow(17).mul(day);
      const wipe = vec3(0.408, 0.419, 0.438)
        .mul(day.mul(0.8).add(0.2))
        .add(vec3(3.67, 2.586, 1.409).mul(lightAxis));
      return reflected.add(wipe.mul(film));
    },
  });
}
