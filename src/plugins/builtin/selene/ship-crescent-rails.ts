import { Color, Quaternion } from 'three/webgpu';
import { type Yard, type V, pt, polar, iron, steel } from './ship-fabrication';
import { orbit } from './ship-district-kit';
import {
  beam,
  chalk,
  face,
  graphite,
  length,
  limestone,
  mouth,
  patch,
  point,
  reveal,
  seam,
  strip,
  titanium,
} from './ship-crescent';

const shoulder = Array.from({ length: 9 }, (_, k) => {
  const t = (k * Math.PI) / 16;
  return [reveal + 180 * Math.sin(t), -7 + 152 * (1 - Math.cos(t))] as const;
});

function roll(y: Yard, rim: number, side: number) {
  const flip = side === rim;
  const layer = (height: number, setback: number) => (s: number) =>
    point(s, rim * height, side * (beam(s) - setback));
  const slot = (height: number, lip: number) => (s: number) =>
    point(s, rim * height, side * (mouth(s) + lip));
  const cap = (
    sheet: Yard['alloy'],
    paint: number,
    a: (s: number) => V,
    b: (s: number) => V,
    shade = 1,
    tiles = 1,
  ) => strip(sheet, paint, -length, length, 96, a, b, flip, tiles, shade);
  cap(y.enamel, chalk, layer(791, -3), layer(reveal, -7));
  const facing = shoulder.map(([h, d]) => layer(h, d));
  facing.push(slot(1000, 65));
  const panel = new Color(0xf0eee6);
  const count = facing.length;
  for (let i = 0; i <= 96; i++) {
    const s = length * (i / 48 - 1);
    const section = facing.map((fn) => fn(s));
    for (let j = 0; j < count; j++) {
      const along = facing[j]!(s + 0.1).sub(facing[j]!(s - 0.1));
      const across = section[Math.min(count - 1, j + 1)]!.clone().sub(section[Math.max(0, j - 1)]!);
      const n = along.cross(across).normalize();
      if (flip) n.negate();
      const v = j === count - 1 ? 1 : (j / 8) * 0.478;
      const id = y.shield.vertex(section[j]!, n, panel, i / 6, v);
      if (!i || !j) continue;
      if (flip) y.shield.quad(id - count, id, id - 1, id - count - 1);
      else y.shield.quad(id - count - 1, id - 1, id, id - count);
    }
  }
  cap(y.enamel, chalk, slot(1000, 65), slot(994, 28));
  cap(y.alloy, limestone, slot(994, 28), slot(979, 9));
  cap(y.alloy, titanium, slot(979, 9), slot(955, 3), 0.55);
  cap(y.oxide, graphite, slot(955, 3), slot(856, -2), 0.35);
}

