import type { Surfaces } from './corona-finishes';
import { tau, tone } from './corona-geometry';
import { frame, loft, rail, slab, type Frame } from './corona-loft';

export function girder(
  s: Surfaces,
  place: Frame,
  x: number,
  bottom: number,
  top: number,
  length: number,
  bays: number,
) {
  const step = length / bays;
  const rise = top - bottom;
  const mid = (top + bottom) / 2;
  const diagonal = Math.hypot(step, rise);
  rail(s.alloy, 0x65727c, place, x, top, 0, 10, 5.5, length);
  rail(s.paint, 0xe2dfd4, place, x, bottom, 0, 11, 5, length);
  rail(s.alloy, 0xad8052, place, x + 5, bottom + 2, 0, 2.7, 2.8, length);
  for (let i = 0; i <= bays; i++) {
    const z = step * i - length / 2;
    rail(s.alloy, 0x58636b, place, x, mid, z, 7, rise, 3.8);
    if (i % 3 === 0) {
      rail(s.paint, 0xd77535, place, x, bottom, z, 12, 6, 9);
      rail(s.lit, 0xffc375, place, x, bottom - 3, z, 6, 1.4, 3.4);
    }
    if (i === bays) continue;
    const dy = (i % 2 ? -rise : rise) / diagonal;
    const dz = step / diagonal;
    const brace: Frame = (a, b, c) =>
      place(x + a, mid + b * dz + c * dy, z + step / 2 + c * dz - b * dy);
    rail(s.paint, 0xcac9bf, brace, 0, 0, 0, 6, 4.5, diagonal);
  }
}

function conduit(s: Surfaces, place: Frame, x: number, y: number, radius: number, tint: number) {
  const steps = 12;
  const origin = place(x, y, 0);
  const radial = Array.from({ length: steps + 1 }, (_, i) => {
    const a = (tau * i) / steps;
    return place(x + Math.cos(a), y + Math.sin(a), 0)
      .sub(origin)
      .normalize();
  });
  let count = 0;
  const station = (z: number, r: number, colour: number, shade: number) => {
    const center = place(x, y, z);
    const c = tone(colour, shade);
    for (let i = 0; i <= steps; i++) {
      const n = radial[i]!;
      const id = s.alloy.vertex(center.clone().addScaledVector(n, r), n, c, z / 32, i / steps);
      if (count && i) s.alloy.quad(id - steps - 2, id - steps - 1, id - 1, id);
    }
    count++;
  };
  station(-159, radius, tint, 0.36);
  station(-143, radius, tint, 0.85);
  for (let i = -2; i <= 2; i++) {
    const z = i * 64.4;
    station(z - 9, radius, tint, 0.98);
    station(z - 4.1, radius, tint, 0.54);
    station(z - 3.8, radius + 0.49, 0x8b8d89, 0.95);
    station(z + 3.8, radius + 0.49, 0x919999, 0.95);
    station(z + 4.1, radius, tint, 0.54);
    station(z + 9, radius, tint, 0.98);
  }
  station(143, radius, tint, 0.85);
  station(159, radius, tint, 0.36);
}

function manifold(s: Surfaces, place: Frame) {
  loft(
    s.carbon,
    0x263340,
    [
      [-209, 0, 40, -16, -26],
      [-169, 0, 92, -18, -30],
      [172, 0, 92, -18, -30],
      [212, 0, 49, -18, -26],
    ],
    place,
    slab,
  );
  loft(
    s.ceramic,
    0xdbd8ce,
    [
      [-224, 0, 31, -16, -23],
      [-201, 0, 63, -21, -50],
      [-170, 0, 79, -17, -56],
      [-153, 0, 76, -18, -52],
    ],
    place,
    slab,
  );
  loft(
    s.ceramic,
    0xd2d2cc,
    [
      [152, 0, 83, -15, -56],
      [173, 0, 77, -17, -61],
      [201, 0, 70, -17, -47],
      [219, 0, 29, -15, -24],
    ],
    place,
    slab,
  );
  for (const side of [-1, 1]) {
    const x = side * 59;
    girder(s, place, x, -56, -29, 322, 10);
    conduit(s, place, side * 28, -40, 4.4, 0xbd935f);
    conduit(s, place, side * 39, -37, 2.87, 0x8a989e);
    conduit(s, place, side * 14, -41, 4.95, 0xc2c2ba);
    for (const end of [-1, 1]) {
      const sleeve: Frame = (dx, h, z) => place(x + end * dx, h, end * z);
      loft(
        s.ceramic,
        0xb6b6ac,
        [
          [143, 0, 7, -23, -59],
          [154, 0, 11, -21, -60.6],
          [169, 0, 12, -19, -58.6],
          [182, 0, 9, -19, -41],
        ],
        sleeve,
        slab,
      );
      rail(s.alloy, 0x697276, sleeve, 0, -43, 145, 16, 36, 2.2);
    }
    for (let i = -2; i <= 2; i++) {
      const z = i * 64.4;
      rail(s.paint, 0xaaa9a3, place, side * 32, -39, z, 48, 17, 4.7);
      rail(s.carbon, 0x35404a, place, side * 32, -47.5, z, 47, 2, 5.6);
      rail(s.alloy, 0x596269, place, side * 58, -57, z, 18, 7.7, 13);
    }
  }
  for (let i = -2; i <= 2; i++) {
    const z = i * 64.4;
    rail(s.paint, 0xc8c5b9, place, 0, -55, z, 117, 5, 8);
    rail(s.carbon, 0x2a3441, place, 0, -56, z, 27, 5.4, 11.3);
    if (i % 2 === 0) rail(s.lit, 0xffc68e, place, 0, -58.84, z, 9.2, 0.95, 2.7);
  }
}

export function trusses(s: Surfaces) {
  for (const side of [-1, 1]) {
    const angle = side * (Math.PI - 0.625);
    manifold(s, frame(1350 * Math.sin(angle), 0, 1350 * Math.cos(angle), angle));
  }
  manifold(s, frame(1140, 0, 740, 0.995));
}
