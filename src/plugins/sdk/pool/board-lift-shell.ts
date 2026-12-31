import * as T from 'three/webgpu';
import { bronze, cove, deck, enamel, pane, satin, seal, seat } from './board-lift-finish';
import type { Parts, Stock } from './shaft-parts';

const halfTurn = Math.PI;
const quarter = halfTurn / 2;

function pressed(parts: Parts, paint: Stock, y: number, h: number, inset: number, r: number) {
  const x = 1.216 - inset,
    front = 7.716 + inset,
    rear = 9.451 - inset;
  const a = 0.086 - inset * 0.46,
    b = 0.327 - inset;
  const outline = new T.Shape();
  outline.moveTo(-x + a, -front);
  outline.lineTo(x - a, -front);
  outline.absarc(x - a, -front - a, a, quarter, 0, true);
  outline.lineTo(x, -rear + b);
  outline.absarc(x - b, -rear + b, b, 0, -quarter, true);
  outline.lineTo(-x + b, -rear);
  outline.absarc(-x + b, -rear + b, b, -quarter, -halfTurn, true);
  outline.lineTo(-x, -front - a);
  outline.absarc(-x + a, -front - a, a, halfTurn, quarter, true);
  const g = new T.ExtrudeGeometry(outline, {
    depth: h - 2 * r,
    curveSegments: 5,
    bevelEnabled: r > 0,
    bevelSize: r,
    bevelThickness: r,
    bevelSegments: 2,
  });
  parts.add(paint, g.rotateX(-quarter).translate(0, y + r, 0));
}

function deckAndRoof(p: Parts) {
  pressed(p, seat, -0.158, 0.049, 0.034, 0.011);
  pressed(p, enamel, -0.109, 0.074, 0.012, 0.012);
  pressed(p, bronze, -0.035, 0.025, 0.01, 0.004);
  pressed(p, deck, -0.01, 0.012, 0.014, 0.002);
  pressed(p, seat, 2.476, 0.038, 0.017, 0.004);
  pressed(p, enamel, 2.514, 0.116, 0.009, 0.018);
  pressed(p, bronze, 2.63, 0.018, 0.027, 0.004);
  pressed(p, seat, 2.648, 0.048, 0.066, 0.013);
  pressed(p, enamel, 2.459, 0.017, 0.108, 0.007);
  for (const s of [-1, 1]) {
    p.block(seat, [s * 0.927, 2.46, 8.578], [0.054, 0.018, 1.147], 0.008);
    p.block(cove, [s * 0.927, 2.45, 8.578], [0.028, 0.005, 1.108], 0.002);
    p.block(bronze, [s * 1.071, 0.0025, 8.55], [0.045, 0.002, 1.23]);
    p.block(seal, [s * 1.071, 0.0036, 8.55], [0.017, 0.001, 1.217]);
    for (let k = 0; k < 15; k++)
      p.block(satin, [s * 1.071, 0.0043, 7.99 + k * 0.08], [0.021, 0.001, 0.007]);
  }
}

function path(inset: number, y: number) {
  const r = 0.277 - inset,
    x = 0.889,
    z = 9.124;
  const points: [number, number, number][] = [[-x - r, y, 7.912]];
  for (const s of [-1, 1]) {
    for (let j = 0; j <= 10; j++) {
      const a = (quarter * (s < 0 ? j : 10 - j)) / 10;
      points.push([s * (x + r * Math.cos(a)), y, z + r * Math.sin(a)]);
    }
  }
  points.push([x + r, y, 7.912]);
  return points;
}

export function windows(p: Parts) {
  const points = path(0, 0);
  const position: number[] = [],
    normal: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  const h = 2.384;
  for (let i = 0; i < points.length; i++) {
    const [x, , z] = points[i]!;
    const bend = z - 9.124;
    const nx = bend <= 0 ? Math.sign(x) : (x - Math.sign(x) * 0.889) / 0.277;
    const nz = Math.max(0, bend / 0.277);
    for (const t of [0, 0.5, 1]) {
      position.push(x, 0.058 + t * h, z);
      normal.push(nx, 0, nz);
      uv.push(z - 7.9, Math.min(t, 1 - t) * h);
      const v = position.length / 3 - 1;
      if (t > 0 && i) index.push(v - 4, v - 1, v, v - 4, v, v - 3);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  p.add(pane, g);
}

function returns(p: Parts, paint: Stock, inset: number, y: number, width: number, height: number) {
  const contour = path(inset - width / 2, 0);
  const inside = path(inset + width / 2, 0).toReversed();
  const outline = new T.Shape([...contour, ...inside].map(([x, , z]) => new T.Vector2(x, -z)));
  const g = new T.ExtrudeGeometry(outline, { depth: height, bevelEnabled: false });
  p.add(paint, g.rotateX(-quarter).translate(0, y, 0));
}

function grab(p: Parts) {
  const rail = path(0.103, 0.935);
  rail.unshift([-1.063, 0.935, 7.849]);
  rail.push([1.063, 0.935, 7.849]);
  p.hose(satin, rail, 0.024, 88);
  for (const s of [-1, 1]) {
    for (const z of [8.16, 9.05]) {
      p.pin(seal, [s * 1.151, 0.862, z], [s * 1.174, 0.862, z], 0.047, 20);
      p.pin(bronze, [s * 1.133, 0.862, z], [s * 1.151, 0.862, z], 0.043, 20);
      p.hose(
        seat,
        [
          [s * 1.14, 0.862, z],
          [s * 1.088, 0.862, z],
          [s * 1.063, 0.885, z],
          [s * 1.063, 0.923, z],
        ],
        0.013,
        9,
      );
    }
    const x = s * 0.647;
    p.pin(seal, [x, 0.862, 9.388], [x, 0.862, 9.413], 0.047, 20);
    p.pin(bronze, [x, 0.862, 9.371], [x, 0.862, 9.388], 0.043, 20);
    p.hose(
      seat,
      [
        [x, 0.862, 9.38],
        [x, 0.862, 9.326],
        [x, 0.885, 9.298],
        [x, 0.923, 9.298],
      ],
      0.013,
      9,
    );
  }
}

function guides(p: Parts) {
  for (const s of [-1, 1]) {
    const x = s * 1.186;
    p.block(seat, [x, 1.245, 9.354], [0.079, 2.51, 0.099], 0.014);
    p.block(bronze, [x, 1.245, 9.301], [0.051, 2.51, 0.016], 0.006);
    for (const y of [0.114, 2.359]) {
      p.block(enamel, [x, y, 9.374], [0.166, 0.246, 0.108], 0.019);
      p.block(seat, [x, y, 9.4355], [0.147, 0.218, 0.036], 0.008);
      for (const d of [-1, 1]) {
        p.block(bronze, [x + d * 0.06, y, 9.476], [0.029, 0.192, 0.071], 0.006);
        p.block(seal, [x + d * 0.039, y, 9.48], [0.017, 0.162, 0.054], 0.004);
      }
      p.block(seat, [s * 1.139, y < 1 ? -0.032 : 2.513, 9.337], [0.206, 0.109, 0.175], 0.017);
    }
  }
}

export function carShell(p: Parts) {
  deckAndRoof(p);
  guides(p);
  returns(p, bronze, 0, 0.002, 0.072, 0.046);
  returns(p, seal, 0, 0.048, 0.038, 0.014);
  returns(p, seal, 0, 2.436, 0.038, 0.014);
  returns(p, bronze, 0, 2.45, 0.063, 0.033);
  grab(p);
}