function races(y: Yard, rim: number) {
  const race = (s: number, u: number, h: number) => point(s, rim * h, u * mouth(s));
  const line = (u: number, h: number) => (s: number) => race(s, u, h);
  strip(y.oxide, seam, -length, length, 96, line(-1.02, 871), line(1.02, 871), rim < 0);
  const runs = rim > 0 ? 14 : 10;
  const interval = (2 * length) / runs;
  for (const sign of [-1, 1]) {
    strip(
      y.alloy,
      0x6c6e6a,
      -length,
      length,
      96,
      line(sign * 0.87, 875),
      line(sign * 0.94, 949),
      rim !== sign,
    );
    strip(
      y.alloy,
      0xb5b2a1,
      -length,
      length,
      96,
      line(sign * 0.94, 949),
      line(sign * 1.02, 951),
      rim !== sign,
    );
    for (let i = 0; i < runs; i++) {
      const a = -length + interval * i;
      const b = a + interval;
      const tube = (u: number, h: number) => (s: number) => race(s, sign * u, h);
      const shell = (h: number, u: number, v: number) =>
        strip(y.alloy, 0x53595a, a + 22, b - 22, 6, tube(u, h), tube(v, h), rim !== sign, 2);
      shell(895, 0.23, 0.73);
      for (const lane of [0.35, 0.65]) {
        const r = lane > 0.5 ? 18 : 12;
        const start = a + 23,
          end = b - 23;
        const at = tube(lane, 913);
        for (let j = 0; j < 4; j++) {
          const u = start + ((end - start) * j) / 4,
            v = start + ((end - start) * (j + 1)) / 4;
          y.alloy.bar(lane > 0.5 ? 0xa1a29e : 0xc28b4d, at(u), at(v), r, 8);
        }
        y.alloy.bar(iron, at(a - 27), at(a + 39), r + 8, 8);
      }
      for (const end of [-1, 1]) {
        const at = (edge: number, height: number) => (t: number) => {
          const ds = 0.19 * t * t + edge * (0.092 - 0.055 * Math.sin(t * Math.PI) + 0.013 * t);
          return race(
            (end === 1 ? a : b) + end * interval * ds,
            sign * 1.026 * t,
            height + 11 * t * t,
          );
        };
        const p = at(0, 972),
          q = at(1, 972),
          r = at(1, 931),
          u = at(0, 931);
        const flip = rim === sign * end;
        strip(y.enamel, limestone, 0, 1, 6, p, q, flip);
        strip(y.alloy, titanium, 0, 1, 6, q, r, flip, 1, 0.57);
        strip(y.oxide, graphite, 0, 1, 6, r, u, flip);
        strip(y.alloy, titanium, 0, 1, 6, u, p, flip);
      }
    }
  }
  for (let i = 0; i < runs; i++) {
    const s = -length + i * interval;
    strip(y.alloy, titanium, s, s + interval, 6, line(-0.083, 957), line(0.083, 957), rim < 0);
    const a = s / orbit;
    if (i) y.alloy.block(steel, race(s, 0, 925), 109, 85, 107, a);
  }
}

function fitting(
  y: Yard,
  tint: number,
  origin: V,
  axis: V,
  profile: Parameters<Yard['alloy']['revolve']>[1],
) {
  const skin = y.alloy;
  const offset = skin.p.length;
  skin.revolve(tint, profile, 16);
  const turn = new Quaternion().setFromUnitVectors(pt(0, 0, 1), axis.normalize());
  const p = pt(0, 0, 0);
  for (let i = offset; i < skin.p.length; i += 3) {
    p.fromArray(skin.p, i).applyQuaternion(turn).add(origin).toArray(skin.p, i);
    p.fromArray(skin.n, i).applyQuaternion(turn).toArray(skin.n, i);
  }
}

