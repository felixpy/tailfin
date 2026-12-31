import { alcove, interiorDeck, joinery, privacyScreen, salonWall } from './nadir-salon';
import type { Vector3 } from 'three/webgpu';
import type { Frame } from './nadir-frame';
import { seat, table } from './nadir-fittings';

type Position = (u: number, offset: number, rise: number) => Vector3;
type Finish = Parameters<Frame['ribbon']>[0];

export function observation(frame: Frame, at: Position, h: number, bays: number, decks: number) {
  const p = frame.paint;
  const pitch = (h - 2) / decks;
  const wrap = (m: Finish, profile: [number, number][], tint?: number[]) => {
    frame.ribbon(
      m,
      profile.map(([r, y]) => Array.from({ length: bays + 1 }, (_, i) => at(i / bays, r, y))),
      tint,
    );
  };
  wrap(
    p.iron,
    [
      [-8.6, 1],
      [-8.6, h],
    ],
    [0.2, 0.52],
  );
  for (let level = 0; level < decks; level++) {
    const floor = 1 + level * pitch;
    const lip = level === 0 ? 8.96 : level % 2 ? 1.21 : 3.67;
    if (level !== 0) {
      wrap(
        p.ivory,
        [
          [-8.8, floor - 0.43],
          [lip - 0.18, floor - 0.43],
          [lip, floor - 0.29],
          [lip, floor],
          [0, floor],
        ],
        [0.23, 0.63, 0.91, 0.88, 0.32],
      );
    }
    if (lip < 2) continue;
    wrap(p.iron, [
      [lip, floor - 0.04],
      [lip, floor + 0.21],
      [lip - 0.29, floor + 0.21],
      [lip - 0.29, floor],
    ]);
    wrap(p.glazing, [
      [lip - 0.14, floor + 0.21],
      [lip - 0.14, floor + 1.1],
    ]);
    wrap(p.silver, [
      [lip - 0.06, floor + 1.05],
      [lip - 0.06, floor + 1.145],
      [lip - 0.23, floor + 1.15],
    ]);
  }
  for (let i = 0; i < bays; i++) {
    const u = i / bays;
    const edge = (x: number, r: number, y: number) => at(u + x / bays, r, y);
    const bay = (y: number, r: number, start = 0, end = 1) => [edge(start, r, y), edge(end, r, y)];
    const width = edge(0, 0, 1).distanceTo(edge(1, 0, 1));
    const windows = 2 * Math.ceil(width / 7.2);
    const service = i % 12 === 3;
    const depth = service ? 2.91 : -0.04;
    const side = (y: number, x: number) => [edge(x, -8.7, y), edge(x, depth, y)];
    for (const x of [0, 1]) {
      const reveals = (rise: number) => (x === 0 ? side(rise, x).toReversed() : side(rise, x));
      for (let level = 0; level < decks; level++) {
        const floor = 1 + level * pitch;
        salonWall(frame, reveals(floor), reveals(floor + pitch), 3 + 4 * ((level + i) % 3), 0.236);
      }
    }
    if (service) {
      frame.ribbon(p.dark, [bay(1, depth), bay(h, depth)]);
      for (let level = 0; level < decks; level++) {
        const y = 1 + level * pitch;
        interiorDeck(frame, bay(y, 0), bay(y, -8.8), width, 0, 0.44);
        const panel = (rise: number, r: number, inset: number) => [
          edge(inset, depth, y + rise),
          ...bay(y + rise, r, inset, 1 - inset),
          edge(1 - inset, depth, y + rise),
        ];
        frame.ribbon(p.slate, [
          panel(0, 3.21, 0.13),
          panel(3.36, 3.21, 0.13),
          panel(3.55, 3.38, 0.05),
          panel(pitch, 3.38, 0.05),
        ]);
        frame.ribbon(p.warm, [bay(y + 3.02, 3.24, 0.38, 0.62), bay(y + 3.13, 3.24, 0.38, 0.62)]);
      }
      continue;
    }
    frame.ribbon(p.glazing, [bay(1, 0), bay(h, 0)], [1, 1], (_p, _n, k, j) => [
      width * (k - 0.5),
      -24 - j * (h - 1),
    ]);
    const base = edge(0, 0, 1);
    const axis = edge(1, 0, 1).sub(base).normalize();
    const face = base.clone().set(axis.z, 0, -axis.x);
    for (let j = 0; j < windows; j++) {
      const station = base
        .clone()
        .addScaledVector(axis, (width * j) / windows)
        .addScaledVector(face, 0.037);
      const w = j ? 0.052 : 0.14;
      const trim = (rise: number) =>
        [-w, w].map((x) =>
          station
            .clone()
            .addScaledVector(axis, x)
            .setY(station.y + rise),
        );
      frame.ribbon(j ? p.iron : p.ivory, [trim(0), trim(h - 1)]);
    }
    for (let level = 0; level < decks; level++) {
      const floor = 1 + level * pitch;
      const ceiling = floor + pitch - (level === decks - 1 ? 0 : 0.43);
      const code = (i * 11 + level * 13) % 31;
      const room = (y: number, r: number) => bay(y, r, 0.033, 0.967);
      const sleeping = code % 7 === 3;
      const strength = sleeping ? 0.246 : 0.481 + (code % 8) * 0.074;
      const light = code % 5 === 1 ? p.cool : p.warm;
      const x = code % 2 ? 0.7 : 0.3;
      const furnished = level > 0 && code % 4 !== 2;
      interiorDeck(
        frame,
        bay(floor, 0),
        bay(floor, -8.8),
        width,
        sleeping || furnished ? 0 : 1 - x,
        0.55 + strength * 0.64,
      );
      salonWall(
        frame,
        room(floor + 0.007, -7.94),
        room(ceiling - 0.53, -7.94),
        code,
        strength * 0.944,
      );
      frame.ribbon(
        light,
        [room(ceiling - 0.53, -7.94), room(ceiling - 0.22, -7.04), room(ceiling - 0.18, -5.73)],
        [strength * 0.29, strength, 0.14],
      );
      if (sleeping || (level > 0 && code % 5 !== 1)) {
        const length = sleeping ? 0.682 + 0.051 * (code % 4) : 0.115 + 0.047 * (code % 6);
        const start = code % 2 ? 0.978 - length : 0.022;
        const screen = (y: number) => bay(y, -0.451, start, start + length);
        privacyScreen(
          frame,
          screen(floor + 0.047),
          screen(ceiling - 0.06),
          i * 3 + level * 7,
          sleeping ? 0.25 : 0.514,
        );
      }
      if (sleeping) continue;
      frame.ribbon(light, [room(ceiling - 0.14, -1.45), room(ceiling - 0.14, -1.71)], [0.95, 0.68]);
      const jamb = 0.94 / width;
      frame.ribbon(
        p.iron,
        [floor, ceiling].map((y) => [
          edge(x - jamb, -8.64, y),
          ...bay(y, -6.48, x - jamb, x + jamb),
          edge(x + jamb, -8.64, y),
        ]),
      );
      const door = (y: number) => bay(floor + y, -6.42, x - 0.72 * jamb, x + 0.72 * jamb);
      salonWall(frame, door(0), door(2.33), code % 2 ? 7 : 3, strength * 0.649);
      if (level === 0) {
        const plate = (rise: number, r = -6.389) =>
          bay(floor + rise, r, x + 0.455 * jamb, x + 0.612 * jamb);
        frame.ribbon(p.dark, [plate(0.876), plate(1.242)]);
        frame.ribbon(light, [plate(1.153, -6.377), plate(1.18, -6.377)], [0.56, 0.56]);
      }
      frame.ribbon(light, [door(2.39), door(2.45)], [0.62, 0.54]);
      const section = (centre: number) => (reach: number, rise: number, half: number) =>
        bay(floor + rise, -7.85 + reach, centre - half / width, centre + half / width);
      const layout = (i * 5 + level * 11 + code * 2) % 4;
      const bayId = [5, 1, 3, 0][layout]!;
      const offset = width > 15 ? 0.165 : Math.max(0.286, 2.248 / width);
      const origin = x > 0.5 ? offset : 1 - offset;
      const neighbour = [0, 3, 1, 5][layout]!;
      if (furnished) {
        alcove(frame, section(origin), bayId, ceiling - floor, 0.541 + strength * 0.879, false);
        if (width > 15) {
          const inset = origin + (x > 0.5 ? 1 : -1) * (4.66 / width);
          joinery(frame, section(inset), neighbour, 3.28, 0.267 + strength * 0.826, 2.094, 2);
        }
        continue;
      }
      const suiteLight = 0.375 + strength * 0.884;
      joinery(frame, section(origin), bayId, 3.29, suiteLight, 2.816, 2);
      if (width > 15) {
        const pair = origin + (x > 0.5 ? 1 : -1) * (4.422 / width);
        joinery(frame, section(pair), neighbour, 3.29, suiteLight * 0.887, 2.18, 2);
      }
      if (level === 0 && width > 17.23) {
        const art = x < 0.5 ? 0.134 : 0.866;
        joinery(frame, section(art), layout % 2 ? 5 : 0, 2.823, suiteLight * 0.635, 1.418, 2);
      }
      if (level !== 0 || i % 3 === 0) continue;
      const along = edge(1, -3.45, floor).sub(edge(0, -3.45, floor));
      const a = Math.atan2(along.z, along.x);
      const pos = edge(1 - x, -3.45, floor);
      const r = pos.x * Math.sin(a) - pos.z * Math.cos(a);
      const dx = pos.x * Math.cos(a) + pos.z * Math.sin(a);
      seat(frame, a, [r, pos.y, dx], 2.511, p.iron);
      table(frame, a, [r + 1.114, pos.y, dx + 0.46]);
    }
  }
}
