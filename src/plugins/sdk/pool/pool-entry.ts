import { BufferGeometry, CylinderGeometry, Float32BufferAttribute } from 'three/webgpu';
import { bronze, reveal, satin, type Shell, type Stock } from './shell-parts';

export { waterDatum } from './shell-dimensions';
export const stairwell = {
  x: 3.8,
  z: 5.027,
  half: 0.899,
  steps: 6,
  going: 0.28,
  rise: 0.198,
} as const;
export const grips = {
  railWidth: 0.028,
  inset: 0.104,
  post: stairwell.x - 2.5 * stairwell.going,
  toe: stairwell.x - stairwell.going * (stairwell.steps - 0.5),
  start: 3.718,
  end: 2.332,
  height: 0.803,
  fall: 0.644,
} as const;
const first = 4.04;
const handrail: Stock = ['metal', 0xd1a269, 0.208, 0.804];
const porcelain: Stock = ['tile', 0xb3cac2, 0.194, 0.01];
const trim: Stock = ['tile', 0x3b6970, 0.231, 0.024];

export function bentRail(z: number) {
  const { start, end, height, fall, toe, railWidth } = grips;
  const segments = 32;
  const positions: number[] = [],
    normals: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  let length = 0,
    previousX = first,
    previousY = 0.024;
  function ring(x: number, y: number, angle: number) {
    const offset = positions.length / 3;
    length += Math.hypot(x - previousX, y - previousY);
    previousX = x;
    previousY = y;
    for (let j = 0; j <= segments; j++) {
      const phase = (j * 2 * Math.PI) / segments;
      const nx = -Math.sin(angle) * Math.cos(phase),
        ny = Math.cos(angle) * Math.cos(phase),
        nz = Math.sin(phase);
      positions.push(x + nx * railWidth, y + ny * railWidth, z + nz * railWidth);
      normals.push(nx, ny, nz);
      uv.push(phase * railWidth, length);
      if (offset > 0 && j < segments) {
        const b = offset + j,
          a = b - segments - 1;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  function bend(x: number, y: number, r: number, from: number, to: number, count: number) {
    for (let j = 0; j <= count; j++) {
      const t = from + ((to - from) * j) / count;
      ring(x - r * Math.sin(t), y + r * Math.cos(t), t);
    }
  }
  const slope = Math.atan(fall),
    roll = 0.16;
  const lower = (end - toe) / (1 - Math.sin(slope));
  ring(first, previousY, -Math.PI / 2);
  bend(first - 0.147, height - 0.147, 0.147, -Math.PI / 2, 0, 24);
  bend(start + roll * Math.tan(slope / 2), height - roll, roll, 0, slope, 9);
  const tangent = start - roll * Math.cos(slope) * Math.tan(slope / 2);
  for (let i = 1; i < 38; i++) {
    const x = tangent + ((end - tangent) * i) / 38;
    ring(x, height - (start - x) * fall, slope);
  }
  bend(
    toe + lower,
    height - (start - end) * fall - lower * Math.cos(slope),
    lower,
    slope,
    Math.PI / 2,
    18,
  );
  const base = previousY;
  for (let j = 1; j <= 14; j++)
    ring(toe, base + ((-stairwell.steps * stairwell.rise + 0.01 - base) * j) / 14, Math.PI / 2);
  const tube = new BufferGeometry();
  tube.setAttribute('position', new Float32BufferAttribute(positions, 3));
  tube.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  tube.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  tube.setIndex(indices);
  return tube;
}

export function poolEntry(b: Shell, bottom: number) {
  const { x, z, half, steps, going, rise } = stairwell;
  for (let i = 0; i < steps; i++) {
    const top = -(i + 1) * rise;
    const edge = x - going * (i + 1);
    const face = (m: Stock, u: number, v: number, h: number) => {
      b.face(
        m,
        [
          [u, h, z - half],
          [u, h, z + half],
          [v, h, z + half],
          [v, h, z - half],
        ],
        1,
        0,
        u,
      );
    };
    face(porcelain, edge + 0.057, edge + going, top);
    face(trim, edge + 0.022, edge + 0.057, top);
    face(porcelain, edge, edge + 0.022, top);
    const low = i === steps - 1 ? bottom : top - rise;
    b.face(
      porcelain,
      [
        [edge, low, z - half],
        [edge, low, z + half],
        [edge, top, z + half],
        [edge, top, z - half],
      ],
      1,
    );
    for (const sign of [-1, 1]) {
      const a = edge + (going * (1 - sign)) / 2,
        c = edge + (going * (1 + sign)) / 2;
      const t = z + half * sign;
      b.face(
        porcelain,
        [
          [a, bottom, t],
          [c, bottom, t],
          [c, top, t],
          [a, top, t],
        ],
        1,
      );
    }
  }
  for (const side of [-1, 1]) {
    const v = z + side * (half - grips.inset);
    const rod = (m: Stock, a: number, h: number, c: number, y: number, r: number) =>
      b.rod(m, [a, h, v], [c, y, v], r, 18);
    const { start, height: y, fall, toe: last, post: mid } = grips;
    b.append(handrail, bentRail(v));
    const top = y - (start - mid) * fall;
    const post = new CylinderGeometry(0.021, 0.021, top + 3 * rise, 20, 24);
    post.translate(mid, (top - 3 * rise) / 2, v);
    b.append(handrail, post, 0.042 * Math.PI, top + 3 * rise);
    for (const [a, h] of [
      [first, 0],
      [mid, -3 * rise],
      [last, -steps * rise],
    ] as const) {
      rod(reveal, a, h, a, h + 0.008, 0.079);
      rod(bronze, a, h + 0.008, a, h + 0.023, 0.073);
      rod(satin, a, h + 0.023, a, h + 0.038, 0.038);
    }
  }
}
