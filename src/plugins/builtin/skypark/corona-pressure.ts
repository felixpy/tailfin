import { type Frame, frame, loft, rail } from './corona-loft';
import { tone, type CasingMap } from './corona-geometry';
import type { Surfaces } from './corona-finishes';

export const pilotShell: CasingMap = ([station, width, height, bevel], corner, face) => {
  const side = corner > 0 && corner <= 4 ? 1 : -1;
  const top = corner <= 2 || corner === 7 ? 1 : -1;
  const end = corner === 0 || corner === 1 || corner === 4 || corner === 5;
  const span = 33.8;
  const u = 0.5 + (side * (width - bevel)) / (span * 2);
  const rolled = height / 2 + bevel * (end ? Math.SQRT2 - 1 : -1);
  const developed = face === 0 || face === 4 ? 1607 - station : rolled;
  return [u, 0.31 + (top * developed * 2) / span];
};

export function wheelhousePane(
  s: Surfaces,
  p: Frame,
  start: number,
  end: number,
  low: number,
  high: number,
  offset: number,
) {
  const n = p(0, 0, -1).sub(p(0, 0, 0));
  const tint = tone(0x1b3743);
  const vertex = (x: number, y: number) =>
    s.wheelhouse.vertex(p(x, y, 0), n, tint, offset + x, y + 1.35);
  s.wheelhouse.quad(vertex(start, high), vertex(end, high), vertex(start, low), vertex(end, low));
}

function mullion(s: Surfaces, place: Frame, x: number) {
  rail(s.carbon, 0x18242c, place, x, 0.19, 0.004, 0.21, 3.54, 0.164);
  const sections = [
    [-1.326, 0.156],
    [-1.167, 0.093],
    [-1.029, 0.073],
    [1.409, 0.073],
    [1.547, 0.093],
    [1.706, 0.156],
  ] as const;
  const rings = sections.map(([y, r]) => [
    place(x - r, y, -0.038),
    place(x - r, y, -0.127),
    place(x - r + 0.031, y, -0.157),
    place(x + r - 0.031, y, -0.157),
    place(x + r, y, -0.127),
    place(x + r, y, -0.038),
  ]);
  for (let i = 1; i < rings.length; i++) {
    const a = rings[i - 1]!,
      b = rings[i]!;
    for (let j = 1; j < a.length; j++)
      s.alloy.face(j === 3 ? 0xc5c7bf : 0x9d9d96, [a[j - 1]!, b[j - 1]!, b[j]!, a[j]!]);
  }
}

function casingRail(
  s: Surfaces,
  p: Frame,
  left: number,
  right: number,
  sign: number,
  depth: number,
) {
  const profile = [
    [1.451, 0.031],
    [1.451, -0.066],
    [1.514, -0.081],
    [1.516, -0.158],
    [1.541, -0.187],
    [1.674, -0.187],
    [1.717, -0.144],
    [1.717, -0.112],
    [1.87, -0.102],
    [1.984, -0.052],
    [1.984, depth],
  ] as const;
  const at = (x: number, i: number) => p(x, 0.19 + profile[i]![0] * sign, profile[i]![1]);
  for (let i = 1; i < profile.length; i++) {
    const face = [at(left, i - 1), at(left, i), at(right, i), at(right, i - 1)];
    const tint = i === 5 ? 0xbab9ae : 0x838684;
    const skin = i < 3 ? s.carbon : i > 7 ? s.paint : s.alloy;
    skin.face(i < 3 ? 0x1b242c : i > 7 ? 0xd3d4cc : tint, sign > 0 ? face : face.toReversed());
  }
}

export function wingWindows(s: Surfaces, centre: number, sign: number) {
  const reach = 1612.63;
  const rake = 0.144;
  const inboard = frame(0, centre, -reach);
  const outboard = frame(sign * 31, centre, -reach, -sign * rake);
  const extension = 40.4;
  const stop = outboard(sign * extension, 0, 0);
  const part = (p: Frame, start: number, end: number, offset: number, count: number) => {
    const left = Math.min(sign * start, sign * end);
    const right = Math.max(sign * start, sign * end);
    wheelhousePane(s, p, left, right, -1.36, 1.74, sign * offset);
    casingRail(s, p, left, right, -1, 1.31);
    casingRail(s, p, left, right, 1, 1.31);
    for (let i = 1; i <= count; i++) mullion(s, p, sign * (start + ((end - start) * i) / count));
  };
  part(inboard, 6, 31, 0, 6);
  part(outboard, 0, extension, 31, 10);
  mullion(s, inboard, sign * 6.05);

  const end = frame(stop.x, centre, stop.z, -sign * (Math.PI / 2 + rake));
  const a = Math.min(0, sign * 3.6),
    b = Math.max(0, sign * 3.6);
  rail(s.paint, 0xbabdb7, end, (a + b) / 2, 0.19, 0.134, b - a, 3.616, 0.36);
  rail(s.alloy, 0x686f71, end, sign * 0.166, 0.19, -0.063, 0.281, 3.48, 0.123);

  const x = sign * (extension + 1.75);
  const outline = [
    [-1, 0.045],
    [-1, 0.95],
    [-0.941, 1],
    [0.941, 1],
    [1, 0.95],
    [1, 0.045],
    [0.941, 0],
    [-0.941, 0],
  ] as const;
  loft(
    s.paint,
    0xc7cbc5,
    [
      [0.016, x, 1.61, 2.074, -1.893],
      [0.138, x, 1.721, 2.193, -2.004],
      [0.559, x, 1.73, 2.195, -2.007],
    ],
    outboard,
    outline,
  );
  loft(
    s.alloy,
    0x929894,
    [
      [-0.184, x, 1.054, 0.921, -0.483],
      [-0.148, x, 1.083, 0.946, -0.511],
      [0.041, x, 1.083, 0.946, -0.511],
    ],
    outboard,
    outline,
  );
  loft(
    s.paint,
    0xbfc4bd,
    [
      [-0.189, x, 1.034, 0.899, -0.461],
      [-0.178, x, 1.043, 0.906, -0.468],
    ],
    outboard,
    outline,
  );
  loft(
    s.carbon,
    0x222c31,
    [
      [-0.196, x, 0.936, 0.804, -0.366],
      [-0.174, x, 0.94, 0.81, -0.372],
    ],
    outboard,
    outline,
  );
  const louver: Frame = (u, v, d) => outboard(u, v + 0.417 * (d + 0.237), d);
  for (let i = 0; i < 9; i++) {
    const y = 0.219 + (i - 4) * 0.122;
    rail(s.alloy, 0x8f9591, louver, x, y, -0.237, 1.799, 0.031, 0.097);
  }
  for (const side of [-1, 1]) {
    rail(s.paint, 0x898c83, outboard, x + side * 0.907, 0.219, -0.247, 0.044, 1.142, 0.112);
    for (const level of [-1, 0, 1]) {
      const stud = (i: number, d: number, r: number) =>
        outboard(
          x + side * 0.979 + r * Math.cos((i * Math.PI) / 4),
          0.219 + level * 0.607 + r * Math.sin((i * Math.PI) / 4),
          d,
        );
      const ring = Array.from({ length: 8 }, (_, i) => stud(i, -0.202, 0.018));
      s.alloy.face(0x777a72, ring.toReversed());
      for (let i = 0; i < 8; i++) {
        const j = (i + 1) % 8;
        s.alloy.face(0x9da499, [
          ring[i]!,
          ring[j]!,
          stud(j, -0.188, 0.025),
          stud(i, -0.188, 0.025),
        ]);
      }
    }
  }
}
