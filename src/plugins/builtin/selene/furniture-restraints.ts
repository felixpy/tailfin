import * as T from 'three/webgpu';
import type { Panel } from '@/plugins/sdk/deck/linen';

const tucks = [-0.242, 0.119];
export const berthDepthScale = 0.92;
const x0 = -3.34 + 0.655 * berthDepthScale;
const pillowZ = -1.541;
export const sheetY = 0.685;
const zip = (x: number, w: number) => Math.exp(-((x / w) ** 2));

export function headrest(g: T.BufferGeometry) {
  g.scale(1.16, 0.743, -0.987).translate(x0, sheetY + 0.099 * 0.743, pillowZ);
  const p = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  const color = g.getAttribute('color');
  const seam = g instanceof T.PlaneGeometry;
  g.setAttribute('cloth', new T.BufferAttribute(new Float32Array(p.count * 2), 2));
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) - x0;
    const z = p.getZ(i) - pillowZ;
    const bowl = zip(x + 0.117 * z - 0.019, 0.13) * zip(z + 0.016, 0.137);
    const loft = Math.max(0, p.getY(i) - sheetY);
    const weight = T.MathUtils.smoothstep(loft, 0.028, 0.153);
    const crown = 0.036 * zip(Math.abs(x) - 0.165, 0.089) - 0.049 * bowl;
    const pull = zip(z + 0.092 - 0.27 * x, 0.031) * zip(x + 0.147, 0.093);
    const compression = zip(z - 0.056 + 0.322 * x, 0.034) * zip(x - 0.143, 0.097);
    const dent = 0.015 * pull + 0.011 * compression;
    const shadow = (seam ? 0.44 : 1) * (1 - weight * (dent * 8 + 0.116 * bowl));
    color.setXYZ(i, color.getX(i) * shadow, color.getY(i) * shadow, color.getZ(i) * shadow);
    p.setY(i, sheetY + loft * (0.65 + 0.35 * weight) + weight * (crown - dent));
    uv.setXY(i, uv.getX(i) * 1.71, uv.getY(i) * 1.54);
  }
  const index = g.index!;
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i);
    index.setX(i, index.getX(i + 2));
    index.setX(i + 2, a);
  }
  g.computeVertexNormals();
}

function weave(g: T.PlaneGeometry, rows: number, cols: number) {
  const a = new T.Vector3(),
    b = new T.Vector3();
  const p = g.getAttribute('position'),
    uv = g.getAttribute('uv');
  const run = (n: number, stride: number, lines: number, step: number) => {
    const lengths = new Float32Array(n);
    for (let i = 1; i < n; i++) {
      let sum = 0;
      for (let j = 0; j < lines; j++) {
        const at = i * stride + j * step;
        sum += a.fromBufferAttribute(p, at).distanceTo(b.fromBufferAttribute(p, at - stride));
      }
      lengths[i] = lengths[i - 1]! + (sum / lines) * 5.2;
    }
    return lengths;
  };
  const warp = run(rows, cols, cols, 1),
    weft = run(cols, 1, rows, cols);
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < cols; j++) uv.setXY(i * cols + j, warp[i]!, weft[j]!);
}

