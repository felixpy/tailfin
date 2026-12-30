import * as T from 'three/webgpu';
import { type Pt, type Stock, Joinery, brass, ebony, enamel, pearl, warm, tint } from './suite-kit';
import { plant } from './suite-garden';

const jade: Stock = [0x649046, 0.407, 0.015];
const sage: Stock = [0x326048, 0.421, 0.012];
const terracotta: Stock = [0xb66139, 0.814, 0.017, 4];

function pendant(k: Joinery, root: Pt, sign: number, length: number, phase: number) {
  const [x, y, z] = root;
  const point = (t: number): Pt => [
    x + sign * (Math.sin(5 * t + phase) * Math.min(t * 0.18, 0.049) - 0.042 * t),
    y - (0.48 * t + 0.52 * t * t) * length,
    z + Math.sin(t * 8 + phase) * Math.min(t * 0.14, 0.034),
  ];
  const n = Math.floor(length * 15);
  const vine = new T.CatmullRomCurve3(
    Array.from({ length: n + 1 }, (_, i) => new T.Vector3(...point(i / n))),
  );
  k.add(tint(sage, 1.48), new T.TubeGeometry(vine, n * 4, 0.00335, 7));
  for (let i = 1; i <= n; i++) {
    const { x: px, y: py, z: pz } = vine.getPointAt(i / n);
    const angle = phase + i * 2.38,
      scale = 0.874 + 0.155 * Math.sin(phase + 2.9 * i);
    const a = Math.cos(angle) * 0.061,
      b = Math.sin(angle) * 0.075;
    const end: Pt = [px + a, py - 0.03, pz + b];
    const petiole = new T.CatmullRomCurve3([
      new T.Vector3(px - a * 0.022, py + 0.0008, pz - b * 0.022),
      new T.Vector3(px + a * 0.57, py - 0.0035, pz + b * 0.57),
      new T.Vector3(...end),
      new T.Vector3(px + a * 1.13, py - 0.04, pz + b * 1.14),
    ]);
    k.add(tint(jade, 0.86), new T.TubeGeometry(petiole, 9, 0.00215, 6));
    const leaf = new T.PlaneGeometry(1, 1, 18, 12);
    const pos = leaf.getAttribute('position');
    const coords = leaf.getAttribute('uv');
    const shade = new Float32Array(pos.count);
    for (let j = 0; j < pos.count; j++) {
      const t = 0.5 - pos.getY(j),
        turn = (0.5 + pos.getX(j)) * Math.PI * 2;
      const width = Math.sin(turn),
        side = Math.cos(turn);
      const shape = Math.sin(Math.PI * t ** 0.712) ** 0.723;
      const vein = Math.abs(width) < 0.001 ? 1 : 0;
      const ripple = 0.00185 * Math.sin(29 * t - 4.7 * Math.abs(width) + angle) * width ** 2;
      coords.setXY(j, 0.5 + width * shape * 0.5, t);
      const curl = 0.105 * Math.sin((t * 1.1 + angle) * 3.64);
      const across = 0.054 * width * shape * (1 + width * curl);
      const depth =
        0.069 * t ** 0.74 +
        shape * (0.019 * width ** 2 + 0.00063 * side + 0.001 * vein - 0.03 * t + ripple);
      pos.setXYZ(j, across, -0.171 * t + 0.022 * shape * Math.abs(width), depth);
      shade[j] =
        0.849 + 0.367 * t + 0.099 * vein + 0.085 * side + 0.108 * Math.sin(3.4 * t + angle);
    }
    leaf.setAttribute('thread', new T.BufferAttribute(shade, 1));
    leaf.computeVertexNormals();
    leaf
      .scale(scale, scale, scale)
      .rotateZ(0.339 * Math.cos(angle))
      .rotateY(Math.atan2(a, b))
      .translate(...end);
    const color = tint(i % 3 ? [0x9ab463, 0.41, 0.016] : [0xcecd75, 0.439, 0.01], scale);
    k.add([color[0], color[1], color[2], 0, -7], leaf);
  }
}

