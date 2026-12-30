import type { Color, Vector3 } from 'three/webgpu';
import type { Surfaces } from './corona-finishes';
import { casing, radial, sweep, tau, tone, type Skin } from './corona-geometry';

export const socketTile = 256;

function fold(
  skin: Skin,
  tint: Color | number,
  outside: Vector3[],
  inside: Vector3[],
  recess = false,
) {
  const shade = recess ? [1.07, 1.07, 0.53, 0.53] : [0.63, 0.63, 1.08, 1.08];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    skin.face(tint, [outside[i]!, outside[j]!, inside[j]!, inside[i]!], shade);
  }
}

function camLock(s: Surfaces, a: number, x: number, y: number) {
  const head = (diameter: number, depth: number) =>
    Array.from({ length: 20 }, (_, i) => {
      const phi = (i * tau) / 20;
      return radial(
        a,
        1100 + depth,
        y + (diameter * Math.sin(phi)) / 2,
        x + (diameter * Math.cos(phi)) / 2,
      );
    });
  const washer = head(0.063, 0.064);
  const ring = head(0.057, 0.059);
  const slot = head(0.045, 0.058);
  const bevel = head(0.04, 0.054);
  const face = head(0.032, 0.053);
  for (let i = 0; i < ring.length; i++) {
    const j = (i + 1) % ring.length;
    s.carbon.face(0x3b4243, [washer[i]!, washer[j]!, ring[j]!, ring[i]!]);
    s.alloy.face(0x7b8285, [ring[i]!, ring[j]!, slot[j]!, slot[i]!]);
    s.alloy.face(0xa49c89, [slot[i]!, slot[j]!, bevel[j]!, bevel[i]!]);
    s.alloy.face(0xd3c59c, [bevel[i]!, bevel[j]!, face[j]!, face[i]!]);
  }
  s.alloy.face(0xcac0a8, face);
  casing(s.carbon, 0x2d3030, a, x, y, [
    [1100.051, 0.025, 0.004, 0.001],
    [1100.054, 0.026, 0.006, 0.001],
  ]);
}

