import { BufferGeometry, Float32BufferAttribute, MathUtils } from 'three/webgpu';
import type { Joinery } from './suite-kit';
import { rugZ, type Suite } from './suite-plan';

function outline(round: boolean, inset: number) {
  const ring: [number, number][] = [];
  if (round) {
    const r = 1.419 - inset;
    for (let i = 0; i < 192; i++)
      ring.push([r * Math.cos((i * Math.PI) / 96), r * Math.sin((i * Math.PI) / 96)]);
  } else {
    const x = 1.22 - inset,
      z = 1.8 - inset;
    const radius = Math.max(0.008, 0.045 - inset);
    for (const s of [1, -1]) {
      const corner = (j: number, a: number) =>
        ring.push([
          s * (j * (x - radius) + radius * Math.cos(a)),
          s * (z - radius + radius * Math.sin(a)),
        ]);
      for (let i = 0; i < 36; i++) ring.push([s * x, s * (i / 18 - 1) * (z - radius)]);
      for (let i = 0; i < 5; i++) corner(1, (i * Math.PI) / 10);
      for (let i = 0; i < 24; i++) ring.push([s * (1 - i / 12) * (x - radius), s * z]);
      for (let i = 0; i < 5; i++) corner(-1, ((i + 5) * Math.PI) / 10);
    }
  }
  return ring;
}

export function rug(k: Joinery, suite: Suite) {
  const round = suite.id === 'corona';
  const pos: number[] = [],
    shade: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  const profile = [
    [0, 0.4, 0.35],
    [0.8, 6, 0.53],
    [2.6, 11, 0.79],
    [4.9, 12.2, 1.04],
    [12, 12, 0.924],
    [14.2, 10.6, 0.628],
    [16, 14.2, 0.893],
    [22, 16.7, 1],
    [36, 17.7, 1.075],
    [68, 17.6, 1],
    [116, 17.1, 1],
    [215, 17, 0.995],
    [413, 17, 1],
    [672, 16.8, 1],
    [913, 16.8, 1],
  ] as const;
  let stride = 0;
  for (const [j, [mm, high, tone]] of profile.entries()) {
    const ring = outline(round, mm / 1000);
    stride = ring.length;
    for (const [i, [x, z]] of ring.entries()) {
      const offset = Math.sin(23 * x + 14 * z) * 0.0007 + Math.sin(9 * x - 5 * z) * 0.001;
      const path = Math.exp(-((x - 0.23) ** 2 * 1.73 + z * z * 0.19));
      const turn = Math.min(1, mm / 26) * (1 - MathUtils.smoothstep(mm, 38, 260));
      const y = high * 0.001 + turn * offset - path * 0.0023 * MathUtils.smoothstep(mm, 51, 821);
      pos.push(x, y, z + rugZ);
      shade.push(tone * (1 - path * 0.073 + turn * offset * 22));
      uv.push(x * 4.25, z * 4.25);
      if (!j) continue;
      const a = (j - 1) * stride + i,
        b = (j - 1) * stride + ((i + 1) % stride);
      indices.push(a, a + stride, b, b, a + stride, b + stride);
    }
  }
  const centre = shade.length;
  for (let i = 0; i < stride; i++)
    indices.push(centre - stride + i, centre, centre - stride + ((1 + i) % stride));
  pos.push(0, 0.0148, rugZ);
  shade.push(0.93);
  uv.push(0, 0);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('thread', new Float32BufferAttribute(shade, 1));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  k.add([suite.rug[0], suite.rug[1], suite.rug[2], 2, -4], g);
}