function endcap(y: Yard, tip: number) {
  const at = (h: number, z: number, advance: number) => {
    const p = point(length * tip, h, z);
    return p.add(polar((length * tip) / orbit, 0, 0, tip * advance));
  };
  const quarter = Array.from({ length: 6 }, (_, i) => {
    const h = (reveal * i) / 6;
    return [h, face(length, h) + 7] as const;
  });
  for (const [h, d] of shoulder) quarter.push([h, beam(length) - d]);
  quarter.push([1000, mouth(length) + 65]);
  const frame = (height: number, width: number, offset: number) => {
    const edge: V[] = [];
    for (const sign of [1, -1]) {
      for (const [h, z] of quarter) edge.push(at(sign * h * height, -sign * z * width, offset));
      for (let i = quarter.length - 1; i > 0; i--) {
        const [h, z] = quarter[i]!;
        edge.push(at(sign * h * height, sign * z * width, offset));
      }
    }
    return edge;
  };
  const link = (skin: Yard['alloy'], paint: number, a: V[], b: V[]) => {
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length;
      patch(skin, paint, a[i]!, a[j]!, b[j]!, b[i]!, tip > 0);
    }
  };
  const border = frame(1, 1, 0),
    lip = frame(0.964, 0.968, 27);
  const opening = frame(0.844, 0.808, 35),
    seal = frame(0.766, 0.728, 6);
  link(y.enamel, chalk, border, lip);
  link(y.enamel, limestone, lip, opening);
  link(y.alloy, titanium, opening, seal);
  const center = at(0, 0, 6);
  for (let i = 0; i < seal.length; i++) {
    patch(y.oxide, graphite, center, seal[i]!, seal[(i + 1) % seal.length]!, center, tip > 0);
  }
  for (const sign of [-1, 1]) {
    const w = mouth(length) + 65;
    patch(
      y.alloy,
      titanium,
      at(sign * 1000, w, 0),
      at(sign * 1000, -w, 0),
      at(sign * 850, -w, -94),
      at(sign * 850, w, -94),
      sign === tip,
    );
    const rail = (h: number, z: number, r: number) => at(h, sign * z, r);
    for (const z of [85, 318]) {
      y.alloy.bar(z === 85 ? steel : titanium, rail(-699, z, 48), rail(699, z, 48), 33, 10);
      for (const h of [-535, 0, 535]) {
        y.alloy.bar(iron, rail(h - 39, z, 48), rail(h + 39, z, 48), 45, 10);
      }
    }
    const bracket = (h: number, z: number, r: number) => at(sign * h, z, r);
    const pad = (h: number, z: number, r: number) => [
      bracket(h, -z, r),
      bracket(h, z, r),
      bracket(h + 122, z, r),
      bracket(h + 122, -z, r),
    ];
    const base = pad(600, 416, 0),
      top = pad(604, 384, 110);
    if (sign > 0) {
      base.reverse();
      top.reverse();
    }
    link(y.alloy, titanium, base, top);
    patch(y.alloy, steel, top[0]!, top[1]!, top[2]!, top[3]!, tip > 0);
    y.alloy.bar(limestone, at(sign * 274, -358, 84), at(sign * 274, 358, 84), 23, 10);
    for (const z of [-358, 358]) {
      const root = at(sign * 274, z, 0);
      const normal = at(sign * 274, z, 1).sub(root);
      fitting(y, titanium, root, normal, [
        [0, 67, 0.5],
        [24, 67],
        [32, 54],
        [98, 54],
        [108, 41],
        [108, 33],
        [96, 26, 0.34],
        [96, 0, 0.29],
      ]);
      fitting(y, steel, root, normal, [
        [33, 51],
        [37, 57],
        [46, 57],
        [49, 52],
      ]);
    }
  }
  for (const h of [-314, 314]) {
    const hub = at(h, 0, 0),
      axis = at(h, 0, 1).sub(hub);
    fitting(y, iron, hub, axis, [
      [2, 146, 0.38],
      [41, 146],
      [54, 136],
      [54, 108, 0.41],
    ]);
    fitting(y, 0xb69a6c, hub, axis, [
      [92, 111],
      [96, 117],
      [107, 117],
      [110, 104],
    ]);
    fitting(y, 0x596469, hub, axis, [
      [0, 115, 0.38],
      [94, 115],
      [134, 92],
      [163, 92],
    ]);
    fitting(y, steel, hub, axis, [
      [154, 88, 0.61],
      [158, 104],
      [182, 104],
      [191, 95],
      [191, 88, 0.54],
    ]);
    fitting(y, titanium, hub, axis, [
      [186, 88, 0.5],
      [198, 92],
      [209, 87],
      [209, 78],
      [196, 72, 0.3],
    ]);
    fitting(y, 0x383d41, hub, axis, [
      [201, 77, 0.55],
      [194, 66, 0.35],
      [146, 45, 0.36],
      [138, 41, 0.1],
      [138, 0, 0.08],
    ]);
  }
}

export function rails(y: Yard) {
  for (const side of [-1, 1]) {
    roll(y, side, 1);
    roll(y, side, -1);
    races(y, side);
    endcap(y, side);
  }
}