export function socketWall(
  s: Surfaces,
  tint: Color,
  center: number,
  span: number,
  facets: number,
  distance: number,
) {
  const threshold = -5.16;
  const step = span / facets;
  const radius = 1100;
  const half = radius * Math.tan(step / 2);
  const edgeRadius = radius / Math.cos(step / 2);
  const gasket = (radius + 1.46) / Math.cos(step / 2);
  sweep(
    s.carbon,
    0x37434c,
    [
      [edgeRadius, -10],
      [gasket, -10],
      [gasket, 8.4],
      [edgeRadius, 8.4],
    ],
    center - span / 2,
    span,
    facets,
  );

  for (const sign of [-1, 1]) {
    const a = center + (sign * span) / 2;
    const flange = [
      radial(a, edgeRadius + 0.086, -10),
      radial(a, edgeRadius + 0.086, 8.4),
      radial(a, edgeRadius + 1.7, 8.4),
      radial(a, edgeRadius + 1.7, -10),
    ];
    s.paint.face(0x727d82, sign < 0 ? flange : flange.toReversed());
  }

  for (let i = 0; i < facets; i++) {
    const side = i - (facets - 1) / 2;
    const a = center + side * step;
    const normal = radial(a, -1, 0);
    const rectangle = (l: number, r: number, b: number, t: number, d: number) => [
      radial(a, radius + d, b, l),
      radial(a, radius + d, b, r),
      radial(a, radius + d, t, r),
      radial(a, radius + d, t, l),
    ];

    function panel(l: number, r: number, b: number, t: number, shade: number, hatch = false) {
      const colour = tone(tint, shade).multiply(tone(0xe3effa));
      const lip = rectangle(l + 0.008, r - 0.008, b + 0.008, t - 0.008, 0.086);
      if (b > -10) {
        const seam = rectangle(l + 0.008, r - 0.008, b - 0.008, b, 0.124);
        const lower = rectangle(l + 0.008, r - 0.008, b - 0.008, b, 0.086);
        s.carbon.face(0x37434c, [lower[0]!, lower[1]!, seam[2]!, seam[3]!]);
        s.carbon.face(0x37434c, [seam[3]!, seam[2]!, lip[1]!, lip[0]!]);
      }
      const toe = b === threshold ? 0.116 : 0.041;
      const rim = rectangle(l + 0.038, r - 0.038, b + toe, t - 0.041, 0);
      fold(s.paint, tone(colour, 0.91), lip, rim);

      const swatch = (i + distance + (b === threshold ? 1 : 0)) % 2;
      const coating = (corners: Vector3[]) =>
        corners.map((p) => {
          const x = (p.x * Math.cos(a) + p.z * Math.sin(a) - l - 0.038) / (r - l - 0.076);
          const y = (p.y - b - toe) / (t - b - toe - 0.041);
          return s.ceramic.vertex(
            p,
            normal,
            tone(colour, 0.928 + 0.072 * y),
            socketTile + x,
            y + 2 * swatch,
          );
        });
      const frame = coating(rim);
      if (!hatch) {
        s.ceramic.quad(frame[0]!, frame[1]!, frame[3]!, frame[2]!);
        return;
      }

      const x = 2.42;
      const y = -3.72;
      const recess = (w: number, h: number, d: number) => rectangle(x - w, x + w, y - h, y + h, d);
      const edge = recess(0.84, 0.695, 0);
      const hole = coating(edge);
      for (let k = 0; k < 4; k++) {
        const j = (k + 1) % 4;
        s.ceramic.quad(frame[k]!, frame[j]!, hole[k]!, hole[j]!);
      }
      fold(s.paint, 0xaeb8bc, edge, recess(0.785, 0.64, 0.051), true);
      fold(s.alloy, 0x8a9599, recess(0.785, 0.64, 0.051), recess(0.779, 0.634, 0.058), true);
      fold(s.alloy, 0xa8a8a0, recess(0.779, 0.634, 0.058), recess(0.76, 0.615, 0.059));
      fold(s.carbon, 0x343738, recess(0.76, 0.615, 0.059), recess(0.752, 0.607, 0.084), true);
      s.carbon.face(0x232931, recess(0.752, 0.607, 0.084));
      casing(s.paint, 0x9eafb6, a, x, y, [
        [radius + 0.063, 1.453, 1.163, 0.082],
        [radius + 0.068, 1.47, 1.18, 0.092],
        [radius + 0.078, 1.485, 1.195, 0.106],
        [radius + 0.124, 1.485, 1.195, 0.106],
      ]);
      for (const sign of [-1, 1]) {
        const latch = x + sign * 0.596;
        casing(s.carbon, 0x333f44, a, latch, y, [
          [radius + 0.059, 0.11, 0.218, 0.021],
          [radius + 0.065, 0.124, 0.228, 0.022],
        ]);
        casing(s.alloy, 0xb4bfc6, a, latch, y, [
          [radius + 0.047, 0.069, 0.167, 0.014],
          [radius + 0.068, 0.1, 0.198, 0.023],
        ]);
        casing(s.carbon, 0x262e31, a, latch, y, [
          [radius + 0.043, 0.051, 0.141, 0.009],
          [radius + 0.048, 0.052, 0.143, 0.009],
        ]);
        casing(s.alloy, 0xc6a476, a, latch, y - 0.014, [
          [radius + 0.037, 0.032, 0.091, 0.006],
          [radius + 0.044, 0.038, 0.099, 0.006],
        ]);
        casing(s.alloy, 0xbebeba, a, latch, y + 0.044, [
          [radius + 0.035, 0.031, 0.031, 0.009],
          [radius + 0.047, 0.041, 0.041, 0.012],
        ]);
        casing(s.carbon, 0x232d31, a, latch, y + 0.044, [
          [radius + 0.033, 0.006, 0.022, 0.001],
          [radius + 0.036, 0.007, 0.023, 0.001],
        ]);
        for (const offset of [-0.049, -0.04, -0.031])
          casing(s.alloy, 0xa87a43, a, latch, y + offset, [
            [radius + 0.033, 0.022, 0.003, 0.001],
            [radius + 0.038, 0.027, 0.006, 0.002],
          ]);
        for (const row of [-1, 1]) {
          const pin = x + sign * 0.637,
            line = y + row * 0.473;
          camLock(s, a, pin, line);
          const hinge = x + sign * 0.32;
          casing(s.carbon, 0x2d3132, a, hinge, y + row * 0.54, [
            [radius + 0.058, 0.193, 0.071, 0.018],
            [radius + 0.067, 0.203, 0.084, 0.022],
          ]);
          for (const section of [-1, 0, 1]) {
            const width = section === 0 ? 0.092 : 0.038;
            casing(
              s.alloy,
              section ? 0xa5a497 : 0xd2c6ad,
              a,
              hinge + section * 0.069,
              y + row * 0.54,
              [
                [radius + 0.041, width - 0.006, 0.024, 0.005],
                [radius + 0.049, width, 0.052, 0.009],
                [radius + 0.064, width + 0.001, 0.058, 0.012],
              ],
            );
          }
        }
      }
    }

    if (distance > 0) {
      panel(-half, half, -10, threshold, 0.84);
      if (distance === 1) {
        panel(-half, half, threshold, -0.81, 0.964);
        panel(-half, half, -0.81, 8.4, 1);
      } else panel(-half, half, threshold, 8.4, 0.984);
      continue;
    }

    panel(-half, half, -10, -8.28, 0.8);
    if (!side) panel(-half, half, -8.28, -0.81, 0.95);
    else {
      panel(-half, half, -8.28, threshold, 0.88);
      const split = side > 0 ? 0.46 : -1.42;
      panel(-half, split, threshold, -0.81, 0.984);
      panel(split, half, threshold, -0.81, 0.939, side === 1);
    }
    panel(-half, half, -0.81, 3.37, 0.976);
    panel(-half, half, 3.37, 8.4, 1);
  }
}