export function stowedQuilt(
  { n, m, xyz }: Panel,
  add: (g: T.BufferGeometry, name: string, color: number) => void,
) {
  const panel = new T.PlaneGeometry(1, 1, m - 1, n - 1);
  const points = panel.getAttribute('position');
  const tint = new Float32Array(n * m * 3);
  const centres = tucks.map((z) => Math.round(((z + 0.629) * (m - 1)) / 0.888));
  const colors = new T.Color();
  const cloth = new T.BufferAttribute(new Float32Array(points.count * 2), 2);
  panel.setAttribute('cloth', cloth);
  for (let i = 0; i < n; i++) {
    const a = i / (n - 1),
      u = 1 - a * 2;
    const side = T.MathUtils.smoothstep(Math.abs(u), 0.82, 1);
    const x = x0 + 0.424 * u - 0.014 * u * side;
    for (let j = 0; j < m; j++) {
      const b = j / (m - 1),
        k = i * m + j;
      const end = T.MathUtils.smoothstep(Math.abs(2 * b - 1), 0.78, 1);
      const edge = (1 - side) * (1 - end);
      const z = -0.629 + 0.888 * b;
      const gap = Math.min(...centres.map((t) => Math.abs(j - t)));
      const cinch = zip(gap, 4.8);
      const fold = T.MathUtils.clamp(xyz[k * 3 + 1]! - 0.067, -0.046, 0.084);
      const selvedge = Math.min(i, n - 1 - i, j, m - 1 - j);
      const base =
        sheetY + 0.00025 + edge * (0.142 - 0.046 * cinch + (1 - 0.86 * cinch) * fold * 0.63);
      const tuck = zip(side - 0.51 - fold * 1.17, 0.156) * (1 - end) * (1 - 0.86 * cinch);
      const seam = selvedge === 1 ? 0.0025 : 0;
      points.setXYZ(k, x - u * 0.013 * tuck, base + seam, z);
      const dim = (0.7 + 0.3 * edge) * (1 - 0.396 * cinch) * (1 - 0.34 * tuck);
      cloth.setXY(k, 1, selvedge);
      colors.set(0x656569);
      colors
        .multiplyScalar(dim * (selvedge === 1 ? 1.45 : gap === 3 ? 0.73 : 1))
        .toArray(tint, k * 3);
    }
  }
  panel.setAttribute('color', new T.BufferAttribute(tint, 3));
  panel.computeVertexNormals();
  weave(panel, n, m);
  add(panel, 'restrained down', 0xffffff);
  const turn = [
    [1.103, 0.6885],
    [1.128, 0.6866],
    [1.146, 0.6816],
    [1.159, 0.671],
    [1.168, 0.656],
    [1.171, 0.642],
    [1.173, 0.632],
    [1.179, 0.611],
  ] as const;
  for (const c of centres) {
    const rows = n + turn.length + 2;
    const belt = new T.PlaneGeometry(1, 1, 8, rows - 1);
    const pos = belt.getAttribute('position');
    const sample = new T.BufferAttribute(new Float32Array(pos.count * 2), 2);
    const shade = new Float32Array(pos.count * 3);
    for (let y = 0; y < rows; y++) {
      const i = T.MathUtils.clamp(y - turn.length, 0, n - 1);
      const corner = turn[turn.length - 1 - y];
      for (let j = 0; j < 9; j++) {
        const col = T.MathUtils.clamp(j, 1, 7);
        const k = i * m + c + col - 4;
        const rear = y >= n + turn.length;
        const x = corner
          ? -3.34 + corner[0] * berthDepthScale
          : rear
            ? -3.34 + 0.179 * berthDepthScale
            : points.getX(k);
        const h = corner
          ? corner[1]
          : rear
            ? y === rows - 1
              ? 0.618
              : sheetY + 0.003
            : points.getY(k) + 0.003;
        const t = y * 9 + j;
        const seam = col !== j;
        const down = corner ? T.MathUtils.smoothstep(y, 2, 6) : 1;
        const lip = seam ? 0.0029 : 0;
        pos.setXYZ(t, x - (1 - down) * lip, h - lip * down, points.getZ(k) + (j - col) * 0.0006);
        sample.setXY(t, -1, (col - 1) / 6);
        const value = seam ? 0.43 : col === 1 || col === 7 ? 0.87 : 1;
        shade.fill(value * (1 - 0.6 * zip(y, 2.24)), 3 * t, 3 * t + 3);
      }
    }
    belt.setAttribute('color', new T.BufferAttribute(shade, 3));
    belt.setAttribute('cloth', sample);
    belt.computeVertexNormals();
    weave(belt, rows, 9);
    add(belt, 'restraint webbing', 0x373d42);
  }
}
export function claspCenters() {
  return tucks.map((z) => -0.739 - z);
}