export function bloom(k: Joinery, base: Pt, seed: number) {
  const [x, y, z] = base;
  for (let i = 0; i < 7; i++) {
    const angle = i * 2.26 + seed;
    const r = 0.061 + 0.101 * Math.cos(i * 2.93) ** 2;
    const bx = x + Math.cos(angle) * r,
      by = y + 0.207 + 0.114 * Math.sin(angle * 3.57),
      bz = z + Math.sin(angle) * r;
    k.curve(
      jade,
      [base, [x + (bx - x) * 0.35, y + 0.141, z + (bz - z) * 0.34], [bx, by, bz]],
      0.003,
    );
    for (let index = 0; index < 6; index++) {
      const a = (index * Math.PI) / 3 + i;
      const leaf = new T.PlaneGeometry(1, 1, 10, 7);
      const p = leaf.getAttribute('position');
      const pigment = new Float32Array(p.count);
      for (let j = 0; j < p.count; j++) {
        const t = 0.5 - p.getY(j);
        const theta = Math.PI * 2 * p.getX(j);
        const width = Math.sin(theta);
        const shape = Math.max(0, Math.sin(Math.PI * t ** 1.23)) ** 0.61;
        p.setXYZ(
          j,
          width * shape * 0.015,
          (0.011 + 0.014 * Math.sin(a)) * t +
            shape * (0.006 * width ** 2 + Math.cos(theta) * 0.00055),
          0.049 * t,
        );
        pigment[j] = 0.39 + 0.79 * Math.sqrt(t);
      }
      leaf.setAttribute('thread', new T.BufferAttribute(pigment, 1));
      leaf.computeVertexNormals();
      leaf.rotateX(-0.24).rotateY(a).rotateX(0.312).rotateZ(0.924).translate(bx, by, bz);
      k.add(i % 2 ? pearl : [0xe99248, 0.521, 0.044], leaf);
    }
    k.bead([0xc28a1c, 0.384, 0.023], [bx - 0.011, by + 0.009, bz], [0.013, 0.012, 0.013]);
  }
}

export function bower(k: Joinery) {
  for (const sign of [-1, 1]) {
    const x = sign * 2.817;
    k.block(ebony, [sign * 2.951, 2.211, -1.96], [0.796, 0.089, 1.629], 0.036);
    k.block(brass, [sign * 2.556, 2.202, -1.96], [0.017, 0.046, 1.581], 0.006);
    k.block(warm, [sign * 2.594, 2.163, -1.96], [0.024, 0.015, 1.567], 0.004);
    for (const z of [-1.278, -2.64]) {
      k.pin(brass, [sign * 2.615, 2.202, z], [sign * 2.615, 3.301, z], 0.009);
      k.disc(ebony, [sign * 2.615, 3.272, z], 0.032, 0.061);
      k.pin(brass, [sign * 2.614, 2.433, z], [sign * 3.406, 2.433, z], 0.009);
    }
    k.pin(brass, [sign * 2.615, 2.434, -1.278], [sign * 2.615, 2.434, -2.64], 0.012);
    for (let i = 0; i < 3; i++) {
      const z = -2.426 + i * 0.46;
      const size = 0.419 + 0.131 * Math.cos(i + sign * 2) ** 2;
      plant(k, [x, 2.255, z], size, [enamel, terracotta, pearl][i]);
      if (i === 1) bloom(k, [x, 2.38, z], sign);
      for (let j = 0; j < 2; j++) {
        const line = z + 0.093 * (j === 0 ? 1 : -1),
          start: Pt = [x, 2.226 + size * 0.28, z + (line - z) * 0.45];
        const edge: Pt = [sign * 2.525, 2.242, line];
        k.curve(
          jade,
          [start, [sign * 2.615, 2.459, line], [sign * 2.542, 2.397, line], edge],
          0.004,
        );
        pendant(
          k,
          edge,
          sign,
          0.32 + 0.51 * Math.cos(i * 43 + sign * 1.96 + j * 1.4) ** 2,
          i + 4 * j,
        );
      }
    }
  }
}

export function specimen(k: Joinery) {
  const x = -3.127,
    z = -1.679;
  k.block(enamel, [x, 1.982, z], [0.359, 0.063, 1.43], 0.024);
  for (const side of [-1, 1]) {
    const dz = z + side * 0.397;
    plant(k, [x, 2.014, dz], 0.543, side < 0 ? terracotta : pearl);
    bloom(k, [x, 2.157, dz], side);
  }
}
