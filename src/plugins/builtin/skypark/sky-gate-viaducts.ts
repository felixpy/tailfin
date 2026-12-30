import type { Route } from './sky-gate-walks';
import {
  champagne,
  pewter,
  iron,
  nacre,
  halfBridge,
  endScale,
  shell,
  gallery,
  passageEnd,
} from './sky-gate-viaduct-gallery';
import { terminal } from './sky-gate-terminal';
import { pivot, springer } from './sky-gate-terminal-bearing';
import { type Works, ivory, porcelain, ink, slate, trim, span, lerp } from './sky-gate-works';

const lacquer = 0x587075;

const ease = (x: number) => x * x * (3 - 2 * x);

function rib(w: Works, path: Route, run: number[]) {
  for (const s of [-1, 1]) {
    const face: Route = (t, h, d) => path(t, h, s * d);
    shell(
      w,
      face,
      run,
      [
        [-24, 0, iron],
        [-24, 12, iron, 'alloy'],
        [-26, 14, slate, 'alloy'],
        [-26, 26, porcelain],
        [-22, 30, porcelain],
        [-17, 30, nacre],
        [-15, 24, champagne, 'alloy'],
        [-11, 23, iron, 'alloy'],
        [11, 23, lacquer, 'trim'],
        [14, 24, iron, 'alloy'],
        [16, 30, trim, 'alloy'],
        [23, 30, ivory],
        [26, 27, ivory],
        [26, 0, porcelain],
      ],
      s < 0,
    );
  }
}

function bridle(w: Works, path: Route, deck: Route, t: number, flank: number) {
  const foot = path(t, 0, 0);
  const u = foot[0] / halfBridge;
  const head = deck(u, -58, flank * 93);
  const profile = [
    [-1, -1, slate],
    [-1, 0.74, iron],
    [-0.75, 1, nacre],
    [-0.18, 1, nacre],
    [-0.12, 1.02, champagne],
    [0.12, 1.02, champagne],
    [0.18, 1, nacre],
    [0.75, 1, nacre],
    [1, 0.74, iron],
    [1, -1, slate],
    [-1, -1, slate],
  ] as const;
  const depth = 8 + Math.abs(t) * 8;
  const height = head[1] - foot[1];
  const joint = Math.min(0.32, 30 / height);
  w.skin(
    'alloy',
    (i) => profile[i]![2],
    profile.map((_, i) => i),
    [0, joint, 1 - joint, 1],
    (i, f) => {
      const [x, z] = profile[i]!;
      const width = depth * (f === 0 ? 1.28 : f === 1 ? 1.7 : 0.65);
      return [
        lerp(foot[0], head[0], f) + width * x,
        lerp(foot[1], head[1], f),
        lerp(foot[2], head[2], f) + flank * depth * z,
      ];
    },
    (i, f) => [i * depth, height * f],
    flank < 0,
  );
}

