import * as T from 'three/webgpu';
import {
  cabinPanel,
  dark,
  gun,
  rubber,
  shadow,
  zinc,
  type Coating,
  type Parts,
} from '@/plugins/sdk/orbital/room-parts';

function grip(p: Parts, side: number) {
  const x = side * 0.871;
  const low = 0.982,
    high = 1.503;
  const face = 3.173;
  for (const y of [low, high]) {
    p.box(rubber, [x, y, 3.284], [0.088, 0.135, 0.009], 0.004);
    p.box([0x576062, 0.34, 0.55], [x, y, 3.273], [0.082, 0.128, 0.016], 0.006);
    p.rod(gun, [x, y, 3.266], [x, y, 3.241], 0.027, 22);
    p.rod(zinc, [x, y, 3.244], [x, y, 3.237], 0.022, 22);
    for (const s of [-1, 1]) {
      p.rod(zinc, [x, y + s * 0.045, 3.266], [x, y + s * 0.045, 3.262], 0.007, 12);
      p.rod(shadow, [x, y + s * 0.045, 3.262], [x, y + s * 0.045, 3.2615], 0.003, 6);
    }
  }
  const at = (y: number, z: number) => new T.Vector3(x, y, z);
  const path = new T.CurvePath<T.Vector3>();
  const r = 0.043,
    c = r * 0.447715;
  path.add(new T.LineCurve3(at(low, 3.244), at(low, face + r)));
  path.add(
    new T.CubicBezierCurve3(
      at(low, face + r),
      at(low, face + c),
      at(low + c, face),
      at(low + r, face),
    ),
  );
  path.add(new T.LineCurve3(at(low + r, face), at(high - r, face)));
  path.add(
    new T.CubicBezierCurve3(
      at(high - r, face),
      at(high - c, face),
      at(high, face + c),
      at(high, face + r),
    ),
  );
  path.add(new T.LineCurve3(at(high, face + r), at(high, 3.244)));
  const rail = new T.TubeGeometry(path, 56, 0.017, 16);
  const pos = rail.getAttribute('position'),
    normal = rail.getAttribute('normal');
  const uv = rail.getAttribute('uv');
  const wear = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const h = pos.getY(i) - (side > 0 ? 1.302 : 1.223);
    const u = normal.getX(i) * side,
      v = normal.getZ(i);
    const thumb = Math.exp(-(((h - 0.065 * u + 0.01 * v) / 0.079) ** 2));
    const rub = Math.exp(-(((h + 0.102 + 0.04 * v) / 0.067) ** 2));
    const reach = 0.67 - 0.32 * u - 0.25 * v;
    wear[i] = Math.max(
      0,
      (thumb * 0.79 + rub * 0.5) *
        reach *
        (0.8 + 0.17 * Math.sin(112 * h + 7 * u) + 0.103 * Math.sin(365 * h + 12 * v)),
    );
    uv.setXY(i, uv.getX(i) * 2.6, uv.getY(i) * 0.17);
  }
  p.add([0x924826, 0.43, 0.29], rail, wear);
  for (const y of [low + 0.062, high - 0.062]) {
    p.rod(dark, [x, y - 0.008, face], [x, y + 0.008, face], 0.0183, 18);
    p.rod(zinc, [x, y - 0.0025, face], [x, y + 0.0025, face], 0.0189, 18);
  }
}

export function handholds(p: Parts) {
  for (const side of [-1, 1]) grip(p, side);
  const z = 3.245;
  p.box(gun, [0, 0.0019, z], [1.444, 0.0038, 0.204], 0.0018);
  const tread = new T.PlaneGeometry(1.423, 0.188, 63, 8).rotateX(-Math.PI / 2);
  const pos = tread.getAttribute('position'),
    uv = tread.getAttribute('uv');
  const wear = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      v = pos.getZ(i);
    const edge = Math.abs(x) > 0.71 || Math.abs(v) > 0.093;
    const pivot =
      Math.exp(-(((x - 0.181 - v * 0.39) / 0.182) ** 2)) +
      0.72 * Math.exp(-(((x + 0.235 - v * 0.19) / 0.13) ** 2));
    wear[i] =
      pivot * (0.39 + 0.11 * Math.sin(x * 139 + v * 48) + 0.09 * Math.cos(x * 355 - v * 98));
    pos.setY(i, edge ? 0.00368 : 0.0067);
    uv.setXY(i, x * 1.7, v * 3.3);
  }
  tread.computeVertexNormals();
  p.add([0x666f71, 0.39, 0.47], tread.translate(0, 0, z), wear);
  for (const s of [-1, 1]) {
    p.box(dark, [0, 0.0072, z + s * 0.035], [1.239, 0.0012, 0.014], 0.0005);
    for (const v of [-1, 1]) {
      const x = s * 0.662,
        at = z + v * 0.041;
      p.rod(gun, [x, 0.006, at], [x, 0.0075, at], 0.009, 14);
      p.rod(shadow, [x, 0.0074, at], [x, 0.0078, at], 0.004, 6);
    }
  }
}

export function deckPanel(p: Parts, coat: Coating, x: number, z: number) {
  const { g, wear } = cabinPanel([x, -0.025, z], [1.517, 0.05, 1.392], 0.009);
  const normal = g.getAttribute('normal');
  const index = g.getIndex()!;
  const shell: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i),
      b = index.getX(i + 1),
      c = index.getX(i + 2);
    if (normal.getY(a) + normal.getY(b) + normal.getY(c) < 2.999) shell.push(a, b, c);
  }
  g.setIndex(shell);
  p.add(coat, g, wear);
  const skin = new T.PlaneGeometry(1.499, 1.374, 12, 11).rotateX(-Math.PI / 2);
  const pos = skin.getAttribute('position'),
    uv = skin.getAttribute('uv');
  const rub = new Float32Array(pos.count);
  const offset = 2.3 * x - z - 7.1 * 0.025;
  for (let i = 0; i < pos.count; i++) {
    const across = pos.getX(i),
      along = pos.getZ(i);
    uv.setXY(i, across * 1.3 + offset, along * 1.3 - offset);
    const u = across + x,
      v = along + z;
    const lane = u - 0.22 * Math.cos(2.7 * v + 1.4);
    const passage = Math.exp(-((lane / 0.43) ** 2)) * (0.149 + 0.061 * Math.cos(3.2 * v));
    const approach = Math.exp(
      -(((u - 1.153) / 0.469) ** 2 + ((v + 1.234 + 0.37 * u) / 0.605) ** 2),
    );
    const threshold = Math.exp(-(((Math.abs(u) - 0.22) / 0.163) ** 2 + ((v - 3.018) / 0.36) ** 2));
    const feather = T.MathUtils.smoothstep(
      Math.min(0.7495 - Math.abs(across), 0.687 - Math.abs(along)),
      0,
      0.24,
    );
    rub[i] =
      feather *
      (passage + 0.19 * approach + 0.217 * threshold) *
      (0.69 + 0.15 * Math.sin(25 * u + 5 * v) + 0.14 * Math.sin(41 * u - 13 * v));
  }
  p.add(coat, skin.translate(x, 0, z), rub);
}
