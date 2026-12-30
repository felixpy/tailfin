import { Vector3 } from 'three/webgpu';
import type { Frame } from './nadir-frame';

function arch(u: number, v: number, raised = 0) {
  const theta = (u * Math.PI) / 2;
  const flare = 1 - 0.2 * v * v;
  const base = 1067;
  return new Vector3(
    (154 + raised) * Math.sin(theta) * flare,
    base - 3 + (43 + raised) * Math.cos(theta) * flare,
    -221 + 316 * v,
  );
}
function glazedRow(v: number, raised = 0) {
  return Array.from({ length: 41 }, (_, i) => arch(i / 20 - 1, v, raised));
}
export function conservatory(frame: Frame) {
  const p = frame.paint;
  const height = Array.from({ length: 43 }, (_, i) => i / 21 - 1);
  frame.ribbon(
    p.glass,
    height.map((v) => glazedRow(v)),
    [],
    (point) => {
      const v = (point.z + 221) / 316;
      const sine = point.x / (154 * (1 - 0.2 * v * v));
      const u = (Math.asin(Math.min(1, Math.max(-1, sine))) * 2) / Math.PI;
      return [(u + 1) * 20, (v + 1) * 21];
    },
  );
  for (const v of height) {
    const half = (Math.abs(v) === 1 ? 5.6 : 0.78) / 316;
    const crown = Math.abs(v) === 1 ? 1.61 : 0.64;
    frame.ribbon(
      p.silver,
      [
        glazedRow(v - half, -0.18),
        glazedRow(v - half * 0.72, crown),
        glazedRow(v + half * 0.72, crown),
        glazedRow(v + half, -0.18),
      ],
      [0.35, 1, 0.93, 0.34],
    );
  }
  for (let i = -5; i <= 5; i++) {
    const u = i * 0.15;
    frame.ribbon(
      p.iron,
      height.map((v) => [
        arch(u - 0.003, v, -0.12),
        arch(u - 0.0022, v, 0.31),
        arch(u + 0.0022, v, 0.31),
        arch(u + 0.003, v, -0.12),
      ]),
    );
  }
  for (const s of [-1, 1]) {
    const v = 1.01 * s;
    const cap = glazedRow(v, 1.35);
    const sill = cap.map((point) => new Vector3(point.x, 1061, point.z));
    frame.ribbon(p.slate, s > 0 ? [cap, sill] : [sill, cap]);
    frame.ribbon(
      p.ivory,
      height.map((h) =>
        [s * 149, s * 163].map((x) => new Vector3(x * (1 - 0.2 * h * h), 1069, -221 + 316 * h * s)),
      ),
    );
    frame.ribbon(
      p.iron,
      height.map((h) =>
        [1069, 1066].map((y) => new Vector3(163 * s * (1 - 0.2 * h * h), y, -221 + 316 * h * s)),
      ),
    );
  }
}

export function roofLights(frame: Frame) {
  const p = frame.paint;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const z = -386 + i * 62;
      const x = (197 + 12 * Math.sin((i / 8) * Math.PI)) * side;
      const base: [number, number, number] = [-z, 1068.04, x];
      frame.box(p.slate, 0, base, 34, 2.2, 54);
      frame.box(p.iron, 0, [-z, 1070.014, x], 30, 2.01, 49);
      frame.box(p.glass, 0, [-z, 1071.034, x], 25, 1.088, 45);
      for (let j = 0; j < 6; j++) {
        frame.box(p.silver, 0, [-z + 9 * j - 22.5, 1071.56, x], 28, 0.927, 1.22);
      }
      frame.box(p.vermilion, 0, [-z, 1070.01, x + side * 15.85], 1.722, 2.44, 50);
    }
  }
}