function arcade(w: Works, z: number, height: number, bow: number, port: number, starboard: number) {
  const deck: Route = (u, h, d) => {
    const taper = ease(Math.max(0, Math.min(1, (Math.abs(u) - 0.31) / 0.29)));
    const canopy = h - 10 * u * u - Math.max(0, h) * 0.83 * u * u;
    const seat = h > 0 ? -15 + (h - 27) * 0.57 : h * 0.77 - 30.39;
    return [u * halfBridge, height + lerp(canopy, seat, taper), z + bow * (1 - u * u) + d];
  };
  for (const s of [-1, 1]) terminal(w, s, z, height, s < 0 ? port : starboard);
  gallery(w, deck, true);

  const run = span(-1, 1, 48);
  const crown = height - 112;
  const rise = crown - pivot.y;
  const flanks = [-1, 1].map((s) => {
    const shiftZ = 18 * s - 0.75 * bow;
    const start = z + bow + 85 * s;
    for (const sign of [-1, 1]) springer(w, sign, start + shiftZ);
    const path: Route = (t, h, d) => {
      const p = Math.min(1, Math.abs(t) / 0.96);
      const dx = pivot.x;
      const dy = -2 * rise * t;
      const dz = (Math.sign(t) * shiftZ * 30 * p ** 2 * (1 - p) ** 2) / 0.96;
      const norm = Math.hypot(dx, dy);
      const length = Math.hypot(norm, dz);
      const depth = h * (1 + 0.1 * t * t);
      const width = d * (1 + 0.06 * t * t);
      const shift = (width * dz) / length;
      return [
        t * dx - (depth * dy + shift * dx) / norm,
        crown - rise * t * t + (depth * dx - shift * dy) / norm,
        start + shiftZ * p ** 3 * (10 + p * (6 * p - 15)) + (width * norm) / length,
      ];
    };
    rib(w, path, run);
    const splice = [
      [-1, 22.4, slate],
      [-1, 24.1, iron],
      [-0.73, 24.5, pewter],
      [0.73, 24.5, pewter],
      [1, 24.1, iron],
      [1, 22.4, slate],
    ] as const;
    for (const t of span(-0.875, 0.875, 14)) {
      const p = path(t - 0.01, 0, 0),
        q = path(t + 0.01, 0, 0);
      const width = 0.042 / Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
      w.skin(
        'alloy',
        (i) => splice[i]![2],
        [0, 1, 2, 3, 4, 5],
        [-14, 15],
        (i, h) => path(t + width * splice[i]![0], h, s * splice[i]![1]),
        (i, h) => [i, h],
        s < 0,
      );
    }
    w.block('alloy', iron, 0, height - 79, start, 62, 30, 43);
    for (const x of [-1, 1]) {
      for (const t of [0.34, 0.62, 0.83]) bridle(w, path, deck, t * x, s);
    }
    return path;
  });
  for (let i = 0; i <= 12; i++) {
    const t = i / 8 - 0.75;
    w.beam('alloy', pewter, flanks[0]!(t, -4, 0), flanks[1]!(t, -4, 0), 15, 13);
    if (i)
      w.beam('alloy', iron, flanks[i % 2]!(t, -4, 0), flanks[(i + 1) % 2]!(t - 0.125, -4, 0), 5, 6);
  }
}

function skyrail(w: Works, z: number, sweep: number) {
  const y = 493;
  const joint = z + 0.36 * sweep;
  const deck: Route = (u, h, d) => {
    const bow = Math.max(0, 1 - (u / 0.8) ** 2) ** 2;
    const neck = ease(Math.max(0, Math.min(1, (Math.abs(u) - 0.47) / 0.33)));
    return [
      u * halfBridge,
      y + h * lerp(1, endScale, neck) + 6 * bow,
      joint + 0.64 * sweep * bow + d * (1 - 0.052 * neck),
    ];
  };
  gallery(w, deck, false);
  const edge = [
    [-42, 0],
    [-42, 58],
    [-41, 66],
    [-39, 72],
    [-35, 77],
    [-29, 79.4],
    [-18, 80],
    [23, 80],
    [30, 79],
    [35, 76],
    [38, 71],
    [40, 62],
    [40, 0],
  ] as const;
  for (const side of [-1, 1])
    for (const flank of [-1, 1]) {
      passageEnd(w, side, flank, y, joint);
      const socket: Route = (i, d, widthAtSpring) => {
        const [h, width] = edge[i]!;
        const scale = widthAtSpring / 80;
        return [side * d, y + h * scale, joint + flank * width * scale];
      };
      shell(
        w,
        socket,
        edge.map((_, i) => i),
        [
          [454, 60.8, ink],
          [454, 75.84, ink, 'alloy'],
          [452.6, 76.7, slate, 'alloy'],
          [452.6, 79.26, champagne, 'alloy'],
          [454, 81.28, 0xe0bd80, 'alloy'],
          [456, 81.28, champagne, 'alloy'],
          [460, 81.28, trim, 'alloy'],
          [461, 80, slate, 'alloy'],
          [466, 80, ink, 'alloy'],
          [466, 83.2, pewter, 'alloy'],
          [471, 84.8, ivory],
          [479, 84.8, ivory],
          [481, 84, trim, 'alloy'],
          [485, 84, iron, 'alloy'],
          [486, 84.8, pewter, 'alloy'],
          [558, 84.8, porcelain],
        ],
        side * flank > 0,
      );
    }
}

export function viaducts(w: Works) {
  w.cantilever(0, (frame) => {
    skyrail(frame, -1270, 149);
    skyrail(frame, 2309, -82);
    arcade(frame, -2060, 1130, -215, 210, 98);
    arcade(frame, 1500, 972, 357, 322, 210);
  });
}
